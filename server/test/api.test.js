// API tests: start the real app on a free port, then send real HTTP requests.
// Run with: npm test
//
// The same tests run twice: once with the JSON-file store, and once with the
// Postgres store if DATABASE_URL is set (from .env.local, written by `neon init`).
// The Postgres run uses its own throwaway schema, so the real tables are never touched.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
require('dotenv').config({ quiet: true, path: [path.join(__dirname, '..', '.env'), path.join(__dirname, '..', '..', '.env.local')] });
const { createApp } = require('../src/app');
const { createJsonStore } = require('../src/store');
const { createPgStore } = require('../src/store-pg');

const FRONTEND = 'http://localhost:5173';

const STORES = [
  {
    kind: 'json-file',
    async open() {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gradetracker-'));
      const store = await createJsonStore(path.join(dir, 'data.json'));
      return { store, cleanup: async () => { await store.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
    },
  },
  {
    kind: 'postgres',
    skip: process.env.DATABASE_URL ? false : 'DATABASE_URL is not set',
    async open() {
      const schema = `test_${process.pid}_${Date.now()}`;
      const store = await createPgStore({ connectionString: process.env.DATABASE_URL, schema });
      return { store, cleanup: async () => { await store.dropSchema(); await store.close(); } };
    },
  },
];

for (const kind of STORES) {
  describe(`API with the ${kind.kind} store`, { skip: kind.skip }, () => {
    let server;
    let base;
    let store;
    let cleanup;

    before(async () => {
      ({ store, cleanup } = await kind.open());
      const app = createApp({ store, allowedOrigins: [FRONTEND], log: false });
      await new Promise((resolve) => { server = app.listen(0, resolve); });
      base = `http://localhost:${server.address().port}`;
    });

    after(async () => {
      await new Promise((resolve) => server.close(resolve));
      await cleanup();
    });

    async function api(method, url, body, headers = {}) {
      const res = await fetch(base + url, {
        method,
        headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
    }

    // What the store has actually saved (not just what the API answered)
    const savedData = () => store.snapshot();

    test('health route', async () => {
      const r = await api('GET', '/api/health');
      assert.equal(r.status, 200);
      assert.equal(r.body.status, 'ok');
      assert.equal(r.body.storage, kind.kind);
    });

    test('starts from the sample data', async () => {
      const data = await savedData();
      assert.equal(data.students.length, 8);
      assert.equal(data.courses.length, 3);
    });

    test('CORS: allowed origin gets the header, other origins do not', async () => {
      const ok = await api('GET', '/api/courses', undefined, { Origin: FRONTEND });
      assert.equal(ok.headers.get('access-control-allow-origin'), FRONTEND);
      const other = await api('GET', '/api/courses', undefined, { Origin: 'https://evil.example' });
      assert.equal(other.headers.get('access-control-allow-origin'), null);
    });

    test('list, search and get students', async () => {
      const all = await api('GET', '/api/students');
      assert.equal(all.status, 200);
      assert.equal(all.body.length, 8);
      assert.equal(all.body.find((s) => s.id === 'S001').courses, 2);

      const found = await api('GET', '/api/students?search=tan');
      assert.deepEqual(found.body.map((s) => s.id), ['S001', 'S008']); // Aisha Tan, Hiro Tanaka

      assert.equal((await api('GET', '/api/students/s003')).body.name, 'Chloe Ng');
      assert.equal((await api('GET', '/api/students/S999')).status, 404);
    });

    test('create a student: validation, 201, id, saved', async () => {
      const bad = await api('POST', '/api/students', { email: 'not-an-email' });
      assert.equal(bad.status, 400);
      assert.deepEqual(bad.body.errors, ['name is required', 'email must look like name@example.com']);

      const noBody = await api('POST', '/api/students');
      assert.equal(noBody.status, 400);

      const r = await api('POST', '/api/students', { name: '  Ivy Chen ', email: 'Ivy.Chen@Example.com' });
      assert.equal(r.status, 201);
      assert.deepEqual(r.body, { id: 'S009', name: 'Ivy Chen', email: 'ivy.chen@example.com' });
      assert.equal(r.headers.get('location'), '/api/students/S009');
      assert.ok((await savedData()).students.some((s) => s.id === 'S009'));
    });

    test('update a student', async () => {
      const r = await api('PATCH', '/api/students/S009', { name: 'Ivy Chen-Lee' });
      assert.equal(r.status, 200);
      assert.equal(r.body.name, 'Ivy Chen-Lee');
      assert.equal(r.body.email, 'ivy.chen@example.com');

      assert.equal((await api('PATCH', '/api/students/S009', {})).status, 400);
      assert.equal((await api('PATCH', '/api/students/S009', { id: 'S100' })).status, 400);
      assert.equal((await api('PATCH', '/api/students/S999', { name: 'X' })).status, 404);
    });

    test('delete a student also deletes their enrollments', async () => {
      assert.equal((await savedData()).enrollments.filter((e) => e.studentId === 'S001').length, 2);
      const r = await api('DELETE', '/api/students/S001');
      assert.equal(r.status, 204);
      assert.equal((await savedData()).enrollments.filter((e) => e.studentId === 'S001').length, 0);
      assert.equal((await api('DELETE', '/api/students/S001')).status, 404);
    });

    test('new student ids never reuse a deleted number', async () => {
      await api('DELETE', '/api/students/S009');
      const r = await api('POST', '/api/students', { name: 'Jay Kim' });
      assert.equal(r.body.id, 'S010'); // not S009 again, even though S009 was deleted
    });

    test('create a course with default and custom assessments', async () => {
      const def = await api('POST', '/api/courses', { code: 'cs410', name: 'Cloud Computing', credits: 3 });
      assert.equal(def.status, 201);
      assert.equal(def.body.code, 'CS410');
      assert.deepEqual(def.body.assessments, [
        { id: 'homework', name: 'Homework', weight: 30 },
        { id: 'midterm', name: 'Midterm', weight: 30 },
        { id: 'final', name: 'Final', weight: 40 },
      ]);

      const custom = await api('POST', '/api/courses', {
        code: 'ENG110', name: 'Academic English', credits: 2,
        assessments: [{ name: 'Essays', weight: 60 }, { name: 'Final Exam', weight: 40 }],
      });
      assert.equal(custom.status, 201);
      assert.deepEqual(custom.body.assessments.map((a) => a.id), ['essays', 'final-exam']);
    });

    test('course validation', async () => {
      const dup = await api('POST', '/api/courses', { code: 'CS305', name: 'Again', credits: 3 });
      assert.equal(dup.status, 409);

      const weights = await api('POST', '/api/courses', {
        code: 'CS999', name: 'Bad weights', credits: 3,
        assessments: [{ name: 'A', weight: 50 }, { name: 'B', weight: 40 }],
      });
      assert.equal(weights.status, 400);
      assert.deepEqual(weights.body.errors, ['assessment weights must add up to 100 (they add up to 90)']);

      const same = await api('POST', '/api/courses', {
        code: 'CS999', name: 'Same names', credits: 3,
        assessments: [{ name: 'Quiz', weight: 50 }, { name: 'quiz', weight: 50 }],
      });
      assert.deepEqual(same.body.errors, ['assessment names (or ids) must be different from each other']);

      const many = await api('POST', '/api/courses', { code: 'X1', name: '', credits: 9 });
      assert.equal(many.body.errors.length, 3);

      assert.equal((await api('POST', '/api/courses', '{"code": "CS1', {})).body.error, 'Request body is not valid JSON');
    });

    test('update a course; removed assessments drop their scores', async () => {
      const before = (await savedData()).enrollments.find((e) => e.courseCode === 'CS305' && e.studentId === 'S002');
      assert.deepEqual(before.scores, { hw: 78, midterm: 85, final: 80 });

      const r = await api('PATCH', '/api/courses/cs305', {
        credits: 4,
        assessments: [{ id: 'hw', name: 'Homework', weight: 40 }, { id: 'final', name: 'Final', weight: 60 }],
      });
      assert.equal(r.status, 200);
      assert.equal(r.body.credits, 4);
      const after = (await savedData()).enrollments.find((e) => e.courseCode === 'CS305' && e.studentId === 'S002');
      assert.deepEqual(after.scores, { hw: 78, final: 80 });

      assert.equal((await api('PATCH', '/api/courses/CS305', { code: 'CS306' })).status, 400);
      assert.equal((await api('PATCH', '/api/courses/CS000', { credits: 3 })).status, 404);
    });

    test('delete a course also deletes its enrollments', async () => {
      assert.ok((await savedData()).enrollments.some((e) => e.courseCode === 'MATH201'));
      assert.equal((await api('DELETE', '/api/courses/MATH201')).status, 204);
      assert.ok(!(await savedData()).enrollments.some((e) => e.courseCode === 'MATH201'));
    });

    test('unknown routes get a JSON 404', async () => {
      const r = await api('GET', '/api/teachers');
      assert.equal(r.status, 404);
      assert.equal(r.body.error, 'Cannot GET /api/teachers');
    });

    test('reset puts the sample data back', async () => {
      assert.equal((await api('POST', '/api/reset')).status, 200);
      const data = await savedData();
      assert.equal(data.students.length, 8);
      assert.equal(data.courses.length, 3);
      assert.equal((await api('GET', '/api/courses/CS305')).body.credits, 3);
    });
  });
}

// Storage, Postgres version (Neon). Same functions as store.js, so the routes
// don't know or care which one they're using. server.js picks this one when
// DATABASE_URL is set.
//
// Tables:
//   students     id, name, email
//   courses      code, name, credits, assessments (JSON list)
//   enrollments  course_code, student_id, scores (JSON object: assessment id -> score)
// Deleting a student or course deletes its enrollments (ON DELETE CASCADE).

const fs = require('fs/promises');
const path = require('path');
const { Pool } = require('pg');

const SEED_FILE = path.join(__dirname, '..', 'data', 'seed.json');

async function loadSeed() {
  return JSON.parse(await fs.readFile(SEED_FILE, 'utf8'));
}

// Neon's connection string says sslmode=require. Ask for verify-full instead:
// the connection is encrypted AND the server's certificate is checked. (That is
// what pg already does today; saying it explicitly silences its warning.)
function strictSsl(connectionString) {
  const url = new URL(connectionString);
  if (['prefer', 'require', 'verify-ca'].includes(url.searchParams.get('sslmode'))) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.toString();
}

// Rows come back with database column names; turn them into the app's objects
const toStudent = (r) => ({ id: r.id, name: r.name, email: r.email });
const toCourse = (r) => ({ code: r.code, name: r.name, credits: r.credits, assessments: r.assessments });
const toEnrollment = (r) => ({ courseCode: r.course_code, studentId: r.student_id, scores: r.scores });

// schema: which Postgres schema holds the tables. The app uses "public";
// the tests use a throwaway schema so they never touch the real data.
async function createPgStore({ connectionString, schema = 'public' }) {
  if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error(`Invalid schema name: ${schema}`);
  const pool = new Pool({ connectionString: strictSsl(connectionString), max: 5 });
  const S = `"${schema}"`;
  const T = { students: `${S}.students`, courses: `${S}.courses`, enrollments: `${S}.enrollments`, meta: `${S}.app_meta` };
  const SEQ = `${schema}.student_number`;

  // Run several queries as one unit: all of them happen, or none do
  async function transaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async function insertSeed(db) {
    const seed = await loadSeed();
    for (const s of seed.students) {
      await db.query(`INSERT INTO ${T.students} (id, name, email) VALUES ($1, $2, $3)`, [s.id, s.name, s.email || '']);
    }
    for (const c of seed.courses) {
      await db.query(`INSERT INTO ${T.courses} (code, name, credits, assessments) VALUES ($1, $2, $3, $4)`,
        [c.code, c.name, c.credits, JSON.stringify(c.assessments)]);
    }
    for (const e of seed.enrollments) {
      await db.query(`INSERT INTO ${T.enrollments} (course_code, student_id, scores) VALUES ($1, $2, $3)`,
        [e.courseCode, e.studentId, JSON.stringify(e.scores)]);
    }
    // Student ids are S001, S002, ... and never reused: the next one comes after the highest seed id
    const max = seed.students.reduce((m, s) => Math.max(m, Number(s.id.slice(1)) || 0), 0);
    await db.query(`SELECT setval('${SEQ}', $1, $2)`, [Math.max(max, 1), max > 0]);
  }

  // Create the tables the first time, and fill them with the sample data once
  await transaction(async (db) => {
    await db.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
    await db.query(`
      CREATE TABLE IF NOT EXISTS ${T.students} (
        id    TEXT PRIMARY KEY,
        name  TEXT NOT NULL,
        email TEXT NOT NULL DEFAULT '',
        seq   BIGSERIAL
      );
      CREATE TABLE IF NOT EXISTS ${T.courses} (
        code        TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        credits     INTEGER NOT NULL,
        assessments JSONB NOT NULL,
        seq         BIGSERIAL
      );
      CREATE TABLE IF NOT EXISTS ${T.enrollments} (
        course_code TEXT NOT NULL REFERENCES ${T.courses}(code) ON DELETE CASCADE,
        student_id  TEXT NOT NULL REFERENCES ${T.students}(id) ON DELETE CASCADE,
        scores      JSONB NOT NULL DEFAULT '{}',
        seq         BIGSERIAL,
        PRIMARY KEY (course_code, student_id)
      );
      CREATE TABLE IF NOT EXISTS ${T.meta} (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE SEQUENCE IF NOT EXISTS ${SEQ};
    `);
    const seeded = await db.query(`SELECT 1 FROM ${T.meta} WHERE key = 'seeded'`);
    if (seeded.rowCount === 0) {
      await insertSeed(db);
      await db.query(`INSERT INTO ${T.meta} (key, value) VALUES ('seeded', now()::text)`);
    }
  });

  const one = async (sql, params) => (await pool.query(sql, params)).rows[0] || null;

  return {
    kind: 'postgres',

    // ----- students -----
    async listStudents({ search } = {}) {
      if (!search) return (await pool.query(`SELECT * FROM ${T.students} ORDER BY seq`)).rows.map(toStudent);
      const q = search.toLowerCase();
      const { rows } = await pool.query(
        `SELECT * FROM ${T.students}
         WHERE strpos(lower(name), $1) > 0 OR lower(id) = $1 OR strpos(email, $1) > 0
         ORDER BY seq`, [q]);
      return rows.map(toStudent);
    },
    async getStudent(id) {
      const r = await one(`SELECT * FROM ${T.students} WHERE id = upper($1)`, [id]);
      return r && toStudent(r);
    },
    async createStudent(fields) {
      const r = await one(
        `INSERT INTO ${T.students} (id, name, email)
         VALUES ('S' || lpad(nextval('${SEQ}')::text, 3, '0'), $1, $2) RETURNING *`,
        [fields.name, fields.email || '']);
      return toStudent(r);
    },
    async updateStudent(id, changes) {
      const r = await one(
        `UPDATE ${T.students} SET
           name  = CASE WHEN $2 THEN $3 ELSE name END,
           email = CASE WHEN $4 THEN $5 ELSE email END
         WHERE id = upper($1) RETURNING *`,
        [id, 'name' in changes, changes.name ?? null, 'email' in changes, changes.email ?? '']);
      return r && toStudent(r);
    },
    // Enrollments go too, through ON DELETE CASCADE
    async deleteStudent(id) {
      return (await pool.query(`DELETE FROM ${T.students} WHERE id = upper($1)`, [id])).rowCount > 0;
    },

    // ----- courses -----
    async listCourses() {
      return (await pool.query(`SELECT * FROM ${T.courses} ORDER BY seq`)).rows.map(toCourse);
    },
    async getCourse(code) {
      const r = await one(`SELECT * FROM ${T.courses} WHERE code = upper($1)`, [code]);
      return r && toCourse(r);
    },
    // Returns null if the code is already taken
    async createCourse(fields) {
      const r = await one(
        `INSERT INTO ${T.courses} (code, name, credits, assessments) VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO NOTHING RETURNING *`,
        [fields.code, fields.name, fields.credits, JSON.stringify(fields.assessments)]);
      return r && toCourse(r);
    },
    // If assessments change, scores for removed assessments are dropped
    async updateCourse(code, changes) {
      return transaction(async (db) => {
        const { rows } = await db.query(
          `UPDATE ${T.courses} SET
             name        = CASE WHEN $2 THEN $3 ELSE name END,
             credits     = CASE WHEN $4 THEN $5::int ELSE credits END,
             assessments = CASE WHEN $6 THEN $7::jsonb ELSE assessments END
           WHERE code = upper($1) RETURNING *`,
          [code, 'name' in changes, changes.name ?? null, 'credits' in changes, changes.credits ?? null,
            'assessments' in changes, changes.assessments ? JSON.stringify(changes.assessments) : null]);
        if (!rows[0]) return null;
        if (changes.assessments) {
          await db.query(
            `UPDATE ${T.enrollments} SET scores = (
               SELECT coalesce(jsonb_object_agg(key, value), '{}') FROM jsonb_each(scores) WHERE key = ANY($2)
             ) WHERE course_code = $1`,
            [rows[0].code, changes.assessments.map((a) => a.id)]);
        }
        return toCourse(rows[0]);
      });
    },
    // Enrollments go too, through ON DELETE CASCADE
    async deleteCourse(code) {
      return (await pool.query(`DELETE FROM ${T.courses} WHERE code = upper($1)`, [code])).rowCount > 0;
    },

    // ----- enrollments: a student in a course, with their scores -----
    async listEnrollments({ courseCode, studentId } = {}) {
      const { rows } = await pool.query(
        `SELECT * FROM ${T.enrollments}
         WHERE ($1::text IS NULL OR course_code = $1) AND ($2::text IS NULL OR student_id = $2)
         ORDER BY seq`,
        [courseCode ?? null, studentId ?? null]);
      return rows.map(toEnrollment);
    },
    // Adds the student to the course if they aren't in it yet, then replaces their scores.
    // Returns { enrollment, created }. courseCode and studentId must already exist.
    async setScores(courseCode, studentId, scores) {
      // xmax = 0 is Postgres's way of saying "this row was inserted, not updated"
      const r = await one(
        `INSERT INTO ${T.enrollments} (course_code, student_id, scores) VALUES ($1, $2, $3)
         ON CONFLICT (course_code, student_id) DO UPDATE SET scores = EXCLUDED.scores
         RETURNING *, (xmax = 0) AS created`,
        [courseCode, studentId, JSON.stringify(scores)]);
      return { enrollment: toEnrollment(r), created: r.created };
    },
    // Takes the student out of the course (and deletes their scores in it)
    async deleteEnrollment(courseCode, studentId) {
      const r = await pool.query(`DELETE FROM ${T.enrollments} WHERE course_code = $1 AND student_id = $2`, [courseCode, studentId]);
      return r.rowCount > 0;
    },

    // ----- counts, used by the course/student lists -----
    async countEnrollments({ courseCode, studentId } = {}) {
      const r = await one(
        `SELECT count(*)::int AS n FROM ${T.enrollments}
         WHERE ($1::text IS NULL OR course_code = $1) AND ($2::text IS NULL OR student_id = $2)`,
        [courseCode ?? null, studentId ?? null]);
      return r.n;
    },

    // ----- everything -----
    async reset() {
      await transaction(async (db) => {
        await db.query(`TRUNCATE ${T.enrollments}, ${T.courses}, ${T.students}`);
        await insertSeed(db);
      });
    },
    // All the data at once, in the same shape as the JSON file (used by the tests)
    async snapshot() {
      const [s, c, e] = await Promise.all([
        pool.query(`SELECT * FROM ${T.students} ORDER BY seq`),
        pool.query(`SELECT * FROM ${T.courses} ORDER BY seq`),
        pool.query(`SELECT * FROM ${T.enrollments} ORDER BY seq`),
      ]);
      return { students: s.rows.map(toStudent), courses: c.rows.map(toCourse), enrollments: e.rows.map(toEnrollment) };
    },
    async dropSchema() {
      if (schema === 'public') throw new Error('Refusing to drop the public schema');
      await pool.query(`DROP SCHEMA ${S} CASCADE`);
    },
    async close() {
      await pool.end();
    },
  };
}

module.exports = { createPgStore };

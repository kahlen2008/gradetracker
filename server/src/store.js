// Storage: every read and write of the app's data goes through these functions.
// This version keeps the data in a JSON file (for working offline). store-pg.js is
// the Postgres version used with Neon: same functions, so the routes don't change.
//
// All functions are async, like a database would be. They return copies, so
// a route can't change the stored data by accident.

const fs = require('fs/promises');
const path = require('path');

const SEED_FILE = path.join(__dirname, '..', 'data', 'seed.json');

const copy = (value) => structuredClone(value);
const sameCode = (a, b) => a.toLowerCase() === b.toLowerCase();

async function createJsonStore(file) {
  let data;
  // Writes run one at a time, so two requests can't save over each other
  let queue = Promise.resolve();

  async function save() {
    const run = queue.then(async () => {
      // Write to a temp file, then rename: a crash mid-write can't leave a half-written data file
      const tmp = `${file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n');
      await fs.rename(tmp, file);
    });
    queue = run.catch(() => {});
    return run;
  }

  async function loadSeed() {
    return JSON.parse(await fs.readFile(SEED_FILE, 'utf8'));
  }

  // Load the data file, or start from the sample data if it doesn't exist yet
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    data = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw new Error(`Could not read ${file}: ${err.message}`);
    data = await loadSeed();
    await save();
  }

  // Student ids are S001, S002, ... and are never reused, even after a delete,
  // so an old id can't suddenly point at a different person. The counter is saved with the data.
  function nextStudentId() {
    if (!Number.isInteger(data.nextStudentNumber)) {
      data.nextStudentNumber = data.students.reduce((m, s) => Math.max(m, Number(s.id.slice(1)) || 0), 0) + 1;
    }
    return 'S' + String(data.nextStudentNumber++).padStart(3, '0');
  }

  return {
    kind: 'json-file',

    // ----- students -----
    async listStudents({ search } = {}) {
      let list = data.students;
      if (search) {
        const q = search.toLowerCase();
        list = list.filter((s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase() === q || (s.email || '').includes(q));
      }
      return copy(list);
    },
    async getStudent(id) {
      const s = data.students.find((x) => sameCode(x.id, id));
      return s ? copy(s) : null;
    },
    async createStudent(fields) {
      const student = { id: nextStudentId(), name: fields.name, email: fields.email || '' };
      data.students.push(student);
      await save();
      return copy(student);
    },
    async updateStudent(id, changes) {
      const s = data.students.find((x) => sameCode(x.id, id));
      if (!s) return null;
      Object.assign(s, changes);
      await save();
      return copy(s);
    },
    // Also removes the student's enrollments (and their scores)
    async deleteStudent(id) {
      const index = data.students.findIndex((x) => sameCode(x.id, id));
      if (index === -1) return false;
      const [removed] = data.students.splice(index, 1);
      data.enrollments = data.enrollments.filter((e) => e.studentId !== removed.id);
      await save();
      return true;
    },

    // ----- courses -----
    async listCourses() {
      return copy(data.courses);
    },
    async getCourse(code) {
      const c = data.courses.find((x) => sameCode(x.code, code));
      return c ? copy(c) : null;
    },
    // Returns null if the code is already taken
    async createCourse(fields) {
      if (data.courses.some((x) => sameCode(x.code, fields.code))) return null;
      const course = { code: fields.code, name: fields.name, credits: fields.credits, assessments: fields.assessments };
      data.courses.push(course);
      await save();
      return copy(course);
    },
    // If assessments change, scores for removed assessments are dropped
    async updateCourse(code, changes) {
      const c = data.courses.find((x) => sameCode(x.code, code));
      if (!c) return null;
      Object.assign(c, changes);
      if (changes.assessments) {
        const keep = new Set(c.assessments.map((a) => a.id));
        for (const e of data.enrollments.filter((x) => x.courseCode === c.code)) {
          e.scores = Object.fromEntries(Object.entries(e.scores).filter(([id]) => keep.has(id)));
        }
      }
      await save();
      return copy(c);
    },
    // Also removes the course's enrollments
    async deleteCourse(code) {
      const index = data.courses.findIndex((x) => sameCode(x.code, code));
      if (index === -1) return false;
      const [removed] = data.courses.splice(index, 1);
      data.enrollments = data.enrollments.filter((e) => e.courseCode !== removed.code);
      await save();
      return true;
    },

    // ----- enrollments: a student in a course, with their scores -----
    async listEnrollments({ courseCode, studentId } = {}) {
      return copy(data.enrollments.filter((e) => (!courseCode || e.courseCode === courseCode) && (!studentId || e.studentId === studentId)));
    },
    // Adds the student to the course if they aren't in it yet, then replaces their scores.
    // Returns { enrollment, created }. courseCode and studentId must already exist.
    async setScores(courseCode, studentId, scores) {
      let e = data.enrollments.find((x) => x.courseCode === courseCode && x.studentId === studentId);
      const created = !e;
      if (created) {
        e = { courseCode, studentId, scores: {} };
        data.enrollments.push(e);
      }
      e.scores = { ...scores };
      await save();
      return { enrollment: copy(e), created };
    },
    // Takes the student out of the course (and deletes their scores in it)
    async deleteEnrollment(courseCode, studentId) {
      const index = data.enrollments.findIndex((x) => x.courseCode === courseCode && x.studentId === studentId);
      if (index === -1) return false;
      data.enrollments.splice(index, 1);
      await save();
      return true;
    },

    // ----- counts, used by the course/student lists -----
    async countEnrollments({ courseCode, studentId } = {}) {
      return data.enrollments.filter((e) => (!courseCode || e.courseCode === courseCode) && (!studentId || e.studentId === studentId)).length;
    },

    // ----- everything -----
    async reset() {
      data = await loadSeed();
      await save();
    },
    // All the data at once (used by the tests)
    async snapshot() {
      return copy({ students: data.students, courses: data.courses, enrollments: data.enrollments });
    },
    async close() {
      await queue;
    },
  };
}

module.exports = { createJsonStore };

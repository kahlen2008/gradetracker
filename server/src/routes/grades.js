// Grades: which students are in a course, their scores, and the results
// (weighted average, letter, how much is graded) worked out by grading.js.
//
//   GET    /api/courses/:code/grades              everyone in the course, with results + class stats
//   GET    /api/courses/:code/stats               just the class stats
//   PUT    /api/courses/:code/grades/:studentId   set a student's scores (adds them to the course if needed)
//   DELETE /api/courses/:code/grades/:studentId   take a student out of the course
//   GET    /api/students/:id/grades               one student's results in every course + overall average
const express = require('express');
const validate = require('../validate');
const { studentResult, classStats, overallAverage } = require('../grading');

function gradesRouter(store) {
  const router = express.Router();

  // Load the course (or answer 404) so every route below can use it
  async function findCourse(req, res) {
    const course = await store.getCourse(req.params.code);
    if (!course) res.status(404).json({ error: `Course ${req.params.code} not found` });
    return course;
  }

  // One row of a course's grade table
  const row = (course, student, enrollment) => ({
    studentId: student.id,
    name: student.name,
    email: student.email,
    scores: enrollment.scores,
    ...studentResult(course.assessments, enrollment.scores),
  });

  async function gradeTable(course) {
    const [enrollments, students] = await Promise.all([
      store.listEnrollments({ courseCode: course.code }),
      store.listStudents(),
    ]);
    const byId = new Map(students.map((s) => [s.id, s]));
    return enrollments.filter((e) => byId.has(e.studentId)).map((e) => row(course, byId.get(e.studentId), e));
  }

  router.get('/courses/:code/grades', async (req, res) => {
    const course = await findCourse(req, res);
    if (!course) return;
    const rows = await gradeTable(course);
    res.json({ course, students: rows, stats: classStats(rows.map((r) => r.average)) });
  });

  router.get('/courses/:code/stats', async (req, res) => {
    const course = await findCourse(req, res);
    if (!course) return;
    const rows = await gradeTable(course);
    res.json({ code: course.code, ...classStats(rows.map((r) => r.average)) });
  });

  // Body: { "scores": { "hw": 95, "midterm": 88 } }. Replaces all of the student's
  // scores in this course. 201 if this also added the student to the course, else 200.
  router.put('/courses/:code/grades/:studentId', async (req, res) => {
    const course = await findCourse(req, res);
    if (!course) return;
    const student = await store.getStudent(req.params.studentId);
    if (!student) return res.status(404).json({ error: `Student ${req.params.studentId} not found` });
    const { errors, value } = validate.scores(req.body || {}, course.assessments);
    if (errors.length) return res.status(400).json({ errors });

    const { enrollment, created } = await store.setScores(course.code, student.id, value);
    const result = row(course, student, enrollment);
    if (created) return res.status(201).location(`/api/courses/${course.code}/grades/${student.id}`).json(result);
    res.json(result);
  });

  router.delete('/courses/:code/grades/:studentId', async (req, res) => {
    const course = await findCourse(req, res);
    if (!course) return;
    const student = await store.getStudent(req.params.studentId);
    if (!student || !(await store.deleteEnrollment(course.code, student.id))) {
      return res.status(404).json({ error: `${req.params.studentId} is not in ${course.code}` });
    }
    res.status(204).end();
  });

  // A student's report card
  router.get('/students/:id/grades', async (req, res) => {
    const student = await store.getStudent(req.params.id);
    if (!student) return res.status(404).json({ error: `Student ${req.params.id} not found` });
    const [enrollments, courses] = await Promise.all([store.listEnrollments({ studentId: student.id }), store.listCourses()]);
    const byCode = new Map(courses.map((c) => [c.code, c]));
    const results = enrollments
      .filter((e) => byCode.has(e.courseCode))
      .map((e) => {
        const c = byCode.get(e.courseCode);
        return { code: c.code, name: c.name, credits: c.credits, assessments: c.assessments, scores: e.scores, ...studentResult(c.assessments, e.scores) };
      });
    res.json({ student, courses: results, overall: overallAverage(results) });
  });

  return router;
}

module.exports = gradesRouter;

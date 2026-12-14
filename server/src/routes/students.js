// /api/students: add, list, view, edit and delete students
const express = require('express');
const validate = require('../validate');

const MAX_STUDENTS = 500; // the live server is public, so keep it from filling up

function studentsRouter(store) {
  const router = express.Router();

  // GET /api/students?search=ai -> students whose name, id or email matches
  router.get('/', async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const students = await store.listStudents({ search });
    // How many courses each student is in, for the student list
    const withCounts = await Promise.all(
      students.map(async (s) => ({ ...s, courses: await store.countEnrollments({ studentId: s.id }) })),
    );
    res.json(withCounts);
  });

  router.get('/:id', async (req, res) => {
    const student = await store.getStudent(req.params.id);
    if (!student) return res.status(404).json({ error: `Student ${req.params.id} not found` });
    res.json(student);
  });

  router.post('/', async (req, res) => {
    const { errors, value } = validate.student(req.body || {});
    if (errors.length) return res.status(400).json({ errors });
    if ((await store.listStudents()).length >= MAX_STUDENTS) {
      return res.status(403).json({ error: `The tracker is full (${MAX_STUDENTS} students). Delete some first.` });
    }
    const student = await store.createStudent(value);
    res.status(201).location(`/api/students/${student.id}`).json(student);
  });

  router.patch('/:id', async (req, res) => {
    if (!(await store.getStudent(req.params.id))) return res.status(404).json({ error: `Student ${req.params.id} not found` });
    const { errors, value } = validate.student(req.body || {}, true);
    if (errors.length) return res.status(400).json({ errors });
    res.json(await store.updateStudent(req.params.id, value));
  });

  // Deleting a student also deletes their grades in every course
  router.delete('/:id', async (req, res) => {
    if (!(await store.deleteStudent(req.params.id))) return res.status(404).json({ error: `Student ${req.params.id} not found` });
    res.status(204).end();
  });

  return router;
}

module.exports = studentsRouter;

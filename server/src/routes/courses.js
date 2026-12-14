// /api/courses: add, list, view, edit and delete courses (with their weighted assessments)
const express = require('express');
const validate = require('../validate');

const MAX_COURSES = 50;

function coursesRouter(store) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const courses = await store.listCourses();
    // How many students are in each course, for the course cards
    const withCounts = await Promise.all(
      courses.map(async (c) => ({ ...c, students: await store.countEnrollments({ courseCode: c.code }) })),
    );
    res.json(withCounts);
  });

  router.get('/:code', async (req, res) => {
    const course = await store.getCourse(req.params.code);
    if (!course) return res.status(404).json({ error: `Course ${req.params.code} not found` });
    res.json(course);
  });

  // assessments are optional: without them the course gets Homework 30 / Midterm 30 / Final 40
  router.post('/', async (req, res) => {
    const { errors, value } = validate.course(req.body || {});
    if (errors.length) return res.status(400).json({ errors });
    if ((await store.listCourses()).length >= MAX_COURSES) {
      return res.status(403).json({ error: `The tracker is full (${MAX_COURSES} courses). Delete one first.` });
    }
    const course = await store.createCourse(value);
    if (!course) return res.status(409).json({ error: `Course ${value.code} already exists` });
    res.status(201).location(`/api/courses/${course.code}`).json(course);
  });

  // Changing the assessments drops scores for assessments that were removed
  router.patch('/:code', async (req, res) => {
    if (!(await store.getCourse(req.params.code))) return res.status(404).json({ error: `Course ${req.params.code} not found` });
    const { errors, value } = validate.course(req.body || {}, true);
    if (errors.length) return res.status(400).json({ errors });
    res.json(await store.updateCourse(req.params.code, value));
  });

  // Deleting a course also deletes every grade in it
  router.delete('/:code', async (req, res) => {
    if (!(await store.deleteCourse(req.params.code))) return res.status(404).json({ error: `Course ${req.params.code} not found` });
    res.status(204).end();
  });

  return router;
}

module.exports = coursesRouter;

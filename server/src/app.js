// The Express app. It is built by a function that receives the store, so the
// tests can give it a temporary data file and the real server gives it the real one.
const express = require('express');
const cors = require('cors');
const studentsRouter = require('./routes/students');
const coursesRouter = require('./routes/courses');
const gradesRouter = require('./routes/grades');

// Logs method + url + status + response time for every request (from my week 15_1 API)
function logger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${ms.toFixed(2)} ms`);
  });
  next();
}

function createApp({ store, allowedOrigins = [], log = true }) {
  const app = express();

  if (log) app.use(logger);

  // CORS: only my own frontend may call the API from a browser (slide 45, step 3).
  // Requests with no Origin header (curl, Render's health check) are always allowed.
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
      exposedHeaders: ['Location'],
    }),
  );

  app.use(express.json({ limit: '20kb' }));

  // Health route (slide 45, step 5): Render and the React app use it to check the server is up
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', storage: store.kind, uptime: Math.round(process.uptime()) });
  });

  app.use('/api/students', studentsRouter(store));
  app.use('/api/courses', coursesRouter(store));
  app.use('/api', gradesRouter(store));

  // Puts the sample data back (the app's "Reset demo data" button)
  app.post('/api/reset', async (req, res) => {
    await store.reset();
    res.json({ status: 'reset' });
  });

  app.get('/', (req, res) => {
    res.json({ name: 'GradeTracker API', health: '/api/health', try: ['/api/students', '/api/courses', '/api/courses/CS305/grades', '/api/students/S001/grades'] });
  });

  // No route matched
  app.use((req, res) => {
    res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
  });

  // Error handler (4 arguments). Express 5 also sends rejected async route handlers here.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large (20 KB max)' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });

  return app;
}

module.exports = { createApp };

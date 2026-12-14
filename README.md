# GradeTracker

A web app for tracking students' grades: courses with weighted assessments, scores per student,
averages and letter grades calculated automatically, and class statistics.

- **Live app:** https://kahlen2008.github.io/gradetracker/
- **Live API:** https://gradetracker-api-cqp0.onrender.com/api/health

> The API runs on Render's free plan, which puts the server to sleep after about 15 minutes
> without visitors. The first visit after that takes up to a minute while it wakes up; the app
> shows a "waking up" message meanwhile. After that it is fast.

```
React app (GitHub Pages)  →  Express API (Render)  →  Neon Postgres
```

- **client/**: React + Vite frontend (React Router with HashRouter)
- **server/**: Express REST API

## Running the API locally

```bash
cd server
npm install
cp .env.example .env   # optional: change PORT or ALLOWED_ORIGINS
npm run dev            # restarts on every save; or: npm start
npm test               # unit tests for the grade maths + API tests
```

The API runs on `http://localhost:3000`. `POST /api/reset` puts the sample data back.

## Running the app locally

With the API running (above), in a second terminal:

```bash
cd client
npm install
npm run dev            # http://localhost:5173
```

The app calls `VITE_API_URL` (default `http://localhost:3000`).

## Deployment

- **API on Render:** `render.yaml` is a Render Blueprint (Render dashboard → New → Blueprint →
  this repo). It asks for `DATABASE_URL` (the Neon connection string) and sets
  `ALLOWED_ORIGINS` to the GitHub Pages site. Every push to `main` redeploys.
- **App on GitHub Pages:** `.github/workflows/pages.yml` builds `client/` with `VITE_API_URL`
  pointing at Render and publishes it on every push to `main` that changes the client.

## Where the data is stored

- **Neon Postgres** when `DATABASE_URL` is set. This is what the live server uses, because
  Render's free plan doesn't keep files between restarts. Running `neon init` in the repo root
  links the Neon project and writes `DATABASE_URL` to `.env.local` (not committed); the server
  reads it from there. On first start it creates the `students`, `courses` and `enrollments`
  tables and fills them with the sample data from `server/data/seed.json`.
- **A JSON file** (`server/data/data.json`) when `DATABASE_URL` is not set, for working offline.
  It is created from the same sample data.

Both are in `server/src/` (`store-pg.js` and `store.js`) and have the same functions, so the
routes don't change. `npm test` runs the API tests against both; the Postgres run uses a
temporary schema that is dropped afterwards, so it never touches the real tables.

## How grades work

Each course has assessments whose weights add up to 100 (by default Homework 30, Midterm 30,
Final 40). A student's average only counts the assessments that have a score so far, and the
API also reports how much of the course has been graded. Letter grades: A 90+, B 80+, C 70+,
D 60+, F below 60, based on the average rounded to one decimal.

## API

| Route | What it does |
|---|---|
| `GET /api/health` | `{ status: "ok" }` |
| `GET /api/students?search=` | list students (with how many courses each is in) |
| `GET /api/students/:id` | one student |
| `POST /api/students` | add a student: `name` required, `email` optional |
| `PATCH /api/students/:id` | change name or email |
| `DELETE /api/students/:id` | delete a student and their grades |
| `GET /api/courses` | list courses (with how many students each has) |
| `GET /api/courses/:code` | one course with its assessments |
| `POST /api/courses` | add a course: `code`, `name`, `credits` required; `assessments` optional |
| `PATCH /api/courses/:code` | change name, credits or assessments |
| `DELETE /api/courses/:code` | delete a course and its grades |
| `GET /api/courses/:code/grades` | everyone in the course with scores, average, letter and % graded, plus class stats |
| `GET /api/courses/:code/stats` | class average, highest, lowest and letter distribution |
| `PUT /api/courses/:code/grades/:studentId` | set a student's scores, e.g. `{ "scores": { "hw": 95, "midterm": null } }`; adds them to the course if needed (`201`) |
| `DELETE /api/courses/:code/grades/:studentId` | take a student out of a course |
| `GET /api/students/:id/grades` | a student's report card: every course, plus an overall average weighted by credits |
| `POST /api/reset` | restore the sample data |

Errors come back as JSON with the right status code: `400` (with a list of `errors`), `404`,
`409` (duplicate course code), `413` (body over 20 KB).

## Environment variables

| Name | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on (Render sets it) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated websites allowed to call the API from a browser |
| `DATABASE_URL` | (none) | Neon Postgres connection string. When set, data is stored in Postgres |
| `DATA_FILE` | `server/data/data.json` | Where the JSON data is stored when `DATABASE_URL` is not set |

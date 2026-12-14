# GradeTracker

A web app for tracking students' grades: courses with weighted assessments, scores per student,
averages and letter grades calculated automatically, and class statistics.

- **client/**: React + Vite frontend (coming next)
- **server/**: Express REST API

## Running the API locally

```bash
cd server
npm install
cp .env.example .env   # optional: change PORT or ALLOWED_ORIGINS
npm run dev            # restarts on every save; or: npm start
npm test               # unit tests for the grade maths + API tests
```

The API runs on `http://localhost:3000`. On first start it creates `server/data/data.json`
from the sample data in `server/data/seed.json`. `POST /api/reset` puts the sample data back.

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
| `POST /api/reset` | restore the sample data |

Errors come back as JSON with the right status code: `400` (with a list of `errors`), `404`,
`409` (duplicate course code), `413` (body over 20 KB).

## Environment variables

| Name | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on (Render sets it) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated websites allowed to call the API from a browser |
| `DATA_FILE` | `server/data/data.json` | Where the JSON data is stored |

// One course: class statistics, the grade table (scores can be edited in place),
// adding/removing students, and editing or deleting the course
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { CourseForm, Distribution, Errors, Letter, Loading, StatTile, fmt } from '../components.jsx';

export default function CourseDetail() {
  const { code } = useParams();
  const navigate = useNavigate();
  const grades = useLoad(() => api('GET', `/api/courses/${code}/grades`), [code]);
  const allStudents = useLoad(() => api('GET', '/api/students'), [code]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(null);

  if (grades.loading && !grades.data) return <Loading what="Loading the course" />;
  if (grades.error) return <><BackLink /><Errors error={grades.error} /></>;

  const { course, students: rows, stats } = grades.data;
  const enrolled = new Set(rows.map((r) => r.studentId));
  const notEnrolled = (allStudents.data || []).filter((s) => !enrolled.has(s.id));

  async function saveCourse(body) {
    await api('PATCH', `/api/courses/${course.code}`, body);
    setEditing(false);
    grades.reload();
  }

  async function deleteCourse() {
    if (!window.confirm(`Delete ${course.code} and every grade in it?`)) return;
    try {
      await api('DELETE', `/api/courses/${course.code}`);
      navigate('/');
    } catch (err) {
      setError(err);
    }
  }

  async function enroll(studentId) {
    setError(null);
    try {
      await api('PUT', `/api/courses/${course.code}/grades/${studentId}`, { scores: {} });
      grades.reload();
    } catch (err) {
      setError(err);
    }
  }

  async function remove(row) {
    if (!window.confirm(`Remove ${row.name} from ${course.code}? Their scores in this course are deleted.`)) return;
    setError(null);
    try {
      await api('DELETE', `/api/courses/${course.code}/grades/${row.studentId}`);
      grades.reload();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <BackLink />
      <div className="page-head">
        <div>
          <h1><span className="course-code">{course.code}</span> {course.name}</h1>
          <p className="muted">
            {course.credits} credit{course.credits === 1 ? '' : 's'} ·{' '}
            {course.assessments.map((a) => `${a.name} ${a.weight}%`).join(' · ')}
          </p>
        </div>
        {!editing && (
          <div className="actions">
            <button className="secondary" onClick={() => setEditing(true)}>Edit course</button>
            <button className="danger" onClick={deleteCourse}>Delete</button>
          </div>
        )}
      </div>

      {editing && <CourseForm initial={course} submitLabel="Save changes" onSubmit={saveCourse} onCancel={() => setEditing(false)} />}
      <Errors error={error} />

      <section className="stats">
        <div className="tiles">
          <StatTile label="Class average" value={fmt(stats.average)} note={stats.average === null ? 'nothing graded yet' : <Letter letter={letterFor(stats.average)} />} />
          <StatTile label="Highest" value={fmt(stats.highest)} />
          <StatTile label="Lowest" value={fmt(stats.lowest)} />
          <StatTile label="Graded" value={`${stats.graded} / ${stats.students}`} note="students with a score" />
        </div>
        <Distribution distribution={stats.distribution} rows={rows} />
      </section>

      <section>
        <div className="section-head">
          <h2>Grades</h2>
          <AddStudent students={notEnrolled} onAdd={enroll} />
        </div>
        <p className="muted small">
          Type a score from 0 to 100 and press Save. Leave a box empty if there's no score yet: the average only counts graded work.
        </p>
        {rows.length === 0 ? (
          <p className="muted">No students in this course yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="grades">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  {course.assessments.map((a) => (
                    <th scope="col" key={a.id} className="num">{a.name}<div className="muted small">{a.weight}%</div></th>
                  ))}
                  <th scope="col" className="num">Average</th>
                  <th scope="col">Letter</th>
                  <th scope="col" className="num">Graded</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <GradeRow key={r.studentId} course={course} row={r} onSaved={grades.reload} onRemove={() => remove(r)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function BackLink() {
  return <Link to="/" className="back">← All courses</Link>;
}

const letterFor = (avg) => (avg >= 90 ? 'A' : avg >= 80 ? 'B' : avg >= 70 ? 'C' : avg >= 60 ? 'D' : 'F');

// One student's row. Scores are edited locally and sent with PUT when Save is pressed.
function GradeRow({ course, row, onSaved, onRemove }) {
  const toInputs = (scores) => Object.fromEntries(course.assessments.map((a) => [a.id, scores[a.id] ?? '']));
  const [inputs, setInputs] = useState(() => toInputs(row.scores));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // When the table reloads with new data, show it
  useEffect(() => setInputs(toInputs(row.scores)), [row]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = course.assessments.some((a) => String(inputs[a.id]) !== String(row.scores[a.id] ?? ''));

  async function save() {
    setBusy(true);
    setError(null);
    const scores = Object.fromEntries(course.assessments.map((a) => [a.id, inputs[a.id] === '' ? null : Number(inputs[a.id])]));
    try {
      await api('PUT', `/api/courses/${course.code}/grades/${row.studentId}`, { scores });
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <tr className={dirty ? 'dirty' : undefined}>
        <th scope="row">
          <Link to={`/students/${row.studentId}`}>{row.name}</Link>
          <div className="muted small">{row.studentId}</div>
        </th>
        {course.assessments.map((a) => (
          <td key={a.id} className="num">
            <input
              className="score"
              type="number" min="0" max="100" step="any"
              aria-label={`${row.name}, ${a.name}`}
              value={inputs[a.id]}
              onChange={(e) => setInputs((v) => ({ ...v, [a.id]: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && dirty && save()}
            />
          </td>
        ))}
        <td className="num strong">{fmt(row.average)}</td>
        <td><Letter letter={row.letter} /></td>
        <td className="num muted">{row.gradedWeight}%</td>
        <td className="row-actions">
          {dirty && <button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}
          <button className="icon-button" aria-label={`Remove ${row.name} from ${course.code}`} onClick={onRemove}>✕</button>
        </td>
      </tr>
      {error && (
        <tr>
          <td colSpan={course.assessments.length + 5}><Errors error={error} /></td>
        </tr>
      )}
    </>
  );
}

function AddStudent({ students, onAdd }) {
  const [choice, setChoice] = useState('');
  if (students.length === 0) return null;
  return (
    <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (choice) { onAdd(choice); setChoice(''); } }}>
      <select aria-label="Student to add" value={choice} onChange={(e) => setChoice(e.target.value)}>
        <option value="">Add a student…</option>
        {students.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.id})</option>)}
      </select>
      <button type="submit" disabled={!choice}>Add</button>
    </form>
  );
}

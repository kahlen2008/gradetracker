// One course: class statistics, the grade table (scores can be edited in place),
// adding/removing students, and editing or deleting the course
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Avatar, CourseForm, Distribution, Errors, Icon, Letter, Loading, Meter, StatTile, WeightBar, colorOf, fmt, gradeClass, letterFor } from '../components.jsx';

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
      <header className="hero">
        <div className="hero-text">
          <div className="hero-tags">
            <span className="code-chip">{course.code}</span>
            <span className="pill">{course.credits} credit{course.credits === 1 ? '' : 's'}</span>
            <span className="pill">{rows.length} student{rows.length === 1 ? '' : 's'}</span>
          </div>
          <h1 className="hero-title">{course.name}</h1>
          <div className="head-weights"><WeightBar assessments={course.assessments} /></div>
        </div>
        {!editing && (
          <div className="actions">
            <button className="secondary" onClick={() => setEditing(true)}><Icon name="edit" /> Edit course</button>
            <button className="danger" onClick={deleteCourse}><Icon name="trash" /> Delete</button>
          </div>
        )}
      </header>

      {editing && <CourseForm initial={course} submitLabel="Save changes" onSubmit={saveCourse} onCancel={() => setEditing(false)} />}
      <Errors error={error} />

      <section className="stats">
        <div className="tiles">
          <StatTile hero tone={gradeClass(stats.average === null ? null : letterFor(stats.average))} icon="chart" label="Class average"
            value={<>{fmt(stats.average)} {stats.average !== null && <Letter letter={letterFor(stats.average)} />}</>}
            note={stats.average === null ? 'nothing graded yet' : `across ${stats.graded} student${stats.graded === 1 ? '' : 's'}`} />
          <StatTile tone="emerald" icon="trophy" label="Highest" value={fmt(stats.highest)} />
          <StatTile tone="rose" icon="down" label="Lowest" value={fmt(stats.lowest)} />
          <StatTile tone="purple" icon="users" label="Graded" value={`${stats.graded} / ${stats.students}`} note="students with a score" />
        </div>
        <Distribution distribution={stats.distribution} rows={rows} />
      </section>

      <section>
        <div className="section-head">
          <h2>Grades</h2>
          <AddStudent students={notEnrolled} onAdd={enroll} />
        </div>
        <p className="hint">
          Type a score from 0 to 100 and press Save. Leave a box empty if there's no score yet: the average only counts graded work.
        </p>
        {rows.length === 0 ? (
          <div className="empty"><Icon name="users" size={28} /><p>No students in this course yet. Add one with the menu above.</p></div>
        ) : (
          <div className="table-wrap">
            <table className="grades">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  {course.assessments.map((a, i) => (
                    <th scope="col" key={a.id} className="num">
                      <span className="th-assessment"><span className="swatch" style={{ background: colorOf(i) }} aria-hidden="true" />{a.name}</span>
                      <div className="muted small">{a.weight}%</div>
                    </th>
                  ))}
                  <th scope="col" className="num">Average</th>
                  <th scope="col">Letter</th>
                  <th scope="col">Graded</th>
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
  return <Link to="/" className="back"><Icon name="back" /> All courses</Link>;
}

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
      <tr className={`${gradeClass(row.letter)}${dirty ? ' dirty' : ''}`}>
        <th scope="row">
          <div className="person">
            <Avatar name={row.name} />
            <div>
              <Link to={`/students/${row.studentId}`}>{row.name}</Link>
              <div className="muted small">{row.studentId}</div>
            </div>
          </div>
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
        <td className="graded-cell"><Meter value={row.gradedWeight} /><span className="muted small">{row.gradedWeight}%</span></td>
        <td className="row-actions">
          {dirty && <button className="small" onClick={save} disabled={busy}><Icon name="check" /> {busy ? 'Saving…' : 'Save'}</button>}
          <button className="icon-button" aria-label={`Remove ${row.name} from ${course.code}`} onClick={onRemove}><Icon name="trash" /></button>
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
      <button type="submit" disabled={!choice}><Icon name="plus" /> Add</button>
    </form>
  );
}

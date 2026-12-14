// One student's report card: every course, and an overall average weighted by credits
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Avatar, Errors, Icon, Letter, Loading, Meter, StatTile, fmt, gradeClass } from '../components.jsx';

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const card = useLoad(() => api('GET', `/api/students/${id}/grades`), [id]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(null);

  if (card.loading && !card.data) return <Loading what="Loading the report card" />;
  if (card.error) return <><BackLink /><Errors error={card.error} /></>;

  const { student, courses, overall } = card.data;

  async function remove() {
    if (!window.confirm(`Delete ${student.name} and all of their grades?`)) return;
    try {
      await api('DELETE', `/api/students/${student.id}`);
      navigate('/students');
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <BackLink />
      <header className="hero">
        <div className="person person-lg">
          <Avatar name={student.name} size="lg" />
          <div className="hero-text">
            <div className="hero-tags">
              <span className="pill pill-purple">Report card</span>
              <span className="code-chip">{student.id}</span>
            </div>
            <h1 className="hero-title">{student.name}</h1>
            <p className="hero-desc">{student.email || 'No email'}</p>
          </div>
        </div>
        {!editing && (
          <div className="actions">
            <button className="secondary" onClick={() => setEditing(true)}><Icon name="edit" /> Edit</button>
            <button className="danger" onClick={remove}><Icon name="trash" /> Delete</button>
          </div>
        )}
      </header>

      {editing && <EditStudent student={student} onDone={() => { setEditing(false); card.reload(); }} onCancel={() => setEditing(false)} />}
      <Errors error={error} />

      <div className="tiles">
        <StatTile hero tone={gradeClass(overall.letter)} icon="chart" label="Overall average" value={<>{fmt(overall.average)} {overall.letter && <Letter letter={overall.letter} />}</>} note={overall.letter ? 'weighted by credits' : 'nothing graded yet'} />
        <StatTile tone="blue" icon="book" label="Courses" value={courses.length} />
        <StatTile tone="purple" icon="layers" label="Credits counted" value={overall.credits} note="courses with a score" />
      </div>

      <h2>Report card</h2>
      {courses.length === 0 ? (
        <div className="empty"><Icon name="book" size={28} /><p>Not in any course yet. Add them from a course page.</p></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Course</th>
                <th scope="col" className="num">Credits</th>
                <th scope="col">Scores</th>
                <th scope="col" className="num">Average</th>
                <th scope="col">Letter</th>
                <th scope="col">Graded</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.code} className={gradeClass(c.letter)}>
                  <th scope="row">
                    <Link to={`/courses/${c.code}`} className="code-chip">{c.code}</Link>
                    <div className="small course-row-name">{c.name}</div>
                  </th>
                  <td className="num">{c.credits}</td>
                  <td className="small">
                    {c.assessments.map((a) => (
                      <span key={a.id} className="chip">{a.name} <strong>{c.scores[a.id] ?? '–'}</strong></span>
                    ))}
                  </td>
                  <td className="num strong">{fmt(c.average)}</td>
                  <td><Letter letter={c.letter} /></td>
                  <td className="graded-cell"><Meter value={c.gradedWeight} /><span className="muted small">{c.gradedWeight}%</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">
        The overall average weights each course by its credits and leaves out courses with nothing graded yet.
      </p>
    </>
  );
}

function BackLink() {
  return <Link to="/students" className="back"><Icon name="back" /> All students</Link>;
}

function EditStudent({ student, onDone, onCancel }) {
  const [name, setName] = useState(student.name);
  const [email, setEmail] = useState(student.email);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('PATCH', `/api/students/${student.id}`, { name, email: email.trim() });
      onDone();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2 className="form-title">Edit student</h2>
      <div className="form-row">
        <label className="grow">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </label>
        <label className="grow">
          Email <span className="muted small">(empty to remove)</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} />
        </label>
      </div>
      <Errors error={error} />
      <div className="form-row">
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

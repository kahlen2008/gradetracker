// All students: search, add, open one
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Avatar, Errors, Icon, Loading } from '../components.jsx';

export default function Students() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const { data: students, error, loading } = useLoad(
    () => api('GET', `/api/students${query ? `?search=${encodeURIComponent(query)}` : ''}`),
    [query],
  );
  const [adding, setAdding] = useState(false);

  // Wait until typing pauses before asking the server (GET /api/students?search=)
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <>
      <header className="hero">
        <div className="hero-text">
          <span className="pill pill-purple">People</span>
          <h1 className="hero-title">Students</h1>
          <p className="hero-desc">Everyone in the tracker. Open a student to see their report card across all of their courses.</p>
        </div>
        {!adding && <button className="btn-glow" onClick={() => setAdding(true)}><Icon name="plus" /> Add student</button>}
      </header>

      {adding && <StudentForm onCancel={() => setAdding(false)} />}

      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search by name, id or email"
            aria-label="Search students"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {students && <span className="count-chip">{students.length} student{students.length === 1 ? '' : 's'}</span>}
      </div>

      {loading && !students && <Loading what="Loading students" />}
      <Errors error={error} />
      {students && students.length === 0 && <p className="muted">{query ? `No students match "${query}".` : 'No students yet.'}</p>}

      {students && students.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Email</th>
                <th scope="col" className="num">Courses</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <th scope="row">
                    <div className="person">
                      <Avatar name={s.name} />
                      <div>
                        <Link to={`/students/${s.id}`}>{s.name}</Link>
                        <div className="muted small">{s.id}</div>
                      </div>
                    </div>
                  </th>
                  <td className="muted">{s.email || '–'}</td>
                  <td className="num"><span className="count-chip">{s.courses}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function StudentForm({ onCancel }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const student = await api('POST', '/api/students', { name, ...(email.trim() ? { email } : {}) });
      navigate(`/students/${student.id}`);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2 className="form-title">New student</h2>
      <div className="form-row">
        <label className="grow">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Ivy Chen" />
        </label>
        <label className="grow">
          Email <span className="muted small">(optional)</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} placeholder="ivy.chen@example.com" />
        </label>
      </div>
      <Errors error={error} />
      <div className="form-row">
        <button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add student'}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

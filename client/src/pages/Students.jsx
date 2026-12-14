// All students: search, add, open one
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Errors, Loading } from '../components.jsx';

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
      <div className="page-head">
        <div>
          <h1>Students</h1>
          <p className="muted">Open a student to see their report card.</p>
        </div>
        {!adding && <button onClick={() => setAdding(true)}>+ Add student</button>}
      </div>

      {adding && <StudentForm onCancel={() => setAdding(false)} />}

      <input
        className="search"
        type="search"
        placeholder="Search by name, id or email"
        aria-label="Search students"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {loading && !students && <Loading what="Loading students" />}
      <Errors error={error} />
      {students && students.length === 0 && <p className="muted">{query ? `No students match "${query}".` : 'No students yet.'}</p>}

      {students && students.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col" className="num">Courses</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="muted">{s.id}</td>
                  <th scope="row"><Link to={`/students/${s.id}`}>{s.name}</Link></th>
                  <td className="muted">{s.email || '–'}</td>
                  <td className="num">{s.courses}</td>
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

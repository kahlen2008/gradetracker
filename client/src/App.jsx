// Layout and pages. HashRouter keeps the page in the part after #, so GitHub Pages
// (which only serves files) never sees /courses/CS305 and can't answer 404.
import { useState } from 'react';
import { HashRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, API_URL } from './api.js';
import { Icon, ServerStatus } from './components.jsx';
import Courses from './pages/Courses.jsx';
import CourseDetail from './pages/CourseDetail.jsx';
import Students from './pages/Students.jsx';
import StudentDetail from './pages/StudentDetail.jsx';

export default function App() {
  return (
    <HashRouter>
      <Layout />
    </HashRouter>
  );
}

function Layout() {
  const location = useLocation();
  // Changing this remounts the page, which reloads its data (used after "Reset demo data")
  const [resets, setResets] = useState(0);

  return (
    <>
      <header className="site-header">
        <div className="wrap header-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">A</span>
            <span className="brand-name">GradeTracker</span>
          </NavLink>
          <nav aria-label="Main">
            <NavLink to="/" end className={() => (location.pathname === '/' || location.pathname.startsWith('/courses') ? 'active' : undefined)}><Icon name="book" /> Courses</NavLink>
            <NavLink to="/students"><Icon name="users" /> Students</NavLink>
          </nav>
        </div>
      </header>

      <main className="wrap" key={resets}>
        <ServerStatus />
        <Routes>
          <Route path="/" element={<Courses />} />
          <Route path="/courses/:code" element={<CourseDetail />} />
          <Route path="/students" element={<Students />} />
          <Route path="/students/:id" element={<StudentDetail />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>

      <Footer onReset={() => setResets((n) => n + 1)} />
    </>
  );
}

function Footer({ onReset }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function reset() {
    if (!window.confirm('Put the sample data back? Every change anyone made to this demo is undone.')) return;
    setBusy(true);
    try {
      await api('POST', '/api/reset');
      navigate('/');
      onReset();
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <span className="muted small">
          React + Vite on GitHub Pages · Express API on Render · Neon Postgres ·{' '}
          <a href={`${API_URL}/api/health`} target="_blank" rel="noreferrer">API health</a> ·{' '}
          <a href="https://github.com/kahlen2008/gradetracker" target="_blank" rel="noreferrer">Source</a>
        </span>
        <button className="secondary small" onClick={reset} disabled={busy}><Icon name="refresh" size={14} /> {busy ? 'Resetting…' : 'Reset demo data'}</button>
      </div>
    </footer>
  );
}

// Home page: all courses as cards, and a form to add one
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { CourseForm, Errors, Loading } from '../components.jsx';

export default function Courses() {
  const { data: courses, error, loading } = useLoad(() => api('GET', '/api/courses'), []);
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();

  async function create(body) {
    const course = await api('POST', '/api/courses', body);
    navigate(`/courses/${course.code}`);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Courses</h1>
          <p className="muted">Each course has weighted assessments that add up to 100%.</p>
        </div>
        {!adding && <button onClick={() => setAdding(true)}>+ Add course</button>}
      </div>

      {adding && <CourseForm submitLabel="Add course" onSubmit={create} onCancel={() => setAdding(false)} />}

      {loading && <Loading what="Loading courses" />}
      <Errors error={error} />
      {courses && courses.length === 0 && <p className="muted">No courses yet. Add one to get started.</p>}

      <div className="cards">
        {courses?.map((c) => (
          <Link key={c.code} to={`/courses/${c.code}`} className="card course-card">
            <div className="course-code">{c.code}</div>
            <div className="course-name">{c.name}</div>
            <div className="muted small">
              {c.credits} credit{c.credits === 1 ? '' : 's'} · {c.students} student{c.students === 1 ? '' : 's'}
            </div>
            <ul className="weights">
              {c.assessments.map((a) => (
                <li key={a.id}><span>{a.name}</span><span>{a.weight}%</span></li>
              ))}
            </ul>
          </Link>
        ))}
      </div>
    </>
  );
}

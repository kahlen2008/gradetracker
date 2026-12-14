// Home page: a summary, all courses as cards (with each class average), and a form to add one
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { CourseForm, Errors, Icon, Letter, Loading, StatTile, WeightBar, fmt, gradeClass, letterFor } from '../components.jsx';

// The course list, plus each course's class stats and the number of students
async function loadHome() {
  const [courses, students] = await Promise.all([api('GET', '/api/courses'), api('GET', '/api/students')]);
  const stats = await Promise.all(courses.map((c) => api('GET', `/api/courses/${c.code}/stats`)));
  return { courses: courses.map((c, i) => ({ ...c, stats: stats[i] })), studentCount: students.length };
}

export default function Courses() {
  const { data, error, loading } = useLoad(loadHome, []);
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();

  async function create(body) {
    const course = await api('POST', '/api/courses', body);
    navigate(`/courses/${course.code}`);
  }

  const courses = data?.courses;
  const enrollments = courses?.reduce((sum, c) => sum + c.students, 0) ?? 0;
  const graded = courses?.reduce((sum, c) => sum + c.stats.graded, 0) ?? 0;

  return (
    <>
      <header className="hero">
        <div className="hero-text">
          <span className="pill pill-blue">Dashboard</span>
          <h1 className="hero-title">Courses</h1>
          <p className="hero-desc">Every course has weighted assessments that add up to 100%. Open a course to enter scores, and averages, letter grades and class stats update straight away.</p>
        </div>
        {!adding && <button className="btn-glow" onClick={() => setAdding(true)}><Icon name="plus" /> Add course</button>}
      </header>

      {data && (
        <div className="tiles summary">
          <StatTile tone="blue" icon="book" label="Courses" value={courses.length} />
          <StatTile tone="purple" icon="users" label="Students" value={data.studentCount} />
          <StatTile tone="emerald" icon="layers" label="Enrollments" value={enrollments} note={`${graded} with at least one score`} />
        </div>
      )}

      {adding && <CourseForm submitLabel="Add course" onSubmit={create} onCancel={() => setAdding(false)} />}

      {loading && !data && <Loading what="Loading courses" />}
      <Errors error={error} />
      {courses && courses.length === 0 && (
        <div className="empty">
          <Icon name="book" size={28} />
          <p>No courses yet. Add one to get started.</p>
        </div>
      )}

      <div className="cards">
        {courses?.map((c) => {
          const letter = c.stats.average === null ? null : letterFor(c.stats.average);
          return (
            <Link key={c.code} to={`/courses/${c.code}`} className={`course-card ${gradeClass(letter)}`}>
              <div className="course-card-top">
                <span className="code-chip">{c.code}</span>
                <span className="credits">{c.credits} credit{c.credits === 1 ? '' : 's'}</span>
              </div>
              <h2 className="course-name">{c.name}</h2>
              <div className="course-card-stats">
                <Letter letter={letter} size="lg" />
                <div>
                  <div className="mini-label">Class average</div>
                  <div className="mini-value">{fmt(c.stats.average)}</div>
                </div>
                <div className="course-card-count">
                  <div className="mini-label">Students</div>
                  <div className="mini-value">{c.students}</div>
                </div>
              </div>
              <WeightBar assessments={c.assessments} />
              <span className="card-open">Open course <Icon name="arrow" size={14} /></span>
            </Link>
          );
        })}
      </div>
    </>
  );
}

// Small pieces used by several pages
import { useEffect, useState } from 'react';
import { api, API_URL } from './api.js';

const LETTERS = ['A', 'B', 'C', 'D', 'F'];

// Checks /api/health when the app opens. The free Render server sleeps when idle,
// so if it hasn't answered after 4 seconds, explain the wait instead of looking broken.
export function ServerStatus() {
  const [status, setStatus] = useState('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let done = false;
    setStatus('checking');
    const slow = setTimeout(() => !done && setStatus('waking'), 4000);
    api('GET', '/api/health')
      .then(() => setStatus('ok'))
      .catch(() => setStatus('down'))
      .finally(() => { done = true; clearTimeout(slow); });
    return () => { done = true; clearTimeout(slow); };
  }, [attempt]);

  if (status === 'waking') {
    return (
      <div className="banner" role="status">
        <span className="spinner" aria-hidden="true" /> <span>The server is waking up. It sleeps when nobody has used it for a while, so the
        first load can take up to a minute.</span>
      </div>
    );
  }
  if (status === 'down') {
    return (
      <div className="banner banner-error" role="alert">
        Can't reach the server at <code>{API_URL}</code>.{' '}
        <button className="link-button" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
      </div>
    );
  }
  return null;
}

export function Loading({ what = 'Loading' }) {
  return <p className="muted"><span className="spinner" aria-hidden="true" /> {what}…</p>;
}

// Shows an ApiError: one line, or a list when validation found several problems
export function Errors({ error }) {
  if (!error) return null;
  const messages = error.messages || [error.message];
  return (
    <div className="errors" role="alert">
      {messages.length === 1 ? messages[0] : <ul>{messages.map((m) => <li key={m}>{m}</li>)}</ul>}
    </div>
  );
}

// Letter grade badge. Each letter has its own color (A emerald, B sky, C amber,
// D orange, F rose, same as my week 14_2 grade calculator); the letter itself is
// always printed, so the color is never the only cue.
export function Letter({ letter, size }) {
  if (!letter) return <span className="muted">–</span>;
  return <span className={`letter g${letter}${size ? ` letter-${size}` : ''}`}>{letter}</span>;
}

// The class name that sets --g (the letter's color) for a card or row
export const gradeClass = (letter) => (letter ? `g${letter}` : 'gNone');

// Same scale as the server (grading.js): A 90+, B 80+, C 70+, D 60+, F below 60
export const letterFor = (avg) => (avg >= 90 ? 'A' : avg >= 80 ? 'B' : avg >= 70 ? 'C' : avg >= 60 ? 'D' : 'F');

export const fmt = (n) => (n === null || n === undefined ? '–' : n.toFixed(1));

// Simple line icons (24×24, drawn with the text color)
const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  trash: <><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" /><path d="M4 19.5V21h16" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>,
  chart: <path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />,
  check: <path d="m5 12 5 5 9-11" />,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0Z" /><path d="M8 6H4v1a4 4 0 0 0 4 4m8-5h4v1a4 4 0 0 1-4 4M12 13v4m-4 3h8" /></>,
  down: <path d="M12 4v16m-6-6 6 6 6-6" />,
  layers: <><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 13 9 5 9-5" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" /></>,
};

export function Icon({ name, size = 16 }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

// Initials in a circle, so a list of students is easier to scan
export function Avatar({ name, size = 'md' }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return <span className={`avatar avatar-${size}`} aria-hidden="true">{initials}</span>;
}

// How much of a course is graded, as a thin bar (one color on a lighter track)
export function Meter({ value, label }) {
  return (
    <span className="meter" role="img" aria-label={label || `${value}% graded`}>
      <span className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </span>
  );
}

// A course's assessment weights as one thin bar split into parts, with the names
// and weights listed under it (the list is the legend, so color is never the only cue).
// Colors go to assessments in a fixed order; past 7 they fold into a neutral gray.
export const colorOf = (i) => (i < 7 ? `var(--series-${i + 1})` : 'var(--series-other)');

export function WeightBar({ assessments }) {
  const label = assessments.map((a) => `${a.name} ${a.weight}%`).join(', ');
  return (
    <div className="weightbar">
      <div className="weightbar-track" role="img" aria-label={`Weights: ${label}`}>
        {assessments.map((a, i) => (
          <span key={a.id} className="weightbar-part" title={`${a.name}: ${a.weight}%`}
            style={{ flexGrow: a.weight, background: colorOf(i) }} />
        ))}
      </div>
      <ul className="weightbar-legend">
        {assessments.map((a, i) => (
          <li key={a.id}>
            <span className="swatch" style={{ background: colorOf(i) }} aria-hidden="true" />
            <span className="weightbar-name">{a.name}</span>
            <span className="weightbar-value">{a.weight}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// tone: blue, purple, emerald, amber, rose, or a grade class like "gA"
export function StatTile({ label, value, note, icon, hero, tone = 'blue' }) {
  return (
    <div className={`tile tone-${tone}${hero ? ' tile-hero' : ''}`}>
      <div className="tile-label">{icon && <span className="tile-icon"><Icon name={icon} size={15} /></span>}{label}</div>
      <div className="tile-value">{value}</div>
      {note && <div className="tile-note">{note}</div>}
    </div>
  );
}

// Letter grade distribution: one bar per letter, height = number of students.
// Hover or focus a bar to see who is in it.
export function Distribution({ distribution, rows }) {
  const max = Math.max(1, ...LETTERS.map((l) => distribution[l]));
  const total = LETTERS.reduce((sum, l) => sum + distribution[l], 0);
  return (
    <figure className="dist">
      <figcaption>Letter grades <span className="muted">(students with at least one score)</span></figcaption>
      <div className="dist-plot">
        {LETTERS.map((l) => {
          const n = distribution[l];
          const names = rows.filter((r) => r.letter === l).map((r) => r.name);
          const pct = total ? Math.round((n / total) * 100) : 0;
          return (
            <div className={`dist-col g${l}`} key={l} tabIndex={0} aria-label={`${l}: ${n} student${n === 1 ? '' : 's'}`}>
              <div className="dist-count">{n}</div>
              <div className="dist-track">
                <div className="dist-bar" style={{ height: `${(n / max) * 100}%` }} />
              </div>
              <div className="dist-letter">{l}</div>
              <div className="tooltip" role="tooltip">
                <strong>{l}: {n} student{n === 1 ? '' : 's'}</strong> ({pct}%)
                {names.length > 0 && <div className="tooltip-names">{names.join(', ')}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

// Add or edit a course. Weights must add up to 100; the total is shown as you type.
// When editing, existing assessments keep their id, so their scores are kept.
export function CourseForm({ initial, onSubmit, onCancel, submitLabel }) {
  const editing = Boolean(initial);
  const [code, setCode] = useState(initial?.code || '');
  const [name, setName] = useState(initial?.name || '');
  const [credits, setCredits] = useState(String(initial?.credits ?? 3));
  const [items, setItems] = useState(
    (initial?.assessments || [
      { name: 'Homework', weight: 30 },
      { name: 'Midterm', weight: 30 },
      { name: 'Final', weight: 40 },
    ]).map((a, i) => ({ key: i, id: a.id, name: a.name, weight: String(a.weight) })),
  );
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const total = items.reduce((sum, a) => sum + (Number(a.weight) || 0), 0);
  const update = (key, field, value) => setItems((list) => list.map((a) => (a.key === key ? { ...a, [field]: value } : a)));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      name,
      credits: Number(credits),
      assessments: items.map((a) => ({ ...(a.id ? { id: a.id } : {}), name: a.name, weight: Number(a.weight) })),
    };
    if (!editing) body.code = code;
    try {
      await onSubmit(body);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2 className="form-title">{editing ? `Edit ${initial.code}` : 'New course'}</h2>
      <div className="form-row">
        <label>
          Code
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS410" disabled={editing} required maxLength={7} />
        </label>
        <label className="grow">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Cloud Computing" required maxLength={80} />
        </label>
        <label>
          Credits
          <input type="number" min="1" max="6" step="1" value={credits} onChange={(e) => setCredits(e.target.value)} required />
        </label>
      </div>

      <fieldset>
        <legend>Assessments</legend>
        {items.map((a, i) => (
          <div className="form-row assessment" key={a.key}>
            <span className="swatch swatch-lg" style={{ background: colorOf(i) }} aria-hidden="true" />
            <input aria-label="Assessment name" value={a.name} onChange={(e) => update(a.key, 'name', e.target.value)} placeholder="Name" required maxLength={40} />
            <input aria-label="Weight (%)" type="number" min="0" max="100" step="any" value={a.weight} onChange={(e) => update(a.key, 'weight', e.target.value)} required />
            <span className="muted">%</span>
            <button type="button" className="icon-button" aria-label={`Remove ${a.name || 'assessment'}`} disabled={items.length === 1}
              onClick={() => setItems((list) => list.filter((x) => x.key !== a.key))}><Icon name="trash" /></button>
          </div>
        ))}
        <div className="form-row">
          <button type="button" className="secondary" disabled={items.length >= 10}
            onClick={() => setItems((list) => [...list, { key: Date.now(), name: '', weight: '' }])}><Icon name="plus" /> Add assessment</button>
          <span className={Math.abs(total - 100) < 0.001 ? 'total ok' : 'total off'}>
            Total: {Math.round(total * 100) / 100}% {Math.abs(total - 100) < 0.001 ? '✓' : '(must be 100)'}
          </span>
        </div>
        {editing && <p className="muted small">Removing an assessment deletes everyone's scores for it.</p>}
      </fieldset>

      <Errors error={error} />
      <div className="form-row">
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

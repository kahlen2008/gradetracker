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
        <span className="spinner" aria-hidden="true" /> The server is waking up. It sleeps when nobody has used it for a while, so the
        first load can take up to a minute.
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

export function Letter({ letter }) {
  if (!letter) return <span className="muted">–</span>;
  return <span className="letter">{letter}</span>;
}

export const fmt = (n) => (n === null || n === undefined ? '–' : n.toFixed(1));

export function StatTile({ label, value, note }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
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
            <div className="dist-col" key={l} tabIndex={0} aria-label={`${l}: ${n} student${n === 1 ? '' : 's'}`}>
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
        {items.map((a) => (
          <div className="form-row assessment" key={a.key}>
            <input aria-label="Assessment name" value={a.name} onChange={(e) => update(a.key, 'name', e.target.value)} placeholder="Name" required maxLength={40} />
            <input aria-label="Weight (%)" type="number" min="0" max="100" step="any" value={a.weight} onChange={(e) => update(a.key, 'weight', e.target.value)} required />
            <span className="muted">%</span>
            <button type="button" className="icon-button" aria-label={`Remove ${a.name || 'assessment'}`} disabled={items.length === 1}
              onClick={() => setItems((list) => list.filter((x) => x.key !== a.key))}>✕</button>
          </div>
        ))}
        <div className="form-row">
          <button type="button" className="secondary" disabled={items.length >= 10}
            onClick={() => setItems((list) => [...list, { key: Date.now(), name: '', weight: '' }])}>+ Add assessment</button>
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

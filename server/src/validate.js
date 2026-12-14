// Input checks for students, courses and scores. Each function takes a request body and
// returns { errors, value }: a list of problems (empty = valid) and the cleaned-up
// fields to store. partial = true for PATCH, where only the fields that were sent
// are checked.

const LIMITS = { name: 80, email: 120, assessmentName: 40, assessments: 10 };
const DEFAULT_ASSESSMENTS = [
  { name: 'Homework', weight: 30 },
  { name: 'Midterm', weight: 30 },
  { name: 'Final', weight: 40 },
];

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (body, key) => body[key] !== undefined;

// "Final Exam" -> "final-exam", used as the assessment id when none is given
const slug = (text) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';

function cleanText(errors, body, key, { required, max, label = key }) {
  if (!has(body, key)) {
    if (required) errors.push(`${label} is required`);
    return undefined;
  }
  if (typeof body[key] !== 'string' || body[key].trim() === '') {
    errors.push(`${label} must be a non-empty string`);
    return undefined;
  }
  const text = body[key].trim();
  if (text.length > max) errors.push(`${label} can be at most ${max} characters`);
  return text;
}

function student(body, partial = false) {
  const errors = [];
  const value = {};
  if (!isObject(body)) return { errors: ['the body must be a JSON object'], value };

  const name = cleanText(errors, body, 'name', { required: !partial, max: LIMITS.name });
  if (name !== undefined) value.name = name;

  // email is optional; send "" or null to remove it
  if (has(body, 'email')) {
    if (body.email === null || body.email === '') value.email = '';
    else {
      const email = cleanText(errors, body, 'email', { required: false, max: LIMITS.email });
      if (email !== undefined) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email must look like name@example.com');
        else value.email = email.toLowerCase();
      }
    }
  }
  if (has(body, 'id')) errors.push('id is set by the server and cannot be sent');

  if (partial && errors.length === 0 && Object.keys(value).length === 0) {
    errors.push('send at least one of: name, email');
  }
  return { errors, value };
}

function assessments(list, errors) {
  if (!Array.isArray(list) || list.length === 0) {
    errors.push('assessments must be a non-empty array');
    return undefined;
  }
  if (list.length > LIMITS.assessments) {
    errors.push(`a course can have at most ${LIMITS.assessments} assessments`);
    return undefined;
  }
  const out = [];
  list.forEach((a, i) => {
    const label = `assessments[${i}]`;
    if (!isObject(a)) return errors.push(`${label} must be an object with name and weight`);
    const name = cleanText(errors, a, 'name', { required: true, max: LIMITS.assessmentName, label: `${label}.name` });
    if (typeof a.weight !== 'number' || !Number.isFinite(a.weight) || a.weight <= 0 || a.weight > 100) {
      errors.push(`${label}.weight must be a number above 0 and at most 100`);
    }
    let id;
    if (has(a, 'id')) {
      if (typeof a.id !== 'string' || !/^[a-z0-9-]{1,30}$/.test(a.id)) errors.push(`${label}.id must be lowercase letters, digits or dashes`);
      else id = a.id;
    } else if (name) id = slug(name);
    out.push({ id, name, weight: a.weight });
  });
  if (errors.length) return undefined;

  const ids = out.map((a) => a.id);
  if (new Set(ids).size !== ids.length) errors.push('assessment names (or ids) must be different from each other');
  const total = out.reduce((sum, a) => sum + a.weight, 0);
  if (Math.abs(total - 100) > 0.001) errors.push(`assessment weights must add up to 100 (they add up to ${Math.round(total * 100) / 100})`);
  return out;
}

function course(body, partial = false) {
  const errors = [];
  const value = {};
  if (!isObject(body)) return { errors: ['the body must be a JSON object'], value };

  if (partial) {
    if (has(body, 'code')) errors.push('code cannot be changed; create a new course instead');
  } else if (typeof body.code !== 'string' || !/^[A-Za-z]{2,4}\d{3}$/.test(body.code.trim())) {
    errors.push('code is required and must look like CS305 (2-4 letters + 3 digits)');
  } else {
    value.code = body.code.trim().toUpperCase();
  }

  const name = cleanText(errors, body, 'name', { required: !partial, max: LIMITS.name });
  if (name !== undefined) value.name = name;

  if (!partial || has(body, 'credits')) {
    if (!Number.isInteger(body.credits) || body.credits < 1 || body.credits > 6) {
      errors.push(`credits ${partial ? 'must' : 'is required and must'} be a whole number from 1 to 6`);
    } else value.credits = body.credits;
  }

  if (has(body, 'assessments')) {
    const list = assessments(body.assessments, errors);
    if (list) value.assessments = list;
  } else if (!partial) {
    value.assessments = DEFAULT_ASSESSMENTS.map((a) => ({ id: slug(a.name), ...a }));
  }

  if (partial && errors.length === 0 && Object.keys(value).length === 0) {
    errors.push('send at least one of: name, credits, assessments');
  }
  return { errors, value };
}

// Scores for one student in one course: { scores: { hw: 95, midterm: 88 } }.
// Keys must be the course's assessment ids; a score is a number from 0 to 100,
// or null to remove it. The result replaces all of the student's scores (PUT).
function scores(body, assessmentList) {
  const errors = [];
  const value = {};
  if (!isObject(body) || !isObject(body.scores)) {
    return { errors: ['send { "scores": { "<assessment id>": <0-100> } }'], value };
  }
  const ids = new Set(assessmentList.map((a) => a.id));
  for (const [id, score] of Object.entries(body.scores)) {
    if (!ids.has(id)) {
      errors.push(`${id} is not an assessment in this course (use: ${[...ids].join(', ')})`);
    } else if (score === null) {
      continue; // null = no score yet
    } else if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) {
      errors.push(`${id} must be a number from 0 to 100 (or null for no score)`);
    } else {
      value[id] = Math.round(score * 100) / 100;
    }
  }
  return { errors, value };
}

module.exports = { student, course, scores, DEFAULT_ASSESSMENTS, LIMITS };

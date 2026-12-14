// Unit tests for the grade calculations. Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { weightedAverage, letterGrade, studentResult, classStats, overallAverage } = require('../src/grading');

const ASSESSMENTS = [
  { id: 'hw', name: 'Homework', weight: 30 },
  { id: 'mid', name: 'Midterm', weight: 30 },
  { id: 'final', name: 'Final', weight: 40 },
];

test('weighted average with every assessment graded', () => {
  // 90*0.3 + 80*0.3 + 70*0.4 = 27 + 24 + 28 = 79
  assert.deepEqual(weightedAverage(ASSESSMENTS, { hw: 90, mid: 80, final: 70 }), { average: 79, gradedWeight: 100 });
});

test('only graded assessments count', () => {
  // (90*30 + 80*30) / 60 = 85
  assert.deepEqual(weightedAverage(ASSESSMENTS, { hw: 90, mid: 80 }), { average: 85, gradedWeight: 60 });
});

test('nothing graded gives a null average', () => {
  assert.deepEqual(weightedAverage(ASSESSMENTS, {}), { average: null, gradedWeight: 0 });
  assert.deepEqual(weightedAverage(ASSESSMENTS), { average: null, gradedWeight: 0 });
});

test('scores for unknown assessments are ignored', () => {
  assert.deepEqual(weightedAverage(ASSESSMENTS, { hw: 100, quiz: 0 }), { average: 100, gradedWeight: 30 });
});

test('a score of 0 counts as graded', () => {
  assert.deepEqual(weightedAverage(ASSESSMENTS, { hw: 0, mid: 100 }), { average: 50, gradedWeight: 60 });
});

test('average is rounded to one decimal', () => {
  // (91*30 + 88*30 + 77*40) / 100 = 84.5
  assert.equal(weightedAverage(ASSESSMENTS, { hw: 91, mid: 88, final: 77 }).average, 84.5);
  // (89*30 + 90*30 + 91*40) / 100 = 90.1
  assert.equal(weightedAverage(ASSESSMENTS, { hw: 89, mid: 90, final: 91 }).average, 90.1);
});

test('letter grade boundaries', () => {
  assert.equal(letterGrade(100), 'A');
  assert.equal(letterGrade(90), 'A');
  assert.equal(letterGrade(89.9), 'B');
  assert.equal(letterGrade(80), 'B');
  assert.equal(letterGrade(79.9), 'C');
  assert.equal(letterGrade(70), 'C');
  assert.equal(letterGrade(60), 'D');
  assert.equal(letterGrade(59.9), 'F');
  assert.equal(letterGrade(0), 'F');
  assert.equal(letterGrade(null), null);
});

test('student result combines average, letter and graded weight', () => {
  assert.deepEqual(studentResult(ASSESSMENTS, { hw: 95, mid: 92, final: 88 }), { average: 91.3, letter: 'A', gradedWeight: 100 });
  assert.deepEqual(studentResult(ASSESSMENTS, {}), { average: null, letter: null, gradedWeight: 0 });
});

test('class stats leave out students with nothing graded', () => {
  const stats = classStats([91.3, 79, 55.5, null, 84.5]);
  assert.deepEqual(stats, {
    students: 5,
    graded: 4,
    average: 77.6, // (91.3 + 79 + 55.5 + 84.5) / 4 = 77.575
    highest: 91.3,
    lowest: 55.5,
    distribution: { A: 1, B: 1, C: 1, D: 0, F: 1 },
  });
});

test('class stats for an empty class', () => {
  assert.deepEqual(classStats([]), {
    students: 0, graded: 0, average: null, highest: null, lowest: null,
    distribution: { A: 0, B: 0, C: 0, D: 0, F: 0 },
  });
});

test('overall average is weighted by credits and skips ungraded courses', () => {
  const r = overallAverage([
    { credits: 3, average: 90 },
    { credits: 1, average: 70 },
    { credits: 2, average: null },
  ]);
  assert.deepEqual(r, { average: 85, letter: 'B', credits: 4 });
  assert.deepEqual(overallAverage([]), { average: null, letter: null, credits: 0 });
});

// The grade calculations. Pure functions: no files, no database, no Express,
// so they are easy to test (test/grading.test.js) and reuse.
//
// A course has weighted assessments that add up to 100%:
//   [{ id: 'hw', name: 'Homework', weight: 30 }, { id: 'mid', ... }, ...]
// A student's scores in that course are keyed by assessment id:
//   { hw: 95, mid: 88 }     (no score yet for 'final')

// Same scale as my week 14_2 grade calculator
const GRADE_SCALE = [
  { letter: 'A', min: 90 },
  { letter: 'B', min: 80 },
  { letter: 'C', min: 70 },
  { letter: 'D', min: 60 },
  { letter: 'F', min: 0 },
];
const LETTERS = GRADE_SCALE.map((g) => g.letter);

const round1 = (n) => Math.round(n * 10) / 10;

// The weighted average of the assessments that have a score so far.
// Only graded assessments count, so a student with 95 on Homework (30%) and
// nothing else has a current average of 95, with 30% of the course graded.
// Returns { average, gradedWeight }. average is null when nothing is graded yet.
function weightedAverage(assessments, scores = {}) {
  let points = 0;
  let gradedWeight = 0;
  for (const a of assessments) {
    const score = scores[a.id];
    if (typeof score === 'number' && Number.isFinite(score)) {
      points += score * a.weight;
      gradedWeight += a.weight;
    }
  }
  return {
    average: gradedWeight === 0 ? null : round1(points / gradedWeight),
    gradedWeight: round1(gradedWeight),
  };
}

// The letter for an average. It uses the rounded average that the app shows,
// so a student who sees 90.0 gets an A (89.95 rounds to 90.0).
function letterGrade(average) {
  if (average === null || average === undefined) return null;
  return GRADE_SCALE.find((g) => average >= g.min).letter;
}

// One student's result in one course
function studentResult(assessments, scores) {
  const { average, gradedWeight } = weightedAverage(assessments, scores);
  return { average, letter: letterGrade(average), gradedWeight };
}

// Class statistics from a list of averages (null = nothing graded yet, left out)
function classStats(averages) {
  const graded = averages.filter((a) => typeof a === 'number');
  const distribution = Object.fromEntries(LETTERS.map((l) => [l, 0]));
  for (const avg of graded) distribution[letterGrade(avg)]++;

  if (graded.length === 0) {
    return { students: averages.length, graded: 0, average: null, highest: null, lowest: null, distribution };
  }
  return {
    students: averages.length,
    graded: graded.length,
    average: round1(graded.reduce((sum, a) => sum + a, 0) / graded.length),
    highest: Math.max(...graded),
    lowest: Math.min(...graded),
    distribution,
  };
}

// A student's overall average across courses, weighted by credits
// (a 3-credit course counts three times as much as a 1-credit one).
// courses: [{ credits, average }]. Courses with nothing graded yet are left out.
function overallAverage(courses) {
  const graded = courses.filter((c) => typeof c.average === 'number');
  const credits = graded.reduce((sum, c) => sum + c.credits, 0);
  if (credits === 0) return { average: null, letter: null, credits: 0 };
  const average = round1(graded.reduce((sum, c) => sum + c.average * c.credits, 0) / credits);
  return { average, letter: letterGrade(average), credits };
}

module.exports = { GRADE_SCALE, LETTERS, weightedAverage, letterGrade, studentResult, classStats, overallAverage };

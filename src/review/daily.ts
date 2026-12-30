import type { PracticeSession } from '../db/types';

export interface DailySummary {
  // Mean confidence (0-100) for each voice over the day's sessions, from the
  // end-of-session 0-10 answers. Null = no ratings.
  targetConfidence: number | null;
  inefficientConfidence: number | null;
  // % of the day's answered sessions where the patient said yes. Null = no answers.
  feltDifferencePercent: number | null;
  heardDifferencePercent: number | null;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

function yesPercent(answers: (boolean | null | undefined)[]): number | null {
  const answered = answers.filter((a): a is boolean => typeof a === 'boolean');
  if (answered.length === 0) return null;
  return Math.round((100 * answered.filter(Boolean).length) / answered.length);
}

// Sessions recorded with the old in-practice slider use those ratings instead;
// sessions without either contribute nothing to the confidence numbers.
export function summarizeDay(sessions: PracticeSession[]): DailySummary {
  const target: number[] = [];
  const inefficient: number[] = [];
  for (const s of sessions) {
    if (s.finalRatings) {
      target.push(s.finalRatings.target * 10);
      inefficient.push(s.finalRatings.inefficient * 10);
    } else {
      for (const r of s.ratings ?? []) (r.voice === 'target' ? target : inefficient).push(r.value);
    }
  }
  return {
    targetConfidence: mean(target),
    inefficientConfidence: mean(inefficient),
    feltDifferencePercent: yesPercent(sessions.map((s) => s.discrimination?.feltDifference)),
    heardDifferencePercent: yesPercent(sessions.map((s) => s.discrimination?.heardDifference)),
  };
}

import { RANK_USES_CUMULATIVE_PROGRESS } from './constants';
import { markerCount, weightPath } from './milestones';
import { nextRank, trialBand, trialXp } from './trial';
import type { RankId, TrialBand } from './types';
import { daysBetween } from './day-math';

/**
 * Monthly Trial: the plan is split into markers of about 30 days (milestones.ts).
 * At the end of each marker the user weighs in, the marker is scored, and they rank up or hold.
 */

/** "YYYY-MM-DD" plus a number of days. */
export function addDaysToDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const result = new Date(Date.UTC(y!, m! - 1, d! + days));
  return result.toISOString().slice(0, 10);
}

/** The date of every trial in the plan: the last one is the goal date. */
export function trialDates(startDate: string, endDate: string): string[] {
  const totalDays = Math.max(daysBetween(startDate, endDate), 1);
  const count = markerCount(totalDays);
  return Array.from({ length: count }, (_, i) => addDaysToDate(startDate, Math.round((totalDays * (i + 1)) / count)));
}

export type NextTrial = {
  /** 1 for the first trial. */
  number: number;
  total: number;
  date: string;
  /** True from the trial date on, until it's done. */
  due: boolean;
  daysUntil: number;
};

/** The next trial to do, or null when every trial in the plan is done. */
export function nextTrial(input: { startDate: string; endDate: string; trialsDone: number; today: string }): NextTrial | null {
  const dates = trialDates(input.startDate, input.endDate);
  if (input.trialsDone >= dates.length) return null;
  const date = dates[input.trialsDone]!;
  const daysUntil = daysBetween(input.today, date);
  return { number: input.trialsDone + 1, total: dates.length, date, due: daysUntil <= 0, daysUntil };
}

export type TrialScore = {
  /** kg the plan expected (this marker's share, or the running total if cumulative scoring is on). */
  expectedKg: number;
  /** kg actually lost over the same stretch. Negative = gained. */
  actualKg: number;
  /** Percentage of the expected loss achieved. */
  attainment: number;
  band: TrialBand;
  xp: number;
  rankBefore: RankId;
  rankAfter: RankId;
};

/**
 * Scores one trial (spec: Monthly Rank). By default each marker is judged on its own target,
 * so a slow first month doesn't drag down every month after it.
 */
export function scoreTrial(input: {
  startKg: number;
  targetKg: number;
  startDate: string;
  endDate: string;
  trialNumber: number;
  /** The weight at the last trial, or the start weight for trial 1. */
  previousKg: number;
  weightKg: number;
  rank: RankId;
}): TrialScore {
  const totalDays = Math.max(daysBetween(input.startDate, input.endDate), 1);
  const path = weightPath({ goal: 'lose_weight', startKg: input.startKg, targetKg: input.targetKg, totalDays });
  const n = Math.min(input.trialNumber, path.length - 1);

  const expectedKg = RANK_USES_CUMULATIVE_PROGRESS ? input.startKg - path[n]! : path[n - 1]! - path[n]!;
  const actualKg = RANK_USES_CUMULATIVE_PROGRESS ? input.startKg - input.weightKg : input.previousKg - input.weightKg;
  const attainment = expectedKg > 0 ? (actualKg / expectedKg) * 100 : actualKg >= 0 ? 100 : -1;
  const band = trialBand(attainment);

  return {
    expectedKg,
    actualKg,
    attainment,
    band,
    xp: trialXp(band),
    rankBefore: input.rank,
    rankAfter: nextRank(input.rank, band),
  };
}

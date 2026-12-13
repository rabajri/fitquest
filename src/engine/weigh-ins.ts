import { WEIGH_IN, WEIGHT_LOSS } from './constants';

const DAY_MS = 86400000;

/** Whole days between two "YYYY-MM-DD" dates (later minus earlier). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty!, tm! - 1, td!) - Date.UTC(fy!, fm! - 1, fd!)) / DAY_MS);
}

/** Days since the last weigh-in (null if none), and whether today is weigh-in day (once every WEIGH_IN.everyDays). */
export function weighInDue(lastWeighIn: string | null, today: string): { due: boolean; daysSince: number | null } {
  if (!lastWeighIn) return { due: true, daysSince: null };
  const daysSince = daysBetween(lastWeighIn, today);
  return { due: daysSince >= WEIGH_IN.everyDays, daysSince };
}

/** The planned weight on a date: a straight line from start to target, the same pace the calories are set for. */
export function plannedWeightOn(input: {
  startKg: number;
  targetKg: number;
  startDate: string;
  endDate: string;
  date: string;
}): number {
  const total = daysBetween(input.startDate, input.endDate);
  if (total <= 0) return input.targetKg;
  const share = Math.min(Math.max(daysBetween(input.startDate, input.date) / total, 0), 1);
  return input.startKg + (input.targetKg - input.startKg) * share;
}

export type TrackStatus =
  /** Too early to tell (less than two weeks in, or no recent weigh-in). */
  | { status: 'too_early'; daysToGo: number }
  | { status: 'on_track' | 'ahead' | 'behind' | 'too_fast' | 'not_losing'; plannedKg: number; kgPerWeek: number }
  | { status: 'goal_reached' };

/**
 * Am I on track? Compares the latest weigh-in with the planned weight for that day.
 * - too_fast: losing more than the safe 1% of body weight a week (eat a bit more)
 * - not_losing: no loss since the start
 * - behind / ahead: more than WEIGH_IN.onTrackToleranceKg off the plan
 */
export function trackStatus(input: {
  startKg: number;
  targetKg: number;
  startDate: string;
  endDate: string;
  latest: { date: string; kg: number } | null;
  today: string;
}): TrackStatus {
  const { startKg, targetKg, startDate, endDate, latest, today } = input;
  if (latest && latest.kg <= targetKg) return { status: 'goal_reached' };

  const daysIn = daysBetween(startDate, today);
  if (daysIn < WEIGH_IN.onTrackAfterDays) {
    return { status: 'too_early', daysToGo: WEIGH_IN.onTrackAfterDays - daysIn };
  }
  const weighedDaysIn = latest ? daysBetween(startDate, latest.date) : 0;
  if (!latest || weighedDaysIn < WEIGH_IN.onTrackAfterDays) return { status: 'too_early', daysToGo: 0 };

  const plannedKg = plannedWeightOn({ startKg, targetKg, startDate, endDate, date: latest.date });
  const kgPerWeek = ((startKg - latest.kg) / weighedDaysIn) * 7;
  const result = (status: 'on_track' | 'ahead' | 'behind' | 'too_fast' | 'not_losing') => ({
    status,
    plannedKg,
    kgPerWeek,
  });

  if (kgPerWeek > latest.kg * WEIGHT_LOSS.maxPercentPerWeek) return result('too_fast');
  if (kgPerWeek <= 0) return result('not_losing');
  if (latest.kg > plannedKg + WEIGH_IN.onTrackToleranceKg) return result('behind');
  if (latest.kg < plannedKg - WEIGH_IN.onTrackToleranceKg) return result('ahead');
  return result('on_track');
}

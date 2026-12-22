import { SLEEP } from './constants';
import { daysBetween } from './day-math';
import { addDaysToDate } from './monthly-trial';
import { WEEK_DAYS } from './workout-plan';

/**
 * The month behind a Monthly Trial, in numbers (spec 2.8, using the rules of spec 2.4):
 * - Missing days are left out of averages, not counted as zero.
 * - adherence = average logged ÷ average target, on the days the metric was logged.
 * - data confidence = days logged ÷ days in the month. Under REPORT.minConfidence there isn't
 *   enough data for a verdict.
 * No AI: it only reads the days already saved.
 */

export const REPORT = {
  /** Below this share of days logged, a metric gets "not enough data" instead of a verdict. */
  minConfidence: 0.5,
  /** Calories, fat and carbs: within this % of the target (over or under) is on track. */
  closeEnoughPercent: 10,
  /** ...and beyond this % it's far off (same bands as calorie points). */
  farOffPercent: 25,
  /** Protein, water and steps: at least this % of the target is on track... */
  onTrackPercent: 90,
  /** ...and below this % it's low. */
  lowPercent: 70,
  /** Workouts: attending fewer than this share of planned sessions goes on the focus list. */
  minAttendance: 0.75,
  /** The focus list has at most this many items. */
  maxFocusItems: 3,
} as const;

/** One saved day. Days with nothing saved are simply missing from the list. */
export type ReportDay = {
  date: string;
  calorieTarget: number | null;
  calorieLogged: number;
  proteinTarget: number | null;
  proteinLogged: number;
  fatTarget: number | null;
  fatLogged: number;
  carbTarget: number | null;
  carbLogged: number;
  waterTarget: number | null;
  waterLogged: number;
  stepsTarget: number | null;
  stepsLogged: number;
  mealsLogged: number;
  sleepHours: number | null;
  /** Exercises ticked that day. */
  exercisesDone: number;
  moodRating: number | null;
  habitDone: boolean;
};

export type MetricId = 'calories' | 'protein' | 'fat' | 'carbs' | 'water' | 'steps';

export type MetricVerdict =
  | 'on_track'
  | 'a_bit_low'
  | 'low'
  | 'a_bit_over'
  | 'far_over'
  | 'a_bit_under'
  | 'far_under'
  | 'not_enough_data'
  | 'no_data';

export type MetricSummary = {
  id: MetricId;
  daysLogged: number;
  /** 0–1: days logged ÷ days in the month. */
  confidence: number;
  /** Averages over the days this metric was logged (0 when never logged). */
  avgLogged: number;
  avgTarget: number;
  /** avgLogged ÷ avgTarget × 100 (0 when never logged). */
  adherence: number;
  verdict: MetricVerdict;
};

export type WorkoutSummary = {
  planned: number;
  done: number;
  /** The weekday skipped most often (e.g. "Fri"), when one stands out. */
  mostSkippedDay: string | null;
};

export type SleepSummary = {
  nightsLogged: number;
  avgHours: number;
  verdict: 'in_range' | 'short' | 'long';
};

export type FocusItem =
  | { kind: 'log_more'; metrics: MetricId[]; daysLogged: number }
  | { kind: 'adherence'; metric: MetricId; verdict: MetricVerdict; avgLogged: number; avgTarget: number }
  | { kind: 'workouts'; planned: number; done: number }
  | { kind: 'sleep'; avgHours: number }
  | { kind: 'keep_going' };

export type MonthReport = {
  /** First and last day of the month (inclusive). */
  from: string;
  to: string;
  daysInPeriod: number;
  /** Days with anything logged at all. */
  daysLogged: number;
  metrics: MetricSummary[];
  /** Null for step-path users. */
  workouts: WorkoutSummary | null;
  /** Null when sleep was never logged. */
  sleep: SleepSummary | null;
  focus: FocusItem[];
};

const LOGGED: Record<MetricId, (d: ReportDay) => [logged: number, target: number | null]> = {
  calories: (d) => [d.calorieLogged, d.calorieTarget],
  protein: (d) => [d.proteinLogged, d.proteinTarget],
  fat: (d) => [d.fatLogged, d.fatTarget],
  carbs: (d) => [d.carbLogged, d.carbTarget],
  water: (d) => [d.waterLogged, d.waterTarget],
  steps: (d) => [d.stepsLogged, d.stepsTarget],
};

/** Metrics where going over the target is as off as going under. */
const TWO_SIDED: MetricId[] = ['calories', 'fat', 'carbs'];
/** The metrics the focus list talks about (fat and carbs come with the meals). */
const CORE: MetricId[] = ['calories', 'protein', 'water', 'steps'];

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

function verdictFor(id: MetricId, adherence: number): MetricVerdict {
  if (TWO_SIDED.includes(id)) {
    const off = adherence - 100;
    if (Math.abs(off) <= REPORT.closeEnoughPercent) return 'on_track';
    if (off > 0) return off <= REPORT.farOffPercent ? 'a_bit_over' : 'far_over';
    return -off <= REPORT.farOffPercent ? 'a_bit_under' : 'far_under';
  }
  if (adherence >= REPORT.onTrackPercent) return 'on_track';
  return adherence >= REPORT.lowPercent ? 'a_bit_low' : 'low';
}

export function summariseMetric(id: MetricId, days: ReportDay[], daysInPeriod: number): MetricSummary {
  // A day counts for a metric when something was logged and it had a target
  const pairs = days.map(LOGGED[id]).filter(([logged, target]) => logged > 0 && target !== null && target > 0);
  const daysLogged = pairs.length;
  const confidence = daysInPeriod > 0 ? daysLogged / daysInPeriod : 0;
  const avgLogged = average(pairs.map(([logged]) => logged));
  const avgTarget = average(pairs.map(([, target]) => target!));
  const adherence = avgTarget > 0 ? (avgLogged / avgTarget) * 100 : 0;

  let verdict: MetricVerdict;
  if (daysLogged === 0) verdict = 'no_data';
  else if (confidence < REPORT.minConfidence) verdict = 'not_enough_data';
  else verdict = verdictFor(id, adherence);

  return { id, daysLogged, confidence, avgLogged, avgTarget, adherence, verdict };
}

/** Every date from `from` to `to`, inclusive. */
function datesBetween(from: string, to: string): string[] {
  const count = daysBetween(from, to) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, i) => addDaysToDate(from, i));
}

function weekdayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return WEEK_DAYS[new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
}

export function summariseWorkouts(days: ReportDay[], from: string, to: string, workoutDays: string[]): WorkoutSummary {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const plannedDates = datesBetween(from, to).filter((date) => workoutDays.includes(weekdayOf(date)));
  const skipped: Record<string, number> = {};
  let done = 0;
  for (const date of plannedDates) {
    if ((byDate.get(date)?.exercisesDone ?? 0) > 0) done++;
    else skipped[weekdayOf(date)] = (skipped[weekdayOf(date)] ?? 0) + 1;
  }

  // Only name a day if it was skipped at least twice and more than any other day
  const ranked = Object.entries(skipped).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  const mostSkippedDay = top && top[1] >= 2 && (!second || top[1] > second[1]) ? top[0] : null;

  return { planned: plannedDates.length, done, mostSkippedDay };
}

export function summariseSleep(days: ReportDay[]): SleepSummary | null {
  const nights = days.map((d) => d.sleepHours).filter((h): h is number => h !== null && h > 0);
  if (nights.length === 0) return null;
  const avgHours = average(nights);
  const verdict = avgHours < SLEEP.fullFromHours ? 'short' : avgHours > SLEEP.fullToHours ? 'long' : 'in_range';
  return { nightsLogged: nights.length, avgHours, verdict };
}

function loggedAnything(d: ReportDay): boolean {
  return (
    d.mealsLogged > 0 ||
    d.waterLogged > 0 ||
    d.stepsLogged > 0 ||
    d.exercisesDone > 0 ||
    d.sleepHours !== null ||
    d.moodRating !== null ||
    d.habitDone
  );
}

/** How far a metric is from on track, for ordering the focus list (bigger = further off). */
function distance(m: MetricSummary): number {
  return Math.abs(100 - m.adherence);
}

export function focusList(input: {
  metrics: MetricSummary[];
  workouts: WorkoutSummary | null;
  sleep: SleepSummary | null;
}): FocusItem[] {
  const core = input.metrics.filter((m) => CORE.includes(m.id));
  const items: FocusItem[] = [];

  // 1. Logging gaps: one item naming every core metric with too little data, least-logged first
  const gaps = core
    .filter((m) => m.verdict === 'not_enough_data' || m.verdict === 'no_data')
    .sort((a, b) => a.daysLogged - b.daysLogged);
  if (gaps.length > 0) {
    items.push({ kind: 'log_more', metrics: gaps.map((m) => m.id), daysLogged: gaps[0]!.daysLogged });
  }

  // 2. Targets that were off, furthest first
  const off = core
    .filter((m) => !['on_track', 'not_enough_data', 'no_data'].includes(m.verdict))
    .sort((a, b) => distance(b) - distance(a));
  for (const m of off) {
    items.push({ kind: 'adherence', metric: m.id, verdict: m.verdict, avgLogged: m.avgLogged, avgTarget: m.avgTarget });
  }

  // 3. Workout attendance
  const w = input.workouts;
  if (w && w.planned > 0 && w.done / w.planned < REPORT.minAttendance) {
    items.push({ kind: 'workouts', planned: w.planned, done: w.done });
  }

  // 4. Short sleep
  if (input.sleep?.verdict === 'short') items.push({ kind: 'sleep', avgHours: input.sleep.avgHours });

  return items.length > 0 ? items.slice(0, REPORT.maxFocusItems) : [{ kind: 'keep_going' }];
}

export function buildMonthReport(input: {
  from: string;
  to: string;
  days: ReportDay[];
  /** Workout-path users get attendance; step-path users get a steps line instead. */
  wantsWorkout: boolean;
  /** e.g. ["Mon", "Wed", "Fri"] */
  workoutDays: string[];
}): MonthReport {
  const daysInPeriod = Math.max(daysBetween(input.from, input.to) + 1, 0);
  const days = input.days.filter((d) => d.date >= input.from && d.date <= input.to);

  const ids: MetricId[] = ['calories', 'protein', 'fat', 'carbs', 'water'];
  if (!input.wantsWorkout) ids.push('steps');
  const metrics = ids.map((id) => summariseMetric(id, days, daysInPeriod));
  const workouts = input.wantsWorkout ? summariseWorkouts(days, input.from, input.to, input.workoutDays) : null;
  const sleep = summariseSleep(days);

  return {
    from: input.from,
    to: input.to,
    daysInPeriod,
    daysLogged: days.filter(loggedAnything).length,
    metrics,
    workouts,
    sleep,
    focus: focusList({ metrics, workouts, sleep }),
  };
}

import { addDaysToDate, type MonthReport, nextTrial, type NextTrial, type RankId, scoreTrial, type TrialBand, type TrialScore } from '@/engine';
import { todayLocalDate } from '@/lib/dates';
import { type RebuildResult } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';
import { startGoal } from '@/lib/goal-change';
import { fetchMonthReport } from '@/lib/trial-report';
import { saveWeighIn } from '@/lib/weigh-ins';

/** A finished trial, as saved in `monthly_trials`. */
export type TrialRecord = {
  trial_number: number;
  trial_date: string;
  weight_kg: number;
  expected_kg: number;
  actual_kg: number;
  attainment: number;
  band: TrialBand;
  rank_before: RankId;
  rank_after: RankId;
  xp_earned: number;
};

/** What the trial needs from the plan. */
export type TrialPlan = {
  id: string;
  start_weight_kg: number;
  start_date: string;
  end_date: string;
  target_weight_kg: number;
  current_rank: RankId;
  /** Trials done before the current goal started (a new goal restarts the trial count from here). */
  start_trials_done: number;
  pending_target_weight_kg: number | null;
  pending_end_date: string | null;
};

const TRIAL_COLUMNS =
  'trial_number, trial_date, weight_kg, expected_kg, actual_kg, attainment, band, rank_before, rank_after, xp_earned';

async function currentUserId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  return user.id;
}

function toRecord(row: Record<string, unknown>): TrialRecord {
  return {
    ...(row as TrialRecord),
    weight_kg: Number(row.weight_kg),
    expected_kg: Number(row.expected_kg),
    actual_kg: Number(row.actual_kg),
    attainment: Number(row.attainment),
    xp_earned: Number(row.xp_earned),
  };
}

/** The plan's trial details, or null if the plan has no start, goal date or target yet. */
export async function fetchTrialPlan(): Promise<TrialPlan | null> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('user_plans')
    .select(
      'id, start_weight_kg, start_date, end_date, target_weight_kg, current_rank, start_trials_done, pending_target_weight_kg, pending_end_date'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.start_weight_kg || !data.start_date || !data.end_date || !data.target_weight_kg) return null;
  return {
    ...data,
    start_weight_kg: Number(data.start_weight_kg),
    target_weight_kg: Number(data.target_weight_kg),
    start_trials_done: data.start_trials_done ?? 0,
    pending_target_weight_kg: data.pending_target_weight_kg == null ? null : Number(data.pending_target_weight_kg),
    current_rank: (data.current_rank ?? 'recruit') as RankId,
  };
}

/** This plan's finished trials, first to last. */
export async function fetchTrials(planId: string): Promise<TrialRecord[]> {
  const { data, error } = await supabase
    .from('monthly_trials')
    .select(TRIAL_COLUMNS)
    .eq('plan_id', planId)
    .order('trial_number', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRecord);
}

/** XP from every trial the user has done (added to the XP from daily points). */
export async function fetchTrialXp(): Promise<number> {
  const userId = await currentUserId();
  const { data, error } = await supabase.from('monthly_trials').select('xp_earned').eq('user_id', userId);
  if (error) throw new Error(error.message);
  return (data ?? []).reduce((sum, row) => sum + Number(row.xp_earned), 0);
}

/**
 * The next trial for this plan, or null when all are done. Numbers count every trial of the plan,
 * including ones done under an earlier goal.
 */
export function upcomingTrial(plan: TrialPlan, trials: TrialRecord[]): NextTrial | null {
  const offset = Math.min(plan.start_trials_done, trials.length);
  const next = nextTrial({
    startDate: plan.start_date,
    endDate: plan.end_date,
    trialsDone: trials.length - offset,
    today: todayLocalDate(),
  });
  return next && { ...next, number: next.number + offset, total: next.total + offset };
}

export type TrialResult = {
  number: number;
  total: number;
  score: TrialScore;
  /** The plan worked out again from the new weight (or why it couldn't be). */
  rebuild: RebuildResult;
  newCalorieTarget: number | null;
  /** Set when a pending goal started at this trial. */
  newGoal: { targetKg: number; endDate: string } | null;
  /** The month behind this trial in numbers; null if it couldn't be loaded or the month is empty. */
  report: MonthReport | null;
};

/**
 * Runs the next trial: scores it, saves it, moves the rank, and works out next month's plan
 * from the new weight. `force` runs it before its date (for testing).
 */
export async function runTrial(weightKg: number, force = false): Promise<TrialResult> {
  const userId = await currentUserId();
  const plan = await fetchTrialPlan();
  if (!plan) throw new Error('Your plan has no start, goal date or target yet.');
  const trials = await fetchTrials(plan.id);
  const next = upcomingTrial(plan, trials);
  if (!next) throw new Error('Every trial in this plan is done.');
  if (!next.due && !force) throw new Error('This trial is not due yet.');

  // Scored against the current goal's markers, starting from its own start weight
  const offset = Math.min(plan.start_trials_done, trials.length);
  const today = todayLocalDate();
  // The month runs from the last trial (or the goal's start, if later) to yesterday; trial day starts the next month
  const lastTrialDate = trials.length > 0 ? trials[trials.length - 1]!.trial_date : null;
  const reportFrom = lastTrialDate && lastTrialDate > plan.start_date ? lastTrialDate : plan.start_date;
  const reportTo = addDaysToDate(today, -1);
  const previousKg = trials.length > offset ? trials[trials.length - 1]!.weight_kg : plan.start_weight_kg;
  const rounded = Math.round(weightKg * 10) / 10;
  const score = scoreTrial({
    startKg: plan.start_weight_kg,
    targetKg: plan.target_weight_kg,
    startDate: plan.start_date,
    endDate: plan.end_date,
    trialNumber: next.number - offset,
    previousKg,
    weightKg: rounded,
    rank: plan.current_rank,
  });

  const { error: trialError } = await supabase.from('monthly_trials').insert({
    user_id: userId,
    plan_id: plan.id,
    trial_number: next.number,
    trial_date: today,
    weight_kg: rounded,
    expected_kg: Math.round(score.expectedKg * 100) / 100,
    actual_kg: Math.round(score.actualKg * 100) / 100,
    attainment: Math.round(score.attainment * 10) / 10,
    band: score.band,
    rank_before: score.rankBefore,
    rank_after: score.rankAfter,
    xp_earned: score.xp,
  });
  if (trialError) throw new Error(trialError.message);

  if (score.rankAfter !== score.rankBefore) {
    const { error } = await supabase.from('user_plans').update({ current_rank: score.rankAfter }).eq('id', plan.id);
    if (error) throw new Error(error.message);
  }

  // New weight → next month's calories
  let rebuild = await saveWeighIn(rounded);

  // A goal changed since the last trial starts now, from today's weight
  let newGoal: TrialResult['newGoal'] = null;
  if (plan.pending_target_weight_kg !== null && plan.pending_end_date) {
    rebuild = await startGoal(plan.id, plan.pending_target_weight_kg, plan.pending_end_date);
    newGoal = { targetKg: plan.pending_target_weight_kg, endDate: plan.pending_end_date };
  }

  const { data: updated } = await supabase
    .from('user_plans')
    .select('current_calorie_target')
    .eq('id', plan.id)
    .maybeSingle();

  // The report is extra: if it can't be loaded, the trial still counts
  let report: MonthReport | null = null;
  if (reportFrom <= reportTo) {
    try {
      report = await fetchMonthReport(plan.id, reportFrom, reportTo);
    } catch {
      report = null;
    }
  }

  return {
    number: next.number,
    total: next.total,
    score,
    rebuild,
    newCalorieTarget: updated?.current_calorie_target ?? null,
    newGoal,
    report,
  };
}

/** Testing only: deletes this plan's trials and sets the rank back to Recruit. */
export async function resetTrials(planId: string): Promise<void> {
  const { error } = await supabase.from('monthly_trials').delete().eq('plan_id', planId);
  if (error) throw new Error(error.message);
  const { error: rankError } = await supabase
    .from('user_plans')
    .update({ current_rank: 'recruit', start_trials_done: 0 })
    .eq('id', planId);
  if (rankError) throw new Error(rankError.message);
}

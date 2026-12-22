import { daysBetween, earliestSafeDays, validateWeightLossDeadline } from '@/engine';
import { addDays, daysUntil, todayLocalDate, toLocalDate } from '@/lib/dates';
import { rebuildPlan, type RebuildResult } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';

/**
 * Goal changes (target weight and goal date) are locked between Monthly Trials, so a hard month
 * can't be made to look good by moving the goal. A new goal is saved as "pending" and starts at
 * the next trial. Right after a trial, or once every trial is done, it starts straight away.
 *
 * The goal can change once per trial: after a change (pending, or started right after a trial)
 * the next change waits until the following trial.
 *
 * A new goal starts a new stretch of the journey: start weight and date move to now, and the
 * trials already done are remembered in start_trials_done so the new trials are counted from there.
 *
 * Setup window: for the first SETUP_WINDOW_DAYS days of a goal (with no trial since it started),
 * the goal can be corrected straight away, as often as needed, without using the monthly change.
 * A correction keeps the journey's start date and start weight, so the window can't be stretched
 * and the first trial doesn't move.
 */

export const SETUP_WINDOW_DAYS = 7;

export type GoalState = {
  planId: string;
  currentWeightKg: number;
  targetWeightKg: number | null;
  endDate: string | null;
  pendingTargetKg: number | null;
  pendingEndDate: string | null;
  /** True when a new goal starts now instead of at the next trial. */
  canApplyNow: boolean;
  /** True when this month's one goal change is already used. */
  changeUsed: boolean;
  /** True in the first days of a goal, when a change is a correction that starts now. */
  inSetupWindow: boolean;
  /** Last day of the setup window ("YYYY-MM-DD"), when inSetupWindow. */
  setupWindowLastDay: string | null;
};

async function currentUserId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  return user.id;
}

/** The goal as it is now, any pending change, and whether a change can start today. */
export async function fetchGoalState(nextTrialDue: boolean, trialsLeft: boolean): Promise<GoalState> {
  const userId = await currentUserId();
  const { data: plan, error } = await supabase
    .from('user_plans')
    .select('id, current_weight_kg, target_weight_kg, end_date, pending_target_weight_kg, pending_end_date, start_date, start_trials_done')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !plan) throw new Error(error?.message ?? 'No plan found.');

  const { data: trials, error: trialsError } = await supabase
    .from('monthly_trials')
    .select('trial_date')
    .eq('plan_id', plan.id)
    .order('trial_date', { ascending: true });
  if (trialsError) throw new Error(trialsError.message);
  const trialCount = trials?.length ?? 0;
  const trialToday = trialCount > 0 && trials![trialCount - 1]!.trial_date === todayLocalDate();
  const hasPending = plan.pending_target_weight_kg != null && !!plan.pending_end_date;
  // A goal started since the last trial set start_trials_done to the trial count at that moment
  const startedSinceLastTrial = trialCount > 0 && (plan.start_trials_done ?? 0) === trialCount;
  const noTrialSinceStart = trialCount <= (plan.start_trials_done ?? 0);
  const daysIn = plan.start_date ? daysBetween(plan.start_date, todayLocalDate()) : null;
  const inSetupWindow = noTrialSinceStart && daysIn !== null && daysIn >= 0 && daysIn < SETUP_WINDOW_DAYS;

  return {
    planId: plan.id,
    currentWeightKg: Number(plan.current_weight_kg),
    targetWeightKg: plan.target_weight_kg == null ? null : Number(plan.target_weight_kg),
    endDate: plan.end_date,
    pendingTargetKg: plan.pending_target_weight_kg == null ? null : Number(plan.pending_target_weight_kg),
    pendingEndDate: plan.pending_end_date,
    // A due trial must be done first, so it's scored on the old goal
    canApplyNow: inSetupWindow || !trialsLeft || (trialToday && !nextTrialDue),
    // Corrections in the setup window don't count as the monthly change
    changeUsed: !inSetupWindow && (hasPending || startedSinceLastTrial),
    inSetupWindow,
    setupWindowLastDay: inSetupWindow
      ? toLocalDate(addDays(parseYmd(plan.start_date!), SETUP_WINDOW_DAYS - 1))
      : null,
  };
}

function parseYmd(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

/** Checks a new goal is safe from the current weight. Returns a message if it isn't. */
export function checkGoal(currentWeightKg: number, targetKg: number, endDate: Date): { ok: true } | { ok: false; message: string; earliestDate?: Date } {
  if (targetKg >= currentWeightKg) return { ok: false, message: 'Your target should be less than your current weight.' };
  const days = daysUntil(endDate);
  if (days < 1) return { ok: false, message: 'Pick a goal date in the future.' };
  const check = validateWeightLossDeadline({
    currentWeightKg,
    targetWeightKg: targetKg,
    timelineDays: days,
    wantsWorkout: true,
  });
  if (!check.ok) {
    return {
      ok: false,
      message: check.message,
      earliestDate: addDays(new Date(), earliestSafeDays({ currentWeightKg, targetWeightKg: targetKg })),
    };
  }
  return { ok: true };
}

/** Saves a new goal to start at the next trial. */
export async function savePendingGoal(planId: string, targetKg: number, endDate: Date): Promise<void> {
  const { error } = await supabase
    .from('user_plans')
    .update({ pending_target_weight_kg: Math.round(targetKg * 10) / 10, pending_end_date: toLocalDate(endDate) })
    .eq('id', planId);
  if (error) throw new Error(error.message);
}

/**
 * Starts a new goal now: the journey restarts from today's weight, and the plan is worked out again.
 * Used right after a trial (with any pending goal) and when every trial is done.
 */
export async function startGoal(planId: string, targetKg: number, endDate: string): Promise<RebuildResult> {
  const [{ data: plan, error }, { count, error: countError }] = await Promise.all([
    supabase.from('user_plans').select('current_weight_kg').eq('id', planId).maybeSingle(),
    supabase.from('monthly_trials').select('id', { count: 'exact', head: true }).eq('plan_id', planId),
  ]);
  if (error || !plan) throw new Error(error?.message ?? 'No plan found.');
  if (countError) throw new Error(countError.message);

  const { error: saveError } = await supabase
    .from('user_plans')
    .update({
      target_weight_kg: Math.round(targetKg * 10) / 10,
      end_date: endDate,
      start_weight_kg: plan.current_weight_kg,
      start_date: todayLocalDate(),
      start_trials_done: count ?? 0,
      pending_target_weight_kg: null,
      pending_end_date: null,
    })
    .eq('id', planId);
  if (saveError) throw new Error(saveError.message);

  return rebuildPlan(parseYmd(endDate));
}

/**
 * Corrects the goal in the setup window: the target, goal date and daily targets update now,
 * while the journey's start date and start weight stay as they were.
 */
export async function correctGoal(planId: string, targetKg: number, endDate: string): Promise<RebuildResult> {
  const { error } = await supabase
    .from('user_plans')
    .update({
      target_weight_kg: Math.round(targetKg * 10) / 10,
      end_date: endDate,
      pending_target_weight_kg: null,
      pending_end_date: null,
    })
    .eq('id', planId);
  if (error) throw new Error(error.message);
  return rebuildPlan(parseYmd(endDate));
}

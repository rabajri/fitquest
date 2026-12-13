import { todayLocalDate } from '@/lib/dates';
import { parseLocalDate, rebuildPlan, type RebuildResult } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';

/**
 * Weigh-ins: one row per day in `weigh_ins`. The plan keeps a fixed start (start_weight_kg, start_date)
 * so the journey always measures from where the user began; current_weight_kg is the latest weigh-in.
 */

export type WeighIn = {
  id: string;
  weighed_on: string;
  weight_kg: number;
  waist_cm: number | null;
};

async function currentUserId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  return user.id;
}

/** All weigh-ins, oldest first. */
export async function fetchWeighIns(): Promise<WeighIn[]> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('weigh_ins')
    .select('id, weighed_on, weight_kg, waist_cm')
    .eq('user_id', userId)
    .order('weighed_on', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    ...row,
    weight_kg: Number(row.weight_kg),
    waist_cm: row.waist_cm == null ? null : Number(row.waist_cm),
  }));
}

/** The latest weigh-in date, or null if there is none. */
export async function fetchLastWeighInDate(): Promise<string | null> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('weigh_ins')
    .select('weighed_on')
    .eq('user_id', userId)
    .order('weighed_on', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.weighed_on ?? null;
}

/** Saves today's weigh-in only (a second one today replaces the first). Used by onboarding. */
export async function recordWeighIn(weightKg: number, waistCm: number | null = null): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from('weigh_ins').upsert(
    {
      user_id: userId,
      weighed_on: todayLocalDate(),
      weight_kg: Math.round(weightKg * 10) / 10,
      waist_cm: waistCm == null ? null : Math.round(waistCm * 10) / 10,
    },
    { onConflict: 'user_id,weighed_on' }
  );
  if (error) throw new Error(error.message);
}

/**
 * A new weigh-in from the user: saved, made the current weight, and the plan is worked out again
 * (a lighter body needs fewer calories). The result says if the goal date or target needs changing.
 */
export async function saveWeighIn(weightKg: number, waistCm: number | null = null): Promise<RebuildResult> {
  await recordWeighIn(weightKg, waistCm);

  const userId = await currentUserId();
  const { data: plan, error } = await supabase
    .from('user_plans')
    .select('id, end_date')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !plan) throw new Error(error?.message ?? 'No plan found.');

  const { error: saveError } = await supabase
    .from('user_plans')
    .update({ current_weight_kg: Math.round(weightKg * 10) / 10 })
    .eq('id', plan.id);
  if (saveError) throw new Error(saveError.message);

  if (!plan.end_date) return { ok: false, message: 'No goal date yet. Set one in your profile.' };
  return rebuildPlan(parseLocalDate(plan.end_date));
}

/** Sets the fixed start of the journey to today and the current weight. Used when a plan is first built. */
export async function setPlanStart(): Promise<void> {
  const userId = await currentUserId();
  const { data: plan, error } = await supabase
    .from('user_plans')
    .select('id, current_weight_kg')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !plan) throw new Error(error?.message ?? 'No plan found.');
  const { error: saveError } = await supabase
    .from('user_plans')
    .update({ start_weight_kg: plan.current_weight_kg, start_date: todayLocalDate() })
    .eq('id', plan.id);
  if (saveError) throw new Error(saveError.message);
}

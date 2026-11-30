import { calculateWeightLossPlan, earliestSafeDays, validateWeightLossDeadline } from '@/engine';
import { addDays, daysUntil, todayLocalDate, toLocalDate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

export type RebuildResult =
  | { ok: true }
  | {
      ok: false;
      message: string;
      /** Set when the date is too soon: the earliest safe goal date. */
      earliestDate?: Date;
      /** True when the current weight is already at or below the target. */
      goalReached?: boolean;
    };

/** A "YYYY-MM-DD" date from the database as a local Date. */
export function parseLocalDate(text: string): Date {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

/**
 * Works out the daily plan again from the saved answers and the goal date, then saves it.
 * Today's targets are updated too, so the dashboard changes straight away.
 * Used at the end of onboarding, after editing the profile, and after a new weigh-in.
 */
export async function rebuildPlan(goalDate: Date): Promise<RebuildResult> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: 'Not logged in.' };

  const timelineDays = daysUntil(goalDate);
  if (timelineDays < 1) return { ok: false, message: 'Pick a goal date in the future.' };

  const { data: plan, error: planError } = await supabase
    .from('user_plans')
    .select('id, current_weight_kg, target_weight_kg, wants_workout, selected_days, session_duration_minutes')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (planError || !plan) {
    return { ok: false, message: `Could not load your plan: ${planError?.message ?? 'no plan found'}` };
  }

  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('age, gender, height_cm, daily_activity')
    .eq('user_id', user.id)
    .maybeSingle();
  if (profileError || !profile) {
    return { ok: false, message: `Could not load your profile: ${profileError?.message ?? 'no profile found'}` };
  }

  if (!plan.target_weight_kg) {
    return { ok: false, message: 'No target weight found. Go back to Your Goal and enter one.' };
  }
  if (plan.current_weight_kg <= plan.target_weight_kg) {
    return {
      ok: false,
      goalReached: true,
      message: 'You have reached your target weight! Set a new target to keep going.',
    };
  }

  const check = validateWeightLossDeadline({
    currentWeightKg: plan.current_weight_kg,
    targetWeightKg: plan.target_weight_kg,
    timelineDays,
    wantsWorkout: plan.wants_workout,
  });
  if (!check.ok) {
    const earliestDate = addDays(
      new Date(),
      earliestSafeDays({ currentWeightKg: plan.current_weight_kg, targetWeightKg: plan.target_weight_kg })
    );
    return { ok: false, message: check.message, earliestDate };
  }

  const deadlineWeeks = timelineDays / 7;
  // All the maths lives in the engine
  const daily = calculateWeightLossPlan({
    sex: profile.gender,
    ageYears: profile.age,
    heightCm: profile.height_cm,
    weightKg: plan.current_weight_kg,
    targetWeightKg: plan.target_weight_kg,
    deadlineWeeks,
    daysPerWeek: plan.wants_workout ? (plan.selected_days?.length ?? 0) : 0,
    sessionMinutes: plan.session_duration_minutes ?? 0,
    dailyActivity: profile.daily_activity,
  });

  const targets = {
    current_calorie_target: Math.round(daily.dailyCalorieTarget),
    protein_grams: Math.round(daily.proteinGrams),
    fat_grams: Math.round(daily.fatGrams),
    carb_grams: Math.round(daily.carbGrams),
    water_liters: Math.round(daily.waterLiters * 10) / 10,
    step_goal: daily.stepGoal === null ? null : Math.round(daily.stepGoal),
  };

  const { error: saveError } = await supabase
    .from('user_plans')
    .update({
      deadline_weeks: Math.ceil(deadlineWeeks),
      end_date: toLocalDate(goalDate),
      activity_level: daily.activity,
      initial_bmr: Math.round(daily.bmr),
      initial_tdee: Math.round(daily.tdee),
      ...targets,
    })
    .eq('id', plan.id);
  if (saveError) return { ok: false, message: `Error: ${saveError.message}` };

  // Today's log keeps its own copy of the targets; refresh it (no row yet is fine)
  await supabase
    .from('daily_logs')
    .update({
      calorie_target: targets.current_calorie_target,
      protein_target: targets.protein_grams,
      fat_target: targets.fat_grams,
      carb_target: targets.carb_grams,
      water_target_liters: targets.water_liters,
      steps_target: targets.step_goal,
    })
    .eq('user_id', user.id)
    .eq('log_date', todayLocalDate());

  return { ok: true };
}

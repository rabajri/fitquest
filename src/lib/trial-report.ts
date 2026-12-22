import { buildMonthReport, type MonthReport, type ReportDay } from '@/engine';
import { type DayLog, exercisesDone, fetchDays } from '@/lib/day-history';
import { supabase } from '@/lib/supabase';

function toReportDay(log: DayLog): ReportDay {
  return {
    date: log.log_date,
    calorieTarget: log.calorie_target,
    calorieLogged: log.calorie_logged,
    proteinTarget: log.protein_target,
    proteinLogged: log.protein_logged,
    fatTarget: log.fat_target,
    fatLogged: log.fat_logged,
    carbTarget: log.carb_target,
    carbLogged: log.carb_logged,
    waterTarget: log.water_target_liters,
    waterLogged: log.water_logged_liters,
    stepsTarget: log.steps_target,
    stepsLogged: log.steps_logged,
    mealsLogged: log.meals_logged,
    sleepHours: log.sleep_hours,
    exercisesDone: exercisesDone(log),
    moodRating: log.mood_rating,
    habitDone: log.habit_done,
  };
}

/** The month from `from` to `to` (inclusive) in numbers, for the Trial report. */
export async function fetchMonthReport(planId: string, from: string, to: string): Promise<MonthReport> {
  const [days, { data: plan, error }] = await Promise.all([
    fetchDays(from, to),
    supabase.from('user_plans').select('wants_workout, selected_days').eq('id', planId).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  return buildMonthReport({
    from,
    to,
    days: days.map(toReportDay),
    wantsWorkout: !!plan?.wants_workout,
    workoutDays: plan?.selected_days ?? [],
  });
}

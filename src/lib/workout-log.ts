import { applySwaps, type ExerciseSwaps, type TodayWorkout, workoutForDate } from '@/engine';
import { supabase } from '@/lib/supabase';

/** The Gym Setup answers that shape today's workout. */
export type WorkoutSetup = {
  wants_workout: boolean | null;
  selected_days: string[] | null;
  session_duration_minutes: number | null;
  target_muscles: string[] | null;
  equipment: string[] | null;
  machine_types: string[] | null;
};

export const WORKOUT_SETUP_COLUMNS =
  'wants_workout, selected_days, session_duration_minutes, target_muscles, equipment, machine_types';

/**
 * Today's workout for this plan, or null if the user chose step tracking instead.
 * Pass today's swaps to get the list as the user changed it.
 */
export function todayWorkout(
  setup: WorkoutSetup,
  date = new Date(),
  swaps?: ExerciseSwaps | null
): TodayWorkout | null {
  const planned = plannedWorkout(setup, date);
  if (!planned || planned.kind !== 'workout' || !swaps) return planned;
  return { ...planned, exercises: applySwaps(planned.exercises, swaps) };
}

/** Today's workout as planned, before any swaps. */
export function plannedWorkout(setup: WorkoutSetup, date = new Date()): TodayWorkout | null {
  if (!setup.wants_workout) return null;
  return workoutForDate({
    date,
    selectedDays: setup.selected_days ?? [],
    sessionMinutes: setup.session_duration_minutes ?? 45,
    targetMuscles: setup.target_muscles ?? [],
    equipment: { equipment: setup.equipment ?? [], machines: setup.machine_types ?? [] },
  });
}

/** How many of today's exercises are ticked. Ticks for exercises no longer in the plan don't count. */
export function doneCount(workout: TodayWorkout | null, doneIds: string[]): number {
  if (!workout || workout.kind !== 'workout') return 0;
  return workout.exercises.filter((e) => doneIds.includes(e.id)).length;
}

export async function fetchWorkoutSetup(): Promise<WorkoutSetup> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  const { data, error } = await supabase
    .from('user_plans')
    .select(WORKOUT_SETUP_COLUMNS)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('No plan found yet.');
  return data;
}

/** Today's log row, the exercises already ticked and today's swaps. The dashboard creates the row. */
export async function fetchTodayWorkoutLog(
  date: string
): Promise<{ id: string; done: string[]; swaps: ExerciseSwaps }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  const { data, error } = await supabase
    .from('daily_logs')
    .select('id, workout_done, workout_swaps')
    .eq('user_id', user.id)
    .eq('log_date', date)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Today's log isn't ready yet. Open the dashboard first.");
  return { id: data.id, done: data.workout_done ?? [], swaps: (data.workout_swaps as ExerciseSwaps | null) ?? {} };
}

export async function saveWorkoutDone(logId: string, done: string[]): Promise<void> {
  const { error } = await supabase.from('daily_logs').update({ workout_done: done }).eq('id', logId);
  if (error) throw error;
}

export async function saveWorkoutSwaps(logId: string, swaps: ExerciseSwaps): Promise<void> {
  const { error } = await supabase.from('daily_logs').update({ workout_swaps: swaps }).eq('id', logId);
  if (error) throw error;
}

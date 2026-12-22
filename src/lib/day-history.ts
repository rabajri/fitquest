import { addDays, toLocalDate, todayLocalDate } from '@/lib/dates';
import { parseLocalDate } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';

/** One saved day from `daily_logs`, as the history screens show it. */
export type DayLog = {
  log_date: string;
  points_earned: number;
  calorie_target: number | null;
  calorie_logged: number;
  protein_target: number | null;
  protein_logged: number;
  fat_target: number | null;
  fat_logged: number;
  carb_target: number | null;
  carb_logged: number;
  water_target_liters: number | null;
  water_logged_liters: number;
  steps_target: number | null;
  steps_logged: number;
  meals_logged: number;
  sleep_bedtime: string | null;
  sleep_wake_time: string | null;
  sleep_hours: number | null;
  workout_done: string[] | null;
  habit_id: string | null;
  habit_done: boolean;
  mood_rating: number | null;
};

/** A calendar day in the history list. `log` is null when the app wasn't opened that day. */
export type HistoryDay = { date: string; log: DayLog | null };

const DAY_COLUMNS =
  'log_date, points_earned, calorie_target, calorie_logged, protein_target, protein_logged, fat_target, fat_logged, carb_target, carb_logged, water_target_liters, water_logged_liters, steps_target, steps_logged, meals_logged, sleep_bedtime, sleep_wake_time, sleep_hours, workout_done, habit_id, habit_done, mood_rating';

/** How far back the history list goes. */
export const HISTORY_DAYS = 60;

async function currentUserId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  return user.id;
}

function toDayLog(row: Record<string, unknown>): DayLog {
  const n = (key: keyof DayLog) => Number(row[key] ?? 0);
  const maybe = (key: keyof DayLog) => (row[key] == null ? null : Number(row[key]));
  return {
    ...(row as DayLog),
    points_earned: n('points_earned'),
    calorie_target: maybe('calorie_target'),
    calorie_logged: n('calorie_logged'),
    protein_target: maybe('protein_target'),
    protein_logged: n('protein_logged'),
    fat_target: maybe('fat_target'),
    fat_logged: n('fat_logged'),
    carb_target: maybe('carb_target'),
    carb_logged: n('carb_logged'),
    water_target_liters: maybe('water_target_liters'),
    water_logged_liters: n('water_logged_liters'),
    steps_target: maybe('steps_target'),
    steps_logged: n('steps_logged'),
    meals_logged: n('meals_logged'),
    sleep_hours: maybe('sleep_hours'),
    habit_done: !!row.habit_done,
    mood_rating: maybe('mood_rating'),
  };
}

/**
 * Every day from the first saved day (at most HISTORY_DAYS ago) up to today, newest first.
 * Days with no saved log are included, so gaps in the streak are visible.
 */
export async function fetchHistory(): Promise<HistoryDay[]> {
  const today = new Date();
  const from = toLocalDate(addDays(today, -(HISTORY_DAYS - 1)));
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('daily_logs')
    .select(DAY_COLUMNS)
    .eq('user_id', userId)
    .gte('log_date', from)
    .lte('log_date', todayLocalDate())
    .order('log_date', { ascending: false });
  if (error) throw new Error(error.message);

  const logs = (data ?? []).map(toDayLog);
  if (logs.length === 0) return [];
  const byDate = new Map(logs.map((log) => [log.log_date, log]));

  const first = parseLocalDate(logs[logs.length - 1]!.log_date);
  const days: HistoryDay[] = [];
  for (let day = new Date(today); day >= first; day = addDays(day, -1)) {
    const date = toLocalDate(day);
    days.push({ date, log: byDate.get(date) ?? null });
  }
  return days;
}

/** Every saved day from `from` to `to` ("YYYY-MM-DD", inclusive), oldest first. */
export async function fetchDays(from: string, to: string): Promise<DayLog[]> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('daily_logs')
    .select(DAY_COLUMNS)
    .eq('user_id', userId)
    .gte('log_date', from)
    .lte('log_date', to)
    .order('log_date', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toDayLog);
}

/** One day's saved log, or null if nothing was saved that day. */
export async function fetchDay(date: string): Promise<DayLog | null> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('daily_logs')
    .select(DAY_COLUMNS)
    .eq('user_id', userId)
    .eq('log_date', date)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toDayLog(data) : null;
}

/** "Today", "Yesterday", or e.g. "Mon 8 Dec". */
export function dayLabel(date: string): string {
  const today = todayLocalDate();
  if (date === today) return 'Today';
  if (date === toLocalDate(addDays(new Date(), -1))) return 'Yesterday';
  return parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** e.g. "Monday 8 December 2026", for the day screen's title. */
export function longDayLabel(date: string): string {
  return parseLocalDate(date).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Mood faces for ratings 1 (low) to 5 (great). */
export const MOOD_EMOJI = ['😞', '🙁', '😐', '🙂', '😄'];

export function moodEmoji(rating: number | null): string | null {
  return rating ? (MOOD_EMOJI[rating - 1] ?? null) : null;
}

/** Number of exercises ticked that day. */
export function exercisesDone(log: DayLog): number {
  return (log.workout_done ?? []).length;
}

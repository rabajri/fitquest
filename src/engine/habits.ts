import { TASKS } from './constants';

/**
 * The daily habit bank (spec 2.6). One habit is picked each day; it is the third daily task.
 * Injury and allergy filters are in the data already; they switch on once the profile asks about them.
 */

export type HabitTag = 'diet' | 'movement' | 'sleep' | 'mindset';
export type UserPath = 'workout_path' | 'step_path';

export type Habit = {
  id: string;
  text: string;
  excludeIfInjury: string[];
  requiresPath: UserPath | 'any';
  /** 'workout_day' = only on the user's training days. */
  onlyIf: 'workout_day' | null;
  tag: HabitTag;
};

type Row = [id: string, text: string, excludeIfInjury: string[], requiresPath: Habit['requiresPath'], onlyIf: Habit['onlyIf'], tag: HabitTag];

const ROWS: Row[] = [
  ['h1', 'Sleep 7+ hours tonight', [], 'any', null, 'sleep'],
  ['h2', 'No screens 30 min before bed', [], 'any', null, 'sleep'],
  ['h3', 'Eat 1 serving of vegetables today', [], 'any', null, 'diet'],
  ['h4', 'Eat 1 serving of fruit today', [], 'any', null, 'diet'],
  ['h5', 'Drink a glass of water before each meal', [], 'any', null, 'diet'],
  ['h6', 'Take a 10-min walk after your biggest meal', ['leg', 'knee'], 'any', null, 'movement'],
  ['h7', 'Stretch for 5 minutes', ['severe_mobility'], 'any', null, 'movement'],
  ['h8', 'Take the stairs instead of the elevator', ['leg', 'knee'], 'any', null, 'movement'],
  ['h9', 'Do 5 minutes of deep breathing', [], 'any', null, 'mindset'],
  ['h10', "Write down one thing you're grateful for", [], 'any', null, 'mindset'],
  ['h11', "Prep tomorrow's meals or snacks tonight", [], 'any', null, 'diet'],
  ['h12', 'Avoid added sugar in your drinks today', [], 'any', null, 'diet'],
  ['h13', 'Eat slowly: pause between bites', [], 'any', null, 'diet'],
  ['h14', 'Get 10 minutes of natural sunlight', [], 'any', null, 'sleep'],
  ['h15', 'Do a 5-min mobility warm-up before training', ['severe_mobility'], 'workout_path', 'workout_day', 'movement'],
  ['h16', 'Journal for 5 minutes before bed', [], 'any', null, 'mindset'],
  ['h17', 'Limit caffeine after 2 pm', [], 'any', null, 'sleep'],
  ['h18', 'Pack a healthy snack for later', [], 'any', null, 'diet'],
  ['h19', 'Do a 2-min posture check and reset', [], 'any', null, 'movement'],
  ['h20', 'Message a friend or family member', [], 'any', null, 'mindset'],
  ['h21', 'Read 10 minutes instead of scrolling', [], 'any', null, 'mindset'],
  ['h22', 'Try a new vegetable or recipe', [], 'any', null, 'diet'],
  ['h23', 'Take 3 deep breaths before each meal', [], 'any', null, 'mindset'],
  ['h24', "Set out tomorrow's workout clothes", [], 'workout_path', null, 'movement'],
];

export const HABITS: Habit[] = ROWS.map(([id, text, excludeIfInjury, requiresPath, onlyIf, tag]) => ({
  id,
  text,
  excludeIfInjury,
  requiresPath,
  onlyIf,
  tag,
}));

const BY_ID = new Map(HABITS.map((h) => [h.id, h]));

export function habitById(id: string | null | undefined): Habit | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}

/** Habits this user can get today (hard filters from the spec). */
export function eligibleHabits(user: { path: UserPath; isWorkoutDay: boolean; injuries?: string[] }): Habit[] {
  const injuries = user.injuries ?? [];
  return HABITS.filter(
    (h) =>
      !h.excludeIfInjury.some((i) => injuries.includes(i)) &&
      (h.requiresPath === 'any' || h.requiresPath === user.path) &&
      (h.onlyIf !== 'workout_day' || user.isWorkoutDay)
  );
}

/** A number from a date string, so the same day always gives the same pick. */
function seedFrom(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

/**
 * Today's habit: eligible, and not one shown in the last TASKS.habitNoRepeatDays days.
 * If that leaves nothing, the no-repeat rule is dropped rather than showing nothing.
 */
export function pickHabit(input: {
  date: string;
  path: UserPath;
  isWorkoutDay: boolean;
  recentIds: string[];
  injuries?: string[];
}): Habit {
  const eligible = eligibleHabits(input);
  const recent = new Set(input.recentIds.slice(-TASKS.habitNoRepeatDays));
  const fresh = eligible.filter((h) => !recent.has(h.id));
  const pool = fresh.length ? fresh : eligible.length ? eligible : HABITS;
  return pool[seedFrom(input.date) % pool.length]!;
}

/**
 * The three daily tasks (spec 2.6, Category B): water target, today's habit, mood rating.
 * Calories, movement and sleep have their own points and are never tasks.
 */
export function tasksDone(input: {
  waterLiters: number;
  waterTargetLiters: number | null;
  habitDone: boolean;
  mood: number | null;
}): { water: boolean; habit: boolean; mood: boolean; done: number; total: number } {
  const water =
    input.waterTargetLiters !== null && input.waterTargetLiters > 0
      ? input.waterLiters >= input.waterTargetLiters
      : false;
  const habit = input.habitDone;
  const mood = input.mood != null && input.mood > 0;
  return { water, habit, mood, done: [water, habit, mood].filter(Boolean).length, total: TASKS.count };
}

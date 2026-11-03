import { FOCUS, WORKOUT } from './constants';
import { type Equipment, type Exercise, exercisesFor, type Muscle } from './exercises';
import { defaultDayLabels, determineSplitType } from './workout';

/** Same day names the Gym Setup screen saves. */
export const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Muscles trained on each kind of day, most important first. */
const DAY_MUSCLES: Record<string, Muscle[]> = {
  Upper: ['chest', 'back', 'shoulders', 'triceps', 'biceps', 'abs'],
  Lower: ['quads', 'glutes', 'hamstring', 'calf', 'abs'],
  Push: ['chest', 'shoulders', 'triceps', 'abs'],
  Pull: ['back', 'biceps', 'abs'],
  Legs: ['quads', 'glutes', 'hamstring', 'calf'],
};

/** Full-body days always train these, then take turns with the rest so every session differs a little. */
const FULL_BODY_CORE: Muscle[] = ['quads', 'chest', 'back'];
const FULL_BODY_EXTRAS: Muscle[] = ['glutes', 'shoulders', 'hamstring', 'abs', 'triceps', 'biceps', 'calf'];

export type TodayWorkout =
  | { kind: 'rest'; nextDay: string | null }
  | {
      kind: 'workout';
      /** e.g. 'Full Body', 'Upper', 'Push'. */
      label: string;
      /** 1 = the first session of the week. */
      sessionNumber: number;
      sessionsPerWeek: number;
      /** Picked focus muscles that today's session trains. */
      focus: Muscle[];
      exercises: Exercise[];
    };

export function exerciseCount(sessionMinutes: number): number {
  const fromTable = WORKOUT.exercisesForMinutes[sessionMinutes];
  const count = fromTable ?? Math.round(sessionMinutes / WORKOUT.minutesPerExercise);
  return Math.min(Math.max(count, WORKOUT.minExercises), WORKOUT.maxExercises);
}

function rotate<T>(list: T[], by: number): T[] {
  if (list.length === 0) return list;
  const n = ((by % list.length) + list.length) % list.length;
  return [...list.slice(n), ...list.slice(0, n)];
}

function musclesForDay(label: string, sessionIndex: number, count: number): Muscle[] {
  if (label in DAY_MUSCLES) return DAY_MUSCLES[label]!;
  const extrasPerSession = Math.max(count - FULL_BODY_CORE.length, 1);
  return [...FULL_BODY_CORE, ...rotate(FULL_BODY_EXTRAS, sessionIndex * extrasPerSession)];
}

/**
 * The one place that decides today's workout.
 * - Split from the number of training days (full body / upper-lower / push-pull-legs, see workout.ts).
 * - Number of exercises from the session length.
 * - Focus muscles go first and can get a second exercise, but never more than half the session.
 * - Only exercises the user's equipment allows. The same muscle gets a different exercise on different days.
 */
export function workoutForDate(input: {
  date: Date;
  selectedDays: string[];
  sessionMinutes: number;
  targetMuscles: string[];
  equipment: Equipment;
}): TodayWorkout {
  const days = WEEK_DAYS.filter((d) => input.selectedDays.includes(d));
  const todayIndex = input.date.getDay();
  const today = WEEK_DAYS[todayIndex]!;

  if (!days.includes(today)) {
    const next = WEEK_DAYS.map((_, i) => WEEK_DAYS[(todayIndex + 1 + i) % 7]!).find((d) => days.includes(d));
    return { kind: 'rest', nextDay: next ?? null };
  }

  // Focus is handled here, so the split comes from the day count alone
  const split = determineSplitType({ daysPerWeek: days.length, targetMuscles: [] });
  const sessionIndex = days.indexOf(today);
  const labels = defaultDayLabels(split, days.length);
  const label = labels[sessionIndex]!;
  // How many earlier sessions this week had the same name (0 for the first Upper day, 1 for the second)
  const repeatOfLabel = labels.slice(0, sessionIndex).filter((l) => l === label).length;
  const count = exerciseCount(input.sessionMinutes);

  const dayMuscles = musclesForDay(label, sessionIndex, count);
  const focused = input.targetMuscles.filter((m) => m !== FOCUS.fullBodyId);
  const focusToday = dayMuscles.filter((m) => focused.includes(m));
  const others = dayMuscles.filter((m) => !focused.includes(m));

  const focusSlots = Math.min(
    focusToday.length * 2,
    Math.max(Math.floor(count * WORKOUT.maxFocusShare), Math.min(focusToday.length, count))
  );
  const wanted: Muscle[] = [...focusToday, ...focusToday].slice(0, focusSlots);
  // Fill the rest from the other muscles, going round again if there's room
  const fillers = others.length > 0 ? others : dayMuscles;
  for (let i = 0; wanted.length < count && i < fillers.length * 3; i++) {
    wanted.push(fillers[i % fillers.length]!);
  }

  const used = new Set<string>();
  const picked: { exercise: Exercise; round: number }[] = [];
  const timesSeen: Partial<Record<Muscle, number>> = {};
  for (const muscle of wanted) {
    if (picked.length >= count) break;
    const round = timesSeen[muscle] ?? 0;
    timesSeen[muscle] = round + 1;
    const options = exercisesFor(muscle, input.equipment);
    // Swap the top two choices between same-name days for variety (Upper 1 vs Upper 2),
    // but never swap an equipment exercise for a bodyweight one
    const loaded = options.filter((e) => e.needs !== null);
    const pool = loaded.length > 0 ? loaded : options;
    const top = rotate(pool.slice(0, 2), repeatOfLabel);
    const ordered = [...top, ...options.filter((e) => !top.includes(e))];
    const exercise = ordered.find((e) => !used.has(e.id));
    if (!exercise) continue;
    used.add(exercise.id);
    picked.push({ exercise, round });
  }

  // Big muscles first, a muscle's second exercise after every first one, core work last
  const isCore = (e: Exercise) => (e.muscle === 'abs' ? 1 : 0);
  const exercises = picked
    .sort(
      (a, b) =>
        isCore(a.exercise) - isCore(b.exercise) ||
        a.round - b.round ||
        dayMuscles.indexOf(a.exercise.muscle) - dayMuscles.indexOf(b.exercise.muscle)
    )
    .map((p) => p.exercise);

  return {
    kind: 'workout',
    label,
    sessionNumber: sessionIndex + 1,
    sessionsPerWeek: days.length,
    focus: focusToday,
    exercises,
  };
}

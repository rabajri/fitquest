/**
 * Built-in exercise list for today's workout. No AI and no paid service.
 * Within each muscle, exercises are listed best first: the planner takes the first ones the user's equipment allows.
 *
 * `needs` is one item from the Gym Setup screen ('Dumbbells', 'Barbell', 'Resistance Bands')
 * or one machine name ('Leg Press', 'Cable Machine', ...). null means bodyweight, no equipment.
 */

export type Muscle =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'abs'
  | 'quads'
  | 'glutes'
  | 'hamstring'
  | 'calf';

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  abs: 'Core',
  quads: 'Quads',
  glutes: 'Glutes',
  hamstring: 'Hamstrings',
  calf: 'Calves',
};

export type Exercise = {
  id: string;
  name: string;
  muscle: Muscle;
  needs: string | null;
  sets: number;
  /** Reps per set, or a time for holds. */
  reps: string;
  /** One line on how to do it. */
  tip: string;
};

type Row = [id: string, name: string, needs: string | null, reps: string, tip: string];

const BY_MUSCLE: Record<Muscle, Row[]> = {
  chest: [
    ['barbell-bench', 'Barbell bench press', 'Barbell', '8–10', 'Lower the bar to mid-chest, press straight up.'],
    ['machine-chest-press', 'Chest press machine', 'Chest Press', '10–12', 'Handles at chest height, push without locking elbows.'],
    ['db-floor-press', 'Dumbbell floor press', 'Dumbbells', '10–12', 'Lie on the floor, lower until elbows touch, press up.'],
    ['cable-fly', 'Cable chest fly', 'Cable Machine', '12–15', 'Slight bend in the elbows, bring hands together in front.'],
    ['band-chest-fly', 'Band chest fly', 'Resistance Bands', '12–15', 'Band behind you at chest height, bring hands together in front.'],
    ['push-up', 'Push-ups', null, '8–12', 'Body in a straight line. Too hard? Do them on your knees.'],
    ['incline-push-up', 'Incline push-ups', null, '10–15', 'Hands on a table or wall, chest to the edge.'],
  ],
  back: [
    ['lat-pulldown', 'Lat pulldown', 'Lat Pulldown', '10–12', 'Pull the bar to your upper chest, squeeze shoulder blades.'],
    ['cable-row', 'Seated cable row', 'Cable Machine', '10–12', 'Sit tall, pull the handle to your belly.'],
    ['barbell-row', 'Barbell row', 'Barbell', '8–10', 'Hinge forward with a flat back, pull the bar to your belly.'],
    ['db-row', 'One-arm dumbbell row', 'Dumbbells', '10–12 each side', 'Hand and knee on a bench or chair, pull the weight to your hip.'],
    ['band-pull-apart', 'Band pull-apart', 'Resistance Bands', '12–15', 'Arms straight in front, pull the band apart to your chest.'],
    ['superman', 'Superman hold', null, '20–30 s', 'Lie face down, lift arms and legs a little, hold.'],
  ],
  shoulders: [
    ['db-shoulder-press', 'Dumbbell shoulder press', 'Dumbbells', '10–12', 'Press from shoulder height to overhead, ribs down.'],
    ['barbell-ohp', 'Barbell overhead press', 'Barbell', '8–10', 'Squeeze glutes, press the bar straight up past your face.'],
    ['lateral-raise', 'Lateral raise', 'Dumbbells', '12–15', 'Raise arms out to shoulder height, slow on the way down.'],
    ['cable-lateral-raise', 'Cable lateral raise', 'Cable Machine', '12–15', 'Handle across your body, raise to shoulder height.'],
    ['band-shoulder-press', 'Band shoulder press', 'Resistance Bands', '12–15', 'Stand on the band, press overhead.'],
    ['pike-push-up', 'Pike push-ups', null, '6–10', 'Hips high like an upside-down V, lower your head toward the floor.'],
  ],
  biceps: [
    ['db-curl', 'Dumbbell curl', 'Dumbbells', '10–12', 'Elbows by your sides, curl up, lower slowly.'],
    ['barbell-curl', 'Barbell curl', 'Barbell', '10–12', 'No swinging, keep elbows still.'],
    ['cable-curl', 'Cable curl', 'Cable Machine', '12–15', 'Low pulley, curl the bar to your chest.'],
    ['band-curl', 'Band curl', 'Resistance Bands', '12–15', 'Stand on the band, curl up.'],
  ],
  triceps: [
    ['cable-pushdown', 'Cable pushdown', 'Cable Machine', '12–15', 'Elbows by your sides, push the bar down to your thighs.'],
    ['db-overhead-ext', 'Dumbbell overhead extension', 'Dumbbells', '10–12', 'One dumbbell in both hands, lower behind your head.'],
    ['band-overhead-ext', 'Band overhead triceps extension', 'Resistance Bands', '12–15', 'Stand on the band, hands behind your head, straighten your arms up.'],
    ['chair-dip', 'Chair dips', null, '8–12', 'Hands on a chair behind you, bend elbows to 90°.'],
    ['close-push-up', 'Close-grip push-ups', null, '6–10', 'Hands under your shoulders, elbows close to your body.'],
  ],
  abs: [
    ['plank', 'Plank', null, '30–45 s', 'On forearms, body straight, squeeze your belly.'],
    ['dead-bug', 'Dead bug', null, '10 each side', 'On your back, lower opposite arm and leg slowly.'],
    ['cable-crunch', 'Cable crunch', 'Cable Machine', '12–15', 'Kneel, pull the rope down by curling your spine.'],
    ['crunch', 'Crunches', null, '15–20', 'Lift shoulders off the floor, no pulling on the neck.'],
    ['leg-raise', 'Lying leg raise', null, '10–12', 'Lower back pressed to the floor, raise straight legs.'],
  ],
  quads: [
    ['barbell-squat', 'Barbell back squat', 'Barbell', '8–10', 'Bar on upper back, sit down until thighs are level, stand.'],
    ['leg-press', 'Leg press', 'Leg Press', '10–12', 'Feet shoulder-width, lower until knees are at 90°.'],
    ['goblet-squat', 'Goblet squat', 'Dumbbells', '10–12', 'Hold one dumbbell at your chest, squat down.'],
    ['smith-squat', 'Smith machine squat', 'Smith Machine', '10–12', 'Feet a little forward, squat down and up.'],
    ['leg-extension', 'Leg extension', 'Leg Extension', '12–15', 'Straighten your legs, lower slowly.'],
    ['band-squat', 'Band squat', 'Resistance Bands', '12–15', 'Stand on the band, handles at shoulders, squat.'],
    ['bodyweight-squat', 'Bodyweight squat', null, '15–20', 'Arms forward, sit back like onto a chair.'],
    ['walking-lunge', 'Walking lunges', null, '10 each leg', 'Long steps forward, lower the back knee toward the floor.'],
  ],
  glutes: [
    ['hip-thrust', 'Barbell hip thrust', 'Barbell', '10–12', 'Upper back on a bench, drive hips up, squeeze at the top.'],
    ['db-lunge', 'Dumbbell walking lunges', 'Dumbbells', '10 each leg', 'Long steps, back knee nearly touches the floor.'],
    ['cable-kickback', 'Cable glute kickback', 'Cable Machine', '12 each leg', 'Ankle strap, kick the leg straight back.'],
    ['band-kickback', 'Band glute kickback', 'Resistance Bands', '15 each leg', 'On hands and knees, push one foot back and up.'],
    ['glute-bridge', 'Glute bridge', null, '15–20', 'On your back, push hips up, squeeze for a second.'],
  ],
  hamstring: [
    ['barbell-rdl', 'Romanian deadlift', 'Barbell', '8–10', 'Soft knees, push hips back, bar close to your legs.'],
    ['leg-curl', 'Leg curl machine', 'Leg Curl', '10–12', 'Curl your heels toward you, lower slowly.'],
    ['db-rdl', 'Dumbbell Romanian deadlift', 'Dumbbells', '10–12', 'Hinge at the hips with a flat back, feel the stretch.'],
    ['band-good-morning', 'Band good morning', 'Resistance Bands', '12–15', 'Band under feet and behind neck, hinge forward.'],
    ['single-leg-bridge', 'Single-leg glute bridge', null, '10 each leg', 'One foot down, push the hips up through the heel.'],
  ],
  calf: [
    ['smith-calf-raise', 'Smith machine calf raise', 'Smith Machine', '12–15', 'Toes on a plate, rise high, lower slowly.'],
    ['leg-press-calf', 'Calf press on leg press', 'Leg Press', '12–15', 'Only toes on the plate, push with your ankles.'],
    ['db-calf-raise', 'Dumbbell calf raise', 'Dumbbells', '12–15', 'Hold dumbbells, rise onto your toes.'],
    ['calf-raise', 'Standing calf raise', null, '15–20', 'On a step edge if you can, all the way up and down.'],
  ],
};

const SETS = 3;

export const EXERCISES: Exercise[] = (Object.keys(BY_MUSCLE) as Muscle[]).flatMap((muscle) =>
  BY_MUSCLE[muscle].map(([id, name, needs, reps, tip]) => ({ id, name, muscle, needs, sets: SETS, reps, tip }))
);

/** What the user has, from the Gym Setup screen. */
export type Equipment = {
  /** e.g. ['Dumbbells', 'Machines']. Empty means bodyweight only. */
  equipment: string[];
  /** The machines picked under Machines. */
  machines: string[];
};

export function canDo(exercise: Exercise, have: Equipment): boolean {
  if (exercise.needs === null) return true;
  if (have.equipment.includes('Full Gym Access')) return true;
  if (have.equipment.includes(exercise.needs)) return true;
  return have.equipment.includes('Machines') && have.machines.includes(exercise.needs);
}

/** Exercises for one muscle that the user can do, best first. */
export function exercisesFor(muscle: Muscle, have: Equipment): Exercise[] {
  return EXERCISES.filter((e) => e.muscle === muscle && canDo(e, have));
}

const EXERCISE_BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

/** Today's swaps: original exercise id → the one the user picked instead. */
export type ExerciseSwaps = Record<string, string>;

/** Today's list with the user's swaps put in place (same position, same muscle). */
export function applySwaps(exercises: Exercise[], swaps: ExerciseSwaps | null | undefined): Exercise[] {
  if (!swaps) return exercises;
  return exercises.map((e) => {
    const swapped = swaps[e.id] ? EXERCISE_BY_ID.get(swaps[e.id]!) : undefined;
    return swapped && swapped.muscle === e.muscle ? swapped : e;
  });
}

/**
 * The next exercise for the same muscle that the user's equipment allows and isn't already in today's list.
 * Tapping swap again moves on through the list, coming back round to the planned one. Null if there is no other.
 */
export function nextSwap(current: Exercise, todaysIds: string[], have: Equipment): Exercise | null {
  const options = exercisesFor(current.muscle, have).filter(
    (e) => e.id === current.id || !todaysIds.includes(e.id)
  );
  if (options.length < 2) return null;
  const i = options.findIndex((e) => e.id === current.id);
  return options[(i + 1) % options.length]!;
}

/** Records a swap of `fromId` (as shown now) to `toId`, keyed by the originally planned exercise. */
export function recordSwap(swaps: ExerciseSwaps, plannedIds: string[], fromId: string, toId: string): ExerciseSwaps {
  const original = plannedIds.includes(fromId)
    ? fromId
    : (Object.keys(swaps).find((key) => swaps[key] === fromId) ?? fromId);
  const next = { ...swaps };
  if (toId === original) delete next[original];
  else next[original] = toId;
  return next;
}

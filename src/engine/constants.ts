/**
 * Tunable knobs for the whole coach. Change numbers here — not in screens.
 * Formulas in the other engine files import these values.
 */

import type { ActivityLevel, DailyActivity, ExperienceLevel, RankId } from './types';

/** Rank scoring uses each marker's own attainment. The cumulative path is visual only. */
export const RANK_USES_CUMULATIVE_PROGRESS = false;

export const KCAL_PER_KG = 7700;

/** Heights outside this range are rejected at onboarding (always in cm). */
export const HEIGHT_LIMITS_CM = {
  min: 120,
  max: 230,
} as const;

/** Ages outside this range are rejected at onboarding. The calorie formulas are for adults, not children. */
export const AGE_LIMITS = {
  min: 16,
  max: 100,
} as const;

/** Body weights outside this range are rejected at onboarding (always in kg). */
export const WEIGHT_LIMITS_KG = {
  min: 30,
  max: 300,
} as const;

/** Training days per week → activity level. 0 days is sedentary. (The spec's ranges overlap at 3 days; 3 counts as light.) */
export const ACTIVITY_BY_DAYS = {
  lightMaxDays: 3,
  moderateMaxDays: 5,
} as const;

/**
 * A typical day outside the gym, as the starting activity level.
 * Gym days then move it up (see activityLevel in plan.ts), never past 'heavy'.
 * Users who haven't answered count as 'sitting', which gives the same result as before this question existed.
 */
export const DAILY_ACTIVITY_BASE: Record<DailyActivity, ActivityLevel> = {
  sitting: 'sedentary',
  some_standing: 'light',
  mostly_standing: 'moderate',
  physical: 'heavy',
};

/** Session lengths offered on the Gym Setup screen (minutes). */
export const SESSION_MINUTES_OPTIONS = [30, 45, 60, 90] as const;

/**
 * Body zones for the "where do you want to focus?" picker at onboarding.
 * A zone groups the spec's muscle groups so the picker stays short.
 * `size` decides recovery time (large 48-72 h, medium 48 h, small 24-48 h, core 24 h).
 */
export const BODY_ZONES = [
  { id: 'shoulders', label: 'Shoulders', size: 'medium', muscles: ['shoulders'] },
  { id: 'chest', label: 'Chest', size: 'large', muscles: ['chest'] },
  { id: 'arms', label: 'Arms', size: 'small', muscles: ['biceps', 'triceps'] },
  { id: 'core', label: 'Core', size: 'core', muscles: ['abs'] },
  { id: 'quads', label: 'Quads', size: 'large', muscles: ['quads'] },
  { id: 'back', label: 'Back', size: 'large', muscles: ['back'] },
  { id: 'glutes', label: 'Glutes', size: 'large', muscles: ['glutes'] },
  { id: 'hamstrings', label: 'Hamstrings', size: 'medium', muscles: ['hamstring'] },
  { id: 'calves', label: 'Calves', size: 'small', muscles: ['calf'] },
] as const;

/** Focus choices at onboarding. Picking none, or "Full body", means no muscle focus. Any number of zones can be picked. */
export const FOCUS = {
  /** The value stored when the user wants no specific focus. Same value workout.ts expects. */
  fullBodyId: 'full_body',
} as const;

/** Every trained muscle gets this many sessions a week (spec 2.5). Spare days become full-body days. */
export const MUSCLE_FREQUENCY = {
  minPerWeek: 2,
  maxPerWeek: 3,
} as const;

/** Quick-log buttons on the dashboard. */
export const LOGGING = {
  waterStepLiters: 0.25,
  maxMealsCounted: 5,
  waterCountsAtShare: 0.5,
  waterFullShare: 1,
} as const;

/** Milestones: how long one marker (one "month") lasts. */
export const MILESTONES = {
  daysPerMarker: 30,
} as const;

/**
 * Monthly Trial bands. Each number is the attainment % where that band STARTS.
 * Below veryLowFrom (negative progress) counts as regression.
 */
export const TRIAL_BANDS = {
  veryLowFrom: 0,
  lowFrom: 30,
  holdFrom: 50,
  rankUpFrom: 70,
  strongRankUpFrom: 90,
  overperformingFrom: 150,
} as const;

export const WEIGHT_LOSS = {
  /** Hard fail if the deadline implies more than this % of body weight per week. */
  maxPercentPerWeek: 0.01,
  /** Never go below this many kcal/day. */
  calorieFloor: 1200,
  /** Never go below this fraction of BMR. */
  bmrFloorMultiplier: 0.85,
  /** Later months get a smaller slice of the remaining goal. */
  shrinkRate: 0.9,
} as const;

export const MUSCLE_GAIN = {
  shrinkRate: 0.75,
  /** Surplus is capped so extra calories are less likely to become fat. */
  maxTdeeMultiplier: 1.2,
  maxPercentPerMonth: {
    beginner: 0.01,
    intermediate: 0.005,
    advanced: 0.0025,
  } satisfies Record<ExperienceLevel, number>,
} as const;

/**
 * Muscle-gain Path B (weight + waist, no body-fat %):
 * if the waist grew, some of the scale gain is treated as fat, not muscle.
 *
 * "Small" vs "large" was missing a number in the spec. These cm cutoffs
 * are the definition — change them here if they feel too strict.
 */
export const WAIST_CHANGE_CM = {
  /** Waist same or smaller → count 100% of weight gain. */
  noneMax: 0,
  /** Above none, up to this → count 70% of weight gain. */
  smallMax: 2,
  noneMultiplier: 1,
  smallMultiplier: 0.7,
  /** Waist grew more than smallMax → count 40% of weight gain. */
  largeMultiplier: 0.4,
} as const;

export const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  heavy: 1.725,
};

export const PROTEIN_G_PER_KG = {
  lose_weight: {
    sedentary: 1.2,
    light: 1.4,
    moderate: 1.6,
    heavy: 1.6,
  } satisfies Record<ActivityLevel, number>,
  gain_muscle: {
    beginner: 1.6,
    intermediate: 1.8,
    advanced: 2.2,
  } satisfies Record<ExperienceLevel, number>,
} as const;

export const FAT = {
  tdeeFraction: 0.25,
  minGramsPerKg: 0.8,
} as const;

export const WATER = {
  litersPerKg: 0.033,
  extraLitersPer30MinWorkout: 0.35,
} as const;

export const STEPS = {
  kcalPerStepPerKg: 0.0005,
  minGoal: 5000,
  maxGoal: 12000,
  /** Share of the daily deficit that steps are asked to cover when there is no workout plan. */
  deficitContribution: 0.3,
} as const;

export const POINTS = {
  calorieMax: 20, movementMax: 20, taskMax: 20, sleepMax: 20,
  loggingPerItem: 1, loggingMax: 10,
  streakCapPoints: 30, goodDayBase: 56,
  closeBand: 0.1, steepBand: 0.25, zeroBand: 0.4,
} as const;

/**
 * Sleep quest. The spec recommends 7–9 hours a night, so that whole range earns full points.
 * Below it, points fall in a straight line to 0 at zeroBelow hours; above it, to 0 at zeroAbove hours.
 * Times are local "HH:MM". Last night's sleep is logged on the day you wake up.
 */
export const SLEEP = {
  fullFromHours: 7,
  fullToHours: 9,
  zeroBelowHours: 4,
  zeroAboveHours: 12,
  defaultBedtime: '23:00',
  defaultWakeTime: '07:00',
  /** Anything longer is treated as a typo (e.g. AM/PM mixed up). */
  maxHours: 16,
} as const;

/** Streak rules. A streak day needs at least minItemsPerDay logged items. */
export const STREAK = {
  minItemsPerDay: 2,
  freeMissWindowDays: 7,
  freeMissesPerWindow: 1,
} as const;

export const RANK_ORDER: RankId[] = [
  'recruit',
  'trainee',
  'athlete',
  'warrior',
  'elite',
  'legend',
];

export const RANK_LABEL: Record<RankId, string> = {
  recruit: 'Recruit',
  trainee: 'Trainee',
  athlete: 'Athlete',
  warrior: 'Warrior',
  elite: 'Elite',
  legend: 'Legend',
};

export const XP = {
  /** XP needed to reach `level` from level 1: 100 * (level-1) * level */
  toReachLevel: (level: number) => 100 * (level - 1) * level,
  trial: {
    overperforming: 300,
    strong: 300,
    rankUp: 150,
    hold: 50,
    low: 0,
    veryLow: 0,
    regression: 0,
  },
} as const;

/** How the food quest's 20 points are split. These must add up to POINTS.calorieMax. */
export const FOOD_POINTS = {
  calories: 10,
  protein: 6,
  fat: 2,
  carbs: 2,
} as const;
/** Today's workout. Change the numbers here. */
export const WORKOUT = {
  /** How many exercises fit in a session of this many minutes (warm-up and rest included). */
  exercisesForMinutes: { 30: 4, 45: 5, 60: 6, 90: 8 } as Record<number, number>,
  /** Used for a session length not in the table above: one exercise per this many minutes. */
  minutesPerExercise: 10,
  minExercises: 3,
  maxExercises: 8,
  /** Most of a session can go to focus muscles, but never more than this share. */
  maxFocusShare: 0.5,
  /** Rest days are part of the plan, so they earn the full movement points. */
  restDayEarnsFullPoints: true,
  /** Rest timer between sets, in seconds, and how much the +/- buttons change it. */
  restSeconds: 60,
  restStepSeconds: 15,
} as const;

export const WEIGH_IN = {
  /** A weigh-in is asked for once a week. */
  everyDays: 7,
  /** The on-track check waits this long after the start, so early water loss doesn't fool it. */
  onTrackAfterDays: 14,
  /** Within this many kg of the planned weight counts as on track (normal day-to-day ups and downs). */
  onTrackToleranceKg: 0.75,
} as const;

/** Daily tasks (spec 2.6): water target, one healthy habit, mood rating. Together worth POINTS.taskMax. */
export const TASKS = {
  count: 3,
  /** A habit isn't shown again within this many days. */
  habitNoRepeatDays: 5,
  /** Mood is rated 1 (low) to 5 (great). */
  moodMax: 5,
} as const;

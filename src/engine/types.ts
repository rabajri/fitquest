export type GoalType = 'lose_weight' | 'gain_muscle';
export type Sex = 'male' | 'female';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'heavy';
/** How active a normal day is, outside the gym (asked at onboarding). */
export type DailyActivity = 'sitting' | 'some_standing' | 'mostly_standing' | 'physical';
export type SplitType = 'full_body' | 'upper_lower' | 'push_pull_legs' | 'muscle_focus';

export type RankId =
  | 'recruit'
  | 'trainee'
  | 'athlete'
  | 'warrior'
  | 'elite'
  | 'legend';

export type TrialBand =
  | 'regression'
  | 'very_low'
  | 'low'
  | 'hold'
  | 'rank_up'
  | 'strong_rank_up'
  | 'overperforming';

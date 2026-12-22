import type { ExperienceLevel } from '@/engine';
import { supabase } from '@/lib/supabase';

/**
 * "More about you": optional answers that make the plan safer and more personal.
 * Each one is used by the app (injuries filter daily habits, experience will set workout
 * difficulty, diet and allergies shape food ideas, motivation personalises the monthly message).
 * Editing them never calls the AI; it reads them once a month at the Monthly Trial.
 * A list answer of ['none'] means "answered: nothing"; null means not answered yet.
 */

export const NONE = 'none';

type Choice<T extends string = string> = { id: T; label: string };

export const INJURY_OPTIONS: Choice[] = [
  { id: NONE, label: 'None' },
  { id: 'knee', label: 'Knee' },
  { id: 'leg', label: 'Leg or ankle' },
  { id: 'back', label: 'Back' },
  { id: 'shoulder', label: 'Shoulder' },
  { id: 'wrist', label: 'Wrist or elbow' },
  { id: 'severe_mobility', label: 'Limited mobility' },
];

export const EXPERIENCE_OPTIONS: (Choice<ExperienceLevel> & { hint: string })[] = [
  { id: 'beginner', label: 'Beginner', hint: 'New to training, or back after a long break' },
  { id: 'intermediate', label: 'Intermediate', hint: 'Training regularly for 6 months or more' },
  { id: 'advanced', label: 'Advanced', hint: 'Training seriously for years' },
];

export const DIET_OPTIONS: Choice[] = [
  { id: 'omnivore', label: 'I eat everything' },
  { id: 'pescatarian', label: 'Pescatarian' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
];

export const ALLERGY_OPTIONS: Choice[] = [
  { id: NONE, label: 'None' },
  { id: 'nuts', label: 'Nuts' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'gluten', label: 'Gluten' },
  { id: 'eggs', label: 'Eggs' },
  { id: 'shellfish', label: 'Shellfish' },
  { id: 'soy', label: 'Soy' },
];

export const MOTIVATION_OPTIONS: Choice[] = [
  { id: 'health', label: '❤️ Better health' },
  { id: 'confidence', label: '✨ Feel confident' },
  { id: 'energy', label: '⚡ More energy' },
  { id: 'clothes', label: '👕 Fit my clothes' },
  { id: 'event', label: '📅 A big event' },
  { id: 'family', label: '👨‍👩‍👧 For my family' },
];

export type AboutYou = {
  injuries: string[] | null;
  experience_level: ExperienceLevel | null;
  diet: string | null;
  allergies: string[] | null;
  motivation: string | null;
  about_you_dismissed: boolean;
};

export const ABOUT_YOU_COLUMNS = 'injuries, experience_level, diet, allergies, motivation, about_you_dismissed';

/** The four questions the dashboard card counts. */
export const ABOUT_YOU_TOTAL = 4;

export function aboutYouDone(a: AboutYou | null): number {
  if (!a) return 0;
  return [
    a.injuries !== null,
    a.experience_level !== null,
    a.diet !== null && a.allergies !== null,
    a.motivation !== null,
  ].filter(Boolean).length;
}

/** Real injuries only (without "none"), for the habit and exercise filters. */
export function injuryIds(a: Pick<AboutYou, 'injuries'> | null): string[] {
  return (a?.injuries ?? []).filter((id) => id !== NONE);
}

/** Labels for a list answer, e.g. "Knee, Back", or "None". */
export function choiceLabels(options: Choice[], ids: string[] | null): string | null {
  if (ids === null) return null;
  return ids.map((id) => options.find((o) => o.id === id)?.label ?? id).join(', ') || 'None';
}

export function choiceLabel(options: Choice[], id: string | null): string | null {
  return options.find((o) => o.id === id)?.label ?? null;
}

/** Tapping a list option: "None" clears the rest, anything else clears "None". */
export function toggleChoice(current: string[] | null, id: string): string[] {
  if (id === NONE) return [NONE];
  const list = (current ?? []).filter((x) => x !== NONE);
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

async function currentUserId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in.');
  return user.id;
}

export async function fetchAboutYou(): Promise<AboutYou | null> {
  const userId = await currentUserId();
  const { data, error } = await supabase.from('user_profiles').select(ABOUT_YOU_COLUMNS).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...(data as AboutYou), about_you_dismissed: !!data.about_you_dismissed } : null;
}

export async function saveAboutYou(changes: Partial<AboutYou>): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from('user_profiles').update(changes).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

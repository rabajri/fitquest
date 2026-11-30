import type { DailyActivity } from '@/engine';

/** The "typical day" choices, shown at onboarding and in the profile. */
export const DAILY_ACTIVITY_OPTIONS: { id: DailyActivity; label: string; examples: string }[] = [
  { id: 'sitting', label: 'Mostly sitting', examples: 'Desk job, studying, driving' },
  { id: 'some_standing', label: 'On my feet some of the day', examples: 'Teacher, errands, housework' },
  { id: 'mostly_standing', label: 'On my feet most of the day', examples: 'Nurse, waiter, shop work' },
  { id: 'physical', label: 'Physical work', examples: 'Building, farming, carrying loads' },
];

export function dailyActivityLabel(id: string | null | undefined): string | null {
  return DAILY_ACTIVITY_OPTIONS.find((o) => o.id === id)?.label ?? null;
}

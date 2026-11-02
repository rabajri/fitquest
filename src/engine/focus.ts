import { BODY_ZONES, FOCUS } from './constants';

/** The id of one tappable body zone, e.g. 'chest'. */
export type BodyZoneId = (typeof BODY_ZONES)[number]['id'];

/**
 * Turns the zones a user tapped into the muscle list the workout planner expects.
 * No zones picked means "no specific focus", which is stored as ['full_body'].
 *
 * Example: ['arms', 'core'] → ['biceps', 'triceps', 'abs'].
 */
export function musclesForZones(zoneIds: string[]): string[] {
  const muscles = BODY_ZONES.filter((zone) => zoneIds.includes(zone.id)).flatMap((zone) => [
    ...zone.muscles,
  ]);
  return muscles.length > 0 ? muscles : [FOCUS.fullBodyId];
}

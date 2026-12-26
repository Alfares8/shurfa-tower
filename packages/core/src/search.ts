import type { Flat, Rooms } from './flats.ts';
import { sunOnBalcony, type Season, type Span } from './sun.ts';

export type SunWish = 'morning' | 'evening';

export interface Wishes {
  /** Any of these sizes; empty means all. */
  readonly rooms: readonly Rooms[];
  readonly maxPrice: number;
  readonly sun: SunWish | null;
}

const MORNING: Span = { start: 0, end: 11 * 60 };
const EVENING: Span = { start: 16 * 60, end: 24 * 60 };
/** Less than this is a ray of light, not a sunny balcony. */
const ENOUGH = 60;

const shared = (spans: readonly Span[], part: Span): number =>
  spans.reduce((sum, { start, end }) => sum + Math.max(0, Math.min(end, part.end) - Math.max(start, part.start)), 0);

const cache = new Map<string, readonly Span[]>();

/** sunOnBalcony, worked out once per flat and season. */
export function sunHours(flat: Flat, season: Season): readonly Span[] {
  const key = `${flat.id} ${season}`;
  const known = cache.get(key) ?? sunOnBalcony(flat, season);
  cache.set(key, known);
  return known;
}

export function matches(flat: Flat, { rooms, maxPrice, sun }: Wishes, season: Season): boolean {
  if (rooms.length > 0 && !rooms.includes(flat.rooms)) return false;
  if (flat.price > maxPrice) return false;
  return sun === null || shared(sunHours(flat, season), sun === 'morning' ? MORNING : EVENING) >= ENOUGH;
}

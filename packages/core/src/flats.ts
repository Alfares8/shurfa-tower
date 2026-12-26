import { balconyDepth, CORE, FLOORS, frontAt, PERIMETER, type Point } from './tower.ts';

export const VIEWS = ['sea', 'bay', 'city', 'beach'] as const;
export type View = (typeof VIEWS)[number];
export type Rooms = 1 | 2 | 3 | 4;

/** One flat. `from` and `to` are the ends of its front, in metres along the outside of the tower. */
export interface Flat {
  /** Floor and letter, for example "7C". */
  readonly id: string;
  readonly index: number;
  readonly floor: number;
  readonly rooms: Rooms;
  readonly from: number;
  readonly to: number;
  readonly area: number;
  readonly balcony: number;
  readonly views: readonly View[];
  /** Whole euros. */
  readonly price: number;
}

const QUARTER = PERIMETER / 4;
/** Half the width of a flat between two corner flats. */
const MIDDLE = 7;

/** Ends of the fronts on one floor: small flats at the bottom, whole corners at the top. */
function cuts(floor: number): readonly number[] {
  const north = QUARTER;
  const east = 2 * QUARTER;
  const south = 3 * QUARTER;
  if (floor <= 4) return [0, MIDDLE, north, east - MIDDLE, east, east + MIDDLE, south, PERIMETER - MIDDLE];
  if (floor <= 10) return [-MIDDLE, MIDDLE, north, east - MIDDLE, east + MIDDLE, south];
  return [0, north, east, south];
}

const steps = (from: number, to: number, count: number): readonly number[] =>
  Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);

/** The point on the corridor wall that belongs to a point on the front. */
function corridorAt(s: number): Point {
  const { x, z, nx } = frontAt(s);
  if (nx !== 0) return { x: Math.sign(nx) * CORE.x, z: Math.min(Math.max(z, -CORE.z), CORE.z) };
  return { x: Math.min(Math.max(x, -CORE.x), CORE.x), z: Math.sign(z) * CORE.z };
}

/** Outline of the rooms: along the front, then back along the corridor. */
export function planOf({ from, to }: Pick<Flat, 'from' | 'to'>): readonly Point[] {
  const front = steps(from, to, 48).map((s) => frontAt(s));
  const start = corridorAt(from);
  const end = corridorAt(to);
  const turnsCorner = start.x !== end.x && start.z !== end.z;
  const corner = Math.abs(start.x) === CORE.x ? { x: start.x, z: end.z } : { x: end.x, z: start.z };
  return [...front, end, ...(turnsCorner ? [corner] : []), start];
}

/** Outline of the balcony: along the front, then back along its edge. */
export function balconyOf({ from, to, floor }: Pick<Flat, 'from' | 'to' | 'floor'>): readonly Point[] {
  const along = steps(from, to, 48);
  const edge = along.map((s) => {
    const { x, z, nx, nz } = frontAt(s);
    const depth = balconyDepth(s, floor);
    return { x: x + nx * depth, z: z + nz * depth };
  });
  return [...along.map((s) => frontAt(s)), ...edge.reverse()];
}

export function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  points.forEach((a, index) => {
    const b = points[(index + 1) % points.length] as Point;
    sum += a.x * b.z - b.x * a.z;
  });
  return Math.abs(sum) / 2;
}

function viewsOf(from: number, to: number): readonly View[] {
  const seen = new Set<View>();
  for (const s of steps(from, to, 24)) {
    const { nx, nz } = frontAt(s);
    if (nx < -0.9) seen.add('sea');
    if (nx > 0.9) seen.add('city');
    if (nz < -0.9) seen.add('bay');
    if (nz > 0.9) seen.add('beach');
  }
  return VIEWS.filter((view) => seen.has(view));
}

function roomsOf(area: number): Rooms {
  if (area < 70) return 1;
  if (area < 120) return 2;
  return area < 165 ? 3 : 4;
}

function priceOf(area: number, balcony: number, floor: number, views: readonly View[]): number {
  const perMetre = 3_400 + floor * 85 + (views.includes('sea') ? 700 : 0) + (views.length > 1 ? 150 : 0);
  return Math.round(((area + balcony * 0.35) * perMetre) / 500) * 500;
}

const round = (value: number): number => Math.round(value * 10) / 10;

export const FLATS: readonly Flat[] = Array.from({ length: FLOORS }, (_, index) => index + 1)
  .flatMap((floor) => {
    const ends = cuts(floor);
    return ends.map((from, index) => {
      const to = ends[index + 1] ?? (ends[0] as number) + PERIMETER;
      const area = round(polygonArea(planOf({ from, to })));
      const balcony = round(polygonArea(balconyOf({ from, to, floor })));
      const views = viewsOf(from, to);
      return {
        id: `${floor}${String.fromCharCode(65 + index)}`,
        floor,
        rooms: roomsOf(area),
        from,
        to,
        area,
        balcony,
        views,
        price: priceOf(area, balcony, floor, views),
      };
    });
  })
  .map((flat, index) => ({ ...flat, index }));

const byId = new Map(FLATS.map((flat) => [flat.id, flat]));
export const findFlat = (id: string): Flat | null => byId.get(id) ?? null;

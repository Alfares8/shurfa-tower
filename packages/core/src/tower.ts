/**
 * The shape of the tower, as formulas. The 3D model, the floor plans, the areas and the hours of
 * sun are all worked out from here, so they always describe the same building.
 *
 * Metres. x points east, z points south, floors are numbered from 1.
 */
export interface Point {
  readonly x: number;
  readonly z: number;
}

/** A point on the glass front together with the direction it faces. */
export interface FrontPoint extends Point {
  readonly nx: number;
  readonly nz: number;
}

export const FLOORS = 12;
export const FLOOR_HEIGHT = 3.2;
export const SLAB = 0.28;
/** Height of the first residential floor above the quay. */
export const LOBBY = 5.4;

const HALF_X = 10;
const HALF_Z = 23;
const CORNER = 4.5;
const FLAT_X = HALF_X - CORNER;
const FLAT_Z = HALF_Z - CORNER;
const ARC = (CORNER * Math.PI) / 2;

/** Length of the glass front around one floor. */
export const PERIMETER = 4 * (FLAT_X + FLAT_Z + ARC);

/** Corridor and lifts in the middle of the floor. */
export const CORE = { x: 2.5, z: 13 } as const;

export const floorLevel = (floor: number): number => LOBBY + (floor - 1) * FLOOR_HEIGHT;

const wrap = (s: number): number => ((s % PERIMETER) + PERIMETER) % PERIMETER;

/** Walks along the front, clockwise as seen on a map, starting in the middle of the west side. */
export function frontAt(distance: number): FrontPoint {
  let s = wrap(distance);
  const straight = (length: number, point: (t: number) => FrontPoint): FrontPoint | null => {
    if (s < length) return point(s);
    s -= length;
    return null;
  };
  const corner = (x: number, z: number, from: number): FrontPoint | null =>
    straight(ARC, (t) => {
      const angle = from + t / CORNER;
      const nx = Math.cos(angle);
      const nz = Math.sin(angle);
      return { x: x + CORNER * nx, z: z + CORNER * nz, nx, nz };
    });
  return (
    straight(FLAT_Z, (t) => ({ x: -HALF_X, z: -t, nx: -1, nz: 0 })) ??
    corner(-FLAT_X, -FLAT_Z, Math.PI) ??
    straight(2 * FLAT_X, (t) => ({ x: -FLAT_X + t, z: -HALF_Z, nx: 0, nz: -1 })) ??
    corner(FLAT_X, -FLAT_Z, 1.5 * Math.PI) ??
    straight(2 * FLAT_Z, (t) => ({ x: HALF_X, z: -FLAT_Z + t, nx: 1, nz: 0 })) ??
    corner(FLAT_X, FLAT_Z, 0) ??
    straight(2 * FLAT_X, (t) => ({ x: FLAT_X - t, z: HALF_Z, nx: 0, nz: 1 })) ??
    corner(-FLAT_X, FLAT_Z, 0.5 * Math.PI) ?? { x: -HALF_X, z: FLAT_Z - s, nx: -1, nz: 0 }
  );
}

/** Where on the front a point lies, and how far outside it is. The opposite of frontAt. */
export function project({ x, z }: Point): { readonly s: number; readonly distance: number } {
  const cx = Math.min(Math.max(x, -FLAT_X), FLAT_X);
  const cz = Math.min(Math.max(z, -FLAT_Z), FLAT_Z);
  const dx = x - cx;
  const dz = z - cz;
  if (dx === 0 && dz === 0) return { s: 0, distance: -CORNER };
  const angle = Math.atan2(dz, dx);
  const turn = (from: number): number => CORNER * (((angle - from + 4 * Math.PI) % (2 * Math.PI)) as number);
  let s: number;
  if (dx < 0 && dz === 0) s = -cz;
  else if (dx < 0 && dz < 0) s = FLAT_Z + turn(Math.PI);
  else if (dx === 0 && dz < 0) s = FLAT_Z + ARC + FLAT_X + cx;
  else if (dx > 0 && dz < 0) s = FLAT_Z + ARC + 2 * FLAT_X + turn(1.5 * Math.PI);
  else if (dx > 0 && dz === 0) s = 2 * FLAT_Z + 2 * ARC + 2 * FLAT_X + cz;
  else if (dx > 0 && dz > 0) s = 3 * FLAT_Z + 2 * ARC + 2 * FLAT_X + turn(0);
  else if (dx === 0) s = 3 * FLAT_Z + 3 * ARC + 3 * FLAT_X - cx;
  else s = 3 * FLAT_Z + 3 * ARC + 4 * FLAT_X + turn(0.5 * Math.PI);
  return { s: wrap(s), distance: Math.hypot(dx, dz) - CORNER };
}

/** The balconies swell and shrink in a wave that climbs around the tower. */
export function balconyDepth(s: number, floor: number): number {
  const turn = (2 * Math.PI * wrap(s)) / PERIMETER;
  const climb = floor * 0.52;
  return 2.3 + Math.sin(4 * turn + climb) + 0.35 * Math.sin(7 * turn - 0.7 * climb + 1.3);
}

export function balconyEdge(s: number, floor: number): FrontPoint {
  const front = frontAt(s);
  const depth = balconyDepth(s, floor);
  return { ...front, x: front.x + front.nx * depth, z: front.z + front.nz * depth };
}

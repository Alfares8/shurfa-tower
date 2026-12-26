import type { Flat } from './flats.ts';
import { balconyDepth, FLOOR_HEIGHT, FLOORS, frontAt, project, SLAB } from './tower.ts';

/** The tower stands on an invented quay on a real coast, with the open sea in the west. */
export const SITE = { latitude: 25.2, longitude: 55.25, hoursAheadOfUtc: 4 } as const;

export const SEASONS = { winter: '2026-12-21', spring: '2026-03-20', summer: '2026-06-21' } as const;
export type Season = keyof typeof SEASONS;

export interface SunPosition {
  /** Degrees above the horizon; negative at night. */
  readonly altitude: number;
  /** Degrees clockwise from north. */
  readonly azimuth: number;
}

export interface Span {
  /** Minutes after midnight, local time. */
  readonly start: number;
  readonly end: number;
}

const RAD = Math.PI / 180;

/** Low precision formulas of the US Naval Observatory, good to about one minute of arc. */
export function sunPosition(time: number, latitude: number = SITE.latitude, longitude: number = SITE.longitude): SunPosition {
  const days = (time - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
  const anomaly = (357.529 + 0.98560028 * days) * RAD;
  const longitudeOfSun = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = (23.439 - 0.00000036 * days) * RAD;
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitudeOfSun), Math.cos(longitudeOfSun));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitudeOfSun));
  const siderealTime = (18.697374558 + 24.06570982441908 * days) * 15 * RAD;
  const hourAngle = siderealTime + longitude * RAD - rightAscension;
  const phi = latitude * RAD;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle));
  const azimuth = Math.atan2(-Math.sin(hourAngle), Math.tan(declination) * Math.cos(phi) - Math.sin(phi) * Math.cos(hourAngle));
  return { altitude: altitude / RAD, azimuth: (azimuth / RAD + 360) % 360 };
}

/** Where the sun stands above the tower at `minute` after midnight, local time. */
export const sunAt = (season: Season, minute: number): SunPosition =>
  sunPosition(Date.parse(`${SEASONS[season]}T00:00:00Z`) + (minute - SITE.hoursAheadOfUtc * 60) * 60_000);

/** Unit vector towards the sun: x east, y up, z south. */
export function towardsSun({ altitude, azimuth }: SunPosition): { readonly x: number; readonly y: number; readonly z: number } {
  const flat = Math.cos(altitude * RAD);
  return { x: Math.sin(azimuth * RAD) * flat, y: Math.sin(altitude * RAD), z: -Math.cos(azimuth * RAD) * flat };
}

/** The upper edge of the sun touches the horizon, bent by the air. */
const HORIZON = -0.833;

export function daylight(season: Season): Span {
  const crossing = (from: number, to: number): number => {
    let [low, high] = [from, to];
    for (let step = 0; step < 24; step += 1) {
      const middle = (low + high) / 2;
      if (sunAt(season, middle).altitude > HORIZON === sunAt(season, high).altitude > HORIZON) high = middle;
      else low = middle;
    }
    return Math.round((low + high) / 2);
  };
  return { start: crossing(0, 720), end: crossing(720, 1440) };
}

const EYE = 1.1;
const CEILING = FLOOR_HEIGHT - SLAB;
const STRIDE = 0.25;
/** No balcony is deeper, so a ray that has come this far is out in the open. */
const REACH = 9;

/** Follows a ray from a balcony towards the sun: the tower itself or the balcony above may block it. */
function reachesSun(s: number, floor: number, sun: SunPosition): boolean {
  const { x, y, z } = towardsSun(sun);
  const front = frontAt(s);
  const depth = balconyDepth(s, floor) * 0.6;
  const start = { x: front.x + front.nx * depth, z: front.z + front.nz * depth };
  const flat = Math.hypot(x, z);
  const rise = y / flat;
  for (let way = 0; way < REACH; way += STRIDE) {
    const spot = project({ x: start.x + (x / flat) * way, z: start.z + (z / flat) * way });
    if (spot.distance < 0) return false;
    const underSlab = floor < FLOORS && spot.distance < balconyDepth(spot.s, floor + 1);
    if (!underSlab) {
      // Out from under the balcony above. Around the corner the ray could still meet the tower.
      if (EYE + rise * way > CEILING) return floor === FLOORS;
      if (front.nx * x + front.nz * z > 0) return true;
    } else if (EYE + rise * way > CEILING) return false;
  }
  return true;
}

const SAMPLE = 10;

/** When the sun shines onto at least part of the balcony, to the nearest ten minutes. */
export function sunOnBalcony({ from, to, floor }: Pick<Flat, 'from' | 'to' | 'floor'>, season: Season): readonly Span[] {
  const spots = [0.1, 0.3, 0.5, 0.7, 0.9].map((share) => from + (to - from) * share);
  const { start, end } = daylight(season);
  const spans: { start: number; end: number }[] = [];
  for (let minute = Math.ceil(start / SAMPLE) * SAMPLE; minute <= end; minute += SAMPLE) {
    const sun = sunAt(season, minute);
    if (!spots.some((s) => reachesSun(s, floor, sun))) continue;
    const last = spans.at(-1);
    if (last && minute - last.end <= SAMPLE) last.end = minute;
    else spans.push({ start: minute, end: minute });
  }
  return spans.filter((span) => span.end > span.start);
}

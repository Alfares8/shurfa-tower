import { Color, MathUtils } from 'three';

/** The look of the world for one height of the sun. */
export interface Mood {
  /** Sky straight up, half way down, at the horizon opposite the sun and at the horizon below it. */
  readonly zenith: Color;
  readonly high: Color;
  readonly horizon: Color;
  readonly glow: Color;
  readonly sun: Color;
  /** Strength of direct sunlight, or of the moon at night. */
  readonly sunPower: number;
  readonly ambientPower: number;
  readonly water: Color;
  readonly exposure: number;
  /** How strongly lit windows stand out. */
  readonly lamps: number;
  readonly stars: number;
}

type Row = readonly [altitude: number, zenith: string, high: string, horizon: string, glow: string, sun: string, sunPower: number, ambientPower: number, water: string, exposure: number, lamps: number, stars: number];

/** Chosen by eye, from deep night to high noon. Everything in between is blended. */
const ROWS: readonly Row[] = [
  [-18, '#070c20', '#0d1838', '#1a2c54', '#20345e', '#8fa8e0', 0.75, 1.0, '#050c1c', 1.2, 1, 1],
  [-9, '#0c173c', '#212d62', '#3e3f78', '#84496a', '#8fa8e0', 0.55, 1.1, '#08132e', 1.15, 1, 0.8],
  [-4, '#1a2d66', '#4d4b8a', '#836898', '#ea8058', '#ff8f5a', 0, 1.15, '#0f1d42', 1.08, 0.95, 0.25],
  [0, '#294788', '#7c70a4', '#b88ea2', '#ffa05c', '#ff8b48', 1.4, 1.2, '#183260', 1.02, 0.88, 0],
  [5, '#32629f', '#93a3c8', '#dfb09c', '#ffc67c', '#ffae66', 3.4, 1.25, '#1c4c76', 0.98, 0.72, 0],
  [15, '#3277c0', '#86b4de', '#e6d6c0', '#ffe2a6', '#ffd092', 4.3, 1.35, '#1c668c', 0.95, 0.6, 0],
  [40, '#2a70c4', '#76b1e0', '#cfe2ea', '#f2f3ea', '#fff0d8', 4.6, 1.5, '#1b7a9e', 0.9, 0.5, 0],
  [90, '#266ac2', '#6cace0', '#c4dfee', '#e8f2f6', '#ffffff', 4.6, 1.6, '#1a82a6', 0.88, 0.5, 0],
];

interface Step extends Mood {
  readonly altitude: number;
}

const STEPS: readonly Step[] = ROWS.map(([altitude, zenith, high, horizon, glow, sun, sunPower, ambientPower, water, exposure, lamps, stars]) => ({
  altitude,
  zenith: new Color(zenith),
  high: new Color(high),
  horizon: new Color(horizon),
  glow: new Color(glow),
  sun: new Color(sun),
  sunPower,
  ambientPower,
  water: new Color(water),
  exposure,
  lamps,
  stars,
}));

export function moodAt(altitude: number): Mood {
  const last = STEPS.length - 1;
  const next = Math.max(1, STEPS.findIndex((step) => step.altitude >= altitude));
  const upper = STEPS[altitude > (STEPS[last] as Step).altitude ? last : next] as Step;
  const lower = STEPS[STEPS.indexOf(upper) - 1] as Step;
  const t = MathUtils.clamp((altitude - lower.altitude) / (upper.altitude - lower.altitude), 0, 1);
  const color = (key: 'zenith' | 'high' | 'horizon' | 'glow' | 'sun' | 'water'): Color => new Color().lerpColors(lower[key], upper[key], t);
  const number = (key: 'sunPower' | 'ambientPower' | 'exposure' | 'lamps' | 'stars'): number => MathUtils.lerp(lower[key], upper[key], t);
  return {
    zenith: color('zenith'),
    high: color('high'),
    horizon: color('horizon'),
    glow: color('glow'),
    sun: color('sun'),
    water: color('water'),
    sunPower: number('sunPower'),
    ambientPower: number('ambientPower'),
    exposure: number('exposure'),
    lamps: number('lamps'),
    stars: number('stars'),
  };
}

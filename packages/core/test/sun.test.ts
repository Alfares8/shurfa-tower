import { describe, expect, it } from 'vitest';
import { daylight, FLATS, SITE, sunAt, sunOnBalcony, sunPosition, towardsSun, type Season } from '../src/index.ts';

const flat = (id: string) => FLATS.find((candidate) => candidate.id === id)!;
const minutes = (id: string, season: Season): number => sunOnBalcony(flat(id), season).reduce((sum, { start, end }) => sum + end - start, 0);
const highest = (season: Season) =>
  Array.from({ length: 1440 }, (_, minute) => sunAt(season, minute)).reduce((best, sun) => (sun.altitude > best.altitude ? sun : best));

describe('the position of the sun', () => {
  it('reaches the height that latitude and season allow', () => {
    expect(highest('winter').altitude).toBeCloseTo(90 - SITE.latitude - 23.44, 1);
    expect(highest('spring').altitude).toBeCloseTo(90 - SITE.latitude, 0);
    expect(highest('summer').altitude).toBeCloseTo(90 - SITE.latitude + 23.44, 1);
  });

  it('stands in the south at noon in winter', () => {
    expect(highest('winter').azimuth).toBeCloseTo(180, 0);
  });

  it('is overhead at the equator at noon in spring', () => {
    expect(sunPosition(Date.UTC(2026, 2, 20, 12, 7), 0, 0).altitude).toBeGreaterThan(89);
  });

  it('rises in the east and sets in the west in spring', () => {
    const { start, end } = daylight('spring');
    expect(sunAt('spring', start).azimuth).toBeCloseTo(90, 0);
    expect(sunAt('spring', end).azimuth).toBeCloseTo(270, 0);
    expect(end - start).toBeGreaterThan(720);
    expect(end - start).toBeLessThan(730);
  });

  it('gives longer days in summer', () => {
    const length = (season: Season): number => daylight(season).end - daylight(season).start;
    expect(length('summer')).toBeGreaterThan(length('spring'));
    expect(length('spring')).toBeGreaterThan(length('winter'));
  });

  it('points from the tower towards the sun', () => {
    const east = towardsSun({ altitude: 0, azimuth: 90 });
    expect(east.x).toBeCloseTo(1);
    expect(east.z).toBeCloseTo(0);
    expect(towardsSun({ altitude: 0, azimuth: 180 }).z).toBeCloseTo(1);
    expect(towardsSun({ altitude: 90, azimuth: 0 }).y).toBeCloseTo(1);
  });
});

describe('sun on the balcony', () => {
  it('comes in the afternoon on the sea side and in the morning on the city side', () => {
    const sea = sunOnBalcony(flat('7A'), 'spring');
    const city = sunOnBalcony(flat('7D'), 'spring');
    expect(sea[0]!.start).toBeGreaterThan(12 * 60);
    expect(sea.at(-1)!.end).toBeGreaterThan(18 * 60);
    expect(city[0]!.start).toBeLessThan(7 * 60);
    expect(city.at(-1)!.end).toBeLessThan(13 * 60);
  });

  it('is blocked by the balcony above when the sun is high', () => {
    const [span] = sunOnBalcony(flat('7A'), 'spring');
    expect(sunAt('spring', span!.start).altitude).toBeLessThan(65);
  });

  it('lasts longest on a south corner in winter', () => {
    expect(minutes('7F', 'winter')).toBeGreaterThan(minutes('7B', 'winter'));
  });

  it('never leaves daylight', () => {
    for (const season of ['winter', 'spring', 'summer'] as const) {
      const day = daylight(season);
      for (const candidate of FLATS) {
        for (const { start, end } of sunOnBalcony(candidate, season)) {
          expect(start).toBeGreaterThanOrEqual(day.start);
          expect(end).toBeLessThanOrEqual(day.end);
        }
      }
    }
  });
});

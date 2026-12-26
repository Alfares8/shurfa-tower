import { describe, expect, it } from 'vitest';
import { balconyDepth, balconyOf, FLATS, FLOORS, frontAt, PERIMETER, planOf, polygonArea, project } from '../src/index.ts';

const around = Array.from({ length: 500 }, (_, index) => (index / 500) * PERIMETER);

describe('the front', () => {
  it('has no gaps and no kinks', () => {
    around.forEach((s, index) => {
      const a = frontAt(s);
      const b = frontAt(around[index + 1] ?? PERIMETER);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(PERIMETER / 500, 1);
      expect(a.nx * b.nx + a.nz * b.nz).toBeGreaterThan(0.99);
      expect(Math.hypot(a.nx, a.nz)).toBeCloseTo(1, 9);
    });
  });

  it('is found again from any point outside', () => {
    for (const s of around) {
      const { x, z, nx, nz } = frontAt(s);
      const found = project({ x: x + nx * 2.5, z: z + nz * 2.5 });
      expect(found.distance).toBeCloseTo(2.5, 6);
      const difference = Math.abs(found.s - s);
      expect(Math.min(difference, PERIMETER - difference)).toBeLessThan(1e-6);
    }
  });

  it('counts points inside as negative', () => {
    expect(project({ x: 0, z: 0 }).distance).toBeLessThan(0);
    expect(project({ x: -9, z: 5 }).distance).toBeCloseTo(-1, 9);
  });
});

describe('the balconies', () => {
  it('stay between a narrow ledge and a deep terrace', () => {
    for (let floor = 1; floor <= FLOORS; floor += 1) {
      for (const s of around) {
        expect(balconyDepth(s, floor)).toBeGreaterThan(0.9);
        expect(balconyDepth(s, floor)).toBeLessThan(3.7);
      }
    }
  });

  it('close the circle without a step', () => {
    expect(balconyDepth(0, 5)).toBeCloseTo(balconyDepth(PERIMETER, 5), 9);
  });
});

describe('the flats', () => {
  it('have unique names and cover every floor exactly once', () => {
    expect(new Set(FLATS.map(({ id }) => id)).size).toBe(FLATS.length);
    for (let floor = 1; floor <= FLOORS; floor += 1) {
      const onFloor = FLATS.filter((flat) => flat.floor === floor);
      expect(onFloor.reduce((sum, { from, to }) => sum + to - from, 0)).toBeCloseTo(PERIMETER, 9);
    }
  });

  it('fill the floor except for the corridor', () => {
    const plate = polygonArea(around.map((s) => frontAt(s)));
    const rooms = FLATS.filter(({ floor }) => floor === 6).reduce((sum, flat) => sum + polygonArea(planOf(flat)), 0);
    expect(plate - rooms).toBeCloseTo(5 * 26, 0);
  });

  it('offer every size, at sensible areas and prices', () => {
    expect(new Set(FLATS.map(({ rooms }) => rooms))).toEqual(new Set([1, 2, 3, 4]));
    for (const { area, balcony, price, rooms } of FLATS) {
      expect(area / rooms).toBeGreaterThan(40);
      expect(balcony).toBeGreaterThan(5);
      expect(price % 500).toBe(0);
    }
  });

  it('cost more on a higher floor', () => {
    const [low, high] = ['5A', '9A'].map((id) => FLATS.find((flat) => flat.id === id)!);
    expect(high!.area).toBe(low!.area);
    expect(high!.price).toBeGreaterThan(low!.price);
  });

  it('measure the balcony like the drawing shows it', () => {
    const flat = FLATS.find(({ id }) => id === '7B')!;
    expect(polygonArea(balconyOf(flat))).toBeCloseTo(flat.balcony, 1);
  });
});

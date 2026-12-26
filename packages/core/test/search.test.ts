import { describe, expect, it } from 'vitest';
import { FLATS, matches, MemoryStore, reservationSchema, type Wishes } from '../src/index.ts';
import { describeStore } from './store-contract.ts';

const anything: Wishes = { rooms: [], maxPrice: Infinity, sun: null };
const found = (wishes: Partial<Wishes>) => FLATS.filter((flat) => matches(flat, { ...anything, ...wishes }, 'spring'));

describe('matches', () => {
  it('shows everything without wishes', () => {
    expect(found({})).toHaveLength(FLATS.length);
  });

  it('combines sizes and price', () => {
    const flats = found({ rooms: [2, 3], maxPrice: 600_000 });
    expect(flats.length).toBeGreaterThan(0);
    for (const { rooms, price } of flats) {
      expect([2, 3]).toContain(rooms);
      expect(price).toBeLessThanOrEqual(600_000);
    }
  });

  it('finds evening sun on the sea side and morning sun on the city side', () => {
    const evening = found({ sun: 'evening', rooms: [2] });
    const morning = found({ sun: 'morning', rooms: [2] });
    expect(evening.every(({ views }) => views.includes('sea'))).toBe(true);
    expect(morning.every(({ views }) => views.includes('city'))).toBe(true);
    expect(evening.length + morning.length).toBe(FLATS.filter(({ rooms }) => rooms === 2).length);
  });
});

describe('reservationSchema', () => {
  it.each([
    ['a flat that does not exist', { flat: '13A', name: 'Test' }],
    ['a blank name', { flat: '7C', name: '  ' }],
    ['a deadline of its own', { flat: '7C', name: 'Test', until: '2030-01-01' }],
  ])('refuses %s', (_reason, input) => {
    expect(reservationSchema.safeParse(input).success).toBe(false);
  });
});

describeStore('MemoryStore', (sold) => {
  let count = 0;
  return new MemoryStore(sold, () => `reservation-${++count}`);
});

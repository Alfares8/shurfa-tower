import { describe, expect, it } from 'vitest';
import type { ReservationStore } from '../src/index.ts';

const now = new Date('2026-12-26T10:00:00Z');
const later = (hours: number): Date => new Date(now.getTime() + hours * 3_600_000);

/** Every store has to pass the same tests, so the demo behaves exactly like the server. */
export function describeStore(name: string, create: (sold: readonly string[]) => ReservationStore): void {
  describe(name, () => {
    it('holds a flat for two days', () => {
      const store = create(['1A']);
      const reservation = store.reserve({ flat: '7C', name: 'Test' }, now);
      expect(reservation).toMatchObject({ flat: '7C', until: later(48).toISOString() });
      expect([...store.taken(now)].sort()).toEqual(['1A', '7C']);
    });

    it('never gives one flat to two people', () => {
      const store = create(['1A']);
      store.reserve({ flat: '7C', name: 'First' }, now);
      expect(() => store.reserve({ flat: '7C', name: 'Second' }, later(47))).toThrow('taken');
      expect(() => store.reserve({ flat: '1A', name: 'Second' }, now)).toThrow('taken');
    });

    it('frees the flat when the time is up', () => {
      const store = create([]);
      store.reserve({ flat: '7C', name: 'First' }, now);
      expect(store.taken(later(48))).toEqual([]);
      expect(store.reserve({ flat: '7C', name: 'Second' }, later(48)).until).toBe(later(96).toISOString());
    });

    it('frees the flat when it is released', () => {
      const store = create([]);
      const { id } = store.reserve({ flat: '7C', name: 'First' }, now);
      expect(store.release(id)).toBe('7C');
      expect(store.release(id)).toBeNull();
      expect(store.taken(now)).toEqual([]);
    });
  });
}

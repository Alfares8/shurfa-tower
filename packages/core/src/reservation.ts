import { z } from 'zod';
import { findFlat } from './flats.ts';

/** How long a flat is kept for somebody who has not signed yet. */
export const HOLD_HOURS = 48;

/** Strict: a request that brings its own price or deadline is refused, not corrected. */
export const reservationSchema = z.strictObject({
  flat: z.string().refine((id) => findFlat(id) !== null, 'No such flat'),
  name: z.string().trim().min(2).max(60),
});

export type ReservationRequest = z.infer<typeof reservationSchema>;

export interface Reservation {
  readonly id: string;
  readonly flat: string;
  /** ISO time at which the flat becomes free again. */
  readonly until: string;
}

export class FlatTaken extends Error {
  constructor() {
    super('taken');
  }
}

/** What the app needs from storage. The server uses SQLite, the demo and the tests use memory. */
export interface ReservationStore {
  /** Flats that are sold or held at this moment. */
  taken(now: Date): readonly string[];
  /** Throws FlatTaken if the flat is sold or held by somebody else. */
  reserve(request: ReservationRequest, now: Date): Reservation;
  /** Returns the flat that is free again, or null if there was nothing to release. */
  release(id: string): string | null;
}

export const holdUntil = (now: Date): string => new Date(now.getTime() + HOLD_HOURS * 3_600_000).toISOString();

export class MemoryStore implements ReservationStore {
  readonly #sold: ReadonlySet<string>;
  readonly #held = new Map<string, Reservation>();
  readonly #createId: () => string;

  constructor(sold: Iterable<string>, createId: () => string) {
    this.#sold = new Set(sold);
    this.#createId = createId;
  }

  taken(now: Date): readonly string[] {
    const held = [...this.#held.values()].filter(({ until }) => until > now.toISOString()).map(({ flat }) => flat);
    return [...new Set([...this.#sold, ...held])];
  }

  reserve({ flat }: ReservationRequest, now: Date): Reservation {
    if (this.taken(now).includes(flat)) throw new FlatTaken();
    const reservation = { id: this.#createId(), flat, until: holdUntil(now) };
    this.#held.set(reservation.id, reservation);
    return reservation;
  }

  release(id: string): string | null {
    const flat = this.#held.get(id)?.flat ?? null;
    this.#held.delete(id);
    return flat;
  }
}

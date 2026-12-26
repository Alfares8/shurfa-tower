import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { FlatTaken, holdUntil, type Reservation, type ReservationRequest, type ReservationStore } from '@shurfa/core';

/**
 * The flat is the primary key, so the database itself refuses a second reservation. Clearing
 * expired ones and adding the new one happen in one transaction; no second server process can
 * slip in between.
 */
export class SqliteStore implements ReservationStore {
  readonly #db: DatabaseSync;
  readonly #sold: ReadonlySet<string>;

  constructor(file: string, sold: Iterable<string>) {
    this.#sold = new Set(sold);
    this.#db = new DatabaseSync(file);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS reservations (
        flat TEXT PRIMARY KEY,
        id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        until TEXT NOT NULL
      ) STRICT;
    `);
  }

  taken(now: Date): readonly string[] {
    const rows = this.#db.prepare('SELECT flat FROM reservations WHERE until > ?').all(now.toISOString());
    return [...new Set([...this.#sold, ...rows.map((row) => String(row['flat']))])];
  }

  reserve({ flat, name }: ReservationRequest, now: Date): Reservation {
    if (this.#sold.has(flat)) throw new FlatTaken();
    const reservation: Reservation = { id: randomUUID(), flat, until: holdUntil(now) };
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      this.#db.prepare('DELETE FROM reservations WHERE until <= ?').run(now.toISOString());
      this.#db.prepare('INSERT INTO reservations (flat, id, name, until) VALUES (?, ?, ?, ?)').run(flat, reservation.id, name, reservation.until);
      this.#db.exec('COMMIT');
    } catch (error) {
      this.#db.exec('ROLLBACK');
      if (isDuplicate(error)) throw new FlatTaken();
      throw error;
    }
    return reservation;
  }

  release(id: string): string | null {
    const row = this.#db.prepare('DELETE FROM reservations WHERE id = ? RETURNING flat').get(id);
    return row ? String(row['flat']) : null;
  }

  close(): void {
    this.#db.close();
  }
}

const SQLITE_CONSTRAINT_PRIMARYKEY = 1555;
const isDuplicate = (error: unknown): boolean => (error as { errcode?: unknown } | null)?.errcode === SQLITE_CONSTRAINT_PRIMARYKEY;

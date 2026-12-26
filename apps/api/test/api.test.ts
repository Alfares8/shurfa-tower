import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FLATS, type Reservation } from '@shurfa/core';
import { describeStore } from '../../../packages/core/test/store-contract.ts';
import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { SqliteStore } from '../src/sqlite-store.ts';

describeStore('SqliteStore', (sold) => new SqliteStore(':memory:', sold));

describe('SqliteStore', () => {
  it('stops two server processes from selling the same flat', () => {
    const folder = mkdtempSync(join(tmpdir(), 'shurfa-'));
    const [first, second] = [new SqliteStore(join(folder, 'shared.db'), []), new SqliteStore(join(folder, 'shared.db'), [])];
    const now = new Date();
    first.reserve({ flat: '7C', name: 'First' }, now);
    expect(() => second.reserve({ flat: '7C', name: 'Second' }, now)).toThrow('taken');
    expect(second.taken(now)).toEqual(['7C']);
    first.close();
    second.close();
    rmSync(folder, { recursive: true });
  });
});

describe('API', () => {
  let server: Server;
  let base: string;
  let now: Date;

  const start = (writesPerMinute = 100): void => {
    now = new Date('2026-12-26T10:00:00Z');
    const app = createApp({ store: new SqliteStore(':memory:', ['1A']), corsOrigins: ['https://shop.example'], now: () => now, writesPerMinute });
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  const reserve = (body: unknown): Promise<Response> =>
    fetch(`${base}/api/reservations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const taken = async (): Promise<string[]> => (await fetch(`${base}/api/taken`)).json() as Promise<string[]>;

  beforeEach(() => start());
  afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  it('lists all flats', async () => {
    expect(await (await fetch(`${base}/api/flats`)).json()).toHaveLength(FLATS.length);
  });

  it('reserves a flat for two days and shows it as taken, without a name', async () => {
    const response = await reserve({ flat: '7C', name: 'Leyla' });
    expect(response.status).toBe(201);
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ flat: '7C', until: '2026-12-28T10:00:00.000Z' });
    expect(text).not.toContain('Leyla');
    expect((await taken()).sort()).toEqual(['1A', '7C']);
    now = new Date('2026-12-28T10:00:01Z');
    expect(await taken()).toEqual(['1A']);
  });

  it('gives one of twenty simultaneous buyers the flat', async () => {
    const answers = await Promise.all(Array.from({ length: 20 }, () => reserve({ flat: '7C', name: 'Buyer' })));
    const count = (status: number): number => answers.filter((answer) => answer.status === status).length;
    expect([count(201), count(409)]).toEqual([1, 19]);
  });

  it('releases a flat to whoever knows the reservation', async () => {
    const { id } = (await (await reserve({ flat: '7C', name: 'Leyla' })).json()) as Reservation;
    expect((await fetch(`${base}/api/reservations/${crypto.randomUUID()}`, { method: 'DELETE' })).status).toBe(404);
    expect((await fetch(`${base}/api/reservations/${id}`, { method: 'DELETE' })).status).toBe(204);
    expect(await taken()).toEqual(['1A']);
  });

  it.each([
    ['a sold flat', { flat: '1A', name: 'Test' }, 409],
    ['a flat that does not exist', { flat: '99Z', name: 'Test' }, 400],
    ['a price from the buyer', { flat: '7C', name: 'Test', price: 1 }, 400],
    ['a missing name', { flat: '7C' }, 400],
  ])('refuses %s', async (_reason, body, status) => {
    expect((await reserve(body)).status).toBe(status);
  });

  it('answers broken JSON and unknown paths without internals', async () => {
    const broken = await fetch(`${base}/api/reservations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
    expect(broken.status).toBe(400);
    expect(await broken.json()).toEqual({ error: 'invalid_request' });
    expect((await fetch(`${base}/api/nothing`)).status).toBe(404);
  });

  it('limits how often one address can reserve', async () => {
    server.close();
    start(2);
    const statuses = [];
    for (const flat of ['7A', '7B', '7C']) statuses.push((await reserve({ flat, name: 'Test' })).status);
    expect(statuses).toEqual([201, 201, 429]);
  });

  it('sets protective headers and allows only the configured website', async () => {
    const response = await fetch(`${base}/api/health`, { headers: { Origin: 'https://other.example' } });
    expect(response.headers.get('access-control-allow-origin')).not.toBe('https://other.example');
    expect(response.headers.get('x-powered-by')).toBeNull();
    expect(response.headers.get('content-security-policy')).toBeTruthy();
  });

  it('switches the light off on every open page', async () => {
    const stop = new AbortController();
    const stream = await fetch(`${base}/api/taken/events`, { signal: stop.signal });
    let received = '';
    const reading = (async () => {
      for await (const chunk of stream.body!.pipeThrough(new TextDecoderStream())) received += chunk;
    })().catch(() => undefined);
    await vi.waitFor(() => expect(received).toContain('data: ["1A"]'));
    await reserve({ flat: '7C', name: 'Leyla' });
    await vi.waitFor(() => expect(received).toContain('data: ["1A","7C"]'));
    expect(received).not.toContain('Leyla');
    stop.abort();
    await reading;
  });
});

describe('settings', () => {
  it('have sensible defaults and refuse a flat that does not exist', () => {
    expect(loadConfig({})).toMatchObject({ PORT: 4000, SOLD: [], CORS_ORIGINS: ['http://localhost:5173'] });
    expect(loadConfig({ SOLD: '2A, 7C' }).SOLD).toEqual(['2A', '7C']);
    expect(() => loadConfig({ SOLD: '2A,99Z' })).toThrow('does not exist');
  });
});

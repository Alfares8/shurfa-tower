import cors from 'cors';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { FLATS, FlatTaken, reservationSchema, type ReservationStore } from '@shurfa/core';
import { LiveFlats } from './live.ts';

export interface AppOptions {
  readonly store: ReservationStore;
  readonly corsOrigins: readonly string[];
  readonly live?: LiveFlats;
  readonly now?: () => Date;
  /** Reservations and cancellations one address may send per minute. */
  readonly writesPerMinute?: number;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(code);
  }
}

/** Validates untrusted input and turns a failure into a readable 400 answer. */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details = result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
  throw new HttpError(400, 'invalid_request', details);
}

export function createApp({ store, corsOrigins, live = new LiveFlats(), now = () => new Date(), writesPerMinute = 6 }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: [...corsOrigins] }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.get('/api/flats', (_request, response) => {
    response.set('Cache-Control', 'public, max-age=3600').json(FLATS);
  });

  /** Which flats are gone. Never says who has reserved them. */
  app.get('/api/taken', (_request, response) => {
    response.set('Cache-Control', 'no-store').json(store.taken(now()));
  });

  app.get('/api/taken/events', (request, response) => {
    live.listen(request, response, store.taken(now()));
  });

  const limit = rateLimit({ windowMs: 60_000, limit: writesPerMinute, standardHeaders: 'draft-8', legacyHeaders: false });

  app.post('/api/reservations', limit, (request, response) => {
    const reservation = store.reserve(parse(reservationSchema, request.body), now());
    live.send(store.taken(now()));
    response.status(201).json(reservation);
  });

  /** The random id is only known to the person who made the reservation. */
  app.delete('/api/reservations/:id', limit, (request, response) => {
    if (store.release(parse(z.uuid(), request.params['id'])) === null) throw new HttpError(404, 'reservation_not_found');
    live.send(store.taken(now()));
    response.status(204).end();
  });

  app.use(() => {
    throw new HttpError(404, 'not_found');
  });
  app.use(errorHandler);
  return app;
}

/** Known errors keep their status, anything else is logged and answered without internals. */
const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error instanceof FlatTaken) {
    response.status(409).json({ error: 'taken' });
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.code, details: error.details });
    return;
  }
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    response.status(status).json({ error: 'invalid_request' });
    return;
  }
  console.error(error);
  response.status(500).json({ error: 'internal_error' });
};

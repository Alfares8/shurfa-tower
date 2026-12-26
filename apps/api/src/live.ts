import type { Request, Response } from 'express';

const HEARTBEAT = 25_000;

/** Sends the list of taken flats to every open page whenever it changes. */
export class LiveFlats {
  readonly #listeners = new Set<Response>();

  listen(request: Request, response: Response, taken: readonly string[]): void {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    response.write(`retry: 3000\n${message(taken)}`);
    this.#listeners.add(response);
    // Proxies close connections that stay silent.
    const heartbeat = setInterval(() => response.write(': still here\n\n'), HEARTBEAT);
    request.once('close', () => {
      clearInterval(heartbeat);
      this.#listeners.delete(response);
    });
  }

  send(taken: readonly string[]): void {
    for (const response of this.#listeners) response.write(message(taken));
  }

  close(): void {
    for (const response of this.#listeners) response.end();
    this.#listeners.clear();
  }
}

const message = (taken: readonly string[]): string => `event: taken\ndata: ${JSON.stringify(taken)}\n\n`;

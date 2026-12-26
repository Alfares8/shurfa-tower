import { FlatTaken, type Reservation } from '@shurfa/core';
import { ConnectionLost, type SalesClient } from './client.ts';

export function createHttpClient(url: string): SalesClient {
  async function ask(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${url}${path}`, init);
    } catch {
      throw new ConnectionLost();
    }
    if (response.status === 409) throw new FlatTaken();
    if (!response.ok) throw new ConnectionLost();
    return response;
  }

  return {
    demo: false,
    watch: (onTaken) => {
      const events = new EventSource(`${url}/api/taken/events`);
      events.addEventListener('taken', ({ data }: MessageEvent<string>) => onTaken(new Set(JSON.parse(data) as string[])));
      return () => events.close();
    },
    reserve: async (request) => {
      const body = JSON.stringify(request);
      const response = await ask('/api/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      return (await response.json()) as Reservation;
    },
    release: async (id) => void (await ask(`/api/reservations/${id}`, { method: 'DELETE' })),
  };
}

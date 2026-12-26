import { FLATS, MemoryStore } from '@shurfa/core';
import type { SalesClient } from './client.ts';

/** About a third of the tower is sold, scattered but the same on every visit. */
const SOLD = FLATS.filter(({ index }) => (index * 7919 + 13) % 100 < 36).map(({ id }) => id);

/** Plays the server inside the browser with the same rules. Nothing leaves the page. */
export function createDemoClient(): SalesClient {
  const store = new MemoryStore(SOLD, () => crypto.randomUUID());
  const watchers = new Set<(taken: ReadonlySet<string>) => void>();
  const tell = (): void => watchers.forEach((watcher) => watcher(new Set(store.taken(new Date()))));

  return {
    demo: true,
    watch: (onTaken) => {
      watchers.add(onTaken);
      onTaken(new Set(store.taken(new Date())));
      return () => void watchers.delete(onTaken);
    },
    reserve: async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 450));
      const reservation = store.reserve(request, new Date());
      tell();
      return reservation;
    },
    release: async (id) => {
      store.release(id);
      tell();
    },
  };
}

import type { SalesClient } from './client.ts';
import { createDemoClient } from './demo.ts';
import { createHttpClient } from './http.ts';

export * from './client.ts';

export function createClient(): SalesClient {
  const url = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
  return url ? createHttpClient(url) : createDemoClient();
}

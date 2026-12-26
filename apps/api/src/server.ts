import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { LiveFlats } from './live.ts';
import { SqliteStore } from './sqlite-store.ts';

const config = loadConfig();
const store = new SqliteStore(config.DATABASE_FILE, config.SOLD);
const live = new LiveFlats();
const server = createApp({ store, live, corsOrigins: config.CORS_ORIGINS }).listen(config.PORT, () => {
  console.log(`Shurfa API on http://localhost:${config.PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    live.close();
    server.close(() => store.close());
  });
}

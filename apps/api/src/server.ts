import { buildApp } from './app.js';
import { config } from './shared/infrastructure/config/env.js';
import { disconnectDatabase } from './shared/infrastructure/db/prisma.js';

// Entry point: builds the app and starts listening.
const app = buildApp();

// When the app closes, also release the database connections.
app.addHook('onClose', async () => {
  await disconnectDatabase();
});

// Ctrl+C (SIGINT) or `docker stop` (SIGTERM): finish current requests, then exit.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.log.info(`${signal} received, shutting down`);
    void app.close().then(() => process.exit(0));
  });
}

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

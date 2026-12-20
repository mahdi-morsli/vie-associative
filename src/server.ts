import { env } from './config/env';
import { connectDatabase, disconnectDatabase, ensureIndexes } from './config/database';
import { createApp } from './app';

async function main(): Promise<void> {
  await connectDatabase();
  await ensureIndexes();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`Serveur démarré sur http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Échec du démarrage :', err);
  process.exit(1);
});

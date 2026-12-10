import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { createApp } from './app';

async function bootstrap() {
  await connectDatabase(env.mongodbUri);
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(`TrustVault backend listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    console.log('Shutting down TrustVault backend...');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start TrustVault backend:', err);
  process.exit(1);
});

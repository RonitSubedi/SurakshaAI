import { createApp } from './app';
import { connectDatabase } from './config/database';
import { env, validateRuntimeEnv } from './config/env';
import { cleanupExpiredPendingRegistrations } from './controllers/authController';
import { checkEmailConnection } from './services/emailService';

async function startServer() {
  try {
    validateRuntimeEnv();
    await connectDatabase();
    console.log('Connected to MongoDB Atlas successfully.');
    await cleanupExpiredPendingRegistrations();

    const app = createApp();
    app.listen(env.port, '0.0.0.0', () => {
      console.log(`SurakshaAI Backend listening on http://0.0.0.0:${env.port}`);
    });
    void checkEmailConnection();
  } catch (err) {
    console.error('Failed to start SurakshaAI Backend:', (err as Error).message);
    process.exit(1);
  }
}

startServer();

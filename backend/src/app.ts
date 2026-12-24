import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { apiGeneralRateLimiter } from './middleware/rateLimiter';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import adminRoutes from './routes/adminRoutes';
import alertRoutes from './routes/alertRoutes';
import authRoutes from './routes/authRoutes';
import portalRoutes from './routes/portalRoutes';
import verificationRoutes from './routes/verificationRoutes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use('/api', apiGeneralRateLimiter);

  app.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'surakshaai-auth-backend',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/verification', verificationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', portalRoutes);
  app.use('/api', alertRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

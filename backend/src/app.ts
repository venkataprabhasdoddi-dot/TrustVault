import cookieParser from 'cookie-parser';
import cors, { CorsOptions } from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiters';
import adminRoutes from './routes/adminRoutes';
import auditRoutes from './routes/auditRoutes';
import authRoutes from './routes/authRoutes';
import documentRoutes from './routes/documentRoutes';
import shareRoutes from './routes/shareRoutes';
import { ForbiddenError, NotFoundError } from './utils/errors';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const defaultAllowedOrigins = [
    'https://trust-vault-fcjrcv8yr-prabhas10.vercel.app'
  ];

  const envOrigins = env.clientUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const allowedOrigins = Array.from(new Set([...envOrigins, ...defaultAllowedOrigins]));

  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalizedOrigin = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(normalizedOrigin)) {
        callback(null, true);
        return;
      }
      callback(new ForbiddenError('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    exposedHeaders: ['Content-Disposition', 'Content-Length', 'Content-Type'],
    optionsSuccessStatus: 204
  };

  app.use(cors(corsOptions));
  app.options(/.*/, cors(corsOptions));

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'trustvault-api',
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api', apiRateLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/shares', shareRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/admin', adminRoutes);

  // Support requests when VITE_API_URL points to the backend root without /api
  app.use('/auth', apiRateLimiter, authRoutes);
  app.use('/documents', apiRateLimiter, documentRoutes);
  app.use('/shares', apiRateLimiter, shareRoutes);
  app.use('/audit', apiRateLimiter, auditRoutes);
  app.use('/admin', apiRateLimiter, adminRoutes);

  app.use((_req, _res, next) => {
    next(new NotFoundError('API endpoint not found'));
  });

  app.use(errorHandler);

  return app;
}

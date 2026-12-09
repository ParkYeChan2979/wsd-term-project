import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { healthRouter } from './routes/health.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { requestsRouter } from './modules/requests/requests.routes.js';
import {
  applicationsRouter,
  requestApplicationsRouter,
} from './modules/applications/applications.routes.js';
import { meRouter } from './modules/me/me.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/requests/:id/applications', requestApplicationsRouter);
  app.use('/api/requests', requestsRouter);
  app.use('/api/applications', applicationsRouter);
  app.use('/api/me', meRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}

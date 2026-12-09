import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import { z } from 'zod';
import { ko } from 'zod/locales';
import { healthRouter } from './routes/health.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { requestsRouter } from './modules/requests/requests.routes.js';
import {
  applicationsRouter,
  requestApplicationsRouter,
} from './modules/applications/applications.routes.js';
import { meRouter } from './modules/me/me.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { webRouter } from './routes/web.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';

// 스키마에 직접 적지 않은 검증 메시지(잘못된 선택지, 타입 불일치 등)도 한국어로 안내한다.
z.config(ko());

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // 서비스가 HTTP(s.jedutools.io:22226)로 제공되므로, 정적 파일 요청을
          // HTTPS로 바꾸는 upgrade-insecure-requests를 끈다. (켜면 화면이 로드되지 않음)
          upgradeInsecureRequests: null,
        },
      },
      // 아래 두 헤더는 HTTPS에서만 효과가 있고, HTTP에서는 무시되며 콘솔 오류만 남긴다.
      crossOriginOpenerPolicy: false,
      originAgentCluster: false,
    }),
  );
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

  const web = webRouter(process.env.WEB_DIST_DIR ?? path.resolve(process.cwd(), '../web/dist'));
  if (web) app.use(web);

  app.use(errorHandler);

  return app;
}

import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

export const healthRouter = Router();

/** 서버와 DB가 모두 응답하는지 확인한다. 배포 후 점검과 Docker healthcheck에 사용한다. */
healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'ok', time: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'unreachable', time: new Date().toISOString() });
  }
});

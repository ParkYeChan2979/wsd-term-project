import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

/** 애플리케이션 전체에서 하나의 DB 연결 풀을 공유한다. */
export const prisma = new PrismaClient({
  datasourceUrl: env.DATABASE_URL,
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

/** 트랜잭션 안에서 쓰는 클라이언트 타입 (prisma.$transaction 콜백의 인자) */
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

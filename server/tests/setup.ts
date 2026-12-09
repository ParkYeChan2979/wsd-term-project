import { afterAll, afterEach, beforeEach } from 'vitest';
import { resetLoginThrottle } from '../src/lib/login-throttle.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDatabase } from './helpers/db.js';
import { expectPointInvariant } from './helpers/invariant.js';

beforeEach(async () => {
  await resetDatabase();
  resetLoginThrottle();
});

// 모든 테스트가 끝난 뒤 포인트 장부가 맞는지 확인한다.
afterEach(async () => {
  await expectPointInvariant();
});

afterAll(async () => {
  await prisma.$disconnect();
});

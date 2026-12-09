import { prisma } from '../../src/lib/prisma.js';

/** 테스트 사이에 모든 데이터를 지워 테스트끼리 영향을 주지 않게 한다. */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "idempotency_keys", "disputes", "point_ledger",
      "applications", "help_requests", "users"
    RESTART IDENTITY CASCADE
  `);
}

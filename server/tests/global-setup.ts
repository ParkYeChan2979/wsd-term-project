import { execSync } from 'node:child_process';

/**
 * 테스트 시작 전에 테스트 DB의 테이블을 최신 마이그레이션 상태로 맞춘다.
 * (데이터는 각 테스트 직전에 tests/setup.ts에서 비운다.)
 */
export default function setup() {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('test')) {
    throw new Error(`테스트 DB가 아닙니다. DATABASE_URL에 'test'가 포함되어야 합니다: ${url}`);
  }
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
}

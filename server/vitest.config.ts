import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// 테스트 전용 환경변수(.env.test)를 읽는다. 개발 DB와 분리된 테스트 DB를 사용한다.
if (existsSync('.env.test')) {
  process.loadEnvFile('.env.test');
}

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/setup.ts'],
    // 모든 테스트가 하나의 테스트 DB를 공유하므로 파일을 순서대로 실행한다.
    fileParallelism: false,
    testTimeout: 15000,
  },
});

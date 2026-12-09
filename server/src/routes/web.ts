import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';

/**
 * 빌드된 React 화면(web/dist)을 API와 같은 주소에서 서빙한다.
 * 화면은 항상 같은 서버의 /api를 호출하므로 배포 환경에서 localhost를 부를 일이 없다.
 * /requests/3 같은 화면 경로로 바로 들어오거나 새로고침해도 index.html을 돌려줘
 * React Router가 화면을 그리게 한다.
 */
export function webRouter(distDir: string): Router | null {
  const indexFile = path.join(distDir, 'index.html');
  if (!existsSync(indexFile)) return null;

  const router = Router();
  router.use(express.static(distDir, { index: false, maxAge: '1h' }));
  router.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(indexFile, { headers: { 'Cache-Control': 'no-cache' } });
  });
  return router;
}

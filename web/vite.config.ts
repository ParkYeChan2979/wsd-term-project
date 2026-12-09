import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 개발 중에는 /api 요청을 로컬 API 서버(3000)로 넘긴다.
// 배포 시에는 Express가 빌드 결과(dist)를 같은 주소에서 서빙하므로 별도 설정이 필요 없다.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});

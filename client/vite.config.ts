import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const STUDIO = 'http://127.0.0.1:4321';
// 서버는 자기 화면에서 온 요청만 받는다. 개발할 때는 그 화면에서 온 것처럼 바꿔 보낸다.
const proxy = { target: STUDIO, changeOrigin: true, headers: { origin: STUDIO } };

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': proxy, '/files': proxy } },
});

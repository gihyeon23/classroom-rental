import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 카카오 로그인 주소와 맞춰야 해서 다른 포트로 바뀌지 않게 한다
  server: { host: 'localhost', port: 5173, strictPort: true },
});

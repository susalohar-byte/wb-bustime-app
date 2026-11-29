import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /api is proxied to the local Worker (`cd backend && npm run dev`, port 8787),
// so the app can keep calling same-origin `/api/...` exactly as it does in production.
export default defineConfig({
  // Served by the Worker under /admin/ (the public website lives at /).
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:8787', changeOrigin: true },
    },
  },
});

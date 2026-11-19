import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SERVER = `http://127.0.0.1:${process.env.PORT ?? 4173}`;

/** Khi dev: dashboard ở :5173, chuyển tiếp API/WS tới server và /overlay tới Vite của overlay (:5174). */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': SERVER,
      '/ws': { target: SERVER, ws: true },
      '/img': SERVER,
      '/overlay': { target: 'http://127.0.0.1:5174', ws: true },
    },
  },
  build: { target: 'es2022' },
});

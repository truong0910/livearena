import { defineConfig } from 'vite';

const SERVER = `http://127.0.0.1:${process.env.PORT ?? 4173}`;

/**
 * Overlay là một trang duy nhất phục vụ dưới /overlay/; game được chọn theo đường dẫn
 * /overlay/<game-id>/ (Vite tự fallback về index.html, server production cũng vậy).
 */
export default defineConfig({
  base: '/overlay/',
  server: {
    // 127.0.0.1 tường minh: trên Windows "localhost" có thể chỉ bind IPv6 (::1) khiến proxy từ dashboard bị từ chối.
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    proxy: {
      '/ws': { target: SERVER, ws: true },
      '/img': SERVER,
      '/api': SERVER,
    },
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});

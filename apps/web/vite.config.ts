import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  server: {
    port: 5173,
    // Windows sometimes drops file-change events when a file is saved several
    // times quickly, leaving the browser with a stale half-edited module.
    // Polling checks files on a timer instead: slightly more CPU, never misses.
    watch: { usePolling: true, interval: 300 },
    // In development, /api calls are forwarded to the Express server.
    // The browser sees one origin, so cookies work without CORS headaches.
    // In production, Vercel rewrites do the same job.
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});

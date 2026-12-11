import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        studio: 'studio.html',
        play: 'play.html',
        admin: 'admin.html',
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    open: true,
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/uploads': 'http://127.0.0.1:3001',
    },
  },
});

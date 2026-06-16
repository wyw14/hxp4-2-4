import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 42006,
    proxy: {
      '/api': {
        target: 'http://localhost:42007',
        changeOrigin: true,
      },
    },
  },
});

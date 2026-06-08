import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/server-options.html#server-proxy
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Proxy all /api requests to Express (keeps tokens server-side)
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // Proxy all /auth requests to Express (MSAL auth code flow lives here)
      '/auth': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});

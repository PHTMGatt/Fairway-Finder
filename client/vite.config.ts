import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// FF_API_TARGET lets the dev client talk to another API (e.g. the live Render server) for UI work.
const apiTarget = process.env.FF_API_TARGET || 'http://localhost:3001';

export default defineConfig({
  test: { css: true }, // styles/tokens.test.ts reads the stylesheets
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Libraries change far less often than the app, so returning visitors keep them cached.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          graphql: ['@apollo/client', 'graphql'],
        },
      },
    },
  },
  server: {
    port: 3000,
    open: false, // never open a browser unless asked
    proxy: {
      '/graphql': {
        target: apiTarget, // Express + Apollo
        changeOrigin: true,
        secure: false,
      },
      '/api': {
        target: apiTarget, // Express REST
        changeOrigin: true,
        secure: false,
      },
    },
  },
});

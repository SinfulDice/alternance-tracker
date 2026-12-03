import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174, // the test console keeps 5173 (SPEC R400)
    // Same proxy as the console (R107): /api/... is forwarded to the API, no CORS.
    proxy: { '/api': 'http://localhost:3000' },
  },
});

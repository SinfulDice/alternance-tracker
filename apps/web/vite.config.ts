import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // During development, the browser calls /api/... on the web server and
    // Vite forwards it to the API. No CORS setup needed.
    proxy: { '/api': 'http://localhost:3000' },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Only this PC can reach the app.
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1', port: 8317, strictPort: true },
});

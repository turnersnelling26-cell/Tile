import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Only this PC can reach the app.
export default defineConfig({
  plugins: [react()],
  // The inlay designs sit next to this folder, not in it.
  server: { host: '127.0.0.1', fs: { allow: ['..'] } },
  preview: { host: '127.0.0.1', port: 8317, strictPort: true },
});

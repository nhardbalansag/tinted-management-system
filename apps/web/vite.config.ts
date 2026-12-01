import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const webOrigin = new URL(process.env.DEV_WEB_ORIGIN ?? 'http://127.0.0.1:5173');

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  envDir: false,
  plugins: [react(), tailwindcss()],
  server: {
    host: webOrigin.hostname,
    port: Number(webOrigin.port || 80),
    strictPort: true,
  },
});

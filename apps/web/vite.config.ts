import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const webOrigin = new URL(process.env.DEV_WEB_ORIGIN ?? 'http://127.0.0.1:5173');
const apiHost = process.env.HOST && process.env.HOST !== '0.0.0.0' ? process.env.HOST : '127.0.0.1';
const apiPort = process.env.PORT ?? '3001';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  envDir: false,
  plugins: [react(), tailwindcss()],
  server: {
    host: webOrigin.hostname,
    port: Number(webOrigin.port || 80),
    strictPort: true,
    proxy: { '/api': `http://${apiHost}:${apiPort}` },
  },
});

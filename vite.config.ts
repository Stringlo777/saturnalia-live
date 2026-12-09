import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { netHandler } from './server/net.mjs';

// /__net: la consola pregunta por la IP de la laptop para que el QR sirva en los celulares (también en `npm run dev`).
const mw = (q: any, r: any, n: any) => { if (!netHandler(q, r)) n(); };
const lan = { name: 'sat-lan', configureServer(s: any) { s.middlewares.use(mw); }, configurePreviewServer(s: any) { s.middlewares.use(mw); } };

// Tres páginas: invitado (/), consola (/host) y TV (/tv)
export default defineConfig({
  plugins: [lan],
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        host: resolve(__dirname, 'host.html'),
        tv: resolve(__dirname, 'tv.html'),
        inicio: resolve(__dirname, 'inicio.html'),
        demo: resolve(__dirname, 'demo.html'),
      },
    },
  },
  server: { port: 5173, host: true },
});

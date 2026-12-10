// Respaldo sin internet: sirve la app compilada (dist/) y retransmite mensajes por WebSocket.
//   npm run local            → http://IP-de-la-laptop:5173
// La app detecta el modo local porque este servidor inyecta window.SAT_LOCAL = true en cada página.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { netHandler } from './net.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = +(process.env.PORT || 5173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.webm': 'video/webm' };
const PAGES = { '/': 'index.html', '/host': 'host.html', '/tv': 'tv.html', '/inicio': 'inicio.html', '/demo': 'demo.html' };

const server = http.createServer((req, res) => {
  if (netHandler(req, res)) return;
  const url = new URL(req.url, 'http://x'), p = PAGES[url.pathname] ?? url.pathname.slice(1);
  const file = path.normalize(path.join(root, p));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('No encontrado'); }
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  if (ext === '.html') return res.end(fs.readFileSync(file, 'utf8').replace('<head>', '<head><script>window.SAT_LOCAL=true</script>'));
  fs.createReadStream(file).pipe(res);
});

// Salas: reparte igual que los canales de Supabase. Cada cliente dice qué escucha (?sub=down,draw) y cada
// mensaje a qué canal va (`_ch`); solo lo reciben los demás de la sala que escuchan ese canal.
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map();
const canalDe = (data) => { try { return JSON.parse(data)._ch; } catch { return undefined; } };
wss.on('connection', (ws, req) => {
  const params = new URL(req.url, 'http://x').searchParams;
  const room = params.get('room') || 'x';
  ws.sub = params.get('sub')?.split(',');            // sin declararlo (herramientas sueltas) recibe todo
  if (!rooms.has(room)) rooms.set(room, new Set());
  const set = rooms.get(room); set.add(ws);
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});                          // sin esto, una trama mal formada tumba el servidor entero
  ws.on('message', (data, isBinary) => {
    ws.alive = true;
    // El celular pregunta si la conexión sigue viva: se le contesta solo a él.
    if (!isBinary && data.length < 20 && String(data) === '{"t":"__ping"}') return ws.send('{"t":"__pong"}');
    const canal = isBinary ? undefined : canalDe(data);
    for (const c of set) if (c !== ws && c.readyState === 1 && (!canal || !c.sub || c.sub.includes(canal))) c.send(data, { binary: isBinary });
  });
  ws.on('close', () => set.delete(ws));
});
// Quita las conexiones muertas (un celular que se fue sin despedirse).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) ws.terminate();
    else { ws.alive = false; ws.ping(); }
  }
}, 30_000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n🎄 Saturnalia Live · modo local (sin internet)\n');
  console.log(`   Consola:  http://localhost:${PORT}/host`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) console.log(`   Invitados (Wi-Fi): http://${i.address}:${PORT}   ← abre la consola con esta IP para que el QR sirva`);
  console.log(`\n   Si hace falta exponerlo:  cloudflared tunnel --url http://localhost:${PORT}\n`);
});

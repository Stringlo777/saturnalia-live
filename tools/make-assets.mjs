// Genera los PNG de la app (íconos + imagen para compartir) a partir de public/icon.svg:  node tools/make-assets.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const svg = fs.readFileSync('public/icon.svg', 'utf8');
const br = await chromium.launch(), ctx = await br.newContext({ deviceScaleFactor: 1 });
const shot = async (html, w, h, out) => { const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); await p.setContent(html, { waitUntil: 'networkidle' }); await p.waitForTimeout(400); await p.screenshot({ path: out, omitBackground: true }); await p.close(); console.log(out); };
const icon = (n, pad = 0) => `<body style="margin:0;background:transparent"><div style="width:${n}px;height:${n}px;padding:${pad}px;box-sizing:border-box">${svg.replace('<svg ', `<svg width="${n - pad * 2}" height="${n - pad * 2}" `)}</div></body>`;
await shot(icon(192), 192, 192, 'public/icon-192.png');
await shot(icon(512), 512, 512, 'public/icon-512.png');
await shot(`<body style="margin:0;background:#0b0908">${icon(180)}</body>`, 180, 180, 'public/apple-touch-icon.png');
const foto = fs.readFileSync('public/anonuevo/fuegos.jpg').toString('base64');
const og = `<body style="margin:0;width:1200px;height:630px;overflow:hidden;font-family:'Segoe UI',system-ui,sans-serif;color:#fbf5e4;position:relative;background:linear-gradient(90deg,#0b0908f2 25%,#0b090899 62%,#0b090833),url(data:image/jpeg;base64,${foto}) center/cover">
<div style="position:absolute;inset:22px;border:2px solid #e9c46a"></div>
<div style="position:absolute;left:78px;top:92px;width:680px">
<div style="color:#e9c46a;font-weight:700;letter-spacing:.16em;text-transform:uppercase;font-size:25px">Año Nuevo en familia</div>
<div style="font:italic 122px/.95 Georgia,serif;letter-spacing:-.03em;margin:24px 0 26px">¡Io,<br>Saturnalia!</div>
<div style="font-size:33px;line-height:1.35">Juegos, puntos en vivo y diplomas.<br>Entra con tu celular.</div>
<div style="display:inline-block;margin-top:30px;background:#a3142a;border:2px solid #e9c46a;border-radius:6px;padding:12px 26px;font-weight:700;font-size:27px">¡Que gane el mejor!</div></div>
<div style="position:absolute;right:84px;top:165px">${svg.replace('<svg ', '<svg width="300" height="300" ')}</div></body>`;
await shot(og, 1200, 630, 'public/og.png');
await br.close();

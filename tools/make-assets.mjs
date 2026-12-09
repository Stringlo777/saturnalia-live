// Genera los PNG de la app (íconos + imagen para compartir) a partir de public/icon.svg:  node tools/make-assets.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const svg = fs.readFileSync('public/icon.svg', 'utf8');
const br = await chromium.launch(), ctx = await br.newContext({ deviceScaleFactor: 1 });
const shot = async (html, w, h, out) => { const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); await p.setContent(html, { waitUntil: 'networkidle' }); await p.waitForTimeout(400); await p.screenshot({ path: out, omitBackground: true }); await p.close(); console.log(out); };
const icon = (n, pad = 0) => `<body style="margin:0;background:transparent"><div style="width:${n}px;height:${n}px;padding:${pad}px;box-sizing:border-box">${svg.replace('<svg ', `<svg width="${n - pad * 2}" height="${n - pad * 2}" `)}</div></body>`;
await shot(icon(192), 192, 192, 'public/icon-192.png');
await shot(icon(512), 512, 512, 'public/icon-512.png');
await shot(`<body style="margin:0;background:#0e3b2e">${icon(180)}</body>`, 180, 180, 'public/apple-touch-icon.png');
const og = `<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Poppins:wght@600;800&display=swap" rel="stylesheet">
<body style="margin:0;width:1200px;height:630px;overflow:hidden;font-family:Poppins;color:#fff;background:radial-gradient(70% 90% at 15% 20%,#1f8f6b,transparent 60%),radial-gradient(60% 80% at 90% 10%,#5a45d6,transparent 60%),radial-gradient(60% 70% at 60% 110%,#2aa7d6,transparent 60%),#06201f;position:relative">
<div style="position:absolute;inset:0;background:radial-gradient(circle,#fff 0 2px,transparent 3px) 0 0/90px 90px,radial-gradient(circle,#ffffffaa 0 3px,transparent 4px) 40px 30px/140px 140px;opacity:.55"></div>
<div style="position:absolute;left:70px;top:70px;right:520px">
<div style="display:inline-block;background:#ffffff26;border:2px solid #ffffff44;border-radius:99px;padding:8px 22px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-size:22px;color:#ffd27a">Segunda edición · battle royale</div>
<div style="font:112px/1 'Archivo Black';margin:26px 0 18px;background:linear-gradient(100deg,#fff 25%,#ffd27a 55%,#fff);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 8px 24px #000a)">¡Io, Saturnalia!</div>
<div style="font-size:34px;font-weight:600;line-height:1.3;opacity:.95">20 juegos, puntos en vivo y diplomas. Entra con tu celular.</div>
<div style="display:flex;gap:14px;margin-top:34px;font-weight:800;font-size:24px"><span style="background:#ffd27a;color:#2a2330;border-radius:99px;padding:10px 24px">🏆 10 · 7 · 5 · 3 · 3</span><span style="background:#ffffff26;border:2px solid #ffffff44;border-radius:99px;padding:10px 24px">📺 TV + 📱 celulares</span></div></div>
<div style="position:absolute;right:60px;top:75px;width:430px;height:430px;filter:drop-shadow(0 30px 60px #000a);transform:rotate(6deg)">${svg.replace('<svg ', '<svg width="430" height="430" ')}</div></body>`;
await shot(og, 1200, 630, 'public/og.png');
await br.close();

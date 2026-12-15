// Captura las maquetas a PNG y revisa: fuentes cargadas, sin peticiones externas,
// nada cortado, botones de 44 px o más y contraste AA medido sobre los píxeles reales.
// Uso: node maquetas/capturar.mjs   (salida: ../capturas/diseno, o la carpeta de CAPTURAS)
import { chromium, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const salida = resolve(process.env.CAPTURAS ?? join(aqui, '..', '..', 'capturas', 'diseno'));
mkdirSync(salida, { recursive: true });

const TOMAS = [
  { html: 'tv-trivia', png: 'tv-trivia', w: 1920, h: 1080 },
  { html: 'tv-podio', png: 'tv-podio', w: 1920, h: 1080 },
  { html: 'celular', png: 'celular', w: 390, h: 844, dpr: 2, tactil: true },
  { html: 'consola', png: 'consola', w: 1366, h: 768 },
  // comprobaciones en tamaños reales más apretados
  { html: 'tv-trivia', png: 'extra-tv-trivia-720p', w: 1280, h: 720 },
  { html: 'tv-podio', png: 'extra-tv-podio-720p', w: 1280, h: 720 },
  { html: 'celular', png: 'extra-celular-375x667', w: 375, h: 667, dpr: 2, tactil: true },
  { html: 'celular', png: 'extra-celular-webkit', w: 390, h: 844, dpr: 2, tactil: true, motor: webkit },
  { html: 'consola', png: 'extra-consola-1366x650', w: 1366, h: 650 },
  { html: 'consola', png: 'extra-consola-webkit', w: 1366, h: 768, motor: webkit },
];

let fallos = 0;
for (const t of TOMAS) {
  const motor = t.motor ?? chromium;
  const navegador = await motor.launch();
  const pagina = await navegador.newPage({
    viewport: { width: t.w, height: t.h },
    deviceScaleFactor: t.dpr ?? 1,
    hasTouch: !!t.tactil,
  });
  const externas = [], rotas = [];
  pagina.on('request', (r) => { if (!/^(file|data):/.test(r.url())) externas.push(r.url()); });
  pagina.on('requestfailed', (r) => rotas.push(r.url()));
  await pagina.goto(pathToFileURL(join(aqui, `${t.html}.html`)).href, { waitUntil: 'load' });
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.screenshot({ path: join(salida, `${t.png}.png`) });

  const revision = await pagina.evaluate(() => {
    const fuentes = [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Show');
    const textos = [], cortados = [], chicos = [];
    const nombre = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().replace(/\s+/g, '.') : ''} «${el.textContent.trim().slice(0, 30)}»`;
    const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = recorrido.nextNode());) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (el.closest('style,script,svg')) continue;
      const rango = document.createRange();
      rango.selectNodeContents(n);
      const cajas = [...rango.getClientRects()].filter((c) => c.width > 1 && c.height > 1);
      if (!cajas.length) continue;
      const css = getComputedStyle(el);
      for (const c of cajas) {
        // ¿la tinta se sale de la ventana o de un contenedor que recorta?
        const margen = parseFloat(css.fontSize) * 0.25;
        let corta = c.left < -1 || c.right > innerWidth + 1 || c.top < -margen || c.bottom > innerHeight + margen;
        for (let p = el; p && p !== document.body; p = p.parentElement) {
          const s = getComputedStyle(p);
          if (s.overflow === 'visible') continue;
          const r = p.getBoundingClientRect();
          if (c.left < r.left - 1 || c.right > r.right + 1 || c.top < r.top - margen || c.bottom > r.bottom + margen) corta = true;
        }
        if (corta) cortados.push(nombre(el));
        textos.push({ quien: nombre(el), color: css.color, px: parseFloat(css.fontSize), peso: +css.fontWeight, x: c.left, y: c.top, w: c.width, h: c.height });
      }
    }
    // contenedores cuyo contenido no cabe (se encima o se pierde)
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg') || !el.clientHeight || el.matches('.lienzo,.app,.confeti,.fondo,.bloque')) continue;
      if (el.scrollHeight > el.clientHeight + 4 && el.children.length) cortados.push(`no cabe en alto (+${el.scrollHeight - el.clientHeight}px): ${nombre(el)}`);
    }
    for (const b of document.querySelectorAll('button,a[href],input,select')) {
      const r = b.getBoundingClientRect();
      if (r.width && (r.width < 43.5 || r.height < 43.5)) chicos.push(`${nombre(b)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (r.width && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1)) cortados.push(`botón fuera de la ventana: ${nombre(b)}`);
    }
    return { fuentes: fuentes.filter((f) => f.status === 'loaded').length, fallidas: fuentes.filter((f) => f.status === 'error').length, textos, cortados: [...new Set(cortados)], chicos };
  });

  // Contraste: se vuelve a capturar con la tinta invisible y se mide el fondo real bajo cada texto.
  await pagina.addStyleTag({ content: '*{-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important;transition:none!important}' });
  const fondo = (await pagina.screenshot({ scale: 'css' })).toString('base64');
  const contraste = await pagina.evaluate(async ({ fondo, textos }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${fondo}`;
    await img.decode();
    const lienzo = document.createElement('canvas');
    lienzo.width = img.width; lienzo.height = img.height;
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const peores = [];
    let minimo = Infinity, medidos = 0;
    for (const t of textos) {
      const fg = lum(t.color.match(/[\d.]+/g).slice(0, 3).map(Number));
      const razones = [];
      for (let i = 1; i <= 12; i++) for (let j = 1; j <= 4; j++) {
        const x = Math.round(t.x + (t.w * i) / 13), y = Math.round(t.y + t.h * (0.2 + 0.15 * j));
        if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
        const bg = lum(ctx.getImageData(x, y, 1, 1).data);
        razones.push((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05));
      }
      if (!razones.length) continue;
      razones.sort((a, b) => a - b);
      const r = razones[Math.floor(razones.length * 0.1)]; // percentil 10: ignora motas de confeti
      const grande = t.px >= 24 || (t.px >= 18.66 && t.peso >= 700);
      medidos++;
      minimo = Math.min(minimo, r);
      if (r < (grande ? 3 : 4.5)) peores.push(`${r.toFixed(2)}:1 (${Math.round(t.px)}px) ${t.quien}`);
    }
    return { medidos, minimo, peores: [...new Set(peores)] };
  }, { fondo, textos: revision.textos });
  await navegador.close();

  const minPx = Math.min(...revision.textos.map((x) => x.px));
  const problemas = [
    ...externas.map((u) => `petición externa: ${u}`),
    ...rotas.map((u) => `recurso roto: ${u}`),
    ...(revision.fuentes ? [] : ['la fuente local no cargó']),
    ...revision.cortados.map((c) => `cortado: ${c}`),
    ...revision.chicos.map((c) => `botón chico: ${c}`),
    ...contraste.peores.map((c) => `contraste bajo: ${c}`),
  ];
  fallos += problemas.length;
  console.log(`${t.png} ${t.w}×${t.h} ${motor.name()} · fuentes ${revision.fuentes} · ${contraste.medidos} textos · contraste mín ${contraste.minimo.toFixed(2)}:1 · letra mín ${minPx.toFixed(1)}px · ${problemas.length} problemas`);
  for (const p of problemas) console.log('   - ' + p);
}
console.log(`\nCapturas en ${salida}\nTotal de problemas: ${fallos}`);
process.exitCode = fallos ? 1 : 0;

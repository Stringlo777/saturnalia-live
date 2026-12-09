// Medidor de carga de Saturnalia Live: 1 consola + 1 TV + 30 celulares reales contra el servidor local.
// Nunca toca Supabase: cuenta lo que pasa por el WebSocket local y calcula cuánto sería allá.
//
//   node tools/carga.mjs                      corrida completa (~5 min)
//   node tools/carga.mjs --preguntas 3 --reposo 15 --sin-extras      corrida corta
//   Opciones: --celulares 30 --preguntas 12 --reposo 30 --llegada 15 --horas 5 --puerto 5332 --sin-build --json salida.json
//
// Cómo cuenta Supabase un broadcast: 1 mensaje por el envío + 1 por cada cliente suscrito que lo recibe
// (https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages). Con 30 celulares, TV y consola,
// UN mensaje de cualquiera de ellos son 1 + 31 = 32. El servidor local reparte igual (a todos menos al que envía),
// así que «tramas enviadas + tramas recibidas» de todos los navegadores es exactamente esa cuenta.
import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : process.argv[i + 1]; };
const flag = (name) => process.argv.includes('--' + name);
const N = +arg('celulares', 30), PREGUNTAS = Math.min(12, +arg('preguntas', 12)), REPOSO = +arg('reposo', 30);
const LLEGADA = +arg('llegada', 15), HORAS = +arg('horas', 5), PORT = +arg('puerto', 5332);
// Plan gratis: https://supabase.com/docs/guides/realtime/limits y /pricing
const LIMITE_MSG = 100, LIMITE_BYTES = 256 * 1024, CUOTA_MES = 2_000_000;
const SUSCRIPTORES = N + 2;   // celulares + TV + consola

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
const local = `http://localhost:${PORT}`, porRed = `http://${lan ?? 'localhost'}:${PORT}`;
const responde = () => fetch(local + '/host').then((r) => r.ok, () => false);

// ---------- traza ----------
const traza = [];   // { at, dir: 'envio' | 'entrega', rol: 'consola' | 'tv' | 'cel', tipo, bytes }
function observar(page, rol) {
  page.on('websocket', (ws) => {
    for (const [evento, dir] of [['framesent', 'envio'], ['framereceived', 'entrega']]) {
      ws.on(evento, ({ payload }) => {
        const s = String(payload);
        let tipo = '?';
        try { tipo = JSON.parse(s).t ?? '?'; } catch { /* no es JSON */ }
        traza.push({ at: Date.now(), dir, rol, tipo, bytes: Buffer.byteLength(s) });
      });
    }
  });
}
/** Corre dentro de cada celular: mide cuánto tarda en llegar el estado y cuánto en confirmarse una respuesta. */
function sonda() {
  const Nativo = window.WebSocket;
  const m = (window.__carga = { estado: [], respuesta: [] });
  let enviada = 0;
  window.WebSocket = class extends Nativo {
    constructor(...a) {
      super(...a);
      this.addEventListener('message', (e) => {
        try {
          const d = JSON.parse(e.data);
          if (d.t !== 'state') return;
          m.estado.push(Date.now() - d.now);   // d.now = reloj de la consola al enviar (misma máquina)
          if (enviada && (d.g?.received?.[localStorage.getItem('sat-local-id')] || d.g?.ph === 'rev')) { m.respuesta.push(Date.now() - enviada); enviada = 0; }
        } catch { /* otro formato */ }
      });
    }
    send(x) { try { if (JSON.parse(x).t === 'ans') enviada = Date.now(); } catch { /* otro formato */ } super.send(x); }
  };
}

// ---------- cuentas ----------
/** Máximo de mensajes por segundo en cualquier ventana deslizante. `eventos` va ordenado por tiempo. */
function pico(eventos, ventana, peso = () => 1) {
  let max = 0, suma = 0, j = 0;
  for (const e of eventos) {
    suma += peso(e);
    while (e.at - eventos[j].at >= ventana) suma -= peso(eventos[j++]);
    max = Math.max(max, suma);
  }
  return max / (ventana / 1000);
}
const entre = (f) => traza.filter((e) => e.at >= f.ini && e.at < f.fin);
const percentil = (xs, p) => xs.length ? xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] : NaN;
const r = Math.round;

const fases = [];
async function fase(nombre, fn) {
  process.stdout.write(`· ${nombre}… `);
  const ini = Date.now();
  await fn();
  await sleep(500);
  fases.push({ nombre, ini, fin: Date.now() });
  console.log(`${((Date.now() - ini) / 1000).toFixed(0)} s`);
}

// ---------- partida ----------
if (!flag('sin-build')) {
  const b = spawnSync('npm run build', { cwd: root, shell: true, stdio: ['ignore', 'ignore', 'inherit'] });
  if (b.status !== 0) throw new Error('Falló npm run build');
}
if (await responde()) throw new Error(`El puerto ${PORT} ya está ocupado: usa --puerto otro (así no se mide una copia vieja).`);
const server = spawn(process.execPath, ['server/local.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 50 && !(await responde()); i++) await sleep(200);
  browser = await chromium.launch();
  const hctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  hctx.on('page', (p) => observar(p, p.url().includes('/tv') || hctx.pages().length > 1 ? 'tv' : 'consola'));
  const host = await hctx.newPage();
  await host.goto(local + '/host');
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('#code')?.textContent ?? ''), null, { timeout: 30_000 });
  const code = await host.locator('#code').innerText();
  const [tv] = await Promise.all([host.waitForEvent('popup'), host.click('[data-h=tv]')]);
  const estado = () => host.evaluate(() => JSON.parse(localStorage.getItem('sat-local-state')));
  const esperarEstado = async (cond, ms = 60_000) => {
    const hasta = Date.now() + ms;
    while (Date.now() < hasta) { const s = await estado(); if (s && cond(s)) return s; await sleep(150); }
    throw new Error('La consola no llegó al estado esperado');
  };
  async function jugar(id) {
    const boton = host.locator(`[data-h=play][data-v=${id}]`);
    if (!(await boton.count())) { await host.selectOption('#add', id); await host.click('[data-h=addbtn]'); }
    await boton.first().click();
    await tv.waitForFunction((g) => document.body.dataset.game === g && !document.querySelector('#curtain'), id, { timeout: 30_000 });
    await sleep(500);
  }

  const phones = [];
  await fase('llegada', async () => {
    await Promise.all(Array.from({ length: N }, async (_, i) => {
      await sleep((i / N) * LLEGADA * 1000);
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, reducedMotion: 'reduce' });
      await ctx.addInitScript(sonda);
      const page = await ctx.newPage();
      observar(page, 'cel');
      await page.goto(`${porRed}/?c=${code}`);
      await page.fill('#jn', `Invitado ${i + 1}`);
      await page.click('#jf button.pri');
      phones[i] = page;
    }));
    await host.waitForFunction((n) => document.querySelector('#cnt')?.textContent === `(${n})`, N, { timeout: 60_000 });
  });

  await fase('reposo en el lobby', () => sleep(REPOSO * 1000));

  const contadas = [];
  await fase(`trivia (${PREGUNTAS} preguntas)`, async () => {
    await jugar('g11');
    await host.locator('#cur [data-a=duration]').selectOption('30');
    await host.locator('#cur [data-a=start]').click();
    for (let q = 0; q < PREGUNTAS; q++) {
      await host.locator('#cur [data-a=next]').click();
      await esperarEstado((s) => s.g.ph === 'q' && s.g.qi === q);
      await Promise.all(phones.map(async (p) => {
        await p.waitForSelector('[data-s=ans]', { timeout: 25_000 });
        await sleep(1000 + Math.random() * 6000);   // cada quien piensa de 1 a 7 s
        await p.evaluate(() => { const b = document.querySelectorAll('[data-s=ans]'); b[Math.floor(Math.random() * b.length)]?.click(); });
      }));
      contadas.push((await esperarEstado((s) => s.g.ph === 'rev' && s.g.qi === q)).g.answered);
      await sleep(3000);
    }
  });

  let dibujo = null;
  if (!flag('sin-extras')) {
    await fase('extra: carrera de renos', async () => {
      await jugar('renos');
      await host.locator('#cur [data-a=start]').click();
      await Promise.all(phones.map((p) => p.evaluate(() => {
        window.__dedo = setInterval(() => document.querySelector('#tap')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), 125);   // 8 toques/s
      })));
      await esperarEstado((s) => s.g.ph === 'end');
      await Promise.all(phones.map((p) => p.evaluate(() => clearInterval(window.__dedo))));
    });
    await fase('extra: pictionary (15 s dibujando)', async () => {
      await jugar('pictionary');
      await host.locator('#cur [data-a=new]').click();
      const { g } = await esperarEstado((s) => s.g.ph === 'draw');
      const ids = await Promise.all(phones.map((p) => p.evaluate(() => localStorage.getItem('sat-local-id'))));
      const actor = phones[ids.indexOf(g.actor)];
      const box = await actor.locator('#pad').boundingBox();
      await actor.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await actor.mouse.down();
      const ini = Date.now();
      while (Date.now() - ini < 15_000) {
        const t = (Date.now() - ini) / 1000;
        await actor.mouse.move(box.x + box.width * (0.5 + 0.4 * Math.sin(t * 2.1)), box.y + box.height * (0.5 + 0.4 * Math.sin(t * 3.3)));
        await sleep(12);
      }
      await actor.mouse.up();
      await sleep(500);
      const antes = traza.length;
      await tv.reload();   // la TV pide el dibujo completo: ese es el mensaje más grande de la app
      await sleep(3000);
      const tablero = traza.slice(antes).find((e) => e.tipo === 'board' && e.dir === 'envio');
      dibujo = tablero && { bytes: tablero.bytes, segundos: 15 };
    });
  }

  const medidas = await Promise.all(phones.map((p) => p.evaluate(() => window.__carga)));
  traza.sort((a, b) => a.at - b.at);

  // ---------- informe ----------
  console.log(`\n== Respuestas contadas por pregunta (de ${N}) ==\n${contadas.join(' ')}`);

  console.log(`\n== Mensajes de Realtime como los cuenta Supabase (límite del plan gratis: ${LIMITE_MSG}/s) ==`);
  const tabla = fases.map((f) => {
    const ev = entre(f), seg = (f.fin - f.ini) / 1000, p1 = pico(ev, 1000);
    return {
      fase: f.nombre, segundos: r(seg), envíos: ev.filter((e) => e.dir === 'envio').length, mensajes: ev.length,
      'media/s': r(ev.length / seg), 'pico 10 s': seg >= 10 ? r(pico(ev, 10_000)) : '-', 'pico 1 s': r(p1),
      veredicto: p1 <= LIMITE_MSG ? 'cabe' : `SE PASA x${(p1 / LIMITE_MSG).toFixed(1)}`,
    };
  });
  console.table(tabla);

  console.log(`== Tamaño de los mensajes (límite de broadcast: ${LIMITE_BYTES / 1024} KB) ==`);
  const tipos = {};
  for (const e of traza) if (e.dir === 'envio') (tipos[`${e.rol} · ${e.tipo}`] ??= []).push(e.bytes);
  console.table(Object.fromEntries(Object.entries(tipos).map(([k, v]) => [k, {
    envíos: v.length, 'bytes (media)': r(v.reduce((a, b) => a + b, 0) / v.length), 'bytes (máx)': Math.max(...v),
    '% del límite': +((Math.max(...v) / LIMITE_BYTES) * 100).toFixed(1),
  }])));
  const mayor = Math.max(...traza.map((e) => e.bytes));
  console.log(`Mensaje más grande medido: ${(mayor / 1024).toFixed(1)} KB → ${mayor <= LIMITE_BYTES ? 'cabe' : 'NO cabe'}.`);
  let tablero75 = null;
  if (dibujo) {
    tablero75 = r((dibujo.bytes / dibujo.segundos) * 75);
    console.log(`Pictionary: ${(dibujo.bytes / 1024).toFixed(0)} KB tras ${dibujo.segundos} s de dibujo → una ronda de 75 s sin soltar serían ~${(tablero75 / 1024).toFixed(0)} KB (${tablero75 > LIMITE_BYTES ? 'NO cabe' : 'cabe'}).`);
  }

  console.log('\n== Retraso (servidor local, todo en esta máquina: es el piso, sin Internet) ==');
  const retraso = {};
  for (const [nombre, clave] of [['consola → celular', 'estado'], ['respuesta → confirmada en el celular', 'respuesta']]) {
    const xs = medidas.flatMap((m) => m?.[clave] ?? []).sort((a, b) => a - b);
    retraso[nombre] = { muestras: xs.length, 'p50 ms': percentil(xs, 50), 'p95 ms': percentil(xs, 95), 'p99 ms': percentil(xs, 99), 'máx ms': xs.at(-1) };
  }
  console.table(retraso);

  console.log(`== Cuota mensual del plan gratis: ${(CUOTA_MES / 1e6).toFixed(0)} millones de mensajes ==`);
  const reposo = entre(fases.find((f) => f.nombre.startsWith('reposo')));
  const porSegundo = reposo.length / REPOSO, trivia = entre(fases.find((f) => f.nombre.startsWith('trivia'))).length;
  const noche = porSegundo * HORAS * 3600;
  console.log(`Sin jugar (solo los latidos): ${r(porSegundo)} mensajes/s → ${(noche / 1e6).toFixed(2)} M en ${HORAS} h (${r((noche / CUOTA_MES) * 100)} % de la cuota).`);
  console.log(`Una trivia de ${PREGUNTAS} preguntas: ${(trivia / 1000).toFixed(1)} mil mensajes (${((trivia / CUOTA_MES) * 100).toFixed(1)} %).`);

  // En modo Supabase la consola reescribe la fila de la sala como mucho cada 1.2 s mientras haya cambios (hostSave).
  let siguiente = 0, escrituras = 0;
  for (const e of entre(fases.find((f) => f.nombre.startsWith('trivia')))) {
    if (e.dir === 'envio' && e.rol === 'consola' && e.tipo === 'state' && e.at >= siguiente) { escrituras++; siguiente = e.at + 1200; }
  }
  const sala = await host.evaluate(() => new Blob([localStorage.getItem('sat-local-state') ?? '']).size);
  console.log(`\n== Base de datos (calculado para modo Supabase) ==\nLa trivia: ~${escrituras} actualizaciones de «rooms», cada una con la sala entera (hoy ${(sala / 1024).toFixed(0)} KB). Entrar: ${N} inicios de sesión anónimos + 1 de la consola (límite por IP: 30 de golpe).`);

  // Recalcula la misma traza suponiendo cambios en la app (no los aplica).
  const soloConsola = (e) => (e.rol === 'consola' ? SUSCRIPTORES : e.tipo === 'stroke' || e.tipo === 'clear' ? 3 : 2);
  const latidoLento = (e) => soloConsola(e) * (e.tipo === 'hb' ? 1 / 3 : 1);
  const conPausa = (envios) => { let ultimo = -Infinity; return envios.filter((e) => { if (e.rol !== 'consola' || e.tipo !== 'state') return true; if (e.at - ultimo < 500) return false; ultimo = e.at; return true; }); };
  console.log('\n== Qué pasaría con los arreglos (pico de mensajes en 1 s, calculado sobre la misma traza) ==');
  console.log('A: los celulares envían solo a la consola · B: A + latido cada 30 s · C: B + estado de la consola máx. cada 500 ms');
  const proyeccion = fases.map((f) => {
    const envios = entre(f).filter((e) => e.dir === 'envio');
    return { fase: f.nombre, hoy: r(pico(entre(f), 1000)), A: r(pico(envios, 1000, soloConsola)), B: r(pico(envios, 1000, latidoLento)), C: r(pico(conPausa(envios), 1000, latidoLento)) };
  });
  console.table(proyeccion);

  const excede = tabla.filter((t) => t.veredicto !== 'cabe').map((t) => t.fase);
  console.log(excede.length ? `VEREDICTO Supabase plan gratis: SE PASA de ${LIMITE_MSG} mensajes/s en: ${excede.join(', ')}.` : `VEREDICTO Supabase plan gratis: todas las fases caben en ${LIMITE_MSG} mensajes/s.`);

  const salida = arg('json', '');
  if (salida) fs.writeFileSync(salida, JSON.stringify({ celulares: N, contadas, fases: tabla, retraso, proyeccion, mayorBytes: mayor, tablero75Bytes: tablero75 }, null, 2));
} finally {
  await browser?.close();
  server.kill();
}

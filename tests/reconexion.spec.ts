// Reconexión: un celular o la TV que pierden la red, se bloquean o se recargan deben volver solos,
// con el mismo nombre y puntos. Los celulares entran por la IP de la laptop, como en la fiesta.
import os from 'node:os';
import tcp from 'node:net';
import { randomBytes } from 'node:crypto';
import { test, expect, type Browser, type Page, type WebSocketRoute } from '@playwright/test';
import { phoneOpts } from './helpers';

const PORT = Number(process.env.PW_PORT || 5199);
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
const ORIGIN = `http://${lan ?? 'localhost'}:${PORT}`;
const PRONTO = { timeout: 10_000 };

// ---------- Modo local ----------
/** Wi-Fi simulado. `cut()` pierde los mensajes sin avisar al navegador: así se cae la red de un celular real. */
async function wifi(page: Page) {
  const links: { ws: WebSocketRoute; open: boolean; dead: boolean }[] = [];
  let down = false;
  await page.routeWebSocket(/\/ws\?room=/, (ws) => {
    const server = ws.connectToServer();
    const link = { ws, open: true, dead: down };
    links.push(link);
    ws.onMessage((m) => { if (!link.dead) server.send(m); });
    server.onMessage((m) => { if (!link.dead) ws.send(m); });
    ws.onClose(() => { link.open = false; void server.close(); void ws.close(); });
  });
  return {
    cut() { down = true; links.forEach((l) => (l.dead = true)); },
    restore() { down = false; },
    async drop() { const l = links.filter((x) => x.open).at(-1)!; l.open = false; await l.ws.close(); },
    /** Conexiones abiertas y sanas: más de una significaría mensajes duplicados. */
    live: () => links.filter((l) => l.open && !l.dead).length,
  };
}

const visibility = (page: Page, state: 'hidden' | 'visible') => page.evaluate((s) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
}, state);
const pageTransition = (page: Page, type: 'pagehide' | 'pageshow') =>
  page.evaluate((t) => { window.dispatchEvent(new PageTransitionEvent(t, { persisted: true })); }, type);

/** Consola + un celular («Ana») que ya tiene 3 puntos. */
async function sala(browser: Browser) {
  const hctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), host = await hctx.newPage();
  await host.goto('/host');
  await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, { timeout: 15_000 });
  const code = (await host.locator('#code').textContent())!;
  const pctx = await browser.newContext(phoneOpts()), phone = await pctx.newPage(), net = await wifi(phone);
  await phone.goto(`${ORIGIN}/?c=${code}`);
  await phone.fill('#jn', 'Ana'); await phone.click('#jf button.pri');
  await expect(host.locator('#cnt')).toHaveText('(1)', { timeout: 15_000 });
  const bonus = () => host.locator('#plist [data-h=plus]').click();
  const puntos = (n: number) => expect(phone.locator('#sc')).toContainText(`Campeonato · ${n} pts`, PRONTO);
  await bonus(); await puntos(3);
  /** El celular volvió: mismos puntos al día, mismo nombre, sin fila nueva en la consola y con una sola conexión. */
  const volvio = async (n: number) => {
    await puntos(n);
    await expect(phone.locator('#me')).toContainText('Ana');
    await expect(host.locator('#cnt')).toHaveText('(1)');
    await expect.poll(net.live).toBe(1);
  };
  return { host, phone, net, code, bonus, puntos, volvio, close: () => Promise.all([hctx.close(), pctx.close()]) };
}

test('celular 60 s sin red: vuelve solo en menos de 10 s', async ({ browser }) => {
  test.setTimeout(150_000);
  const s = await sala(browser);
  try {
    s.net.cut();
    await s.bonus();
    await s.phone.waitForTimeout(60_000);
    await s.puntos(3);
    s.net.restore();
    await s.volvio(6);
  } finally { await s.close(); }
});

test('pantalla bloqueada o app en segundo plano: al volver recupera lo que se perdió', async ({ browser }) => {
  const s = await sala(browser);
  try {
    await visibility(s.phone, 'hidden');
    s.net.cut();
    await s.bonus();
    await s.phone.waitForTimeout(5_000);
    s.net.restore();
    await visibility(s.phone, 'visible');
    await s.volvio(6);
  } finally { await s.close(); }
});

test('Safari guarda la página (pagehide/pageshow, bfcache): al regresar vuelve solo', async ({ browser }) => {
  const s = await sala(browser);
  try {
    await pageTransition(s.phone, 'pagehide');
    s.net.cut();
    await s.bonus();
    await s.phone.waitForTimeout(2_000);
    s.net.restore();
    await pageTransition(s.phone, 'pageshow');
    await s.volvio(6);
  } finally { await s.close(); }
});

test('el servidor corta la conexión: reconecta, se pone al día y no duplica conexiones', async ({ browser }) => {
  const s = await sala(browser);
  try {
    for (const total of [6, 9]) {
      await s.net.drop();
      await s.bonus();
      await s.volvio(total);
    }
  } finally { await s.close(); }
});

test('recargar el celular conserva nombre y puntos sin volver a escribir nada', async ({ browser }) => {
  const s = await sala(browser);
  try {
    await s.phone.reload();
    await s.volvio(3);
    await expect(s.phone.locator('#jn')).toHaveCount(0);
  } finally { await s.close(); }
});

test('la TV se recupera sola después de quedarse sin red', async ({ browser }) => {
  const s = await sala(browser);
  const tctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const tv = await tctx.newPage(), net = await wifi(tv);
    await tv.goto(`${ORIGIN}/tv?c=${s.code}`);
    await expect(tv.locator('.names')).toContainText('Ana', PRONTO);
    await s.host.locator('[data-h=play][data-v=g07]').click();
    await expect(tv.locator('#tbar .tb i')).toHaveText('3', PRONTO);
    net.cut();
    await s.bonus();
    await tv.waitForTimeout(12_000);
    await expect(tv.locator('#tbar .tb i')).toHaveText('3');
    net.restore();
    await expect(tv.locator('#tbar .tb i')).toHaveText('6', PRONTO);
    await expect.poll(net.live).toBe(1);
  } finally { await tctx.close(); await s.close(); }
});

test('una trama WebSocket mal formada no tumba el servidor local', async ({ request }) => {
  await new Promise<void>((done) => {
    const socket = tcp.connect(PORT, '127.0.0.1', () => socket.write(
      `GET /ws?room=MALA HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
    let sent = false;
    socket.on('data', () => {
      if (sent) return void socket.end();
      sent = true;
      socket.write(Buffer.from([0x81, 0x02, 0x68, 0x69]));      // texto sin máscara: «MASK must be set»
    });
    socket.on('error', () => done());
    socket.on('close', () => done());
  });
  await new Promise((r) => setTimeout(r, 500));
  expect((await request.get(`http://localhost:${PORT}/__net`)).ok()).toBe(true);
});

// ---------- Camino de Supabase, contra un Supabase de mentira (nada sale de esta máquina) ----------
const FALSO = 'https://sat-falso.invalid';
const UID = '00000000-0000-4000-8000-000000000001';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
function sesion(dura = 3600) {
  const exp = Math.floor(Date.now() / 1000) + dura;
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.firma`,
    token_type: 'bearer', expires_in: dura, expires_at: exp, refresh_token: 'renovar',
    user: { id: UID, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
}

/** Auth, tablas y Realtime falsos, con una «consola» que contesta con los puntos actuales. */
async function supabaseFalso(page: Page, opts: { ocupado?: number; renovarFalla?: number; sinHttpSend?: boolean } = {}) {
  type Socket = { ws: WebSocketRoute; open: boolean; dead: boolean; topics: Map<string, string> };
  const sockets: Socket[] = [];
  let down = false, name = '';
  const vivos = () => sockets.filter((s) => s.open && !s.dead);
  const fake = {
    points: 0, signups: [] as number[], refreshes: 0, joins: 0, ignoreJoins: 0,
    /** Lo que el celular envió, los envíos que se harán fallar y las consultas a la base. */
    enviados: [] as { topic: string; m: any }[], fallarEnvios: 0, consultas: [] as { path: string; body: any }[],
    channels: () => vivos().reduce((n, s) => n + s.topics.size, 0),
    topics: () => vivos().flatMap((s) => [...s.topics.keys()]).sort(),
    /** El servidor avisa que el canal falló (CHANNEL_ERROR). */
    error() { for (const s of sockets) for (const [topic, ref] of s.topics) s.ws.send(JSON.stringify([ref, null, topic, 'phx_error', {}])); },
    /** El servidor cierra el canal (CLOSED), p. ej. al pasarse del límite de mensajes. */
    closeChannel() { for (const s of sockets) for (const [topic, ref] of s.topics) { s.ws.send(JSON.stringify([ref, ref, topic, 'phx_close', {}])); s.topics.delete(topic); } },
    cut() { down = true; sockets.forEach((s) => (s.dead = true)); },
    restore() { down = false; },
  };

  await page.addInitScript((url) => {
    // El servidor local marca sus páginas como «modo local»: se anula la marca para ejercitar el camino de Supabase.
    Object.defineProperty(window, 'SAT_LOCAL', { value: false, writable: false });
    (window as any).SAT_SUPABASE = { url, key: 'clave-falsa' };
  }, FALSO);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.route(`${FALSO}/**`, async (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const json = (status: number, body: unknown) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (path === '/auth/v1/signup') {
      fake.signups.push(Date.now());
      return fake.signups.length <= (opts.ocupado ?? 0) ? json(429, { code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' }) : json(200, sesion());
    }
    if (path === '/auth/v1/token') return ++fake.refreshes <= (opts.renovarFalla ?? 0) ? json(503, { msg: 'sin servicio' }) : json(200, sesion());
    // Envíos por HTTP: /realtime/v1/api/broadcast/<canal>/events/m (httpSend) o el envío clásico por lotes.
    if (path.startsWith('/realtime/v1/api/broadcast')) {
      if (down) return route.abort('internetdisconnected');
      const canal = path.split('/')[5];
      if (canal && opts.sinHttpSend) return json(404, {});
      if (fake.fallarEnvios > 0) { fake.fallarEnvios--; return json(500, { error: 'fallo simulado' }); }
      const lote: { topic: string; m: any }[] = canal
        ? [{ topic: decodeURIComponent(canal), m: req.postDataJSON() }]
        : req.postDataJSON().messages.map((x: any) => ({ topic: x.topic, m: x.payload }));
      fake.enviados.push(...lote);
      await route.fulfill({ status: 202, headers: cors, body: '' });
      for (const { m } of lote) {
        if (m.t === 'join') name = m.name;
        if (m.t === 'join' || m.t === 'hello') estado();
      }
      return;
    }
    if (path.startsWith('/rest/')) fake.consultas.push({ path, body: req.postDataJSON() });
    if (path === '/rest/v1/rpc/sala_por_codigo') return json(200, 'sala');
    return json(201, []);
  });
  /** La «consola» difunde el estado a quienes escuchan `down`. */
  function estado() {
    for (const s of vivos()) for (const topic of s.topics.keys()) if (topic.endsWith(':down')) s.ws.send(JSON.stringify([null, null, topic, 'broadcast', { type: 'broadcast', event: 'm', payload: {
      t: 'state', game: 'lobby', g: {}, rk: 0, trans: null, now: Date.now(), code: 'ABCD',
      players: name ? { [UID]: { n: name, c: 'Adultos', p: fake.points, last: 0, x: 0 } } : {}, top: name ? [UID] : [],
    } }]));
  }
  await page.routeWebSocket(/sat-falso\.invalid\/realtime/, (ws) => {
    const sock: Socket = { ws, open: true, dead: down, topics: new Map() };
    sockets.push(sock);
    ws.onClose(() => { sock.open = false; sock.topics.clear(); void ws.close(); });
    ws.onMessage((raw) => {
      if (sock.dead || typeof raw !== 'string') return;   // el celular ya no difunde por el WebSocket
      const [joinRef, ref, topic, event] = JSON.parse(raw);
      const ok = () => ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      if (event === 'phx_join') {
        fake.joins++;
        if (fake.ignoreJoins > 0) { fake.ignoreJoins--; return; }
        sock.topics.set(topic, joinRef); ok();
      } else if (event === 'phx_leave') { sock.topics.delete(topic); ok(); }
      else if (event === 'heartbeat') ok();
    });
  });
  return fake;
}

async function celularEnNube(browser: Browser, opts: Parameters<typeof supabaseFalso>[1] = {}, antes?: (page: Page) => Promise<unknown>) {
  const ctx = await browser.newContext(phoneOpts()), phone = await ctx.newPage();
  const fake = await supabaseFalso(phone, opts);
  await phone.goto(`${ORIGIN}/?c=ABCD`);
  await phone.fill('#jn', 'Ana'); await phone.click('#jf button.pri');
  const puntos = (n: number, timeout = 10_000) => expect(phone.locator('#sc')).toContainText(`Campeonato · ${n} pts`, { timeout });
  return { ctx, phone, fake, puntos };
}

test('Supabase: el celular escucha solo «down», envía a «up» por HTTP y no lee la tabla rooms', async ({ browser }) => {
  const { ctx, fake, puntos } = await celularEnNube(browser);
  try {
    await puntos(0);
    expect(fake.topics()).toEqual(['realtime:sat:ABCD:down']);
    expect(fake.enviados.map((e) => e.m.t)).toEqual(expect.arrayContaining(['join', 'hello']));
    expect([...new Set(fake.enviados.map((e) => e.topic))]).toEqual(['sat:ABCD:up']);
    expect(fake.consultas.find((c) => c.path === '/rest/v1/rpc/sala_por_codigo')?.body).toEqual({ p_code: 'ABCD' });
    expect(fake.consultas.map((c) => c.path)).not.toContain('/rest/v1/rooms');
  } finally { await ctx.close(); }
});

test('Supabase: la TV escucha «down» y los trazos («draw»), nunca lo que envían los celulares', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), tv = await ctx.newPage();
  try {
    const fake = await supabaseFalso(tv);
    await tv.goto(`${ORIGIN}/tv?c=ABCD`);
    await expect.poll(fake.topics).toEqual(['realtime:sat:ABCD:down', 'realtime:sat:ABCD:draw']);
    await expect.poll(() => fake.enviados.some((e) => e.topic === 'sat:ABCD:up' && e.m.t === 'hello')).toBe(true);
  } finally { await ctx.close(); }
});

test('Supabase: si un envío falla, el celular lo repite solo y entra', async ({ browser }) => {
  const ctx = await browser.newContext(phoneOpts()), phone = await ctx.newPage();
  try {
    const fake = await supabaseFalso(phone);
    fake.fallarEnvios = 3;
    await phone.goto(`${ORIGIN}/?c=ABCD`);
    await phone.fill('#jn', 'Ana'); await phone.click('#jf button.pri');
    await expect(phone.locator('#sc')).toContainText('Campeonato · 0 pts', { timeout: 15_000 });
    expect(fake.fallarEnvios).toBe(0);
    await expect.poll(() => fake.enviados.some((e) => e.m.t === 'join')).toBe(true);
  } finally { await ctx.close(); }
});

test('Supabase: con un servidor sin httpSend se usa el envío HTTP clásico', async ({ browser }) => {
  const { ctx, fake, puntos } = await celularEnNube(browser, { sinHttpSend: true });
  try {
    await puntos(0);
    expect(fake.enviados.map((e) => e.m.t)).toContain('join');
  } finally { await ctx.close(); }
});

type Fake = Awaited<ReturnType<typeof supabaseFalso>>;
const FALLOS: [string, (f: Fake) => void][] = [
  ['CHANNEL_ERROR', (f) => f.error()],
  ['CLOSED', (f) => f.closeChannel()],
  ['TIMED_OUT', (f) => { f.ignoreJoins = 1; f.error(); }],
];
for (const [nombre, romper] of FALLOS) {
  test(`canal Realtime con ${nombre}: se vuelve a suscribir, se pone al día y no duplica canales`, async ({ browser }) => {
    const { ctx, phone, fake, puntos } = await celularEnNube(browser);
    try {
      await puntos(0);
      for (const total of [3, 6]) {
        const joins = fake.joins;
        fake.points = total;                    // cambia sin avisar: solo se ve si el celular vuelve a pedir el estado
        romper(fake);
        await puntos(total, 15_000);
        expect(fake.joins).toBeGreaterThan(joins);
        await expect.poll(fake.channels).toBe(1);
      }
      const joins = fake.joins;
      await phone.waitForTimeout(6_000);        // ya estable: ni reintentos de sobra ni canales extra
      expect(fake.joins).toBe(joins);
      expect(fake.channels()).toBe(1);
    } finally { await ctx.close(); }
  });
}

test('Supabase: 60 s sin red y sin aviso del navegador: vuelve solo en menos de 10 s', async ({ browser }) => {
  test.setTimeout(150_000);
  const { ctx, phone, fake, puntos } = await celularEnNube(browser);
  try {
    await puntos(0);
    fake.cut();
    fake.points = 3;
    await phone.waitForTimeout(60_000);
    fake.restore();
    await puntos(3);
    await expect.poll(fake.channels).toBe(1);
  } finally { await ctx.close(); }
});

test('Supabase: al desbloquear el celular con la conexión muerta vuelve en menos de 10 s', async ({ browser }) => {
  const { ctx, phone, fake, puntos } = await celularEnNube(browser);
  try {
    await puntos(0);
    await visibility(phone, 'hidden');
    fake.cut();
    fake.points = 3;
    await phone.waitForTimeout(3_000);
    fake.restore();
    await visibility(phone, 'visible');
    await puntos(3);
    await expect.poll(fake.channels).toBe(1);
  } finally { await ctx.close(); }
});

test('Supabase: al volver con la conexión sana solo se pone al día, sin rehacer el canal', async ({ browser }) => {
  const { ctx, phone, fake, puntos } = await celularEnNube(browser);
  try {
    await puntos(0);
    const joins = fake.joins;
    await visibility(phone, 'hidden');
    fake.points = 3;
    await visibility(phone, 'visible');
    await puntos(3);
    expect(fake.joins).toBe(joins);
  } finally { await ctx.close(); }
});

test('429 al entrar: avisa, reintenta solo cada vez más espaciado y entra sin volver a escribir el nombre', async ({ browser }) => {
  const { ctx, phone, fake, puntos } = await celularEnNube(browser, { ocupado: 3 });
  try {
    await expect(phone.locator('#stage')).toContainText('Muchas personas están entrando');
    await expect(phone.locator('#stage')).toContainText('Ana');
    await puntos(0, 30_000);
    expect(fake.signups).toHaveLength(4);
    const [a, b, c] = fake.signups.slice(1).map((t, i) => t - fake.signups[i]);
    expect(a).toBeGreaterThan(800);             // no martillea
    expect(c).toBeGreaterThan(a);               // la espera crece
    expect(b).toBeGreaterThan(1_500);
    await expect(phone.locator('#me')).toContainText('Ana');
  } finally { await ctx.close(); }
});

test('sesión vencida y sin red al despertar: espera y conserva la misma identidad (y sus puntos)', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext(phoneOpts()), phone = await ctx.newPage();
  try {
    const fake = await supabaseFalso(phone, { renovarFalla: 9 });
    await phone.addInitScript((s) => {
      localStorage.setItem('sb-sat-falso-auth-token', s);
      localStorage.setItem('satme', JSON.stringify({ name: 'Ana', cat: 'Adultos' }));
    }, JSON.stringify(sesion(-60)));
    await phone.goto(`${ORIGIN}/?c=ABCD`);
    await expect(phone.locator('#sc')).toContainText('Campeonato · 0 pts', { timeout: 75_000 });
    expect(fake.signups).toHaveLength(0);       // no se creó un jugador nuevo
  } finally { await ctx.close(); }
});

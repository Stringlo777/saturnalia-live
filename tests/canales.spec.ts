// Reparto por canales y ritmo de ahorro: lo que mantiene la fiesta bajo el límite de Supabase (100 mensajes/s).
// `SAT_RITMO_NUBE` hace que la app del servidor local se comporte como contra Supabase.
import { test, expect, type Browser, type Page } from '@playwright/test';
import WebSocket from 'ws';
import { act, playGame, type Party } from './helpers';

const PORT = Number(process.env.PW_PORT || 5199);

test('el servidor local reparte por canales: lo de un celular solo lo recibe la consola (y los trazos, también la TV)', async () => {
  const abrir = (sub: string) => new Promise<{ ws: WebSocket; llego: string[] }>((listo, mal) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws?room=CANALES&sub=${sub}`), llego: string[] = [];
    ws.on('message', (d) => llego.push(JSON.parse(String(d)).t));
    ws.on('open', () => listo({ ws, llego }));
    ws.on('error', mal);
  });
  const [consola, tv, ana, beto] = await Promise.all(['up,draw', 'down,draw', 'down', 'down'].map(abrir));
  const enviar = (de: typeof consola, t: string, _ch: string) => de.ws.send(JSON.stringify({ t, _ch }));
  try {
    enviar(ana, 'ans', 'up');
    enviar(ana, 'stroke', 'draw');
    await expect.poll(() => consola.llego).toEqual(['ans', 'stroke']);
    enviar(consola, 'state', 'down');
    await expect.poll(() => beto.llego).toEqual(['state']);
    await expect.poll(() => ana.llego).toEqual(['state']);
    expect(tv.llego).toEqual(['stroke', 'state']);
    expect(consola.llego).toEqual(['ans', 'stroke']);
  } finally { [consola, tv, ana, beto].forEach((c) => c.ws.close()); }
});

/** Consola, TV y dos celulares con el ritmo de la nube; `tramas` anota lo que envía y recibe cada celular. */
async function fiesta(browser: Browser) {
  const nueva = async (opts: object) => {
    const ctx = await browser.newContext(opts);
    await ctx.addInitScript(() => { (window as any).SAT_RITMO_NUBE = true; });
    return ctx;
  };
  const hctx = await nueva({ viewport: { width: 1280, height: 800 } }), host = await hctx.newPage();
  await host.goto('/host');
  await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, { timeout: 15_000 });
  const code = await host.locator('#code').innerText();
  const [tv] = await Promise.all([host.waitForEvent('popup'), host.click('[data-h=tv]')]);
  const ctxs = [hctx], phones: Page[] = [], tramas: { at: number; dir: 'envio' | 'entrega'; t: string }[][] = [];
  for (const nombre of ['Ana', 'Beto']) {
    const ctx = await nueva({ viewport: { width: 390, height: 800 }, hasTouch: true }), page = await ctx.newPage(), log: (typeof tramas)[number] = [];
    page.on('websocket', (ws) => {
      ws.on('framesent', (f) => log.push({ at: Date.now(), dir: 'envio', t: JSON.parse(String(f.payload)).t }));
      ws.on('framereceived', (f) => log.push({ at: Date.now(), dir: 'entrega', t: JSON.parse(String(f.payload)).t }));
    });
    await page.goto(`/?c=${code}`);
    await page.fill('#jn', nombre); await page.click('#jf button.pri');
    ctxs.push(ctx); phones.push(page); tramas.push(log);
  }
  await expect(host.locator('#cnt')).toHaveText('(2)', { timeout: 15_000 });
  const P: Party = { host, tv, phones, ctxs, code };
  return { P, tramas, close: () => Promise.all(ctxs.map((c) => c.close())) };
}

test('ritmo de la nube: muchos cambios seguidos salen como pocos estados y llega el último', async ({ browser }) => {
  const f = await fiesta(browser);
  try {
    await f.P.host.waitForTimeout(1500);
    const desde = Date.now();
    const bono = f.P.host.locator('#plist .pl', { hasText: 'Ana' }).locator('[data-h=plus]');
    for (let i = 0; i < 12; i++) { await bono.click(); await f.P.host.waitForTimeout(100); }
    await expect(f.P.phones[0].locator('#sc')).toContainText('36 pts');
    await f.P.host.waitForTimeout(1000);
    const estados = f.tramas[1].filter((x) => x.dir === 'entrega' && x.t === 'state' && x.at >= desde);
    const segundos = (estados.at(-1)!.at - desde) / 1000;
    expect(estados.length).toBeLessThanOrEqual(Math.ceil(segundos / 0.65) + 1);
    expect(estados.length).toBeGreaterThanOrEqual(2);
    // Beto no recibe nada de lo que envía Ana.
    expect(f.tramas[1].filter((x) => x.dir === 'entrega' && ['join', 'hb', 'hello'].includes(x.t))).toHaveLength(0);
  } finally { await f.close(); }
});

test('ritmo de la nube: los renos avanzan por paquetes y la llegada sale al momento', async ({ browser }) => {
  const f = await fiesta(browser);
  try {
    await playGame(f.P, 'renos');
    await act(f.P, 'start');
    const ana = f.P.phones[0];
    await expect(ana.locator('#tap')).toBeVisible();
    const tocar = (n: number) => ana.evaluate(async (veces) => {
      for (let i = 0; i < veces; i++) {
        document.querySelector('#tap')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 90));
      }
    }, n);
    const avance = () => f.P.tv.locator('.lane', { hasText: 'Ana' }).locator('.rd').evaluate((e: HTMLElement) => e.style.left);
    const salida = await avance();
    await tocar(40);                                                    // ~4 s tocando
    await expect.poll(avance, { timeout: 5000 }).not.toBe(salida);
    await tocar(20);
    await expect(f.P.tv.locator('.lane.fin')).toHaveCount(1, { timeout: 1500 });
    expect(f.tramas[0].filter((x) => x.dir === 'envio' && x.t === 'taps').length).toBeLessThanOrEqual(4);
  } finally { await f.close(); }
});

test('ritmo de la nube: el dibujo se ve al instante en el celular, llega a la TV y no a los demás', async ({ browser }) => {
  const f = await fiesta(browser);
  try {
    await playGame(f.P, 'pictionary');
    await act(f.P, 'new');
    await expect.poll(async () => (await Promise.all(f.P.phones.map((p) => p.locator('#pad').count()))).some(Boolean)).toBe(true);
    const i = (await f.P.phones[0].locator('#pad').count()) ? 0 : 1, actor = f.P.phones[i];
    const palabra = (await f.P.host.locator('#cur p', { hasText: 'Palabra' }).locator('b').last().textContent())!;
    await expect(actor.locator('#myword')).toHaveText(palabra);
    const pintado = (page: Page, id: string) => page.locator(id).evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.filter((v, k) => k % 4 === 3 && v > 0).length);
    const box = (await actor.locator('#pad').boundingBox())!;
    await actor.mouse.move(box.x + 40, box.y + 40); await actor.mouse.down();
    await actor.mouse.move(box.x + 120, box.y + 90, { steps: 5 });
    expect(await pintado(actor, '#pad')).toBeGreaterThan(0);            // sin esperar al envío
    const desde = Date.now();
    for (let k = 0; k < 20; k++) { await actor.mouse.move(box.x + 40 + k * 12, box.y + 90 + (k % 5) * 30); await actor.waitForTimeout(100); }
    await actor.mouse.up();
    const segundos = (Date.now() - desde) / 1000;
    await expect.poll(() => pintado(f.P.tv, '#board'), { timeout: 5000 }).toBeGreaterThan(500);
    const trazos = f.tramas[i].filter((x) => x.dir === 'envio' && x.t === 'stroke').length;
    expect(trazos).toBeGreaterThan(1);
    expect(trazos).toBeLessThanOrEqual(Math.ceil(segundos / 0.4) + 3);
    expect(f.tramas[1 - i].filter((x) => x.dir === 'entrega' && x.t === 'stroke')).toHaveLength(0);
    // Al recargar, el dibujante recupera su palabra y su dibujo.
    await actor.reload();
    await expect(actor.locator('#myword')).toHaveText(palabra, { timeout: 15_000 });
    await expect.poll(() => pintado(actor, '#pad'), { timeout: 8000 }).toBeGreaterThan(200);
  } finally { await f.close(); }
});

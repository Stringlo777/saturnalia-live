// La consola nunca se queda en blanco ni pierde datos en silencio.
// Los fallos de Supabase se simulan con una compilación aparte que apunta a una dirección falsa:
// todo se intercepta en Playwright y nada llega al proyecto real.
import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const APP = 'http://sat.test';
const SB = 'https://supabase-falso.invalid';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

/** CAPTURAS=carpeta guarda imágenes de las pantallas de error. */
const shot = async (page: Page, name: string) => { if (process.env.CAPTURAS) await page.screenshot({ path: join(process.env.CAPTURAS, `${name}-${test.info().project.name || process.env.PW_BROWSER || 'chromium'}.png`) }); };

test.describe('con Supabase', () => {
  let dist = '';
  test.beforeAll(() => {
    dist = mkdtempSync(join(tmpdir(), 'sat-errores-'));
    execSync(`npx vite build --outDir "${dist}" --emptyOutDir`, { env: { ...process.env, VITE_SUPABASE_URL: SB, VITE_SUPABASE_KEY: 'clave-falsa' }, stdio: 'ignore' });
  });
  test.afterAll(() => rmSync(dist, { recursive: true, force: true }));

  async function fakeSupabase(page: Page) {
    const fake = { mode: 'ok' as 'ok' | 'anon' | '429' | 'caido' | 'colgado', saveOk: true, filas: 1, room: null as null | { id: string; code: string; state: unknown; host_id: string } };
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const session = { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: 'anfitrion', exp, role: 'authenticated' })}.firma`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: { id: 'anfitrion', aud: 'authenticated', role: 'authenticated', is_anonymous: true } };

    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.route(`${APP}/**`, route => {
      const path = new URL(route.request().url()).pathname;
      const file = join(dist, path === '/host' ? 'host.html' : path === '/' ? 'index.html' : path);
      if (!existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
    });
    await page.routeWebSocket(/supabase-falso|sat\.test/, () => {});
    await page.route(`${SB}/**`, route => {
      const req = route.request(), url = new URL(req.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? '*' };
      const json = (status: number, body: unknown) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (fake.mode === 'caido') return route.abort('connectionrefused');
      if (fake.mode === 'colgado') return;
      if (url.pathname.endsWith('/auth/v1/signup')) {
        if (fake.mode === 'anon') return json(422, { code: 422, error_code: 'anonymous_provider_disabled', msg: 'Anonymous sign-ins are disabled' });
        if (fake.mode === '429') return json(429, { code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' });
        return json(200, session);
      }
      if (url.pathname.endsWith('/rest/v1/rooms')) {
        if (req.method() === 'POST') {
          const body = req.postDataJSON();
          fake.room = { id: 'sala-1', code: body.code, state: body.state, host_id: 'anfitrion' };
          return json(201, { id: 'sala-1' });
        }
        if (req.method() === 'PATCH') {
          if (!fake.saveOk) return json(500, { message: 'fallo simulado' });
          if (!fake.filas) return json(200, []);
          if (fake.room) fake.room.state = req.postDataJSON().state;
          return json(200, [{ id: 'sala-1' }]);
        }
        return json(200, fake.room && url.searchParams.get('code') === `eq.${fake.room.code}` ? [fake.room] : []);
      }
      return json(200, {});
    });
    return fake;
  }

  for (const [mode, title, file] of [
    ['anon', 'sesiones anónimas', 'sesion-anonima-apagada'],
    ['429', 'demasiados intentos', 'limite-429'],
    ['caido', 'No se pudo conectar con Supabase', 'supabase-inalcanzable'],
  ] as const) {
    test(`arranque con fallo «${mode}»: explica qué hacer y permite reintentar`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const fake = await fakeSupabase(page);
      fake.mode = mode;
      await page.goto(APP + '/host');
      await expect(page.locator('#boot-title')).toContainText(title);
      await expect(page.locator('#boot-body li').first()).toBeVisible();
      await expect(page.locator('#boot a[href="/host?local"]')).toBeVisible();
      await expect(page.locator('#boot')).toContainText('npm run local');
      await expect(page.locator('#app')).toBeHidden();
      await shot(page, file);
      fake.mode = 'ok';
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await expect(page.locator('#code')).toHaveText(/^[A-Z]{4}$/);
      await expect(page.locator('#boot')).toBeHidden();
    });
  }

  test('si Supabase no contesta, avisa en vez de quedarse en blanco', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const fake = await fakeSupabase(page);
    fake.mode = 'colgado';
    await page.goto(APP + '/host');
    await expect(page.locator('#boot-title')).toContainText('Abriendo la consola');
    await expect(page.locator('#boot-title')).toContainText('tardando demasiado', { timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await shot(page, 'conexion-lenta');
  });

  test('muestra los cambios sin guardar y los guarda cuando vuelve la conexión', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const fake = await fakeSupabase(page);
    await page.goto(APP + '/host');
    const state = page.locator('#save-state');
    await expect(state).toHaveText('✓ Guardado en la nube');
    fake.saveOk = false;
    await page.locator('#queue [data-h=rm]').first().click();
    await expect(state).toContainText('Cambios sin guardar');
    await shot(page, 'cambios-sin-guardar');
    fake.saveOk = true;
    await expect(state).toHaveText('✓ Guardado en la nube', { timeout: 15_000 });
  });

  test('si la nube contesta «bien» pero no guardó ninguna fila, lo avisa y reintenta', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const fake = await fakeSupabase(page);
    await page.goto(APP + '/host');
    const state = page.locator('#save-state');
    await expect(state).toHaveText('✓ Guardado en la nube');
    fake.filas = 0;
    await page.locator('#queue [data-h=rm]').first().click();
    await expect(state).toContainText('Cambios sin guardar');
    await page.waitForTimeout(5000);                       // sigue avisando aunque ya haya reintentado
    await expect(state).toContainText('Cambios sin guardar');
    fake.filas = 1;
    await expect(state).toHaveText('✓ Guardado en la nube', { timeout: 15_000 });
  });

  test('pasar por el modo local no pierde la sala de Internet', async ({ page }) => {
    await fakeSupabase(page);
    await page.goto(APP + '/host');
    await expect(page.locator('#code')).toHaveText(/^[A-Z]{4}$/);
    const code = await page.locator('#code').innerText();
    await page.goto(APP + '/host?local');
    await expect(page.locator('#save-state')).toHaveText('✓ Guardado en esta laptop');
    await expect(page.locator('#code')).not.toHaveText(code);
    await page.goto(APP + '/host');
    await expect(page.locator('#code')).toHaveText(code);
    await expect(page.locator('#lost-room')).toBeHidden();
  });

  test('si no puede recuperar la sala guardada, lo dice', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await fakeSupabase(page);
    await page.addInitScript(() => { if (!localStorage.getItem('sat-room')) localStorage.setItem('sat-room', 'ZZZZ'); });
    await page.goto(APP + '/host');
    await expect(page.locator('#lost-room')).toContainText('No se pudo recuperar la sala ZZZZ');
    await shot(page, 'sala-no-recuperada');
  });
});

test.describe('errores durante la fiesta', () => {
  /** Sala local con una jugadora con 10 puntos. */
  async function openWith(page: Page, game: string, g: object) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/inicio');
    await page.evaluate(([game, g]) => {
      localStorage.setItem('sat-room', 'TEST');
      localStorage.setItem('sat-local-state', JSON.stringify({ code: 'TEST', game, g, rk: 1, trans: null, queue: ['g08'],
        players: { p1: { n: 'Ana', c: 'Adultos', seen: 0 } }, ledger: [{ id: 1, pid: 'p1', pts: 10, game: 'g08', why: '1.º', rk: 1, edition: 1 }] }));
    }, [game, g] as const);
    await page.goto('/host');
    await expect(page.locator('#code')).toHaveText('TEST');
  }
  const score = (page: Page) => page.locator('#plist .pl b');

  test('un juego que no puede dibujarse no deja la consola muerta ni borra puntos', async ({ page }) => {
    await openWith(page, 'g08', { edition: 1, marks: null });
    await expect(page.locator('#cur .broken')).toBeVisible();
    await expect(page.locator('#crash')).toBeVisible();
    await expect(score(page)).toHaveText('10');
    await shot(page, 'juego-con-error');
    await page.locator('#cur [data-h=crash-lobby]').click();
    await expect(page.locator('#cur h2')).toContainText('lobby');
    await expect(page.locator('#crash')).toBeHidden();
    await expect(score(page)).toHaveText('10');
    await page.reload();
    await expect(score(page)).toHaveText('10');
  });

  test('un error no capturado se avisa y se puede seguir', async ({ page }) => {
    await openWith(page, 'lobby', {});
    // La acción «Confeti» falla al transmitirse a la TV.
    await page.evaluate(() => {
      const post = BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage = function (m: any) { if (m?.t === 'party') throw new Error('fallo de prueba'); post.call(this, m); };
    });
    await page.locator('#cur [data-a=party]').click();
    await expect(page.locator('#crash')).toContainText('Algo falló');
    await shot(page, 'aviso-de-error');
    await page.getByRole('button', { name: 'Seguir', exact: true }).click();
    await expect(page.locator('#crash')).toBeHidden();
    await page.evaluate(() => { setTimeout(() => { throw new Error('otro fallo'); }); });
    await expect(page.locator('#crash')).toBeVisible();
    await page.locator('#crash [data-h=crash-lobby]').click();
    await page.locator('[data-h=plus]').click();
    await expect(score(page)).toHaveText('13');
  });

  test('un bono no se pierde si la lista se redibuja a mitad del toque', async ({ page }) => {
    await openWith(page, 'lobby', {});
    await page.locator('[data-h=plus]').hover();
    await page.mouse.down();
    await page.waitForTimeout(5500); // la lista de jugadores se redibuja sola cada 5 s
    await page.mouse.up();
    await expect(score(page)).toHaveText('13');
  });

  test('una marca borrada o escrita no se pierde si la consola se redibuja antes de salir del campo', async ({ page }) => {
    await openWith(page, 'g08', { edition: 1, marks: { p1: 9 }, order: [], out: [], alive: [] });
    const mark = page.locator('#cur input[data-a="m:p1"]');
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('sat-local-state')!).g.marks.p1 ?? null);
    /** Entra otra persona: la consola vuelve a dibujar las marcas mientras el campo sigue enfocado. */
    const joins = async (id: string) => {
      await page.evaluate((id) => new Promise<void>((done) => {
        const ws = new WebSocket(`ws://${location.host}/ws?room=TEST&sub=down`);
        ws.onopen = () => { ws.send(JSON.stringify({ t: 'join', from: id, name: id, cat: 'Adultos', _ch: 'up' })); ws.close(); done(); };
      }), id);
      await expect(page.locator(`#cur input[data-a="m:${id}"]`)).toBeVisible();
    };
    await expect(page.locator('#st')).toHaveClass(/on/);
    await mark.fill('');
    await joins('Beto');
    await mark.blur();
    await expect.poll(saved).toBeNull();
    await mark.fill('7');
    await joins('Caro');
    await mark.blur();
    await expect.poll(saved).toBe(7);
  });

  test('borrar puntos, jugadores o la sala pide dos toques separados', async ({ page }) => {
    await openWith(page, 'lobby', {});
    for (const action of ['[data-a=resetPts]', '[data-a=clearPlayers]', '[data-h=newroom]']) {
      await page.locator(action).dblclick();
      await expect(page.locator(action)).toHaveText('¿Seguro? Toca otra vez');
      await expect(page.locator('#code')).toHaveText('TEST');
      await expect(score(page)).toHaveText('10');
    }
    await page.locator('[data-a=resetPts]').click();
    await page.waitForTimeout(700);
    await page.locator('[data-a=resetPts]').click();
    await expect(score(page)).toHaveText('0');
    await page.locator('[data-h=newroom]').click();
    await page.waitForTimeout(700);
    await page.locator('[data-h=newroom]').click();
    await expect(page.locator('#code')).not.toHaveText('TEST');
  });
});

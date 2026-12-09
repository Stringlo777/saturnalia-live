// Pruebas de red: el QR y el enlace deben servir en un celular real, o sea por la IP de la laptop (http, sin HTTPS).
// Las pruebas normales usan «localhost», que es un contexto seguro: ahí los fallos de red no se notan.
import os from 'node:os';
import { test, expect } from '@playwright/test';

const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
test.skip(!lan, 'esta máquina no tiene IP de red local');

const PORT = Number(process.env.PW_PORT || 5199);
test('el servidor dice sus IP (/__net)', async ({ request }) => {
  const j = await (await request.get(`http://localhost:${PORT}/__net`)).json();
  expect(j.ips.map((x: any) => x.ip)).toContain(lan);
});

test('consola abierta en localhost: el QR usa la IP de la red y el enlace abre', async ({ browser }) => {
  const ctx = await browser.newContext(), host = await ctx.newPage();
  await host.goto(`http://localhost:${PORT}/host`);
  await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, { timeout: 15_000 });
  await expect(host.locator('#link')).toContainText(`http://${lan}:${PORT}/?c=`, { timeout: 15_000 });
  await expect(host.locator('#link')).not.toContainText('localhost');
  await expect(host.locator('#jstat')).toContainText('✓', { timeout: 15_000 });
  const [tv] = await Promise.all([host.waitForEvent('popup'), host.click('[data-h=tv]')]);
  await expect(tv.locator('#url')).toHaveText((await host.locator('#link').textContent())!, { timeout: 10_000 });   // la TV muestra el mismo enlace
  await ctx.close();
});

test('un celular entra por la IP de la red (página http insegura) y juega', async ({ browser }) => {
  const hctx = await browser.newContext(), host = await hctx.newPage();
  await host.goto(`http://localhost:${PORT}/host`);
  await expect(host.locator('#link')).toContainText(`http://${lan}`, { timeout: 15_000 });
  const url = (await host.locator('#link').textContent())!;
  const pctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true }), ph = await pctx.newPage();
  await ph.goto(url);
  expect(await ph.evaluate(() => window.isSecureContext)).toBe(false);          // como un celular real: sin HTTPS
  await ph.fill('#jn', 'Por IP'); await ph.click('#jf button.pri');
  await expect(ph.locator('h2')).toContainText('Ya estás dentro', { timeout: 15_000 });
  await expect(host.locator('#cnt')).toHaveText('(1)', { timeout: 10_000 });
  await hctx.close(); await pctx.close();
});

test('invitado sin código: puede escribirlo a mano', async ({ browser }) => {
  const hctx = await browser.newContext(), host = await hctx.newPage();
  await host.goto(`http://localhost:${PORT}/host`);
  await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, { timeout: 15_000 });
  const code = (await host.locator('#code').textContent())!;
  const pctx = await browser.newContext({ viewport: { width: 390, height: 800 } }), ph = await pctx.newPage();
  await ph.goto(`http://${lan}:${PORT}/`);
  await ph.fill('#cc', code.toLowerCase()); await ph.click('#cf button');
  await ph.fill('#jn', 'A mano'); await ph.click('#jf button.pri');
  await expect(host.locator('#cnt')).toHaveText('(1)', { timeout: 15_000 });
  await hctx.close(); await pctx.close();
});

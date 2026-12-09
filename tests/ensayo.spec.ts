import { test, expect, type WebSocketRoute } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('recarga inmediata conserva el último bono aunque el guardado siga pendiente', async ({ browser, baseURL }) => {
  const origin = process.env.ENSAYO_URL || baseURL;
  const host = await browser.newPage(), guest = await browser.newPage();
  try {
    await host.goto(origin + '/host');
    await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/);
    const code = await host.locator('#code').innerText();
    await guest.goto(origin + '/?c=' + code);
    await guest.locator('#jn').fill('Ensayo de recarga');
    await guest.locator('.join-go').click();
    await expect(host.locator('#cnt')).toHaveText('(1)');
    if (process.env.ENSAYO_URL) await host.route('**/rest/v1/rooms*', route =>
      route.request().method() === 'PATCH' ? route.abort() : route.continue());
    await Promise.all([host.waitForNavigation(), host.locator('#plist [data-h=plus]').evaluate(button => {
      button.click(); location.reload();
    })]);
    await expect(host.locator('#code')).toHaveText(code);
    await expect(host.locator('#plist .row b')).toHaveText('3');
    if (process.env.ENSAYO_URL) {
      const synced = host.waitForResponse(r => r.request().method() === 'PATCH' &&
        r.url().includes('/rest/v1/rooms') && r.ok() && r.request().postDataJSON()?.state?.ledger?.some(
          (entry: { pts: number; void?: boolean }) => entry.pts === 3 && !entry.void));
      await host.unroute('**/rest/v1/rooms*');
      await synced;
    }
  } finally { await Promise.all([host.close(), guest.close()]); }
});

// Con ENSAYO_URL se verifica la copia compilada conectada a Supabase en una sala nueva.
test('ensayo de red: recuperar la ronda y conciliar celular, TV y CSV', async ({ browser, baseURL }) => {
  const url = process.env.ENSAYO_URL || baseURL;
  const host = await browser.newPage();
  const guest = await browser.newPage();
  const tv = await browser.newPage();
  let offline = false;
  let socket: WebSocketRoute;
  try {
    await guest.routeWebSocket(/.*/, ws => {
      if (offline) ws.close();
      else { socket = ws; ws.connectToServer(); }
    });
    await host.goto(`${url}/host.html`);
    await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, { timeout: 20000 });
    const code = await host.locator('#code').innerText();
    await tv.goto(`${url}/tv.html?c=${code}`);
    await guest.goto(`${url}/?c=${code}`);
    await guest.locator('#jn').fill('Ensayo');
    await guest.locator('.join-go').click();
    await expect(host.locator('#cnt')).toHaveText('(1)', { timeout: 15000 });
    await host.locator('[data-h=play][data-v=g07]').click();
    await host.locator('[data-a=rounds]').click();
    await expect(guest.locator('.heat-ticket')).toContainText('¡Te toca jugar!');
    offline = true;
    await socket!.close();
    await expect(guest.locator('#conn')).toHaveClass(/show/, { timeout: 15000 });
    const saved = process.env.ENSAYO_URL ? host.waitForResponse(r =>
      r.request().method() === 'PATCH' && r.url().includes('/rest/v1/rooms') &&
      r.ok() && r.request().postDataJSON()?.state?.ledger?.length === 1) : undefined;
    await host.locator('#plist [data-h=plus]').click();
    await expect(tv.locator('#tbar .tb i')).toHaveText('3');
    await saved;
    offline = false;
    await expect(guest.locator('#sc')).toContainText('3 pts', { timeout: 20000 });
    await host.reload();
    await expect(host.locator('#code')).toHaveText(code);
    await expect(host.locator('#plist .row b')).toHaveText('3');
    await tv.reload();
    await expect(tv.locator('.heat-names')).toContainText('Ensayo');
    await expect(tv.locator('#tbar .tb i')).toHaveText('3');
    const [csv] = await Promise.all([host.waitForEvent('download'), host.locator('[data-h=csv]').click()]);
    expect(await readFile((await csv.path())!, 'utf8')).toContain('1,"Ensayo",Adultos,3,0');
  } finally {
    await Promise.all([host.close(), guest.close(), tv.close()]);
  }
});

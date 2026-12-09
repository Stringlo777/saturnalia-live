import { devices, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

export interface Party { host: Page; tv: Page; phones: Page[]; ctxs: BrowserContext[]; code: string }
const NAMES = ['Ana', 'Beto', 'Caro', 'Dani', 'Eli'];
/** Celular simulado. PHONE=iphone|pixel|small usa el perfil de ese equipo (pantalla, agente, táctil); Firefox no soporta isMobile. */
export function phoneOpts() {
  const k = process.env.PHONE;
  if (!k) return { viewport: { width: 390, height: 800 }, hasTouch: true };
  const d = k === 'iphone' ? devices['iPhone 14'] : k === 'small' ? { ...devices['iPhone SE'], viewport: { width: 320, height: 568 } } : devices['Pixel 7'];
  const { defaultBrowserType: _t, isMobile: _m, ...rest } = d as any;
  return process.env.PW_BROWSER === 'firefox' ? { viewport: rest.viewport, userAgent: rest.userAgent, hasTouch: true } : rest;
}

/** 1 consola + 1 TV (ventana de la consola) + 5 celulares simulados. */
export async function openParty(browser: Browser): Promise<Party> {
  const hctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hctx.newPage();
  const origin = process.env.ENSAYO_URL || '';
  await host.goto(origin + '/host');
  await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, { timeout: 15_000 });
  const code = (await host.locator('#code').textContent())!;
  const [tv] = await Promise.all([host.waitForEvent('popup'), host.click('[data-h=tv]')]);
  await tv.setViewportSize({ width: 1280, height: 720 });
  const ctxs = [hctx], phones: Page[] = [];
  for (const n of NAMES) {
    const c = await browser.newContext(phoneOpts());
    const p = await c.newPage();
    await p.goto(`${origin}/?c=${code}`);
    await p.fill('#jn', n); await p.click('#jf button.pri');
    ctxs.push(c); phones.push(p);
  }
  await expect(host.locator('#cnt')).toHaveText('(5)', { timeout: 15_000 });
  return { host, tv, phones, ctxs, code };
}
export const closeParty = (p: Party) => Promise.all(p.ctxs.map((c) => c.close()));

/** La consola cambia de juego; esperamos telón + cuenta regresiva (~4.6 s) y que los celulares ya muestren el juego. */
export async function playGame(p: Party, id: string) {
  await p.host.evaluate(() => {});
  const btn = p.host.locator(`[data-h=play][data-v=${id}]`);
  if (!(await btn.count())) { await p.host.selectOption('#add', id); await p.host.click('[data-h=addbtn]'); }
  await p.host.locator(`[data-h=play][data-v=${id}]`).first().click();
  await expect(p.tv.locator('#curtain')).toBeVisible({ timeout: 5000 });
  await expect(p.tv.locator('#curtain')).toHaveCount(0, { timeout: 9000 });
}
export const act = (p: Party, a: string) => p.host.locator(`#cur [data-a=${a}]`).click();
export const hostText = (p: Party) => p.host.locator('#cur').innerText();

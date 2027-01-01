import { test, expect, type Page } from '@playwright/test';
import { openParty, playGame, closeParty, act } from './helpers';

const shot = async (p: Page, name: string) => { if (process.env.OUT) { await p.waitForTimeout(900); await p.screenshot({ path: `${process.env.OUT}/${name}.png` }); } };
const place = (host: Page, team: string) => host.locator('#cur [data-a=place]').filter({ hasText: team }).click();

test('copa: equipos, 4 relevos, marcador doble, puntos por integrante y corrección', async ({ browser }) => {
  const P = await openParty(browser), { host, tv, phones } = P;
  try {
    await playGame(P, 'copa');
    await shot(tv, 'copa-tv0');
    await host.locator('#cur [data-a=teams][data-v="2"]').click();
    await expect(tv.locator('.copa-teams section')).toHaveCount(2);
    await expect(tv.locator('.copa-teams li')).toHaveCount(5);
    for (const ph of phones) await expect(ph.locator('.copa-mine strong')).toHaveText(/Rojo|Dorado/);
    await shot(tv, 'copa-tv1');

    // Equipos fijos para comprobar los puntos: Ana y Beto en Rojo; los demás en Dorado.
    await host.locator('.copa-move summary').click();
    for (const [name, team] of [['Ana', 'Rojo'], ['Beto', 'Rojo'], ['Caro', 'Dorado'], ['Dani', 'Dorado'], ['Eli', 'No corre']])
      await host.locator('.copa-move label').filter({ hasText: name }).locator('select').selectOption({ label: team });
    await expect(phones[0].locator('.copa-mine strong')).toHaveText('Rojo');
    await expect(phones[2].locator('.copa-mine strong')).toHaveText('Dorado');
    await expect(phones[4].locator('.mine')).toContainText('porra');
    await act(P, 'go');

    const next = host.locator('#cur [data-a=leg][data-v="1"]');
    await expect(tv.locator('h1')).toContainText('Moño en cuchara');
    await expect(next).toBeDisabled();
    await place(host, 'Dorado'); await act(P, 'unplace'); await place(host, 'Rojo'); await place(host, 'Dorado');
    await expect(tv.locator('.copa-row').first()).toContainText('Rojo');
    await expect(tv.locator('.copa-row b')).toHaveText(['3', '2']);
    await shot(tv, 'copa-tv2'); await shot(phones[0], 'copa-ph1'); await shot(host, 'copa-host');
    await next.click();
    await expect(tv.locator('h1')).toContainText('Torre de medianoche');
    await place(host, 'Rojo'); await place(host, 'Dorado'); await next.click();
    await act(P, 'timer');
    await expect(tv.locator('.ring.go')).toBeVisible(); await expect(phones[0].locator('.ph-timer .cds')).toBeVisible();
    await shot(tv, 'copa-tv3');
    await place(host, 'Dorado'); await place(host, 'Rojo'); await next.click();
    await expect(tv.locator('.ring')).toHaveCount(0);
    // Van 8 a 7; el último vale doble: Dorado gana 13 a 12.
    await expect(host.locator('#cur [data-a=podio]')).toBeDisabled();
    await place(host, 'Dorado'); await place(host, 'Rojo');
    await expect(tv.locator('.copa-row b')).toHaveText(['13', '12']);
    await act(P, 'podio');
    await expect(phones[2].locator('#sc')).toContainText('Campeonato · 5 pts');
    await expect(phones[0].locator('#sc')).toContainText('Campeonato · 3 pts');
    await expect(phones[4].locator('#sc')).toContainText('Campeonato · 0 pts');
    await expect(tv.locator('.copa-pod .copa-row').first()).toContainText('Dorado');
    if (process.env.OUT) await tv.waitForTimeout(3800);
    await shot(tv, 'copa-tv4'); await shot(phones[2], 'copa-ph2');

    // Reabrir retira los puntos y permite corregir el último relevo sin duplicarlos.
    host.once('dialog', d => d.accept());
    await act(P, 'reopen');
    await expect(phones[2].locator('#sc')).toContainText('Campeonato · 0 pts');
    await act(P, 'unplace'); await act(P, 'unplace');
    await place(host, 'Rojo'); await place(host, 'Dorado'); await act(P, 'podio');
    await expect(phones[0].locator('#sc')).toContainText('Campeonato · 5 pts');
    await expect(phones[2].locator('#sc')).toContainText('Campeonato · 3 pts');
  } finally { await closeParty(P); }
});

test('copa con 30 personas: 4 equipos parejos, llegadas tardías y todo cabe en la TV', async ({ browser }) => {
  const host = await browser.newPage({ viewport: { width: 1280, height: 800 } }), tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const guests = await browser.newPage({ reducedMotion: 'reduce' });
  // Nada se sale de la pantalla ni queda debajo de la barra de campeones.
  const fits = async (selector: string) => expect(await tv.evaluate((sel) => {
    const bar = document.querySelector('#tbar.show')?.getBoundingClientRect().top ?? innerHeight;
    return Array.from(document.querySelectorAll(sel)).every((n) => { const b = n.getBoundingClientRect(); return b.bottom <= bar + 1 && b.right <= innerWidth + 1 && b.left >= -1 && n.scrollWidth <= n.clientWidth + 1; });
  }, selector)).toBe(true);
  try {
    await host.goto('/host');
    await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/);
    const code = await host.locator('#code').innerText();
    await tv.goto(`/tv?c=${code}`); await guests.goto('/inicio');
    const join = async (from: number, until: number) => {
      await guests.evaluate(({ from, until, code }) => { for (let i = from; i < until; i++) { const f = document.createElement('iframe'); f.name = `guest-${i}`; f.src = `/?c=${code}&as=copa-${i}`; document.body.append(f); } }, { from, until, code });
      await Promise.all(Array.from({ length: until - from }, (_, k) => guests.frameLocator(`iframe[name="guest-${from + k}"]`).locator('#jf').evaluate((el, i) => {
        const form = el as HTMLFormElement; form.querySelector<HTMLInputElement>('#jn')!.value = `Invitado ${i + 1}`; form.querySelectorAll<HTMLButtonElement>('[data-c]')[i % 4].click(); form.requestSubmit();
      }, from + k)));
      await expect(host.locator('#cnt')).toHaveText(`(${until})`, { timeout: 20_000 });
    };
    await join(0, 27);
    await host.locator('[data-h=play][data-v=copa]').click();
    await host.locator('#cur [data-a=teams][data-v="4"]').click();
    await expect(tv.locator('.copa-teams li')).toHaveCount(27, { timeout: 15_000 });
    await join(27, 30);
    await host.locator('#cur [data-a=late]').click();
    await expect(tv.locator('.copa-teams li')).toHaveCount(30);
    const sizes = await tv.locator('.copa-teams section').evaluateAll(n => n.map(s => s.querySelectorAll('li').length));
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    await expect(tv.locator('#curtain')).toHaveCount(0, { timeout: 9000 });
    await fits('.copa-teams section, .est-f'); await shot(tv, 'copa30-equipos');
    await host.locator('#cur [data-a=go]').click();
    for (let leg = 0; leg < 4; leg++) {
      for (const team of ['Rojo', 'Dorado', 'Negro', 'Blanco']) await place(host, team);
      await expect(tv.locator('.copa-row small').last()).toContainText('4.º');
      if (!leg) { await fits('.copa-row, .stp, .est-f'); await shot(tv, 'copa30-relevo'); }
      if (leg < 3) await host.locator('#cur [data-a=leg][data-v="1"]').click();
    }
    await host.locator('#cur [data-a=podio]').click();
    await expect(tv.locator('.copa-pod .copa-row')).toHaveCount(4);
    await fits('.copa-pod .copa-row, .est-f'); if (process.env.OUT) await tv.waitForTimeout(3800); await shot(tv, 'copa30-final');
  } finally { await Promise.all([host.close(), tv.close(), guests.close()]); }
});

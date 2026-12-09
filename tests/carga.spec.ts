// Carga: 1 consola, 1 TV y 30 celulares (cada uno en su propio contexto, entrando por la IP de la laptop)
// juegan completa la trivia 11, con recargas y salidas a media ronda. Modo local: no toca Supabase.
//   PW_PORT=5331 npx playwright test tests/carga.spec.ts            (PW_BROWSER=webkit para el motor de Safari)
// Los mensajes por segundo y el retraso se miden aparte con: node tools/carga.mjs
import os from 'node:os';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { TRIVIA } from '../src/games/data';

const TOTAL = 30;
const PORT = process.env.PW_PORT || '5199';
// Como en la fiesta: los celulares entran por http://IP (contexto no seguro). Sin red local se usa localhost.
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
const PHONES_URL = `http://${lan ?? 'localhost'}:${PORT}`;
const WAIT = { timeout: 45_000 };
const QUESTIONS = TRIVIA[1].q;
const PODIUM = [10, 7, 5, 3, 3];

interface Phone { i: number; name: string; id: string; ctx: BrowserContext; page: Page }

const range = (from: number, until: number) => Array.from({ length: until - from }, (_, k) => from + k);
/** Cuántas acierta cada quien: del primero (las 12) al último (una). Así todos participan y la tabla tiene orden. */
const knows = (i: number, q: number) => q < QUESTIONS.length - Math.floor((i * QUESTIONS.length) / TOTAL);

test('30 celulares juegan la trivia completa, con recargas y salidas a media ronda', async ({ browser }) => {
  test.setTimeout(900_000);
  const errors: string[] = [], contexts: BrowserContext[] = [];
  async function newContext(who: string, options: Parameters<typeof browser.newContext>[0]) {
    const ctx = await browser.newContext(options);
    ctx.on('page', (page) => page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`)));
    contexts.push(ctx);
    return ctx;
  }

  try {
    const hctx = await newContext('consola/TV', { viewport: { width: 1280, height: 800 } });
    const host = await hctx.newPage();
    await host.goto(`http://localhost:${PORT}/host`);
    await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/, WAIT);
    const code = await host.locator('#code').innerText();
    const [tv] = await Promise.all([host.waitForEvent('popup'), host.click('[data-h=tv]')]);
    const url = `${PHONES_URL}/?c=${code}`;
    const state = () => host.evaluate(() => JSON.parse(localStorage.getItem('sat-local-state')!));
    const phase = () => state().then((s) => `${s.g.ph}:${s.g.qi}`);

    // ---------- llegada: 30 celulares en tandas de 10 ----------
    const phones: Phone[] = [];
    for (let from = 0; from < TOTAL; from += 10) {
      await Promise.all(range(from, from + 10).map(async (i) => {
        const name = `Invitado ${String(i + 1).padStart(2, '0')}`;
        const ctx = await newContext(name, { viewport: { width: 390, height: 800 }, hasTouch: true, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        await page.goto(url);
        await page.fill('#jn', name);
        await page.locator('#cats [data-c]').nth(i % 4).click();
        await page.click('#jf button.pri');
        await expect(page.locator('#stage h2')).toContainText('Ya estás dentro', WAIT);
        const id = (await page.evaluate(() => localStorage.getItem('sat-local-id')))!;
        phones[i] = { i, name, id, ctx, page };
      }));
    }
    await expect(host.locator('#cnt')).toHaveText(`(${TOTAL})`, WAIT);
    expect(new Set(phones.map((p) => p.id)).size).toBe(TOTAL);

    const leave = (who: Phone[]) => Promise.all(who.map((p) => p.page.close()));
    const comeBack = (who: Phone[]) => Promise.all(who.map(async (p) => { p.page = await p.ctx.newPage(); await p.page.goto(url); }));

    await host.locator('[data-h=play][data-v=g11]').first().click();
    await expect(tv.locator('body')).toHaveAttribute('data-game', 'g11', WAIT);
    await expect(tv.locator('#curtain')).toHaveCount(0, WAIT);
    await host.locator('#cur [data-a=duration]').selectOption('45');   // holgura: esta prueba corre 32 pantallas en una máquina
    await host.locator('#cur [data-a=start]').click();

    const totals: Record<string, number> = {};
    const questionMs: number[] = [];
    for (let q = 0; q < QUESTIONS.length; q++) {
      await test.step(`pregunta ${q + 1}`, async () => {
        const started = Date.now();
        await host.locator('#cur [data-a=next]').click();
        await expect.poll(phase, WAIT).toBe(`q:${q}`);
        const asked = (await state()).g;
        const right: number = asked._c;
        expect(asked.cur.a[right]).toBe(QUESTIONS[q][1][0]);
        const choice = (p: Phone) => (knows(p.i, q) ? right : (right + 1) % asked.cur.a.length);
        const answer = (p: Phone) => p.page.locator(`[data-s=ans][data-v="${choice(p)}"]`).click(WAIT);
        const answerAll = (who: Phone[]) => Promise.all(who.map(answer));
        const counted = (n: number) => expect(host.locator('#cur')).toContainText(`Respondieron: ${n} de ${TOTAL}`, WAIT);
        const except = (who: Phone[]) => phones.filter((p) => !who.includes(p));

        if (q === 2) {
          // Cinco recargan ANTES de contestar, mientras el resto contesta.
          const reloaders = phones.slice(5, 10);
          await Promise.all([
            answerAll(except(reloaders)),
            ...reloaders.map(async (p) => { await p.page.reload(); await answer(p); }),
          ]);
        } else if (q === 4) {
          // Cuatro cierran el navegador a media ronda y vuelven.
          const gone = phones.slice(10, 14);
          await leave(gone);
          await answerAll(except(gone));
          await counted(TOTAL - gone.length);
          expect(await phase()).toBe(`q:${q}`);
          await comeBack(gone);
          await answerAll(gone);
        } else if (q === 6) {
          // Cuatro contestan y recargan: su respuesta no se pierde ni se puede repetir.
          const early = phones.slice(14, 18);
          await answerAll(early);
          await counted(early.length);
          await Promise.all(early.map(async (p) => {
            await p.page.reload();
            await expect(p.page.locator('.vote-ticket')).toContainText('Respuesta recibida', WAIT);
            await expect(p.page.locator('[data-s=ans]')).toHaveCount(0);
          }));
          await counted(early.length);
          await answerAll(except(early));
        } else if (q === 8) {
          // Seis se fueron antes de que saliera la pregunta (ver abajo) y llegan cuando ya está en juego.
          const gone = phones.slice(20, 26);
          await answerAll(except(gone));
          await counted(TOTAL - gone.length);
          await comeBack(gone);
          await answerAll(gone);
        } else if (q === 9) {
          // La TV se recarga y diez celulares recargan a la vez.
          const reloaders = phones.slice(0, 10);
          await Promise.all([tv.reload(), ...reloaders.map((p) => p.page.reload())]);
          await answerAll(phones);
        } else {
          await answerAll(phones);
        }

        await expect.poll(phase, WAIT).toBe(`rev:${q}`);
        const shown = (await state()).g;
        expect(shown.answered, `respuestas contadas en la pregunta ${q + 1}`).toBe(TOTAL);
        expect(Object.keys(shown.choices)).toHaveLength(TOTAL);
        for (const p of phones) expect(shown.choices[p.id], `${p.name}, pregunta ${q + 1}`).toBe(choice(p));
        expect(shown.dist.reduce((a: number, b: number) => a + b, 0)).toBe(TOTAL);
        expect(shown.dist[right]).toBe(phones.filter((p) => knows(p.i, q)).length);
        await counted(TOTAL);
        await expect(tv.locator('#stage')).toContainText(`${TOTAL} de ${TOTAL} han respondido`, WAIT);
        // Cada celular ve su propio resultado con los mismos puntos que anotó la consola.
        await Promise.all(phones.map(async (p) => {
          if (!knows(p.i, q)) return expect(p.page.locator('#stage')).toContainText('Casi…', WAIT);
          const earned: number = shown.earned[p.id];
          expect(earned).toBeGreaterThanOrEqual(500);
          expect(earned).toBeLessThanOrEqual(1000);
          totals[p.id] = (totals[p.id] ?? 0) + earned;
          await expect(p.page.locator('#stage')).toContainText(`+${earned} puntos de trivia`, WAIT);
        }));
        if (q === 7) await leave(phones.slice(20, 26));
        questionMs.push(Date.now() - started);
      });
    }

    // ---------- tabla final ----------
    await host.locator('#cur [data-a=next]').click();
    await expect.poll(() => state().then((s) => s.g.ph), WAIT).toBe('end');
    const end = (await state()).g;
    expect(end.tot).toEqual(totals);
    expect(end.top).toHaveLength(TOTAL);
    expect(end.top.map((id: string) => totals[id])).toEqual(Object.values(totals).sort((a, b) => b - a));
    const byId = new Map(phones.map((p) => [p.id, p]));
    for (let i = 0; i < 5; i++) {
      const row = host.locator('#cur .pl').nth(i), id: string = end.top[i];
      await expect(row).toContainText(`${i + 1}. ${byId.get(id)!.name}`);
      await expect(row).toContainText(`+${PODIUM[i]} · ${totals[id]} pts de trivia`);
    }
    await host.locator('#cur [data-a=podio]').click();
    await host.locator('#cur [data-a=part]').click();
    await expect(tv.locator('.est-pod .pp').first()).toBeVisible(WAIT);
    // Campeonato: 10·7·5·3·3 para el podio y +1 para los otros 25.
    const points = (id: string) => PODIUM[end.top.indexOf(id)] ?? 1;
    await Promise.all(phones.map((p) => expect(p.page.locator('#sc'), p.name).toContainText(`Campeonato · ${points(p.id)} pts`, WAIT)));
    const ledger: { pid: string; pts: number; void?: boolean }[] = (await state()).ledger;
    for (const p of phones) expect(ledger.filter((e) => e.pid === p.id && !e.void).reduce((a, e) => a + e.pts, 0), p.name).toBe(points(p.id));

    await expect(host.locator('#cnt')).toHaveText(`(${TOTAL})`);   // nadie quedó duplicado al volver
    expect(errors).toEqual([]);
    console.log(`30/30 en las ${QUESTIONS.length} preguntas · segundos por pregunta (con verificación): ${questionMs.map((ms) => (ms / 1000).toFixed(1)).join(' ')}`);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

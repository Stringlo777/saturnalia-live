import { test, expect, type Page } from '@playwright/test';
import { closeParty, openParty, playGame, act, type Party } from './helpers';

let P: Party;
test.beforeAll(async ({ browser }) => { P = await openParty(browser); });
test.afterAll(async () => { await closeParty(P); });

test('lobby: la TV muestra QR y los 5 nombres', async () => {
  await expect(P.tv.locator('#qr')).toBeVisible();
  await expect(P.tv.locator('.names .chip')).toHaveCount(5);
  await expect(P.phones[0].locator('h2')).toContainText('Ya estás dentro');
});

test('trivia: todos contestan y se revela', async () => {
  await playGame(P, 'trivia');
  await act(P, 'start'); await act(P, 'next');
  for (const ph of P.phones) await ph.locator('[data-s=ans]').first().click();
  await expect(P.tv.locator('.a4.ok')).toHaveCount(1, { timeout: 8000 });
  await expect(P.phones[0].locator('.huge')).toBeVisible();
});

test('ruleta: gira y le toca a un jugador', async () => {
  await playGame(P, 'ruleta');
  await act(P, 'spin');
  await expect(P.tv.locator('.reto')).toBeVisible({ timeout: 9000 });
  await expect(P.tv.locator('.wheel')).toBeVisible();
  const told = await Promise.all(P.phones.map((p) => p.getByText('¡Te toca!').count()));
  expect(told.filter(Boolean).length).toBe(1);
  await act(P, 'ok');
});

test('probable: voto entre invitados y resultado', async () => {
  await playGame(P, 'probable');
  await act(P, 'q');
  for (const ph of P.phones) await ph.locator('[data-s=vote]').first().click();
  await expect(P.tv.locator('.brow').first()).toBeVisible({ timeout: 8000 });
});

test('pictionary: el actor dibuja y la TV lo ve en vivo', async () => {
  await playGame(P, 'pictionary');
  await act(P, 'new');
  let actor: Page | undefined, others: Page[] = [];
  await expect.poll(async () => { for (const ph of P.phones) if (await ph.locator('#pad').count()) return true; return false; }).toBe(true);
  for (const ph of P.phones) (await ph.locator('#pad').count() ? (actor = ph) : others.push(ph));
  const box = (await actor!.locator('#pad').boundingBox())!;
  await actor!.mouse.move(box.x + 40, box.y + 40); await actor!.mouse.down();
  for (let i = 0; i < 12; i++) await actor!.mouse.move(box.x + 40 + i * 15, box.y + 40 + i * 12);
  await actor!.mouse.up();
  await expect.poll(() => P.tv.locator('#board').evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0)), { timeout: 8000 }).toBe(true);
  const word = (await P.host.locator('#cur p', { hasText: 'Palabra' }).locator('b').last().textContent())!;
  await others[0].fill('#gv', 'cualquier cosa'); await others[0].press('#gv', 'Enter');
  await expect(P.tv.locator('.feed .chip', { hasText: 'cualquier cosa' })).toBeVisible();
  await others[1].fill('#gv', word); await others[1].press('#gv', 'Enter');
  await expect(P.tv.locator('.feed .chip.ok')).toContainText('1 adivinaron');
  await expect(P.tv.locator('#board')).toBeVisible();
});

test('sopa de letras: encontrar una palabra suma puntos', async () => {
  await playGame(P, 'sopa');
  await act(P, 'start');
  const ph = P.phones[0];
  await expect(ph.locator('#sopa i').first()).toBeVisible();
  const cells = await ph.locator('#sopa i').evaluateAll((els) => els.map((e) => [+(e as HTMLElement).dataset.r!, +(e as HTMLElement).dataset.c!, e.textContent!]));
  const N = Math.max(...cells.map((c) => c[0] as number)) + 1, grid: string[][] = Array.from({ length: N }, () => Array(N).fill(''));
  cells.forEach(([r, c, t]) => (grid[r as number][c as number] = t as string));
  const words = await ph.locator('.wl span').allTextContents();
  const board = await ph.locator('#sopa').textContent();
  await expect(P.phones[1].locator('#sopa i')).toHaveCount(N * N);
  expect(await P.phones[1].locator('#sopa').textContent()).not.toBe(board);
  await expect(P.tv.locator('#sopa, .wl')).toHaveCount(0);
  expect(words).toHaveLength(8);
  let found: number[] | null = null;
  for (const w of words) for (let r = 0; r < N && !found; r++) for (let c = 0; c < N && !found; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1], [-1, 1]]) {
    const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
    if (er < 0 || er >= N || ec < 0 || ec >= N) continue;
    if ([...w].every((ch, i) => grid[r + dr * i][c + dc * i] === ch)) { found = [r, c, er, ec]; break; }
  }
  expect(found).not.toBeNull();
  const at = (r: number, c: number) => ph.locator(`#sopa [data-r="${r}"][data-c="${c}"]`);
  const a = (await at(found![0], found![1]).boundingBox())!, b = (await at(found![2], found![3]).boundingBox())!;
  await ph.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await ph.mouse.down();
  await ph.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await ph.mouse.up();
  await expect(ph.locator('.wl .done')).toHaveCount(1);
  await expect(P.host.locator('#plist .pl small').first()).toContainText('extra');
  await ph.reload();
  await expect(ph.locator('#sopa')).toHaveText(board!);
  await expect(ph.locator('.wl .done')).toHaveCount(1);
  await expect(ph.locator('#sopa .hit').first()).toBeVisible();
});

test('memorama: completar el tablero', async () => {
  await playGame(P, 'memorama');
  await act(P, 'start');
  const ph = P.phones[1];
  await expect(ph.locator('#memo button')).toHaveCount(16);
  const emo = await ph.locator('#memo button').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.e!));
  const pairs = new Map<string, number[]>(); emo.forEach((e, i) => pairs.set(e, [...(pairs.get(e) ?? []), i]));
  for (const [, [i, j]] of pairs) { await ph.locator('#memo button').nth(i).click(); await ph.locator('#memo button').nth(j).click(); await ph.waitForTimeout(750); }
  await expect(ph.locator('h2')).toContainText('Terminaste');
  await expect(P.tv.locator('#mprog .brow', { hasText: '✅' })).toHaveCount(1);
});

test('dos verdades y una mentira', async () => {
  await playGame(P, 'verdades');
  await act(P, 'new');
  await expect.poll(async () => { for (const ph of P.phones) if (await ph.locator('#sf').count()) return true; return false; }).toBe(true);
  const pres = (await Promise.all(P.phones.map(async (p) => ((await p.locator('#sf').count()) ? p : null)))).find(Boolean)!;
  const t = pres.locator('#sf .t'); await t.nth(0).fill('Hablo 3 idiomas'); await t.nth(1).fill('Nací en Italia'); await t.nth(2).fill('Tengo un perro');
  const lie = pres.locator('#sf input[type=radio]').nth(1);
  await lie.check();
  await t.nth(1).focus();
  const name = ['Ana', 'Beto', 'Caro', 'Dani', 'Eli'][P.phones.indexOf(pres)];
  const score = await pres.locator('#sc').innerText();
  await P.host.locator('#plist .pl').filter({ hasText: name }).locator('[data-h=plus]').click();
  await expect(pres.locator('#sc')).not.toHaveText(score);
  await expect(t.nth(1)).toBeFocused();
  await expect(t.nth(1)).toHaveValue('Nací en Italia');
  await expect(lie).toBeChecked();
  await P.host.locator('header [data-h=undo]').click();
  await expect(pres.locator('#sc')).toHaveText(score);
  await pres.click('#sf button.pri');
  const voters = P.phones.filter((p) => p !== pres);
  for (const v of voters) await v.locator('[data-s=vote]').nth(1).click();
  await expect(P.tv.locator('.stm .lie')).toHaveCount(1, { timeout: 8000 });
  await expect(P.tv.locator('.stm .lie')).toContainText('Italia');
});

test('carrera de renos: tocar avanza al reno y se llega a la meta', async () => {
  await playGame(P, 'renos');
  await act(P, 'start');
  const ph = P.phones[2];
  await expect(ph.locator('#tap')).toBeVisible();
  const b = (await ph.locator('#tap').boundingBox())!;
  for (let i = 0; i < 61; i++) { await ph.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await ph.waitForTimeout(70); }
  await expect(P.tv.locator('.lane.fin')).toHaveCount(1, { timeout: 8000 });
});

test('karaoke: cantante, votos del público y resultado', async () => {
  await playGame(P, 'karaoke');
  await act(P, 'new');
  await expect(P.tv.locator('.lyrics')).toBeVisible();
  await act(P, 'vote');
  await expect.poll(async () => P.phones.length && (await Promise.all(P.phones.map((p) => p.locator('.star').count()))).filter(Boolean).length, { timeout: 8000 }).toBe(4);
  for (const ph of P.phones) if (await ph.locator('.star').count()) await ph.locator('.star').nth(4).click();
  await expect(P.tv.locator('.big')).toContainText('5 de 5', { timeout: 8000 });
});

test('premiación: tabla, mejor de cada edad y ceremonia de diplomas', async () => {
  await playGame(P, 'podium');
  await expect(P.tv.locator('.final-t .rk').first()).toBeVisible();
  await act(P, 'edad');
  await expect(P.tv.locator('.catcard')).toHaveCount(4);
  await act(P, 'dip');
  await expect(P.tv.locator('.podium .pcol')).toHaveCount(3);
  for (let i = 0; i < 3; i++) await act(P, 'next');
  await expect(P.tv.locator('.podium .veil')).toHaveCount(0);
  await expect(P.tv.locator('canvas').first()).toBeAttached();
});

test('consola: deshacer puntos, cola y CSV', async () => {
  const before = await P.host.locator('#ledger .pl').count();
  await P.host.locator('#plist [data-h=plus]').first().click();
  await expect(P.host.locator('#ledger .pl')).toHaveCount(Math.min(8, before + 1));
  await P.host.click('header [data-h=undo]');
  const [dl] = await Promise.all([P.host.waitForEvent('download'), P.host.click('[data-h=csv]')]);
  expect(dl.suggestedFilename()).toMatch(/saturnalia-[A-Z]{4}\.csv/);
});


// ---------------- Juegos de la guía v6 ----------------
// Quita el foco a lo que esté enfocado: si la consola se redibuja a medio camino, el campo ya es otro elemento.
const mark = async (P: Party, i: number, v: string) => { await P.host.locator('#cur input[data-a^="m:"]').nth(i).fill(v); await P.host.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await P.host.waitForTimeout(250); };

test('estación 08: marcas de cada quien → podio 10·7·5·3·3 en el campeonato', async () => {
  await playGame(P, 'g08');
  await expect(P.tv.locator('.steps .stp')).toHaveCount(3);
  for (const [i, v] of ['9', '7', '5', '3', '1'].entries()) await mark(P, i, v);
  await expect(P.tv.locator('.rks .rk')).toHaveCount(5);
  await act(P, 'podio');
  await expect(P.tv.locator('.est-pod .pp')).toHaveCount(5);
  await expect(P.host.locator('#cur .mks input')).toHaveCount(0);
  await expect(P.host.locator('#cur .est-pod .pn')).toHaveText(await P.tv.locator('.est-pod .pn').allTextContents());
  await expect(P.phones[0].locator('.mine.gold')).toContainText('1.º');
  const pts = await P.host.locator('#plist .pl > span:nth-child(2) b').allTextContents();
  expect(pts.slice(0, 5)).toEqual(['10', '7', '5', '3', '3']);   // el 5.º lugar también gana 3
});

test('puzzle: revisar una plaza al borrar una marca y corregir un duplicado', async () => {
  await playGame(P, 'g02');
  for (const [i, seconds] of ['11', '12', '13', '14', '15'].entries()) await mark(P, i, seconds);
  const seats = P.host.locator('.final-picks select');
  await expect(seats).toHaveCount(4);
  // Elegir redibuja la consola un instante después: se espera ese redibujo antes de seguir escribiendo.
  const pick = async (name: string) => {
    await seats.first().selectOption({ label: name });
    await expect(seats.first().locator('option', { hasText: name })).toHaveAttribute('selected', '');
  };
  await pick('Eli');
  await mark(P, 4, '');
  const call = P.host.getByRole('button', { name: 'Llamar a la final', exact: true });
  await expect(call).toBeDisabled();
  await expect(P.host.locator('.final-call')).toContainText('Elige a una persona para cada plaza');
  await pick('Beto');
  await expect(call).toBeDisabled();
  await expect(P.host.locator('.final-call')).toContainText('ocupa más de una plaza');
  await pick('Ana');
  await mark(P, 4, '15');
  await call.click();
  await expect(P.tv.locator('.final-board .heat-names span')).toHaveText(['Ana', 'Beto', 'Caro', 'Dani']);
  for (const [i, seconds] of ['14', '13', '12', '11'].entries()) await mark(P, i, seconds);
  await act(P, 'podio');
  await expect(P.tv.locator('.est-pod .pn')).toHaveText(['Dani', 'Caro', 'Beto', 'Ana']);
  await act(P, 'part');
  await expect(P.phones[4].locator('.mine')).toContainText('+1 por participar');
  await P.host.reload();
  await expect(P.host.locator('#cur .est-pod .pn')).toHaveText(['Dani', 'Caro', 'Beto', 'Ana']);
  await expect(P.host.locator('[data-a=part]')).toBeDisabled();
});

test('estación 07: rondas mezcladas y cronómetro con anillo en TV y celulares', async () => {
  await playGame(P, 'g07');
  await act(P, 'rounds');
  await expect(P.tv.locator('.heat-group')).toHaveCount(1);
  await expect(P.phones[0].locator('.heat-ticket.active')).toContainText('¡Te toca jugar!');
  await P.host.locator('#cur [data-a=timer][data-v="45"]').click();
  await expect(P.tv.locator('.ring.go')).toBeVisible();
  await expect(P.phones[0].locator('.ph-timer')).toBeVisible();
  await act(P, 'tstop');
});

test('estación 06: orden de llegada', async () => {
  await playGame(P, 'g06');
  await act(P, 'rounds');
  const arrivals = P.host.getByRole('region', { name: 'Llegadas del turno' });
  await expect(P.tv.locator('.heat-names span')).toHaveCount(5);
  await expect(arrivals.getByRole('button')).toHaveText(await P.tv.locator('.heat-names span').allTextContents());
  await arrivals.getByRole('button', { name: 'Ana' }).click();
  await expect(arrivals).toContainText('1 de 5 registradas');
  await act(P, 'unord');
  await expect(arrivals).toContainText('0 de 5 registradas');
  await act(P, 'norounds');
  for (const n of ['Eli', 'Ana', 'Beto']) await P.host.locator('#cur .chips-in button', { hasText: n }).first().click();
  await expect(P.tv.locator('.rks .rk').first()).toContainText('Eli');
  await expect(P.phones[0].locator('.mine')).toContainText('#2');
});

test('estación 16: votación del público con +2 a los más votados', async () => {
  await playGame(P, 'g16');
  await act(P, 'vopen');
  await expect(P.phones[0].locator('.votes-ph button')).toHaveCount(4);
  const votes = P.tv.locator('.votes .brow').first().locator('i');
  await P.phones[1].locator('.votes-ph button', { hasText: 'Ana' }).click();
  await expect(votes).toHaveText('1');
  // Llega un voto ajeno con el dedo ya puesto sobre el botón: ese toque no se pierde.
  await P.phones[3].locator('.votes-ph button', { hasText: 'Ana' }).hover();
  await P.phones[3].mouse.down();
  await P.phones[2].locator('.votes-ph button', { hasText: 'Ana' }).click();
  await expect(votes).toHaveText('2');
  await P.phones[3].waitForTimeout(300);
  await P.phones[3].mouse.up();
  await expect(votes).toHaveText('3');
  await expect(P.tv.locator('.votes .brow').first()).toContainText('Ana');
  const close = P.host.locator('[data-a=vclose]');
  await close.hover();
  await P.host.mouse.down();
  await P.phones[4].locator('.votes-ph button', { hasText: 'Ana' }).click();
  await expect(P.tv.locator('.votes .brow').first().locator('i')).toHaveText('4');
  await P.host.mouse.up();
  await expect(P.host.locator('.vote-control')).toContainText('Votación cerrada · 4 de 5 votos');
  await expect(P.host.locator('#cur input[data-a^="m:"]').first()).toHaveValue('2');
  await P.host.getByRole('button', { name: /Votar otra vez/ }).click();
  await P.phones[1].locator('.votes-ph button', { hasText: 'Ana' }).click();
  await expect(P.tv.locator('.votes .brow')).toContainText('Ana');
  await P.host.getByRole('button', { name: 'Cerrar votación', exact: true }).click();
  await expect(P.host.locator('#cur input[data-a^="m:"]').first()).toHaveValue('2');
});

test('04 bingo humano: tarjeta en el celular, bingo y validación del juez', async () => {
  await playGame(P, 'g04');
  const ph = P.phones[0];
  await expect(ph.locator('.bgrid .bc')).toHaveCount(16);
  const size = ph.viewportSize()!;
  await ph.setViewportSize({ width: 320, height: 568 });
  const badges = P.tv.locator('.steps.compact .stp-n');
  await expect(badges).toHaveCount(3);
  const offsets = await badges.evaluateAll(nodes => nodes.map(node => {
    const range = document.createRange(); range.selectNodeContents(node);
    const text = range.getBoundingClientRect(), circle = node.getBoundingClientRect();
    return Math.abs(text.left + text.width / 2 - circle.left - circle.width / 2);
  }));
  expect(Math.max(...offsets)).toBeLessThan(1);
  const cells = ph.locator('.bgrid .bc');
  await cells.first().focus();
  await cells.first().press('Space');
  await expect(cells.first()).toBeFocused();
  await expect(cells.first()).toHaveAttribute('aria-pressed', 'true');
  for (let i = 1; i < 4; i++) await cells.nth(i).click();
  expect(await cells.evaluateAll(nodes => nodes.every(node => {
    const label = node.querySelector('span')!.getBoundingClientRect(), box = node.getBoundingClientRect();
    return label.left >= box.left - 1 && label.right <= box.right + 1 &&
      label.top >= box.top - 1 && label.bottom <= box.bottom + 1;
  }))).toBe(true);
  await ph.setViewportSize(size);
  await expect(ph.locator('.bingo-btn')).toBeVisible();
  await ph.locator('.bingo-btn').click();
  await expect(P.tv.locator('.ticker')).toContainText('BINGO');
  await P.host.locator('#cur [data-a=bok]').click();
  await expect(ph.locator('.mine.gold')).toContainText('#1');
  await expect(P.tv.locator('.rks .rk')).toHaveCount(1);
});

test('05 baile congelado: el hielo llega a TV y celulares; se saca a quien se mueve', async () => {
  await playGame(P, 'g05');
  await act(P, 'begin');
  await expect(P.host.locator('[data-a=podio]')).toBeEnabled();
  await act(P, 'freeze');
  await expect(P.tv.locator('.ice')).toBeVisible();
  await expect(P.phones[1].locator('.ice-ph')).toBeVisible();
  await act(P, 'music');
  await expect(P.tv.locator('.dance')).toBeVisible();
  await P.host.locator('#cur [data-a=out]').first().click();
  await expect(P.tv.locator('.rks h3')).toContainText('4');
});

test('pingüino: conservar al ganador y deshacer la última eliminación', async () => {
  await P.host.locator('[data-h=station][data-v=g03]').click();
  await act(P, 'begin');
  await expect(P.host.locator('[data-a=podio]')).toBeDisabled();
  for (let left = 5; left > 1; left--) {
    await expect(P.host.locator('[data-a=out]')).toHaveCount(left);
    await P.host.locator('[data-a=out]').first().click();
  }
  await expect(P.host.locator('[data-a=out]')).toHaveCount(1);
  await expect(P.host.locator('[data-a=out]')).toBeDisabled();
  await expect(P.host.locator('[data-a=podio]')).toBeEnabled();
  await act(P, 'unout');
  await expect(P.host.locator('[data-a=podio]')).toBeDisabled();
  P.host.once('dialog', dialog => dialog.dismiss());
  await act(P, 'earlyPodium');
  await expect(P.host.locator('[data-a=out]')).toHaveCount(2);
  P.host.once('dialog', dialog => dialog.accept());
  await act(P, 'earlyPodium');
  await expect(P.tv.locator('.est-pod .pn')).toHaveCount(5);
});

test('12 código del Grinch: pruebas, pausa por error y caja fuerte abierta', async () => {
  await playGame(P, 'g12');
  await expect(P.phones[0].locator('h2').last()).toContainText('Prepárate');
  await act(P, 'ggo');
  await expect(P.phones[0].locator('.gt')).toHaveCount(4);
  await P.phones[0].fill('#gc', '0000'); await P.phones[0].click('#gb');
  await expect(P.phones[0].locator('#gmsg')).toContainText('espera', { timeout: 6000 });
  await P.phones[1].fill('#gc', '3976'); await P.phones[1].click('#gb');
  await expect(P.phones[1].locator('.mine.gold')).toContainText('#1', { timeout: 6000 });
  await act(P, 'podio');
  await expect(P.host.locator('#ledger .pl').first()).toContainText('+10');
});

test('13 atínale a la canción: botón IO, juez y fichas', async () => {
  await playGame(P, 'g13');
  await act(P, 'snext');
  await expect(P.phones[2].locator('.io')).toBeVisible();
  await P.phones[2].locator('.io').click();
  await expect(P.tv.locator('.buzzed')).toBeVisible();
  await expect(P.phones[3].locator('h2').last()).toContainText('Contestó');
  await act(P, 'sok');
  await expect(P.tv.locator('.rks .rk').first()).toContainText('1');
  await expect(P.phones[2].locator('.mine')).toContainText('1');
});

test('11 trivia de la guía: 12 preguntas y podio 10·7·5·3·3', async () => {
  test.setTimeout(180_000);
  await playGame(P, 'g11');
  await act(P, 'start');
  for (let q = 0; q < 12; q++) {
    await act(P, 'next');
    await Promise.all(P.phones.map(async (ph, i) => {
      const options = ph.locator('[data-s=ans]');
      await expect(options.first()).toBeVisible({ timeout: 8000 });
      await options.nth((q + i) % await options.count()).click();
    }));
    await expect(P.tv.locator('.a4.ok')).toHaveCount(1, { timeout: 8000 });
  }
  await act(P, 'next');
  await expect(P.host.locator('#cur [data-a=podio]')).toBeEnabled({ timeout: 8000 });
  await act(P, 'podio');
  await act(P, 'part');
  await expect(P.tv.locator('.est-pod .pp').first()).toBeVisible();
});

test('descanso y cena: tabla en vivo', async () => {
  await playGame(P, 'descanso');
  await P.host.locator('#cur [data-a=go][data-v="20"]').click();
  await expect(P.tv.locator('.final-t .rk').first()).toBeVisible();
});

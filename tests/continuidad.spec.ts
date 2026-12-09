import { expect, test } from '@playwright/test';
import { TRIVIA } from '../src/games/data';
import { act, closeParty, openParty, playGame } from './helpers';

test('cambiar el plan: conservar puntos, anular una actividad anterior y descartar el bingo actual', async ({ browser }) => {
  test.setTimeout(180_000);
  const party = await openParty(browser);
  const { host, tv, phones } = party;
  const menu = host.locator('#change-activity');
  const choose = menu.locator('select');
  const discard = menu.getByRole('button', { name: 'Anular actividad…' });
  try {
    await playGame(party, 'g08');
    const mark = host.getByRole('spinbutton', { name: 'Ana', exact: true });
    await mark.fill('9');
    await mark.press('Tab');
    await act(party, 'podio');
    await host.locator('#plist .pl').filter({ hasText: 'Ana' }).locator('[data-h=plus]').click();
    await expect(phones[0].locator('#sc')).toContainText('13 pts');
    await menu.locator('summary').click();
    const firstGame = await choose.inputValue();
    await act(party, 'reset');
    await expect(choose).not.toHaveValue(firstGame);
    await mark.fill('4');
    await mark.press('Tab');
    await act(party, 'podio');
    await expect(phones[0].locator('#sc')).toContainText('23 pts');
    await menu.getByRole('button', { name: 'Salir al lobby y conservar puntos' }).click();
    await expect(tv.locator('body')).toHaveAttribute('data-game', 'lobby');
    await expect(phones[0].locator('#sc')).toContainText('23 pts');

    await playGame(party, 'g04');
    await phones[0].locator('.bc').first().click();
    await choose.selectOption(firstGame);
    await expect(menu).toContainText('1 movimiento.');
    host.once('dialog', dialog => dialog.dismiss());
    await discard.click();
    await expect(phones[0].locator('#sc')).toContainText('23 pts');
    host.once('dialog', dialog => dialog.accept());
    await discard.click();
    await expect(phones[0].locator('#sc')).toContainText('Campeonato · 13 pts');
    await expect(phones[0].locator('.bc.on')).toHaveCount(1);
    await expect(tv.locator('body')).toHaveAttribute('data-game', 'g04');

    await expect(choose.locator('option:checked')).toContainText('Bingo');
    host.once('dialog', dialog => dialog.accept());
    await discard.click();
    await expect(tv.locator('body')).toHaveAttribute('data-game', 'lobby');
    await host.reload();
    await expect(host.locator('#cnt')).toHaveText('(5)');
    await playGame(party, 'g04');
    await expect(phones[0].locator('.bc')).toHaveCount(16);
    await expect(phones[0].locator('.bc.on')).toHaveCount(0);
    await expect(phones[0].locator('#sc')).toContainText('Campeonato · 13 pts');
    const bonus = host.locator('#plist .pl').filter({ hasText: 'Ana' }).locator('[data-h=plus]');
    for (let i = 0; i < 8; i++) await bonus.click();
    await expect(phones[0].locator('#sc')).toContainText('Campeonato · 37 pts');
    await host.getByText('Movimientos anteriores', { exact: true }).click();
    await host.locator('#older-ledger .pl').filter({ hasText: 'Bono de espíritu' }).getByRole('button').click();
    await expect(phones[0].locator('#sc')).toContainText('Campeonato · 34 pts');
  } finally {
    await closeParty(party);
  }
});

test('recupera un memorama anterior después de cambiar de edición y recargar ambos dispositivos', async ({ browser }) => {
  const party = await openParty(browser);
  try {
    await playGame(party, 'memorama');
    await act(party, 'start');
    const phone = party.phones[0], cards = phone.locator('#memo button');
    await cards.first().click();
    const menu = party.host.locator('#change-activity');
    await menu.locator('summary').click();
    const first = await menu.locator('select').inputValue();
    await act(party, 'stop');
    // Salir mientras se juega conserva también el tiempo restante.
    await act(party, 'start');
    await cards.first().click();
    const symbol = await cards.first().getAttribute('data-e');
    const second = await menu.locator('select').inputValue();
    expect(second).not.toBe(first);
    const saved = process.env.ENSAYO_URL ? party.host.waitForResponse(r =>
      r.request().method() === 'PATCH' && r.url().includes('/rest/v1/rooms') && r.ok() &&
      r.request().postDataJSON()?.state?.game === 'lobby' &&
      !!r.request().postDataJSON()?.state?.archive?.[second]) : undefined;
    await menu.locator('[data-h=leave]').click();
    await expect(phone.locator('body')).toHaveAttribute('data-game', 'lobby');
    await saved;
    await party.host.reload(); await phone.reload();
    await menu.locator('summary').click();
    await menu.locator('select').selectOption(first);
    await menu.locator('[data-h=resume]').click();
    await expect(phone.getByText('¡Terminó el tiempo!')).toBeVisible();
    await menu.locator('select').selectOption(second);
    await menu.locator('[data-h=resume]').click();
    await expect(cards.first()).toHaveClass(/up/);
    await expect(cards.first()).toHaveAttribute('data-e', symbol!);
  } finally { await closeParty(party); }
});

test('una recarga conserva la sala, el turno, la marca y la identidad del jugador', async ({ browser }) => {
  const party = await openParty(browser);
  try {
    await playGame(party, 'g07');
    await act(party, 'rounds');
    const marks = party.host.getByRole('region', { name: 'Marcas del turno' });
    const field = marks.getByLabel('Ana', { exact: true });
    await field.fill('7');
    await field.press('Tab');
    await expect(party.phones[0].locator('.mine')).toContainText('7 vasos');
    const group = await marks.locator('label span').allTextContents();

    await party.host.reload();
    await expect(party.host.locator('#code')).toHaveText(party.code);
    await expect(field).toHaveValue('7');
    await expect(marks.locator('label span')).toHaveText(group);
    await Promise.all([party.tv.reload(), party.phones[0].reload()]);
    await expect(party.tv.locator('.heat-names span')).toHaveText(group);
    await expect(party.phones[0].locator('.mine')).toContainText('7 vasos');
    await expect(party.phones[0].locator('.heat-ticket')).toContainText('¡Te toca jugar!');
    await expect(party.host.locator('#cnt')).toHaveText('(5)');
  } finally {
    await closeParty(party);
  }
});

for (const [game, bank, win, participation] of [['g11', 1, 10, 1], ['g14', 3, 20, 2]] as const) {
test(`${game} distingue acierto, participación sin acierto y espectador`, async ({ browser }) => {
  const party = await openParty(browser);
  try {
    await playGame(party, game);
    await act(party, 'start');
    for (const [index, [, answers]] of TRIVIA[bank].q.entries()) {
      await act(party, 'next');
      if (index === 0) {
        await party.phones[0].locator('[data-s=ans]').filter({ hasText: answers[0] }).click();
        await party.phones[1].locator('[data-s=ans]').filter({ hasText: answers[1] }).click();
        await expect(party.host.locator('#cur')).toContainText('Respondieron: 2 de 5');
      }
      await act(party, 'reveal');
      await expect(party.host.locator('#cur')).toContainText('Respuesta revelada');
    }
    await act(party, 'next');
    await act(party, 'podio');
    await act(party, 'part');
    await expect(party.phones[0].locator('#sc')).toContainText(`Campeonato · ${win} pts`);
    await expect(party.phones[1].locator('#sc')).toContainText(`Campeonato · ${participation} pts`);
    await expect(party.phones[2].locator('#sc')).toContainText('Campeonato · 0 pts');
    await party.host.getByText('Corregir respuestas reveladas').click();
    await party.host.locator('fieldset').first().getByLabel('Ana').selectOption({ label: TRIVIA[bank].q[0][1][1] });
    await expect(party.phones[0].locator('#sc')).toContainText(`Campeonato · ${participation} pts`);
    await party.host.locator('fieldset').first().getByLabel('Beto').selectOption({ label: TRIVIA[bank].q[0][1][0] });
    await expect(party.phones[1].locator('#sc')).toContainText(`Campeonato · ${win} pts`);
  } finally {
    await closeParty(party);
  }
});
}

test('dos clasificatorias dan paso a una final con su propio orden de llegada', async ({ browser }) => {
  const party = await openParty(browser);
  try {
    await playGame(party, 'g18');
    await act(party, 'rounds');
    const winners: string[] = [];
    for (let turn = 0; turn < 2; turn++) {
      const arrivals = party.host.getByRole('region', { name: 'Llegadas del turno' });
      await expect(arrivals.locator('h3')).toHaveText(`Llegadas del turno ${turn + 1}`);
      const first = arrivals.getByRole('button').first();
      winners.push(await first.innerText());
      await first.click();
      await expect(arrivals).toContainText('1 de');
      await party.host.locator(`[data-a=turn][data-v="${turn + 1}"]`).click();
    }
    await act(party, 'final');
    await expect(party.tv.locator('.final-board .heat-names span')).toHaveText(winners);
    for (const phone of party.phones) {
      const name = await phone.locator('#me').innerText();
      const qualified = winners.some(winner => name.endsWith(winner));
      await expect(phone.locator('.heat-ticket strong')).toHaveText(qualified ? '¡Juegas la final!' : 'Juegan los finalistas');
    }
    await party.host.reload();
    await party.host.getByRole('button', { name: winners[0], exact: true }).click();
    party.host.once('dialog', dialog => dialog.accept());
    await party.host.getByRole('button', { name: 'Descartar esta final…' }).click();
    await expect(party.host.locator('.final-picks option:checked')).toHaveText(winners);
    await act(party, 'final');
    await expect(party.tv.locator('.final-board .heat-names span')).toHaveText(winners);
    for (const name of [...winners].reverse()) {
      await party.host.getByRole('button', { name, exact: true }).click();
    }
    await act(party, 'podio');
    await expect(party.tv.locator('.est-pod .pn')).toHaveText([...winners].reverse());
  } finally {
    await closeParty(party);
  }
});

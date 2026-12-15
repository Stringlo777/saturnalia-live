import { expect, test } from '@playwright/test';

test('dos peques sin teléfono, respuesta desde consola y correcciones durante la premiación', async ({ page, context }) => {
  const origin = process.env.ENSAYO_URL || '';
  await page.goto(origin + '/host');
  await expect(page.locator('#code')).toHaveText(/^[A-Z]{4}$/);
  const tv = await context.newPage();
  await tv.goto(origin + '/tv?c=' + await page.locator('#code').innerText());
  const seat = page.frameLocator('#seat-frame');
  for (const name of ['Luz', 'Sol']) {
    await page.getByRole('button', { name: 'Registrar sin teléfono' }).click();
    await expect(seat.locator('.join-cats .sel')).toContainText('Peques');
    await seat.getByLabel('Tu nombre').fill(name);
    await seat.locator('.join-go').click();
    await expect(seat.locator('#me')).toContainText(name);
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  }
  await expect(tv.locator('.names .chip')).toHaveCount(2);
  const row = (name: string) => page.locator('#plist .pl').filter({ hasText: name });
  await page.locator('[data-h=play][data-v=g11]').click();
  await page.locator('[data-a=start]').click();
  await page.locator('[data-a=next]').click();
  for (const name of ['Luz', 'Sol']) {
    await row(name).getByText('Jugar aquí').click();
    await expect(seat.locator('#me')).toContainText(name);
    await seat.locator('[data-s=ans]').first().click();
    await page.locator('[data-h=seat-close]').click();
  }
  await expect(tv.locator('.trv')).toContainText('2 de 2 han respondido');
  await page.locator('[data-h=play][data-v=podium]').click();
  await row('Luz').getByRole('button', { name: 'Editar a Luz' }).click();
  const form = page.locator('#edit-player');
  await form.getByLabel('Nombre').fill('Lucía');
  await form.getByLabel('Categoría').selectOption('Chavos');
  await form.getByLabel('Ajuste al campeonato').fill('17');
  await form.getByLabel('Ajuste a puntos extra').fill('4');
  const saved = origin ? page.waitForResponse(r => r.request().method() === 'PATCH' &&
    r.url().includes('/rest/v1/rooms') && r.ok() &&
    Object.values<any>(r.request().postDataJSON()?.state?.players ?? {}).some(p => p.n === 'Lucía')) : undefined;
  await form.getByText('Guardar cambios').click();
  await expect(tv.locator('.rk').first()).toContainText('Lucía');
  await expect(tv.locator('.rk').first()).toContainText('17 pts');
  await saved;
  await page.reload();
  await expect(row('Lucía')).toContainText('4 extra');
  // Al recargar, la cabecera crece mientras comprueba el enlace del QR: un toque en ese instante cae en otro sitio.
  await expect(page.locator('#jstat')).toHaveText(/^[✓✗⚠]/);
  await row('Lucía').getByText('Jugar aquí').click();
  await expect(seat.locator('#me')).toContainText('ChavosLucía');
  await expect(seat.locator('.pwrap')).toContainText('17 puntos');
  await page.locator('[data-h=seat-close]').click();
  await page.locator('#ledger [data-h=undo]').first().click();
  await expect(row('Lucía')).not.toContainText('extra');
  await expect(page.locator('#cnt')).toHaveText('(2)');
});

test('reabrir una estación desde premiación permite corregir el resultado una sola vez', async ({ page, context }) => {
  await page.goto('/host');
  await expect(page.locator('#code')).toHaveText(/^[A-Z]{4}$/);
  const phone = await context.newPage();
  await phone.goto('/?c=' + await page.locator('#code').innerText());
  await phone.locator('#jn').fill('Tere');
  await phone.locator('.join-go').click();
  await expect(page.locator('#cnt')).toHaveText('(1)');
  await page.locator('[data-h=play][data-v=g08]').click();
  const mark = page.locator('#cur input[data-a^="m:"]');
  await mark.fill('8');
  await mark.blur();
  await page.locator('[data-a=podio]').click();
  await page.locator('[data-h=plus]').click();
  await expect(phone.locator('#sc')).toContainText('13 pts');
  await page.locator('[data-h=play][data-v=podium]').click();
  await expect(page.locator('#cur h2')).toContainText('Premiación');
  await page.locator('#change-activity summary').click();
  const station = page.locator('#discard-game option[value^="g08/"]');
  await page.selectOption('#discard-game', await station.getAttribute('value') as string);
  await page.locator('[data-h=resume]').click();
  page.once('dialog', prompt => prompt.accept());
  await page.locator('[data-a=reopen]').click();
  await expect(mark).toHaveValue('8');
  await expect(phone.locator('#sc')).toContainText('3 pts');
  await mark.fill('12');
  await mark.blur();
  await page.locator('[data-a=podio]').click();
  await expect(phone.locator('#sc')).toContainText('13 pts');
  await expect(page.locator('#ledger .pl')).toHaveCount(2);
});


import { expect, test } from '@playwright/test';

test('la TV y el invitado pueden corregir el código sin cambiar de identidad', async ({ browser }) => {
  const host = await browser.newPage(), tv = await browser.newPage(), guest = await browser.newPage();
  try {
    await host.goto('/host');
    await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/);
    const code = await host.locator('#code').innerText();
    await tv.goto('/tv?c=12');
    const field = tv.getByLabel('Código de sala');
    await field.fill('1234');
    await tv.getByRole('button', {name: 'Conectar pantalla'}).click();
    await expect(field).toBeFocused();
    await field.fill(code.toLowerCase());
    await tv.getByRole('button', {name: 'Conectar pantalla'}).click();
    await expect(tv.locator('#qr')).toBeVisible();
    await guest.goto('/?as=ensayo&c=IIII');
    await guest.locator('#jn').fill('   ');
    await guest.locator('.join-go').click();
    await expect(guest.locator('#jn')).toBeFocused();
    await guest.locator('#jn').fill('Luz');
    await guest.locator('.join-go').click();
    await expect(guest.locator('#stage [role=status]')).toContainText('La consola aún no responde', { timeout: 12000 });
    await guest.getByRole('link', {name:'Escribir otro código'}).click();
    await guest.getByLabel('Código de sala').fill(code);
    await guest.getByRole('button', {name:'Continuar'}).click();
    await expect(tv.locator('.names')).toContainText('Luz');
    expect(new URL(guest.url()).searchParams.get('as')).toBe('ensayo');
    const first = await host.locator('#queue [data-h=play]').first().getAttribute('data-v');
    await host.locator('#nextBtn').evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(host.locator('#nextBtn')).toBeDisabled();
    await expect(tv.locator('body')).toHaveAttribute('data-game', first!, {timeout:10000});
  } finally { await Promise.all([guest.close(),tv.close(),host.close()]); }
});

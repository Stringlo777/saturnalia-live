import { test, expect } from '@playwright/test';

test('la guía inicia la primera actividad del programa', async ({ page }) => {
  await page.goto('/host');
  await expect(page.locator('#paso-ahora')).toHaveText('Bienvenida');
  const nombre = await page.locator('#paso-sigue').textContent();
  expect(nombre?.trim()).toBeTruthy();
  await page.locator('#paso-accion').click();
  await expect(page.locator('#cur h2')).toContainText(nombre!, { timeout: 15000 });
});

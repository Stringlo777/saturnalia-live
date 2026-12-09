import { test, expect } from '@playwright/test';

test('30 jugadores: incorporar tres llegadas tardías sin mover a quienes ya tienen turno', async ({ browser }) => {
  test.setTimeout(120_000);
  const host = await browser.newPage();
  const tv = await browser.newPage();
  const guests = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await host.goto('/host');
    const codeLabel = host.locator('#code');
    await expect(codeLabel).toHaveText(/^[A-Z]{4}$/);
    const code = await codeLabel.innerText();
    await tv.goto(`/tv?c=${code}`);
    await guests.goto('/inicio');

    async function join(from: number, until: number) {
      await guests.evaluate(({ from, until, code }) => {
        for (let i = from; i < until; i++) {
          const frame = document.createElement('iframe');
          frame.name = `guest-${i}`;
          frame.src = `/?c=${code}&as=late-${i}`;
          document.body.append(frame);
        }
      }, { from, until, code });
      await Promise.all(Array.from({ length: until - from }, async (_, offset) => {
        const i = from + offset;
        const frame = guests.frameLocator(`iframe[name="guest-${i}"]`);
        // Cada frame representa un teléfono. No comparten un teclado durante el registro.
        await frame.locator('#jf').evaluate((el, index) => {
          const form = el as HTMLFormElement;
          form.querySelector<HTMLInputElement>('#jn')!.value = `Invitado ${index + 1}`;
          form.querySelectorAll<HTMLButtonElement>('[data-c]')[index % 4].click();
          form.requestSubmit();
        }, i);
      }));
      await expect(host.locator('#cnt')).toHaveText(`(${until})`, { timeout: 20_000 });
    }

    await join(0, 27);
    await host.locator('[data-h=play][data-v=g07]').click();
    await host.locator('[data-a=rounds]').click();
    const activeNames = tv.locator('.heat-group').first().locator('.heat-names span');
    await expect(activeNames).toHaveCount(6);
    const original = await activeNames.allTextContents();
    const marks = host.getByRole('region', { name: 'Marcas del turno' });
    await expect(marks.locator('label span')).toHaveText(original);
    const firstMark = marks.getByRole('spinbutton').first();
    await firstMark.fill('0');
    await firstMark.press('Tab');
    await expect(marks).toContainText('1 de 6 registradas');
    await join(27, 30);
    const lateTicket = guests.frameLocator('iframe[name="guest-29"]').locator('.heat-ticket');
    await expect(lateTicket).toContainText('Esperando turno');
    await host.getByRole('button', { name: 'Dar turno a pendientes (3)' }).click();
    await expect(lateTicket).toContainText('Tu turno');
    await expect(activeNames).toHaveText(original);
    await expect(host.locator('[data-a=assignLate]')).toHaveCount(0);

    const called = [...original];
    for (let turn = 1; turn < 5; turn++) {
      await host.locator(`[data-a=turn][data-v="${turn}"]`).click();
      await expect(tv.locator('.heat-heading h2')).toHaveText(`Turno ${turn + 1} de 5`);
      await expect(marks.locator('label span')).toHaveText(await activeNames.allTextContents());
      await expect(marks).toContainText('0 de 6 registradas');
      called.push(...await activeNames.allTextContents());
    }
    expect(called).toHaveLength(30);
    expect(new Set(called).size).toBe(30);
    await host.locator('[data-a=turn][data-v="5"]').click();
    await expect(marks).toHaveCount(0);
    await expect(host.locator('.mks input')).toHaveCount(30);
    await expect(host.getByLabel(original[0], { exact: true })).toHaveValue('0');

    await host.locator('[data-h=station][data-v=g03]').click();
    await host.locator('[data-a=rounds]').click();
    await host.locator('[data-a=begin]').click();
    const eliminations = host.getByRole('region', { name: 'Eliminaciones del turno' });
    await eliminations.getByRole('button').first().click();
    await expect(eliminations).toContainText('4 de 5 en pie');
    await join(30, 31);
    await host.getByRole('button', { name: 'Dar turno a pendientes (1)' }).click();
    await expect(host.locator('#cur')).toContainText('En pie: 30 · fuera: 1');
    await expect(host.locator('[data-a=out]').filter({ hasText: 'Invitado 31' })).toHaveCount(1);
    await expect(eliminations).toContainText('4 de 5 en pie');
    await host.locator('[data-a=unout]').click();
    await expect(eliminations).toContainText('5 de 5 en pie');
  } finally {
    await Promise.all([host.close(), tv.close(), guests.close()]);
  }
});

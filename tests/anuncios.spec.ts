import { chromium, expect, test } from '@playwright/test';

test('anuncios: prepara el equipo, prueba la salida y silencia al soltar o desconectar', async ({ baseURL }) => {
  const hardware = process.env.SAT_AUDIO_REAL === '1';
  const browser = await chromium.launch(hardware
    ? { channel: 'msedge', ignoreDefaultArgs: ['--mute-audio'] }
    : { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  try {
    const page = await browser.newPage({ permissions: ['microphone'] });
    await page.addInitScript(() => {
      const media = navigator.mediaDevices, capture = media.getUserMedia.bind(media);
      media.getUserMedia = constraints => {
        document.documentElement.dataset.captures = String(1 + Number(document.documentElement.dataset.captures || 0));
        return capture(constraints);
      };
    });
    await page.goto((process.env.ENSAYO_URL || baseURL) + '/host#announcements');
    await page.locator('#audio-connect').click();
    const talk = page.locator('#audio-talk');
    await expect(talk).toBeEnabled({ timeout: 20000 });
    const selectedRoute = async () => (await page.locator('#audio-in option:checked').innerText()) +
      ' → ' + (await page.locator('#audio-out option:checked').innerText());
    await expect(page.locator('#audio-route')).toHaveText(await selectedRoute());
    if (hardware) {
      await expect(page.locator('#audio-in option:checked')).toHaveText(/hollyland|wireless microphone|lark/i);
      await expect(page.locator('#audio-out option:checked')).toHaveText(/bose|soundlink/i);
    }
    await page.locator('#audio-tone').click();
    await expect(page.locator('#audio-status')).toContainText('Tono de prueba enviado');
    const volume = page.locator('#voice-volume');
    await volume.fill('70');
    await expect(page.locator('#voice-percent')).toHaveText('70 %');
    await talk.focus();
    await page.keyboard.down('Space');
    await expect(talk).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#audio-state')).toHaveText('Al aire');
    await page.keyboard.up('Space');
    await expect(talk).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#audio-state')).toHaveText('En espera');
    if (!hardware) {
      await page.setViewportSize({ width: 320, height: 568 });
      await talk.scrollIntoViewIfNeeded();
      const box = (await talk.boundingBox())!;
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
      await expect(talk).toHaveAttribute('aria-pressed', 'true');
      await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect(talk).toHaveAttribute('aria-pressed', 'false');
      await touch.detach();
      await talk.focus();
    }
    await page.keyboard.down('Space');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(talk).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.up('Space');
    if (await page.locator('#audio-out').isEnabled()) {
      const captures = await page.locator('html').getAttribute('data-captures');
      const out = page.locator('#audio-out'), initial = await out.inputValue();
      const alternative = await out.locator('option').evaluateAll((options, selected) =>
        options.map(option => (option as HTMLOptionElement).value).find(id => id && id !== selected), initial);
      if (alternative) {
        await out.selectOption(alternative);
        await expect(talk).toBeEnabled();
        await expect(page.locator('#audio-route')).toHaveText(await selectedRoute());
        await out.selectOption(initial);
      } else await out.dispatchEvent('change');
      await expect(talk).toBeEnabled();
      await expect(page.locator('html')).toHaveAttribute('data-captures', captures!);
    }
    const peak = await page.locator('#audio-level').evaluate(async (meter: HTMLMeterElement) => {
      let peak = 0;
      for (let i = 0; i < 50; i++) {
        await new Promise(resolve => setTimeout(resolve, 40));
        peak = Math.max(peak, meter.value);
      }
      return peak;
    });
    if (hardware) console.log('Entrada:', await page.locator('#audio-in option:checked').innerText(),
      '| Salida:', await page.locator('#audio-out option:checked').innerText(), '| Nivel máximo:', peak);
    else expect(peak).toBeGreaterThan(0);
    await page.locator('#voice-mode').selectOption('open');
    await talk.click();
    await expect(talk).toHaveText('Silenciar micrófono');
    await volume.focus();
    await expect(talk).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(talk).toHaveAttribute('aria-pressed', 'false');
    await talk.click();
    await page.locator('#audio-lock').click();
    await expect(talk).toBeDisabled();
    await expect(page.locator('#audio-state')).toHaveText('Bloqueado');
    await page.reload();
    await expect(page.locator('#audio-connect')).toBeDisabled();
    await page.locator('#audio-lock').click();
    await expect(talk).toBeDisabled();
    await page.locator('#audio-connect').click();
    await expect(talk).toBeEnabled();
    await page.locator('#audio-stop').click();
    await expect(talk).toBeDisabled();
    await expect(page.locator('#audio-level')).toHaveJSProperty('value', 0);
    await expect(page.locator('#audio-route')).toHaveText('Sin ruta activa.');
    await expect(page.locator('#audio-peak')).toHaveText('Sin señal');
    await page.evaluate(() => {
      const media = navigator.mediaDevices, capture = media.getUserMedia.bind(media);
      media.getUserMedia = async constraints => {
        const stream = await capture(constraints);
        (window as any).lateTrack = stream.getAudioTracks()[0];
        await new Promise<void>(resolve => { (window as any).releaseCapture = resolve; });
        return stream;
      };
    });
    await page.locator('#audio-connect').click();
    await page.waitForFunction(() => !!(window as any).releaseCapture);
    await page.locator('#announcements summary').click();
    await expect(page.locator('#audio-stop')).toBeDisabled();
    await page.evaluate(() => (window as any).releaseCapture());
    await page.waitForFunction(() => (window as any).lateTrack.readyState === 'ended');
  } finally { await browser.close(); }
});

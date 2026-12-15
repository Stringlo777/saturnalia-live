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
    await page.locator('#audio-tone').click();
    await expect(talk).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#audio-tone').click();
    await talk.click();
    await expect(talk).toHaveAttribute('aria-pressed', 'true');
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

test('anuncios: elige Lark y bocina Bluetooth, vuelve solo al reconectar y recuerda la elección', async ({ baseURL }) => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  try {
    const page = await browser.newPage({ permissions: ['microphone'], viewport: { width: 390, height: 900 } });
    // Los dispositivos falsos de Chromium con los nombres que da Windows en la noche real.
    await page.addInitScript(() => {
      const media = navigator.mediaDevices, list = media.enumerateDevices.bind(media);
      const names: Record<string, string[]> = {
        audioinput: ['Predeterminado - Micrófono (Realtek(R) Audio)', 'Micrófono (Realtek(R) Audio)', 'Micrófono (Wireless Microphone) (3547:0003)'],
        audiooutput: ['Predeterminado - Altavoces (Realtek(R) Audio)', 'Auriculares (Bocina Sala Hands-Free AG Audio) (Bluetooth)', 'Altavoces (Bocina Sala) (Bluetooth)'],
      };
      media.enumerateDevices = async () => {
        const seen: Record<string, number> = {};
        const gone: string[] = JSON.parse(sessionStorage.getItem('gone') || '[]');
        return (await list()).map(d => {
          const i = seen[d.kind] = (seen[d.kind] ?? -1) + 1;
          return { deviceId: d.deviceId, kind: d.kind, groupId: d.groupId, label: d.label && (names[d.kind]?.[i] ?? d.label) } as MediaDeviceInfo;
        }).filter(d => !gone.includes(d.label));
      };
      const make = AudioContext.prototype.createWaveShaper;
      AudioContext.prototype.createWaveShaper = function () { return ((window as any).limiter = make.call(this)); };
    });
    const unplug = (...labels: string[]) => page.evaluate(gone => sessionStorage.setItem('gone', JSON.stringify(gone)), labels);
    const changed = () => page.evaluate(() => navigator.mediaDevices.dispatchEvent(new Event('devicechange')));
    const mic = page.locator('#audio-in option:checked'), out = page.locator('#audio-out option:checked');
    const talk = page.locator('#audio-talk'), state = page.locator('#audio-state'), status = page.locator('#audio-status');
    const lark = 'Micrófono (Wireless Microphone) (3547:0003)', bocina = 'Altavoces (Bocina Sala) (Bluetooth)';
    const prepare = async () => { await page.locator('#audio-connect').click(); await expect(talk).toBeEnabled({ timeout: 20000 }); };

    await page.goto((process.env.ENSAYO_URL || baseURL) + '/host#announcements');
    await expect(page.locator('#voice-volume')).toHaveValue('40');
    await prepare();
    await expect(mic).toHaveText('Wireless Microphone');
    await expect(out).toHaveText('Bocina Sala');
    await expect(page.locator('#audio-warning')).toContainText('con un poco de retraso');
    await expect(page.locator('#audio-warning')).toContainText('Contra el pitido');

    // Aunque entre algo cuatro veces más fuerte que el máximo, a la bocina llega como mucho 0.7.
    const loudest = await page.evaluate(async () => {
      const ctx = new OfflineAudioContext(1, 4800, 48000);
      const osc = ctx.createOscillator(), loud = ctx.createGain(), shaper = ctx.createWaveShaper();
      loud.gain.value = 4; shaper.curve = (window as any).limiter.curve;
      osc.connect(loud).connect(shaper).connect(ctx.destination); osc.start();
      return Math.max(...Array.from((await ctx.startRendering()).getChannelData(0), Math.abs));
    });
    expect(loudest).toBeGreaterThan(0.6);
    expect(loudest).toBeLessThanOrEqual(0.7);

    // Enchufar o quitar algo que no se usa no interrumpe, y la lista se pone al día.
    const options = page.locator('#audio-in option');
    await unplug('Micrófono (Realtek(R) Audio)'); await changed();
    await expect(options).toHaveCount(2);
    await unplug(); await changed();
    await expect(options).toHaveCount(3);
    await expect(mic).toHaveText('Wireless Microphone');
    await expect(talk).toBeEnabled();

    // Se apaga la bocina a media noche: micrófono cerrado y a esperar, sin saltar a la laptop.
    await page.locator('#voice-mode').selectOption('open');
    await talk.click();
    await expect(state).toHaveText('Al aire');
    await unplug(bocina); await changed();
    await expect(state).toHaveText('Reconectando');
    await expect(status).toContainText('Se desconectó la bocina');
    await expect(talk).toBeDisabled();
    await expect(talk).toHaveAttribute('aria-pressed', 'false');
    await unplug(); await changed();
    await expect(talk).toBeEnabled({ timeout: 20000 });
    await expect(status).toContainText('Reconectado');
    await expect(talk).toHaveAttribute('aria-pressed', 'false');
    await expect(out).toHaveText('Bocina Sala');

    // El receptor vuelve sin que Windows avise: lo encuentra la revisión periódica.
    await unplug(lark); await changed();
    await expect(status).toContainText('Se desconectó el micrófono');
    await unplug();
    await expect(talk).toBeEnabled({ timeout: 20000 });
    await expect(mic).toHaveText('Wireless Microphone');

    // Se puede dejar de esperar.
    await unplug(lark); await changed();
    await expect(state).toHaveText('Reconectando');
    await page.locator('#audio-stop').click();
    await unplug(); await changed();
    await page.waitForTimeout(2500);
    await expect(state).toHaveText('Desconectado');
    await expect(talk).toBeDisabled();

    // Una elección a mano se recuerda; un reemplazo automático no la borra.
    await prepare();
    await page.locator('#audio-in').selectOption({ label: 'Realtek(R) Audio' });
    await expect(talk).toBeEnabled({ timeout: 20000 });
    await page.reload(); await prepare();
    await expect(mic).toHaveText('Realtek(R) Audio');
    await unplug('Micrófono (Realtek(R) Audio)');
    await page.reload(); await prepare();
    await expect(mic).toHaveText('Wireless Microphone');
    await unplug();
    await page.reload(); await prepare();
    await expect(mic).toHaveText('Realtek(R) Audio');
    await expect(page.locator('#audio-warning')).toContainText('El receptor Lark está conectado');
    if (process.env.SAT_CAPTURA) await page.locator('#announcements').screenshot({ path: process.env.SAT_CAPTURA });
  } finally { await browser.close(); }
});

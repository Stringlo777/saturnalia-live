import { $ } from '../shared/util';

export function setupAnnouncements() {
  const panel = $<HTMLDetailsElement>('#announcements');
  if (location.hash === '#announcements') panel.open = true;
  $('#voceo-link').onclick = () => { panel.open = true; };
  const connect = $<HTMLButtonElement>('#audio-connect'), stop = $<HTMLButtonElement>('#audio-stop');
  const input = $<HTMLSelectElement>('#audio-in'), output = $<HTMLSelectElement>('#audio-out');
  const talk = $<HTMLButtonElement>('#audio-talk'), tone = $<HTMLButtonElement>('#audio-tone');
  const meter = $<HTMLMeterElement>('#audio-level'), status = $('#audio-status');
  const volume = $<HTMLInputElement>('#voice-volume'), indicator = $('#audio-state');
  const mode = $<HTMLSelectElement>('#voice-mode'), lock = $<HTMLButtonElement>('#audio-lock');
  const lockKey = 'sat-mic-blocked';
  const blocked = () => localStorage.getItem(lockKey) === '1';
  volume.value = localStorage.getItem('sat-voice-volume') ?? '100';
  const showVolume = () => {
    $('#voice-percent').textContent = volume.value + ' %';
    volume.setAttribute('aria-valuetext', volume.value + ' por ciento');
  };
  showVolume();
  volume.oninput = () => {
    showVolume();
    localStorage.setItem('sat-voice-volume', volume.value);
    if (gate && context && talk.getAttribute('aria-pressed') === 'true') gate.gain.setTargetAtTime(volume.valueAsNumber / 100, context.currentTime, 0.008);
  };
  let speaker = new Audio();
  const media = navigator.mediaDevices;
  let stream: MediaStream | undefined, context: AudioContext | undefined;
  let gate: GainNode | undefined, bus: AudioNode | undefined;
  let routeTo: ((id: string) => Promise<void>) | undefined;
  const route = $('#audio-route'), peakLabel = $('#audio-peak');
  const showRoute = () => { route.textContent = input.selectedOptions[0].text + ' → ' + output.selectedOptions[0].text; };
  let generation = 0, frame = 0;
  let interrupted = false;
  const idleLabel = () => mode.value === 'open' ? 'Abrir micrófono' : 'Mantén pulsado para anunciar';
  function silence() {
    if (gate && context) { gate.gain.cancelScheduledValues(context.currentTime); gate.gain.setValueAtTime(0, context.currentTime); }
    talk.setAttribute('aria-pressed', 'false');
    talk.textContent = idleLabel();
    indicator.textContent = blocked() ? 'Bloqueado' : interrupted ? 'Entrada interrumpida' : gate ? 'En espera' : 'Desconectado';
    if (!talk.disabled) status.textContent = mode.value === 'open' ? 'Pulsa para abrir el micrófono. Pulsa otra vez para silenciar.' : 'Listo. Mantén pulsado para hablar y suelta para silenciar.';
  }
  function disconnect(message: string) {
    generation++; silence(); cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop()); stream = undefined;
    speaker.pause(); speaker.srcObject = null;
    speaker = new Audio();
    if (context) void context.close().catch(() => {});
    gate = undefined; context = undefined; bus = undefined; meter.value = 0;
    routeTo = undefined; route.textContent = 'Sin ruta activa.'; peakLabel.textContent = 'Sin señal';
    interrupted = false;
    indicator.textContent = blocked() ? 'Bloqueado' : 'Desconectado';
    input.disabled = output.disabled = tone.disabled = talk.disabled = stop.disabled = true;
    connect.disabled = blocked(); status.textContent = blocked() ? 'Captura bloqueada en Saturnalia. Desbloquea y prepara el audio para volver a usarlo.' : message;
  }
  function syncLock() {
    const active = blocked();
    lock.setAttribute('aria-pressed', String(active));
    lock.textContent = active ? 'Desbloquear micrófono' : 'Bloquear micrófono';
    disconnect('Micrófono disponible. Pulsa Preparar audio para conectarlo.');
  }
  if (blocked()) syncLock();
  lock.onclick = () => { if (blocked()) localStorage.removeItem(lockKey); else localStorage.setItem(lockKey, '1'); syncLock(); };
  window.addEventListener('storage', e => { if (e.key === lockKey || e.key === null) syncLock(); });
  mode.onchange = silence;
  function populate(select: HTMLSelectElement, devices: MediaDeviceInfo[], preferred: RegExp, chosen: string) {
    const options = devices.map(d => {
      const label = d.label.replace(/\s*\([\da-f]{4}:[\da-f]{4}\)$/i, '')
        .replace(/^(?:Micrófono|Altavoces|Microphone|Speakers) \((.+?)\)(?: \(Bluetooth\))?$/i, '$1');
      const option = new Option(label || 'Dispositivo de audio', d.deviceId);
      option.title = d.label;
      return option;
    });
    select.replaceChildren(...options);
    const match = devices.find(d => d.deviceId === chosen) ??
      devices.find(d => d.deviceId !== 'default' && d.deviceId !== 'communications' && preferred.test(d.label)) ?? devices[0];
    if (match) select.value = match.deviceId;
  }
  async function prepare() {
    if (blocked()) return syncLock();
    const preferredIn = input.value || localStorage.getItem('sat-announcement-in') || '';
    const preferredOut = output.value || localStorage.getItem('sat-announcement-out') || '';
    disconnect('Conectando micrófono y bocina…');
    if (!media?.getUserMedia) { status.textContent = 'Abre la consola por HTTPS o en localhost para usar el micrófono.'; return; }
    const current = generation;
    indicator.textContent = 'Conectando';
    connect.disabled = true; stop.disabled = false;
    const capture = async (id?: string) => {
      const opened = await media.getUserMedia({ audio: { ...(id ? { deviceId: { exact: id } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
      if (current !== generation) { opened.getTracks().forEach(t => t.stop()); throw Error('Cancelado'); }
      stream = opened;
    };
    try {
      const ctx = context = new AudioContext({ latencyHint: 'interactive' });
      await ctx.resume();
      if (current !== generation) return;
      await capture();
      const devices = await media.enumerateDevices();
      if (current !== generation) return;
      populate(input, devices.filter(d => d.kind === 'audioinput'), /hollyland|wireless microphone|lark/i, preferredIn);
      populate(output, devices.filter(d => d.kind === 'audiooutput'), /bose|soundlink/i, preferredOut);
      if (input.value && stream!.getAudioTracks()[0].getSettings().deviceId !== input.value) {
        stream!.getTracks().forEach(t => t.stop()); await capture(input.value);
      }
      const routable = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
      bus = ctx.destination;
      if (routable.setSinkId) routeTo = routable.setSinkId.bind(ctx);
      else if (typeof speaker.setSinkId === 'function' && output.value) {
        const bridge = ctx.createMediaStreamDestination();
        bus = bridge;
        speaker.srcObject = bridge.stream;
        routeTo = speaker.setSinkId.bind(speaker);
      }
      if (routeTo && output.value) await routeTo(output.value);
      else output.replaceChildren(new Option('Salida predeterminada del sistema', ''));
      if (current !== generation) return;
      const source = ctx.createMediaStreamSource(stream!), analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      gate = ctx.createGain(); gate.gain.value = 0;
      const rumble = ctx.createBiquadFilter(), compressor = ctx.createDynamicsCompressor();
      rumble.type = 'highpass'; rumble.frequency.value = 75; rumble.Q.value = 0.707;
      rumble.channelCount = 1; rumble.channelCountMode = 'explicit';
      compressor.threshold.value = -16; compressor.knee.value = 10; compressor.ratio.value = 3;
      compressor.attack.value = 0.005; compressor.release.value = 0.14;
      source.connect(analyser); source.connect(rumble).connect(compressor).connect(gate).connect(bus);
      if (speaker.srcObject) await speaker.play();
      if (current !== generation) return;
      const samples = new Float32Array(analyser.fftSize);
      let heldPeak = 0, lastReading = -Infinity;
      const measure = () => {
        analyser.getFloatTimeDomainData(samples);
        for (const sample of samples) heldPeak = Math.max(heldPeak, Math.abs(sample));
        if (performance.now() - lastReading >= 250) {
          const db = 20 * Math.log10(Math.max(heldPeak, 0.001));
          meter.value = Math.min(1, (db + 60) / 60);
          peakLabel.textContent = db <= -60 ? 'Sin señal' : Math.round(db) + ' dBFS' + (db > -3 ? ' · Baja la ganancia del receptor' : ' de pico');
          lastReading = performance.now(); heldPeak = 0;
        }
        frame = requestAnimationFrame(measure);
      };
      measure();
      const track = stream!.getAudioTracks()[0];
      track.onended = () => { if (generation === current) disconnect('El micrófono se desconectó. Vuelve a preparar el audio.'); };
      const syncInput = () => {
        if (generation !== current) return;
        interrupted = track.muted;
        talk.disabled = interrupted || tone.disabled;
        silence();
        if (interrupted) status.textContent = 'El dispositivo interrumpió la entrada. Revisa el botón de silencio y la conexión del receptor.';
      };
      track.onmute = track.onunmute = syncInput;
      localStorage.setItem('sat-announcement-in', input.value);
      localStorage.setItem('sat-announcement-out', output.value);
      input.disabled = tone.disabled = talk.disabled = false;
      output.disabled = !output.value;
      syncInput();
      showRoute();
    } catch (e) {
      if (current === generation) disconnect((e as Error).name === 'NotAllowedError'
        ? 'Permite el micrófono y la salida de audio en los permisos del sitio y vuelve a preparar el audio.'
        : 'No se pudo abrir el equipo de audio. ' + (e as Error).message);
    }
  }
  connect.onclick = input.onchange = () => void prepare();
  output.onchange = async () => {
    const current = generation;
    silence();
    talk.disabled = tone.disabled = input.disabled = output.disabled = true;
    status.textContent = 'Cambiando de bocina…';
    try {
      if (!routeTo) throw Error('Salida no disponible');
      await routeTo(output.value);
      if (current !== generation) return;
      localStorage.setItem('sat-announcement-out', output.value);
      tone.disabled = input.disabled = output.disabled = false;
      talk.disabled = interrupted;
      silence();
      showRoute();
    } catch {
      if (current === generation) disconnect('No se pudo cambiar de bocina. Vuelve a preparar el audio.');
    }
  };
  stop.onclick = () => disconnect('Audio desconectado.');
  tone.onclick = () => {
    if (!context || !bus) return;
    const osc = context.createOscillator(), volume = context.createGain(), t = context.currentTime;
    osc.frequency.value = 660;
    volume.gain.setValueAtTime(0, t); volume.gain.linearRampToValueAtTime(0.08, t + 0.04);
    volume.gain.linearRampToValueAtTime(0, t + 0.45);
    osc.connect(volume).connect(bus); osc.start(t); osc.stop(t + 0.46);
    status.textContent = 'Tono de prueba enviado a ' + output.selectedOptions[0].text + '.';
  };
  function announce() {
    if (!gate || !context || talk.disabled || interrupted || blocked()) return;
    gate.gain.setTargetAtTime(volume.valueAsNumber / 100, context.currentTime, 0.005);
    talk.setAttribute('aria-pressed', 'true'); talk.textContent = mode.value === 'open' ? 'Silenciar micrófono' : 'Suelta para silenciar';
    indicator.textContent = 'Al aire'; status.textContent = mode.value === 'open' ? 'Manos libres al aire. Pulsa Silenciar micrófono o presiona Escape.' : 'Anuncio en vivo. Suelta para silenciar.';
  }
  const whileHeld = () => mode.value === 'hold';
  talk.onpointerdown = e => { if (whileHeld() && e.button === 0 && e.isPrimary) { talk.setPointerCapture(e.pointerId); announce(); } };
  talk.onpointerup = talk.onpointercancel = talk.onlostpointercapture = talk.onblur = () => { if (whileHeld()) silence(); };
  talk.onclick = () => { if (!whileHeld()) { if (talk.getAttribute('aria-pressed') === 'true') silence(); else announce(); } };
  talk.onkeydown = e => { if ([' ', 'Enter'].includes(e.key) && (whileHeld() || e.repeat)) { e.preventDefault(); if (whileHeld() && !e.repeat) announce(); } };
  talk.onkeyup = e => { if (whileHeld() && [' ', 'Enter'].includes(e.key)) { e.preventDefault(); silence(); } };
  window.addEventListener('keydown', e => { if (e.key === 'Escape') silence(); });
  window.addEventListener('blur', silence);
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); });
  panel.ontoggle = () => { if (!panel.open) disconnect('Audio desconectado.'); };
  window.addEventListener('pagehide', () => disconnect('Audio desconectado.'));
  media?.addEventListener('devicechange', async () => {
    if (!gate) return;
    const current = generation;
    const devices = await media.enumerateDevices().catch(() => []);
    if (current === generation && [input.value, output.value].some(id => id && !devices.some(d => d.deviceId === id))) {
      disconnect('Cambió el equipo conectado. Vuelve a preparar el audio.');
    }
  });
}

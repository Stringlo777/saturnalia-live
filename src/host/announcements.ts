import { $ } from '../shared/util';

type Kind = 'lark' | 'bluetooth' | 'handsfree' | 'virtual' | 'other';
type Pick = { id: string; label: string };
type Route = { input: Pick; output: Pick };

function kind(label: string): Kind {
  if (/hands[- ]?free|manos libres|ag audio/i.test(label)) return 'handsfree';
  if (/hollyland|lark|wireless mic/i.test(label)) return 'lark';
  if (/bluetooth|bose|soundlink|jbl|soundcore|wonderboom|megaboom/i.test(label)) return 'bluetooth';
  if (/virtual|noise-cancelling|cable (input|output)|voicemeeter|steam streaming/i.test(label)) return 'virtual';
  return 'other';
}
/** Windows antepone «2- » al nombre si el mismo aparato entra por otro puerto USB. */
const plain = (label: string) => label.replace(/\(\d+- /, '(');
/** «default» y «communications» son atajos de Windows: apuntan a un equipo que puede cambiar. */
const isAlias = (id: string) => id === 'default' || id === 'communications';

/** Lo que la persona eligió; si no está, el equipo de la noche; si tampoco, el de Windows. */
function choose(devices: MediaDeviceInfo[], want: Kind, avoid: Kind[], saved: Pick) {
  const real = devices.filter(d => !isAlias(d.deviceId));
  return devices.find(d => d.deviceId === saved.id) ??
    (saved.label ? real.find(d => plain(d.label) === plain(saved.label)) : undefined) ??
    real.find(d => kind(d.label) === want) ??
    [...devices.slice(0, 1), ...real].find(d => !avoid.includes(kind(d.label))) ??
    devices[0];
}
const chooseInput = (d: MediaDeviceInfo[], saved: Pick) => choose(d.filter(x => x.kind === 'audioinput'), 'lark', ['bluetooth', 'handsfree'], saved);
const chooseOutput = (d: MediaDeviceInfo[], saved: Pick) => choose(d.filter(x => x.kind === 'audiooutput'), 'bluetooth', ['handsfree', 'lark'], saved);

/** Tope suave: por debajo de la mitad no toca nada; nunca deja pasar más de 0.7 (−3 dBFS). */
function ceiling() {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1, a = Math.abs(x);
    curve[i] = a <= 0.5 ? x : Math.sign(x) * (0.5 + 0.2 * Math.tanh((a - 0.5) / 0.2));
  }
  return curve;
}

function explain(e: Error) {
  const known: Record<string, string> = {
    NotAllowedError: 'Permite el micrófono y la salida de audio en los permisos del sitio y vuelve a preparar el audio.',
    NotFoundError: 'No encuentro ningún micrófono. Conecta el receptor Lark por USB y vuelve a preparar el audio.',
    NotReadableError: 'Windows no deja abrir el micrófono. Cierra otros programas que lo usen y revisa Configuración → Privacidad y seguridad → Micrófono.',
    OverconstrainedError: 'El micrófono elegido ya no está. Vuelve a preparar el audio.',
  };
  return known[e.name] ?? 'No se pudo abrir el equipo de audio. ' + e.message;
}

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
  const route = $('#audio-route'), peakLabel = $('#audio-peak');
  const warning = document.createElement('p');
  warning.id = 'audio-warning'; warning.className = 'mute'; warning.style.whiteSpace = 'pre-line';
  route.after(warning);
  const lockKey = 'sat-mic-blocked';
  const blocked = () => localStorage.getItem(lockKey) === '1';
  // Cada vez que se abre la consola, el volumen empieza moderado para no acoplar.
  volume.value = String(Math.min(Number(localStorage.getItem('sat-voice-volume') ?? 40), 60));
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
  let generation = 0, frame = 0, retry = 0;
  let interrupted = false;
  /** La ruta que se espera recuperar tras una desconexión. */
  let waiting: Route | undefined;

  const saved = (side: 'in' | 'out'): Pick => ({
    id: localStorage.getItem('sat-announcement-' + side) ?? '',
    label: localStorage.getItem(`sat-announcement-${side}-label`) ?? '',
  });
  const selected = (select: HTMLSelectElement): Pick => ({ id: select.value, label: select.selectedOptions[0]?.title ?? '' });
  const remember = (side: 'in' | 'out', select: HTMLSelectElement) => {
    const { id, label } = selected(select);
    localStorage.setItem('sat-announcement-' + side, id);
    localStorage.setItem(`sat-announcement-${side}-label`, label);
  };
  const showRoute = () => { route.textContent = input.selectedOptions[0].text + ' → ' + output.selectedOptions[0].text; };

  function showWarning() {
    const lines: string[] = [];
    const mic = gate ? kind(selected(input).label) : undefined;
    const out = gate ? kind(selected(output).label) : undefined;
    if (mic === 'bluetooth' || mic === 'handsfree') lines.push('⚠ Un micrófono Bluetooth pone la bocina en modo llamada. Usa el receptor Lark.');
    else if (mic && mic !== 'lark') lines.push([...input.options].some(o => kind(o.title) === 'lark')
      ? 'El receptor Lark está conectado: elígelo en Micrófono.'
      : 'No veo el receptor Lark. Conéctalo por USB y aparecerá en Micrófono.');
    if (out === 'handsfree') lines.push('⚠ «Hands-Free» suena mal y tarde. Elige la misma bocina sin esas palabras.');
    if (out === 'bluetooth') lines.push('Bocina Bluetooth: tu voz saldrá con un poco de retraso. Es del Bluetooth y la consola no puede quitarlo.');
    else if (!gate) lines.push('Con bocina Bluetooth la voz sale con un poco de retraso.');
    lines.push('Contra el pitido: aleja el micrófono de la bocina y sube el volumen poco a poco. Escape silencia.');
    warning.textContent = lines.join('\n');
  }

  const idleLabel = () => mode.value === 'open' ? 'Abrir micrófono' : 'Mantén pulsado para anunciar';
  const testNotes = new Set<OscillatorNode>();
  function stopTestNotes() {
    for (const note of testNotes) {
      note.disconnect();
      note.stop();
    }
    testNotes.clear();
  }
  function silence() {
    stopTestNotes();
    if (gate && context) { gate.gain.cancelScheduledValues(context.currentTime); gate.gain.setValueAtTime(0, context.currentTime); }
    talk.setAttribute('aria-pressed', 'false');
    talk.textContent = idleLabel();
    indicator.textContent = blocked() ? 'Bloqueado' : waiting ? 'Reconectando' : interrupted ? 'Entrada interrumpida' : gate ? 'En espera' : 'Desconectado';
    if (!talk.disabled) status.textContent = mode.value === 'open' ? 'Pulsa para abrir el micrófono. Pulsa otra vez para silenciar.' : 'Listo. Mantén pulsado para hablar y suelta para silenciar.';
  }
  function disconnect(message: string) {
    generation++; waiting = undefined; clearInterval(retry);
    silence(); cancelAnimationFrame(frame);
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
    showWarning();
  }

  /** Cierra el micrófono y espera a que vuelva el mismo equipo. Nunca salta solo a otra bocina. */
  function waitFor(lost: Route, message: string) {
    disconnect(message);
    waiting = lost;
    stop.disabled = false;
    indicator.textContent = 'Reconectando';
    retry = window.setInterval(() => void tryReconnect(), 2000);
  }
  const present = (devices: MediaDeviceInfo[], type: MediaDeviceKind, pick: Pick) => !pick.id || devices.some(d =>
    d.kind === type && (isAlias(pick.id) ? d.deviceId === pick.id && d.label === pick.label : d.deviceId === pick.id || plain(d.label) === plain(pick.label)));
  async function tryReconnect() {
    const target = waiting, current = generation;
    if (!target) return;
    const devices = await media.enumerateDevices().catch(() => []);
    if (current !== generation || !present(devices, 'audioinput', target.input) || !present(devices, 'audiooutput', target.output)) return;
    await prepare(target);
  }
  async function checkRoute() {
    if (!gate) return;
    const current = generation, now = { input: selected(input), output: selected(output) };
    const devices = await media.enumerateDevices().catch(() => []);
    if (current !== generation || !devices.length) return;
    const micGone = !present(devices, 'audioinput', now.input);
    if (!micGone && present(devices, 'audiooutput', now.output)) {
      // Todo sigue: solo poner al día las listas, p. ej. si se acaba de enchufar el Lark.
      const refresh = (select: HTMLSelectElement, type: MediaDeviceKind, pick: Pick) => {
        const list = devices.filter(d => d.kind === type);
        if (pick.id) populate(select, list, list.find(d => d.deviceId === pick.id) ?? list.find(d => d.label === pick.label));
      };
      refresh(input, 'audioinput', now.input);
      refresh(output, 'audiooutput', now.output);
      showWarning();
      return;
    }
    const lost = micGone ? now.input : now.output;
    if (isAlias(lost.id)) disconnect('Windows cambió de equipo de audio. Pulsa Preparar audio.');
    else waitFor(now, `Se desconectó ${micGone ? 'el micrófono' : 'la bocina'}. Vuelve a conectarlo: el audio regresa solo, con el micrófono cerrado.`);
  }

  function syncLock() {
    const active = blocked();
    lock.setAttribute('aria-pressed', String(active));
    lock.textContent = active ? 'Desbloquear micrófono' : 'Bloquear micrófono';
    disconnect('Micrófono disponible. Pulsa Preparar audio para conectarlo.');
  }
  if (blocked()) syncLock(); else showWarning();
  lock.onclick = () => { if (blocked()) localStorage.removeItem(lockKey); else localStorage.setItem(lockKey, '1'); syncLock(); };
  window.addEventListener('storage', e => { if (e.key === lockKey || e.key === null) syncLock(); });
  mode.onchange = silence;
  function populate(select: HTMLSelectElement, devices: MediaDeviceInfo[], chosen: MediaDeviceInfo | undefined) {
    select.replaceChildren(...devices.map(d => {
      const label = d.label.replace(/\s*\([\da-f]{4}:[\da-f]{4}\)$/i, '')
        .replace(/^(?:Micrófono|Altavoces|Microphone|Speakers) \((.+?)\)(?: \(Bluetooth\))?$/i, '$1');
      const option = new Option(label || 'Dispositivo de audio', d.deviceId);
      option.title = d.label;
      return option;
    }));
    if (chosen) select.value = chosen.deviceId;
  }
  /** `again` es la ruta a recuperar tras una desconexión. */
  async function prepare(again?: Route) {
    if (blocked()) return syncLock();
    const wantIn = again?.input ?? saved('in'), wantOut = again?.output ?? saved('out');
    disconnect(again ? 'Reconectando…' : 'Conectando micrófono y bocina…');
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
      // Con el permiso ya dado se abre directamente el correcto: abrir de paso el
      // micrófono de una bocina Bluetooth la dejaría en modo llamada.
      const known = (await media.enumerateDevices()).filter(d => d.label);
      if (current !== generation) return;
      await capture(chooseInput(known, wantIn)?.deviceId);
      const devices = await media.enumerateDevices();
      if (current !== generation) return;
      populate(input, devices.filter(d => d.kind === 'audioinput'), chooseInput(devices, wantIn));
      populate(output, devices.filter(d => d.kind === 'audiooutput'), chooseOutput(devices, wantOut));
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
      const limiter = ctx.createWaveShaper();
      limiter.curve = ceiling();
      source.connect(analyser); source.connect(rumble).connect(compressor).connect(gate).connect(limiter).connect(bus);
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
      track.onended = () => {
        if (generation === current) waitFor({ input: selected(input), output: selected(output) }, 'Se desconectó el micrófono. Vuelve a conectarlo: el audio regresa solo, con el micrófono cerrado.');
      };
      const syncInput = () => {
        if (generation !== current) return;
        interrupted = track.muted;
        talk.disabled = interrupted || tone.disabled;
        silence();
        if (interrupted) status.textContent = 'El dispositivo interrumpió la entrada. Revisa el botón de silencio y la conexión del receptor.';
      };
      track.onmute = track.onunmute = syncInput;
      input.disabled = tone.disabled = talk.disabled = false;
      output.disabled = !output.value;
      syncInput();
      showRoute();
      showWarning();
      if (again && !interrupted) status.textContent = 'Reconectado. El micrófono está cerrado hasta que lo abras.';
    } catch (e) {
      if (current !== generation) return;
      // Recién enchufado, Windows puede tardar unos segundos en dejar abrirlo.
      if (again && (e as Error).name !== 'NotAllowedError') waitFor(again, 'El equipo volvió pero aún no responde. Reintentando…');
      else disconnect(explain(e as Error));
    }
  }
  connect.onclick = () => void prepare();
  input.onchange = () => { remember('in', input); void prepare(); };
  output.onchange = async () => {
    const current = generation;
    silence();
    talk.disabled = tone.disabled = input.disabled = output.disabled = true;
    status.textContent = 'Cambiando de bocina…';
    try {
      if (!routeTo) throw Error('Salida no disponible');
      await routeTo(output.value);
      if (current !== generation) return;
      remember('out', output);
      tone.disabled = input.disabled = output.disabled = false;
      talk.disabled = interrupted;
      silence();
      showRoute();
      showWarning();
    } catch {
      if (current === generation) disconnect('No se pudo cambiar de bocina. Vuelve a preparar el audio.');
    }
  };
  stop.onclick = () => disconnect('Audio desconectado.');
  tone.onclick = () => {
    if (!context || !bus) return;
    silence();
    // Dos notas, tras un respiro: las bocinas Bluetooth se comen el principio.
    for (const [hz, delay] of [[660, 0.2], [880, 0.55]]) {
      const osc = context.createOscillator(), level = context.createGain(), t = context.currentTime + delay;
      testNotes.add(osc);
      osc.onended = () => { testNotes.delete(osc); osc.disconnect(); level.disconnect(); };
      osc.frequency.value = hz;
      level.gain.setValueAtTime(0, t); level.gain.linearRampToValueAtTime(0.18, t + 0.02);
      level.gain.setValueAtTime(0.18, t + 0.23); level.gain.linearRampToValueAtTime(0, t + 0.35);
      osc.connect(level).connect(bus); osc.start(t); osc.stop(t + 0.36);
    }
    status.textContent = 'Tono de prueba enviado a ' + output.selectedOptions[0].text + '. Si no se oye, sube el volumen de la bocina.';
  };
  function announce() {
    if (!gate || !context || talk.disabled || interrupted || blocked()) return;
    stopTestNotes();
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
  media?.addEventListener('devicechange', () => void (waiting ? tryReconnect() : checkRoute()));
}

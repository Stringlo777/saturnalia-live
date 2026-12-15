import { currentPhoto } from '../games/foto';
import QRCode from 'qrcode';
import { setupAnnouncements } from './announcements';
import { BY_ID, DEFAULT_QUEUE, EXTRAS, GAMES, GUIA } from '../games';
import { norm } from '../games/helpers';
import { BONO_ESPIRITU } from '../games/guia';
import { connBanner, keepAwake } from '../shared/chrome';
import type { HostCtx } from '../games/types';
import { AHORRO, checkpointRoom, hostLedger, hostNewRoom, hostOpenRoom, hostSave, IS_LOCAL, isLoopback, joinOptions, openChannel, reachable, type JoinOpt } from '../shared/net';
import { sfx } from '../shared/audio';
import { confetti, TRANS_MS } from '../shared/fx';
import type { Entry, Pub, PubPlayer, Room } from '../shared/types';
import { $, CATC, CATS, copyText, esc, uuid } from '../shared/util';

const fresh = (): Room => ({ code: '', game: 'lobby', g: BY_ID.lobby.init(), rk: 0, players: {}, ledger: [], queue: [...DEFAULT_QUEUE], trans: null });

// ---------- arranque: nunca una pantalla en blanco ----------
const BOOT_TIMEOUT_MS = 12_000;
/** Traduce un fallo de arranque a: qué pasó y qué hacer. `null` = sigue intentando, pero ya tardó demasiado. */
function explain(error: unknown): { title: string; what: string; steps: string[] } {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (error === null) return { title: 'La conexión está tardando demasiado', what: 'La consola sigue intentando. Si lo logra, se abrirá sola.', steps: ['Revisa que la laptop tenga Internet (abre cualquier página).', 'Si sigue igual, pulsa «Reintentar».'] };
  if (IS_LOCAL) return { title: 'No se pudo abrir la consola', what: 'Falló el arranque en modo local.', steps: ['Revisa que <code>npm run local</code> siga abierto en la laptop.', 'Pulsa «Reintentar».'] };
  if (/anonymous/i.test(msg)) return { title: 'Supabase tiene apagadas las sesiones anónimas', what: 'La consola no puede identificarse (<code>anonymous_provider_disabled</code>).', steps: ['Abre <a href="https://supabase.com/dashboard/project/vxaozndrcajpbgbtoucf/auth/providers" target="_blank" rel="noopener">Supabase → Authentication → Sign In / Providers</a>.', 'Activa «Allow anonymous sign-ins» y guarda.', 'Vuelve aquí y pulsa «Reintentar».'] };
  if (/muchas personas|rate limit|429/i.test(msg)) return { title: 'Supabase frenó las entradas por demasiados intentos', what: 'Hubo muchos inicios de sesión seguidos desde esta red (error 429).', steps: ['Espera unos minutos sin recargar muchas veces.', 'Pulsa «Reintentar».'] };
  if (!navigator.onLine) return { title: 'La laptop no tiene Internet', what: 'No se puede llegar a Supabase.', steps: ['Conecta la laptop al Wi-Fi o a los datos del celular.', 'Pulsa «Reintentar».'] };
  if (/fetch|network|load failed|abort|sesión anónima|recuperar la sala|crear la sala|no hay conexión/i.test(msg)) return { title: 'No se pudo conectar con Supabase', what: 'El servidor que guarda la partida no responde.', steps: ['Revisa que la laptop tenga Internet.', 'Comprueba en el panel de Supabase que el proyecto no esté en pausa.', 'Pulsa «Reintentar».'] };
  return { title: 'No se pudo abrir la consola', what: 'Ocurrió un error al arrancar.', steps: ['Pulsa «Reintentar».', 'Si se repite, usa el modo local.'] };
}
function bootError(error: unknown) {
  const info = explain(error);
  $('#app').classList.add('hidden');
  $('#boot').hidden = false;
  $('#boot-title').textContent = info.title;
  $('#boot-body').innerHTML = `<p>${info.what}</p><ol>${info.steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <button id="host-retry" class="pri">Reintentar</button>
    ${IS_LOCAL ? '' : `<h3>Si no hay forma: modo local</h3>
    <p><b>Con celulares (plan B):</b> en la laptop, ejecuta <code>npm run local</code> y abre <code>http://IP-de-la-laptop:5173/host</code>.</p>
    <p><a href="/host?local">Abrir solo la consola y la TV en modo local</a> (los celulares no podrán entrar desde esta página).</p>
    <p class="mute">El modo local usa una sala aparte. La partida guardada en Internet no se borra.</p>`}
    ${error === null ? '' : `<details><summary>Detalle técnico</summary><code>${esc(error instanceof Error ? error.message : String(error))}</code></details>`}`;
  $('#host-retry').onclick = () => location.reload();
}

// ---------- guardado en la nube ----------
// net.ts no avisa si el guardado llegó, así que se observa la petición que guarda la sala (PATCH /rest/v1/rooms).
const cloud = { saved: 0, okAt: 0, failed: false };
if (!IS_LOCAL) {
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (init?.method !== 'PATCH' || !url.includes('/rest/v1/rooms')) return send(input, init);
    let revision = 0;
    try { revision = JSON.parse(String(init.body)).state.savedAt ?? 0; } catch { /* petición con otra forma */ }
    // Sin límite de tiempo, una petición colgada detiene todos los guardados siguientes.
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15_000);
    try {
      const response = await send(input, { ...init, signal: init.signal ?? stop.signal });
      // Una respuesta «bien» pero sin filas significa que no se guardó nada.
      const rows = response.ok ? await response.clone().json().catch(() => null) : null;
      cloud.failed = !(Array.isArray(rows) && rows.length);
      if (!cloud.failed) { cloud.saved = Math.max(cloud.saved, revision); cloud.okAt = Date.now(); }
      return response;
    } catch (error) { cloud.failed = true; throw error; }
    finally { clearTimeout(timer); }
  };
}
/** El modo local escribe en la misma clave `sat-room`: aquí se recuerda aparte la sala de Internet. */
const CLOUD_ROOM = 'sat-room-nube';

// ---------- acciones destructivas: dos toques ----------
let armed = { key: '', at: 0 };
/** El primer toque arma el botón. Solo cuenta un segundo toque separado (no un doble clic) y antes de 5 s. */
function twice(button: HTMLElement, key: string) {
  const since = Date.now() - armed.at;
  if (armed.key === key && since < 5000) {
    if (since < 600) return false;
    armed = { key: '', at: 0 };
    button.textContent = button.dataset.label ?? button.textContent;
    return true;
  }
  armed = { key, at: Date.now() };
  const at = armed.at, label = (button.dataset.label ??= button.textContent ?? '');
  button.textContent = '¿Seguro? Toca otra vez';
  setTimeout(() => { if (armed.key !== key || armed.at === at) button.textContent = label; }, 5000);
  return false;
}
const RISKY_ACTIONS = ['resetPts', 'clearPlayers'];

async function main() {
  try { setupAnnouncements(); } catch (error) { console.error('El voceo no está disponible', error); }
  const cloudRoom = IS_LOCAL ? null : localStorage.getItem(CLOUD_ROOM);
  if (cloudRoom) localStorage.setItem('sat-room', cloudRoom);
  const previous = IS_LOCAL ? null : localStorage.getItem('sat-room');
  const room = await hostOpenRoom(fresh);
  if (!IS_LOCAL) localStorage.setItem(CLOUD_ROOM, room.code);
  // Una partida guardada dañada o de otra versión no debe impedir que la consola abra.
  if (!BY_ID[room.game]) { room.game = 'lobby'; room.g = {}; }
  room.g ||= BY_ID[room.game].init();
  room.queue = room.queue.filter(id => BY_ID[id]);
  const net = await openChannel(room.code, 'host');
  const tvc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('sat-tv-' + room.code) : null;
  let nextEntry = Math.max(0, ...room.ledger.map((e) => e.id)) + 1;
  const seen: Record<string, number> = {};
  const seatFrames = new Map<string, HTMLIFrameElement>();

  const isExtra = (game: string) => game === 'ajuste-extra' || !!BY_ID[game]?.extra;
  /** Puntos del campeonato: juegos de la guía + bonos. Los juegos extra se cuentan aparte. */
  const pts = (id: string) => room.ledger.filter((e) => e.pid === id && !e.void && !isExtra(e.game)).reduce((a, e) => a + e.pts, 0);
  const ext = (id: string) => room.ledger.filter((e) => e.pid === id && !e.void && isExtra(e.game)).reduce((a, e) => a + e.pts, 0);
  const last = (id: string) => room.ledger.filter((e) => e.pid === id && !e.void && e.rk >= room.rk - 1).reduce((a, e) => a + e.pts, 0);
  const ranked = () => Object.keys(room.players).sort((a, b) => pts(b) - pts(a) || room.players[a].n.localeCompare(room.players[b].n));
  const now = () => Date.now();
  /** Cuándo salió lo último a la red (ver `sendState`). */
  let stateAt = 0;
  /** Mensaje suelto de la consola: cuesta lo mismo que un estado, así que el siguiente estado le deja su hueco. */
  const direct = (msg: any) => { stateAt = now(); net.send(msg); };

  const ctx: HostCtx = {
    room, now,
    ids: () => Object.keys(room.players),
    nm: (id) => room.players[id]?.n ?? '—',
    award(id, p, why = '', game = room.game) { if (!room.players[id]) return; room.ledger.push({ id: nextEntry++, pid: id, pts: p, game, why, rk: room.rk, edition: game === room.game ? room.g.edition : undefined }); hostLedger(id, p, game, why); },
    revokeEntry: id => undo(id),
    push: () => push(),
    to: (id, msg) => direct({ ...msg, to: id }),
    bcast: (msg) => { direct(msg); tvc?.postMessage(msg); if (msg.t === 'party') confetti(120); },
    newRound: () => { room.g.roundId = ++room.rk; },
  };

  function pub(): Pub {
    const players: Record<string, PubPlayer> = {};
    for (const [id, p] of Object.entries(room.players)) players[id] = { n: p.n, c: p.c, p: pts(id), last: last(id), x: ext(id) };
    const g = Object.fromEntries(Object.entries(room.g ?? {}).filter(([k]) => !k.startsWith('_')));   // lo que empieza con "_" es secreto de la consola
    return { game: room.game, g, rk: room.rk, trans: room.trans, now: Date.now(), code: room.code, join: joinURL(), players, top: ranked() };
  }
  let pt = 0, pending = false;
  window.addEventListener('pagehide', () => checkpointRoom(room, pending));
  function push() {
    pending = true; if (pt) return;
    pt = window.setTimeout(() => { pt = 0; if (!pending) return; pending = false; saveRoom(); tvc?.postMessage({ t: 'state', ...pub() }); sendState(); drawPanel(); }, 100);
  }
  // La consola y la TV de esta laptop se actualizan al momento. A la red sale como mucho un estado cada STATE_MS,
  // porque cada uno cuenta como 32 mensajes con 30 celulares. Tras una pausa, el primero sale sin esperar.
  const STATE_MS = AHORRO ? 650 : 0;
  let stateTimer = 0;
  function sendState() {
    if (stateTimer) return;                                  // ya hay uno por salir: llevará lo último
    const go = () => { stateTimer = 0; stateAt = now(); net.send({ t: 'state', ...pub() }); };
    const wait = stateAt + STATE_MS - now();
    if (wait <= 0) go(); else stateTimer = window.setTimeout(go, wait);
  }

  // ---------- ¿está guardado? ----------
  let unsavedSince = 0, storageFailed = false;
  const unsaved = () => !IS_LOCAL && (room.savedAt ?? 0) > cloud.saved;
  function saveRoom() {
    try { hostSave(room); storageFailed = false; }
    catch (error) { storageFailed = true; console.error('No se pudo guardar la sala', error); }
    drawSave();
  }
  function drawSave() {
    const waiting = unsaved();
    unsavedSince = waiting ? unsavedSince || now() : 0;
    const bad = storageFailed || waiting && (cloud.failed || now() - Math.max(unsavedSince, cloud.okAt) > 8000);
    const text = storageFailed ? '⚠ No se pudo guardar en este navegador. Descarga el CSV.'
      : bad ? '⚠ Cambios sin guardar en la nube. Se reintenta solo: no cierres esta pestaña.'
      : waiting ? 'Guardando…' : IS_LOCAL ? '✓ Guardado en esta laptop' : '✓ Guardado en la nube';
    const el = $('#save-state');
    if (el.textContent !== text) { el.textContent = text; el.dataset.state = bad ? 'bad' : waiting ? 'wait' : 'ok'; }
  }
  window.addEventListener('beforeunload', (e) => { if (cloud.failed && unsaved()) e.preventDefault(); });

  // ---------- errores en vivo: se avisa y la consola sigue ----------
  const dismissed = new Set<string>();
  function crash(error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    const key = `${room.rk}:${detail}`, box = $('#crash');
    if (dismissed.has(key) || !box.hidden && box.dataset.key === key) return;
    console.error(error);
    box.dataset.key = key;
    $('#crash-game').textContent = BY_ID[room.game].name;
    $('#crash-detail').textContent = detail;
    box.hidden = false;
  }
  /** Ejecuta código de un juego sin dejar que un fallo detenga la consola. */
  const guard = (run: () => void) => { try { run(); } catch (error) { crash(error); } };
  window.addEventListener('error', (e) => { if (e.error) crash(e.error); });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    // Los cortes de red y los permisos negados ya tienen su propio aviso.
    if (r instanceof Error && !/abort|fetch|network|load failed|timeout|notallowed|notfound/i.test(`${r.name} ${r.message}`)) crash(r);
  });

  /** Cambia de juego. Las estaciones (casitas, puzzle, pingüino…) conservan su estado al salir y volver. */
  const activityKey = (game: string, edition?: number) => `${game}/${edition ?? 0}`;
  function archiveCurrent() {
    if (room.game === 'lobby' || !room.g) return;
    const state = JSON.parse(JSON.stringify(room.g));
    state.roundId ??= room.rk;
    state._pausedAt = now();
    (room.archive ??= {})[activityKey(room.game, state.edition)] = state;
    if (BY_ID[room.game].keep) (room.keep ??= {})[room.game] = state;
  }
  function savedActivity(key: string) {
    const game = key.split('/')[0];
    const kept = room.keep?.[game];
    return room.archive?.[key] ?? (kept && activityKey(game, kept.edition) === key ? kept : undefined);
  }
  function setGame(id: string, keepQueue = false, restoreKey?: string) {
    archiveCurrent();
    room.rk++;
    const saved = restoreKey ? savedActivity(restoreKey) : BY_ID[id].keep && room.keep?.[id];
    room.game = id;
    room.g = saved ? JSON.parse(JSON.stringify(saved)) : { ...BY_ID[id].init(), edition: room.rk, roundId: room.rk };
    if (room.g._pausedAt) {
      const pause = now() - room.g._pausedAt;
      for (const field of ['ends', 'at', '_next', '_t0']) if (room.g[field] > 0) room.g[field] += pause;
      delete room.g._pausedAt;
    }
    room.trans = { id, until: now() + TRANS_MS };
    if (!keepQueue) room.queue = room.queue.filter((q, i, a) => !(q === id && a.indexOf(q) === i));
    push();
  }

  // ---------- mensajes de celulares ----------
  net.onMsg((m) => {
    if (m.to || !m.t || !m.from) return;
    const pid = m.from as string; seen[pid] = now();
    if (m.t === 'hello') return push();
    if (m.game === 'pictionary' && room.game === m.game && room.rk === m.rk) {
      if (m.t === 'getBoard') {
        // Sin trazos no se contesta: el lienzo de quien pregunta ya está vacío.
        if (room.g._strokes?.length) direct({ t: 'board', rk: room.rk, to: pid, strokes: room.g._strokes });
        return;
      }
      if (m.t === 'stroke' || m.t === 'clear') {
        if (room.g.actor !== pid || room.g.ph !== 'draw') return;
        if (m.t === 'clear') room.g._strokes = [];
        else if (Array.isArray(m.pts) && m.pts.length && m.pts.every((p: any) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) {
          (room.g._strokes ??= []).push({ pts: m.pts, col: m.col, w: m.w });
        }
        saveRoom();
        return;
      }
    }
    if (m.t === 'show-photo' && room.game === 'foto' && m.rk === room.rk && room.g.ph === 'vote') {
      const id = room.g.ids[room.g.slide], jpeg = currentPhoto(room.code, room.rk, id);
      if (jpeg) direct({ t: 'photo-tv', rk: room.rk, id, jpeg, to: pid });
      return;
    }
    if (m.t === 'join') {
      const n = String(m.name || '').trim().slice(0, 24) || 'Invitado';
      room.players[pid] ??= { n, c: (CATS as readonly string[]).includes(m.cat) ? m.cat : 'Adultos', seen: now() };
      if (seatFrames.has(m.seat)) room.players[pid].seat = m.seat;
      sfx.tone(880, .12); return push();
    }
    if (m.t === 'hb' || !room.players[pid]) return;
    if (m.game !== room.game || m.rk !== room.rk) return;     // mensaje de una ronda anterior
    guard(() => BY_ID[room.game].onMsg?.(ctx, room.g, pid, m));
    push();
  });
  if (tvc) tvc.onmessage = (e) => { if (e.data === 'hello') push(); };

  // ---------- reloj de la consola ----------
  setInterval(() => {
    if (room.trans && now() > room.trans.until) { room.trans = null; push(); }
    guard(() => BY_ID[room.game].tick?.(ctx, room.g));
  }, 250);
  setInterval(() => drawPlayers(), 5000);
  setInterval(drawSave, 500);

  // ---------- interfaz ----------
  // Dirección del QR: nunca «localhost» (los celulares no la alcanzan). Se elige entre las IP de la laptop y el sitio público.
  let jopts: JoinOpt[] = [], jbase = location.origin, jstat = '';
  const joinURL = () => `${jbase}/?c=${room.code}${new URLSearchParams(location.search).has('local') || (window as any).SAT_LOCAL ? '&local' : ''}`;
  async function testJoin() {
    if (isLoopback() && jbase === location.origin) { jstat = '⚠ Este QR solo sirve en esta computadora (usa «localhost»). Abre la consola con la IP de la laptop, o revisa el Wi-Fi.'; return drawHeader(); }
    jstat = '… comprobando enlace'; drawHeader();
    jstat = (await reachable(jbase)) ? '✓ El enlace abre desde esta laptop. Los celulares deben estar en el mismo Wi-Fi (o usar la opción Internet).' : `✗ No se pudo abrir ${jbase}. Revisa que estén en el mismo Wi-Fi y que el firewall permita el puerto ${location.port || 80}.`;
    drawHeader();
  }
  async function pickJoin() {
    jopts = await joinOptions();
    // Orden de preferencia: la elegida antes, Wi-Fi/red local, otras, VPN, Internet. Se usa la primera que responda.
    const saved = localStorage.getItem('sat-join'), rank = { here: 0, lan: 1, other: 2, vpn: 3, public: 4 } as Record<string, number>;
    const order = [...jopts].sort((a, b) => (a.base === saved ? -1 : b.base === saved ? 1 : rank[a.kind] - rank[b.kind]));
    jbase = order[0]?.base ?? location.origin; drawHeader(); push();
    for (const o of order) { if (await reachable(o.base)) { jbase = o.base; break; } }
    drawHeader(); push(); void testJoin();
  }
  function drawHeader() {
    $('#code').textContent = room.code; $('#link').textContent = joinURL();
    void QRCode.toCanvas($('#qr') as HTMLCanvasElement, joinURL(), { width: 120, margin: 1 });
    $('#jopts').innerHTML = jopts.map((o, i) => `<button data-h="jbase" data-v="${i}" class="${o.base === jbase ? 'gold' : ''}" title="${esc(o.base)}">${o.kind === 'public' ? '🌐' : o.kind === 'vpn' ? '🔒' : '📶'} ${esc(o.label)}</button>`).join('') + `<button data-h="jtest">↻ Probar</button><button data-h="jcopy">📋 Copiar</button>`;
    const st = $('#jstat'); st.textContent = jstat; st.className = 'jstat ' + (jstat.startsWith('✓') ? 'ok' : jstat ? 'bad' : '');
  }
  const hm = (mins: number) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(Math.round(mins) % 60).padStart(2, '0')}`;
  const startMins = () => { const [h, m] = ($('#t0') as HTMLInputElement).value.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  let pressingControl = false, panelPending = false, lastPanel = '';
  // Redibujar entre «presionar» y «soltar» cambia el botón y el toque se pierde (p. ej. un bono que nunca se suma).
  for (const area of ['#cur', '#queue', '#plist', '#ledger', '#older-ledger']) $(area).addEventListener('pointerdown', () => { pressingControl = true; });
  const releaseControl = () => {
    pressingControl = false;
    if (panelPending) setTimeout(drawPanel, 0);
  };
  window.addEventListener('pointerup', releaseControl);
  window.addEventListener('pointercancel', releaseControl);
  window.addEventListener('blur', releaseControl);
  /** Un valor repuesto por código no dispara `change` al salir del campo (en Safari lo escrito se perdía): se dispara aquí. */
  function commitOnBlur(el: HTMLInputElement) {
    const done = new AbortController(), { signal } = done;
    el.addEventListener('change', () => done.abort(), { signal });   // si siguió escribiendo, el navegador ya avisa solo
    el.addEventListener('blur', () => { done.abort(); el.dispatchEvent(new Event('change', { bubbles: true })); }, { signal });
  }
  function drawPanel() {
    const nextButton = $<HTMLButtonElement>('#nextBtn');
    nextButton.disabled = !room.queue.length || !!(room.trans && room.trans.until > now());
    nextButton.textContent = !room.queue.length ? 'Programa terminado' : nextButton.disabled ? 'Cambiando de juego…' : 'Siguiente juego →';
    if (pressingControl) { panelPending = true; return; }
    panelPending = false;
    const G = BY_ID[room.game];
    document.body.dataset.game = G.id;
    // Si se está escribiendo en un campo de la consola, se conserva el foco y lo escrito después de redibujar.
    const ae = document.activeElement as HTMLInputElement | null, keepKey = ae && ae.closest('#cur') && ae.dataset?.a ? ae.dataset.a : '';
    const editing = ae instanceof HTMLInputElement && ae.value !== ae.defaultValue;
    const keepVal = editing ? ae.value : '', keepSel = editing ? ae.selectionStart : null;
    // El guion del lobby es estático. Conservar su nodo mantiene la lectura al entrar invitados.
    let body: string;
    let paso: ReturnType<NonNullable<typeof G.paso>> | undefined;
    try {
      body = G.panel(ctx, room.g);
      paso = G.paso?.(ctx, room.g);
    }
    catch (error) {
      crash(error);
      body = `<div class="broken"><p><b>Este juego no se puede mostrar en la consola.</b> Los puntos no se pierden.</p>
        <div class="row"><button data-h="crash-lobby" class="pri">Volver al lobby</button><button data-h="crash-restart">Empezar este juego de cero</button></div></div>`;
    }
    const panel = `<h2>${G.icon} ${esc(G.name)}</h2><p class="mute">${esc(G.blurb)}</p>${body}`;
    const redraw = panel !== lastPanel && (G.id !== 'lobby' || !$('#cur').querySelector('.opening'));
    if (redraw) {
      const correctionsOpen = !!$('#cur').querySelector('details[data-corrections][open]');
      $('#cur').innerHTML = panel;
      if (correctionsOpen) $('#cur').querySelector('details[data-corrections]')?.setAttribute('open', '');
      lastPanel = panel;
    }
    $('#paso').hidden = !paso;
    if (paso) {
      const accion = paso.accion;
      const siguiente = accion === 'next';
      const control = siguiente ? nextButton : accion ? Array.from(
        $('#cur').querySelectorAll<HTMLButtonElement>('button[data-a]')
      ).find(b => b.dataset.a === accion.a && (accion.v === undefined || b.dataset.v === accion.v)) : undefined;
      const boton = $<HTMLButtonElement>('#paso-accion');
      $('#paso-ahora').textContent = paso.ahora;
      $('#paso-sigue').textContent = paso.sigue || (siguiente ? BY_ID[room.queue[0]]?.name : '') || paso.espera || control?.textContent || '';
      $('#paso-texto').textContent = [paso.texto, paso.auto].filter(Boolean).join(' ');
      $('#paso-di').textContent = paso.di ? '“' + paso.di + '”' : '';
      boton.hidden = !control;
      boton.disabled = !control || control.disabled || !!(room.trans && room.trans.until > now());
      boton.textContent = 'Continuar: ' + ((!siguiente && accion?.label) || control?.textContent || '');
      boton.onclick = () => control?.click();
    }
    const votes = $('#cur').querySelector('[data-vote-count]');
    if (votes) votes.textContent = String(Object.values<number>(room.g.tally ?? {}).reduce((sum, count) => sum + count, 0));
    if (keepKey && redraw) {
      const valueSelector = ae!.dataset.v === undefined ? '' : `[data-v="${CSS.escape(ae!.dataset.v)}"]`;
      const el = $('#cur').querySelector<HTMLElement>(`[data-a="${CSS.escape(keepKey)}"]${valueSelector}`);
      el?.focus({ preventScroll: true });
      if (editing && el instanceof HTMLInputElement) {
        el.value = keepVal;
        commitOnBlur(el);
        if (el.type === 'text') el.setSelectionRange(keepSel, keepSel);
      }
    }
    // Programa: hora estimada de cada juego (llegada de 20 min más el discurso de bienvenida)
    let t = startMins() + 20 + (BY_ID.lobby.mins ?? 10);
    $('#queue').innerHTML = room.queue.map((id, i) => { const g = BY_ID[id], at = hm(t); t += g.mins ?? 10;
      return `<div class="qi"><span><small class="mute">~${at}</small> ${g.icon} ${esc(g.name)}</span><span class="row"><button data-h="play" data-v="${id}" title="Jugar ahora">▶</button><button data-h="up" data-v="${i}">↑</button><button data-h="down" data-v="${i}">↓</button><button data-h="rm" data-v="${i}">✕</button></span></div>`; }).join('') || '<p class="mute">Cola vacía</p>';
    $('#queue').insertAdjacentHTML('beforeend', `<p class="mute" style="margin:8px 0 0">Cierre estimado: ~${hm(t)}</p>`);
    $('#stations').innerHTML = ['g01', 'g02', 'g03'].map((id) => `<button data-h="station" data-v="${id}" class="${room.game === id ? 'gold' : ''}" title="Estación abierta toda la noche">${BY_ID[id].icon} ${BY_ID[id].name.slice(0, 2)}</button>`).join('');
    const opt = (g: typeof GAMES[number]) => `<option value="${g.id}">${g.icon} ${esc(g.name)}</option>`;
    if (!$('#add').children.length) $('#add').innerHTML = `<optgroup label="Juegos de la guía">${GUIA.map(opt).join('')}</optgroup><optgroup label="Extras (no cuentan para el campeonato)">${EXTRAS.map(opt).join('')}</optgroup><optgroup label="Otros">${[BY_ID.lobby, BY_ID.descanso, BY_ID.podium].map(opt).join('')}</optgroup>`;
    drawActivityChoices();
    drawPlayers();
  }
  const discardSelect = $('#discard-game') as HTMLSelectElement;
  let lastActive = '', lastOptions = '';
  function drawActivityChoices() {
    const active = activityKey(room.game, room.g.edition);
    const choices = new Map<string, string>();
    const add = (game: string, edition?: number) => {
      if (!BY_ID[game] || game === 'lobby') return;
      const key = activityKey(game, edition);
      choices.set(key, `${BY_ID[game].name} · ${edition ? `inicio #${edition}` : 'registro anterior'}${key === active ? ' · en juego' : ''}`);
    };
    add(room.game, room.g.edition);
    for (const [key, state] of Object.entries(room.archive ?? {})) add(key.split('/')[0], state.edition);
    for (const [game, state] of Object.entries(room.keep ?? {})) add(game, state.edition);
    for (const e of room.ledger) if (!e.void) add(e.game, e.edition);
    const options = Array.from(choices, ([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('');
    if (lastOptions !== options || lastActive !== active) {
      const previous = discardSelect.value;
      discardSelect.innerHTML = options;
      if (lastActive === active && choices.has(previous)) discardSelect.value = previous;
      lastOptions = options; lastActive = active;
    }
    const key = discardSelect.value;
    const entries = room.ledger.filter(e => !e.void && activityKey(e.game, e.edition) === key);
    $<HTMLButtonElement>('[data-h=resume]').disabled = key === active || !savedActivity(key);
    const count = entries.length === 1 ? '1 movimiento' : `${entries.length} movimientos`;
    $('#discard-info').textContent = key ? `Se descartará su avance. Puntos por anular: ${count}. ${key === active ? 'La sala volverá al lobby.' : 'La actividad en curso continuará.'}` : 'Todavía no hay actividades para anular.';
    ($('#change-activity [data-h=discard]') as HTMLButtonElement).disabled = !key;
    ($('#change-activity [data-h=leave]') as HTMLButtonElement).disabled = room.game === 'lobby';
  }
  discardSelect.addEventListener('change', drawActivityChoices);

  function discardActivity() {
    const key = discardSelect.value;
    if (!key || !window.confirm(`¿Anular ${discardSelect.selectedOptions[0].text}? ${$('#discard-info').textContent}`)) return;
    const [game] = key.split('/');
    if (key === activityKey(room.game, room.g.edition)) setGame('lobby', true);
    if (room.archive) delete room.archive[key];
    if (room.keep?.[game] && key === activityKey(game, room.keep[game].edition)) delete room.keep[game];
    for (const e of room.ledger) if (!e.void && activityKey(e.game, e.edition) === key) voidEntry(e);
    push();
  }
  function drawPlayers() {
    if (pressingControl) { panelPending = true; return; }
    const ids = ranked(); $('#cnt').textContent = `(${ids.length})`;
    const query = norm(($('#player-search') as HTMLInputElement).value);
    $('#plist').innerHTML = ids.map((id, i) => { const p = room.players[id], on = !!p.seat || now() - (seen[id] ?? 0) < 70_000;   // el latido llega cada 30 s: aguanta perder uno
      if (query && !norm(p.n + ' ' + p.c).includes(query)) return '';
      return `<div class="pl ${on ? '' : 'off'}"><span>${i + 1}. ${esc(p.n)} <span class="pill" style="background:${CATC[p.c]}">${p.c}</span></span><span class="row"><b>${pts(id)}</b><button data-h="edit" data-v="${esc(id)}" aria-label="Editar a ${esc(p.n)}">Editar</button>${p.seat ? `<button data-h="seat-open" data-v="${esc(id)}">Jugar aquí</button>` : ''}${ext(id) ? `<small class="mute" title="Puntos de juegos extra">+${ext(id)} extra</small>` : ''}<button data-h="plus" data-v="${id}" title="Bono de espíritu: anima, ayuda a un peque o a una persona mayor y juega limpio">+${BONO_ESPIRITU} ✨</button><button data-h="minus" data-v="${id}" title="Quitar 1 punto">−1</button></span></div>`; }).join('') || (ids.length ? '<p class="mute">Sin coincidencias.</p>' : '<p class="mute">Nadie se ha unido todavía.</p>');
    const entries = room.ledger.filter(e => !e.void).reverse();
    const row = (e: Entry) => `<div class="pl"><span>${esc(room.players[e.pid]?.n ?? '—')} <small class="mute">${esc(e.why || e.game)}</small></span><span class="row"><b>${e.pts > 0 ? '+' : ''}${e.pts}</b><button data-h="undo" data-v="${e.id}" aria-label="Deshacer movimiento ${e.id}">↩</button></span></div>`;
    $('#ledger').innerHTML = entries.slice(0, 8).map(row).join('') || '<p class="mute">Sin movimientos</p>';
    const older = $('#older-points') as HTMLDetailsElement;
    older.hidden = entries.length <= 8;
    $('#older-ledger').innerHTML = older.open ? entries.slice(8).map(row).join('') : '';
  }
  $('#older-points').addEventListener('toggle', drawPlayers);
  function voidEntry(e: Entry) {
    e.void = true;
    hostLedger(e.pid, -e.pts, e.game, 'deshacer');
  }
  function undo(id?: number) {
    const e = id != null ? room.ledger.find((x) => x.id === id) : [...room.ledger].reverse().find((x) => !x.void);
    if (!e || e.void) return;
    voidEntry(e); push();
  }
  function csv() {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const a = ['Lugar,Jugador,Categoría,Puntos del campeonato,Puntos extra', ...ranked().map((id, i) => `${i + 1},${q(room.players[id].n)},${room.players[id].c},${pts(id)},${ext(id)}`), '', 'Bitácora', 'Jugador,Juego,Motivo,Puntos,Anulado', ...room.ledger.map((e: Entry) => `${q(room.players[e.pid]?.n ?? '')},${e.game},${q(e.why)},${e.pts},${e.void ? 'sí' : ''}`)].join('\n');
    const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob(['﻿' + a], { type: 'text/csv' })); el.download = `saturnalia-${room.code}.csv`; el.click();
  }

  const seatDialog = $<HTMLDialogElement>('#seat-dialog');
  function openSeat(seat: string, title: string) {
    for (const [key, frame] of seatFrames) {
      frame.hidden = key !== seat;
      frame.removeAttribute('id');
      if (frame.hidden && !Object.values(room.players).some(player => player.seat === key)) {
        frame.remove();
        seatFrames.delete(key);
      }
    }
    let frame = seatFrames.get(seat);
    if (!frame) {
      const url = new URL('/', location.origin);
      url.searchParams.set('c', room.code);
      url.searchParams.set('as', seat);
      if (new URLSearchParams(location.search).has('local')) url.searchParams.set('local', '');
      frame = document.createElement('iframe');
      frame.src = url.href;
      frame.title = 'Pantalla del jugador';
      seatFrames.set(seat, frame);
      $('#seat-screens').append(frame);
    }
    frame.id = 'seat-frame';
    $('#seat-title').textContent = title;
    seatDialog.showModal();
  }
  const editDialog = $<HTMLDialogElement>('#edit-dialog');
  const editForm = $<HTMLFormElement>('#edit-player');
  const field = (name: string) => editForm.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
  field('category').innerHTML = CATS.map(cat => `<option>${cat}</option>`).join('');
  let editingId = '';
  function editPlayer(id: string) {
    const p = room.players[id];
    if (!p) return;
    editingId = id;
    editForm.reset();
    field('name').value = p.n;
    field('category').value = p.c;
    editDialog.showModal();
  }
  editForm.onsubmit = event => {
    event.preventDefault();
    const player = room.players[editingId], name = field('name').value.trim();
    const category = CATS.find(cat => cat === field('category').value);
    const points = Number(field('points').value), extra = Number(field('extra').value);
    if (!player || !name || !category || !Number.isSafeInteger(points) || !Number.isSafeInteger(extra)) return;
    player.n = name; player.c = category;
    if (points) ctx.award(editingId, points, 'Corrección del campeonato', 'bono');
    if (extra) ctx.award(editingId, extra, 'Corrección de extras', 'ajuste-extra');
    editDialog.close();
    $('#roster-status').textContent = `Cambios guardados para ${name}.`;
    push();
  };

  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
    const h = b.dataset.h, a = b.dataset.a, v = b.dataset.v ?? '';
    if (a) {
      if (RISKY_ACTIONS.includes(a) && !twice(b, a)) return;
      const restart = a === 'reset' || (a === 'start' && room.g.ph && room.g.ph !== 'idle' && (room.g.guia || BY_ID[room.game].extra));
      if (restart) {
        archiveCurrent();
        room.g = { ...BY_ID[room.game].init(), edition: ++room.rk, roundId: room.rk, prize: room.g.prize, ri: room.g.ri, duration: room.g.duration };
      }
      guard(() => BY_ID[room.game].act(ctx, room.g, a, v)); push(); return;
    }
    if (!h) return;
    if (h === 'crash-ok') { const box = $('#crash'); dismissed.add(box.dataset.key!); box.hidden = true; }
    if (h === 'crash-lobby') {
      $('#crash').hidden = true;
      if (room.game !== 'lobby') setGame('lobby', true);
    }
    if (h === 'crash-restart' && twice(b, h)) {
      $('#crash').hidden = true;
      room.g = { ...BY_ID[room.game].init(), edition: ++room.rk, roundId: room.rk };
      push();
    }
    if (h === 'edit') editPlayer(v);
    if (h === 'edit-close') editDialog.close();
    if (h === 'seat-new') {
      const seat = 'seat-' + uuid();
      openSeat(seat, 'Registrar sin teléfono');
    }
    if (h === 'seat-open' && room.players[v]?.seat) openSeat(room.players[v].seat!, room.players[v].n);
    if (h === 'seat-close') seatDialog.close();
    if (h === 'leave' && room.game !== 'lobby') setGame('lobby', true);
    if (h === 'resume') {
      const [game] = discardSelect.value.split('/');
      if (savedActivity(discardSelect.value)) setGame(game, true, discardSelect.value);
    }
    if (h === 'discard') discardActivity();
    if (h === 'next' && !(room.trans && room.trans.until > now())) { const n = room.queue[0]; if (n) setGame(n); }
    if (h === 'play') setGame(v);
    if (h === 'up' || h === 'down') { const i = +v, j = h === 'up' ? i - 1 : i + 1; if (room.queue[j]) { [room.queue[i], room.queue[j]] = [room.queue[j], room.queue[i]]; push(); } }
    if (h === 'rm') { room.queue.splice(+v, 1); push(); }
    if (h === 'addbtn') { room.queue.push(($('#add') as HTMLSelectElement).value); push(); }
    if (h === 'reset') { room.queue = [...DEFAULT_QUEUE]; push(); }
    if (h === 'plus' || h === 'minus') { ctx.award(v, h === 'plus' ? BONO_ESPIRITU : -1, h === 'plus' ? 'Bono de espíritu' : 'Ajuste', 'bono'); push(); }
    if (h === 'station') setGame(v, true);
    if (h === 'undo') undo(v ? +v : undefined);
    if (h === 'csv') csv();
    if (h === 'jbase') { jbase = jopts[+v].base; localStorage.setItem('sat-join', jbase); drawHeader(); push(); void testJoin(); }
    if (h === 'jtest') void testJoin();
    if (h === 'jcopy') { void copyText(joinURL()).then((ok) => { b.textContent = ok ? '✓ Copiado' : '✗ Copia el enlace a mano'; setTimeout(() => (b.textContent = '📋 Copiar'), 1800); }); }
    if (h === 'tv') window.open(`/tv?c=${room.code}${new URLSearchParams(location.search).has('local') ? '&local' : ''}`, 'sat-tv', 'width=1280,height=720');
    if (h === 'newroom' && twice(b, h)) { if (!IS_LOCAL) localStorage.removeItem(CLOUD_ROOM); hostNewRoom(); location.reload(); }
    if (h === 'recover-room') { localStorage.setItem(CLOUD_ROOM, v); location.reload(); }
    if (h === 'lost-ok') $('#lost-room').hidden = true;
  });
  document.addEventListener('change', (e) => { const s = e.target as HTMLSelectElement; if (s.dataset.a) { guard(() => BY_ID[room.game].act(ctx, room.g, s.dataset.a!, s.value)); push(); } });

  const t0 = $('#t0') as HTMLInputElement; t0.value = localStorage.getItem('sat-t0') || '18:00';
  t0.addEventListener('change', () => { localStorage.setItem('sat-t0', t0.value); drawPanel(); });
  clearTimeout(bootTimer);
  $('#boot').hidden = true;
  $('#app').classList.remove('hidden');
  if (previous && previous !== room.code) {
    $('#lost-text').textContent = `No se pudo recuperar la sala ${previous}. Esta es una sala nueva (${room.code}), sin jugadores ni puntos. La anterior no se borró.`;
    $('[data-h=recover-room]').dataset.v = previous;
    $('#lost-room').hidden = false;
  }
  if (location.hash === '#announcements') requestAnimationFrame(() => $('#announcements').scrollIntoView({ block: 'start' }));
  keepAwake(); const conn = connBanner();
  // Al reconectar, reenviar el estado: si se cae la consola, los celulares no se enteran por sí solos.
  net.onStatus((ok) => { $('#st').classList.toggle('on', ok); conn(ok); if (ok) push(); });
  // Atajos: N = siguiente juego · U = deshacer último punto (no actúan si estás escribiendo)
  document.addEventListener('keydown', (e) => { const t = e.target as HTMLElement; if (e.repeat || document.querySelector("dialog[open]") || /INPUT|SELECT|TEXTAREA/.test(t.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key.toLowerCase() === 'n') (document.querySelector('[data-h=next]') as HTMLElement)?.click(); if (e.key.toLowerCase() === 'u') undo(); });
  $('#player-search').addEventListener('input', drawPlayers);
  drawHeader(); drawPanel(); push(); void pickJoin();
}
const bootTimer = window.setTimeout(() => bootError(null), BOOT_TIMEOUT_MS);
void main().catch(error => {
  clearTimeout(bootTimer);
  console.error(error);
  bootError(error);
});



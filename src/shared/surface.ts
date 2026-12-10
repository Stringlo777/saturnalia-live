// Motor de pantalla compartido por la TV y los celulares: recibe el estado de la consola y dibuja el juego activo.
import { BY_ID } from '../games';
import type { View } from '../games/types';
import { openChannel, spread } from './net';
import { audioReady, sfx } from './audio';
import { confetti, fireworks, inTransition, runTransition, stopFireworks, stopTransition, TRANS_MS } from './fx';
import { $ } from './util';
import { morph } from './morph';
import { cheer, connBanner, gainToast, keepAwake, scoreBar, startAmbient, tvKiosk } from './chrome';
import type { Net, Pub } from './types';

export interface Surface { net: Net; view: () => View }

export async function startSurface(role: 'tv' | 'player', code: string, onState?: (p: Pub) => void): Promise<Surface> {
  const root = $('#stage');
  const changeRoom = new URL(location.href);
  changeRoom.searchParams.delete('c');
  root.innerHTML = '<div class="card"><h2>Conectando a la sala <span></span></h2><p role="status">Esperando la partida…</p><a>Escribir otro código</a></div>';
  $('span', root).textContent = code;
  $<HTMLAnchorElement>('a', root).href = changeRoom.href;
  const say = (text: string) => { const message = root.querySelector('[role=status]'); if (message) message.textContent = text; };
  const net = await openChannel(code, role, (fallo, s) => say(`${fallo.message} Lo intentamos de nuevo solos en ${s} s; no hace falta recargar.`));
  say('Esperando la partida…');
  const waiting = window.setTimeout(() => say('La consola aún no responde. Comprueba el código y que el anfitrión tenga la sala abierta. La conexión seguirá intentando entrar.'), 6000);
  let pub: Pub | null = null, offset = 0, local: Record<string, any> = {}, lastKey = '', lastGame = '', lastRk = -1, lastTrans = '', rendering = false, drawnRound = '', states = 0;
  const now = () => Date.now() + offset;
  startAmbient(role); keepAwake(); if (role === 'tv') tvKiosk(); const conn = connBanner(); const bar = role === 'tv' ? scoreBar() : null; let prevPts: number | null = null;
  let storageKey = '';
  const saveLocal = () => {
    if (role !== 'player' || !storageKey) return;
    try { localStorage.setItem(storageKey, JSON.stringify(local)); } catch { /* la partida en memoria sigue activa */ }
  };
  const send = (m: any) => net.send({ ...m, from: net.id, game: pub?.game, rk: pub?.rk });
  const view = (): View => {
    const rk = pub!.rk;
    return { pub: pub!, me: role === 'tv' ? '' : net.id, role, now, local,
      saveLocal, send: m => { if (pub?.rk === rk) { saveLocal(); send(m); } },
      rerender: () => { if (pub?.rk === rk) { saveLocal(); lastKey = ''; render(); } } };
  };

  // Redibujar con el dedo puesto en un botón lo reemplaza y el toque se pierde (p. ej. un voto mientras otros votan).
  // Se espera a que suelte, salvo que ya sea otra ronda: ese toque viejo no debe contar en la nueva.
  let pressing = 0;
  function release() { if (!pressing) return; clearTimeout(pressing); pressing = 0; setTimeout(render, 50); }
  root.addEventListener('pointerdown', (e) => {
    if (!(e.target as HTMLElement).closest('[data-s]')) return;
    clearTimeout(pressing); pressing = window.setTimeout(release, 3000);   // por si el navegador nunca avisa que soltó
  });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  function render() {
    if (!pub || rendering || (pressing && drawnRound === pub.game + ':' + pub.rk)) return;
    const G = BY_ID[pub.game]; if (!G) return;
    // El telón tapa el cambio: no dibujamos el juego nuevo hasta que esté cerrado.
    if (pub.trans && pub.trans.id === pub.game && TRANS_MS - (pub.trans.until - now()) < 900) { setTimeout(render, 120); return; }
    document.body.dataset.theme = G.theme;
    document.body.dataset.game = G.id;
    const vol = new Set(G.volatile ?? []);
    const g = Object.fromEntries(Object.entries(pub.g ?? {}).filter(([k]) => !vol.has(k)));
    const key = JSON.stringify([pub.game, pub.rk, pub.players, g, role === 'tv' ? pub.join : '']);
    const v = view();
    rendering = true;
    try {
      if (key !== lastKey) {
        lastKey = key;
        const html = role === 'tv' ? `<div class="tvwrap">${G.tv(pub.g, v)}</div>` : `<div class="pwrap">${G.play(pub.g, v)}</div>`;
        const round = pub.game + ':' + pub.rk;
        // Los juegos con lienzos o gestos montan su propio tablero. Las vistas de
        // captura pueden conservar los campos y volver a enlazar sus controles.
        if (drawnRound === round && (!G.mount || root.querySelector('input, .bgrid'))) morph(root, html);
        else root.innerHTML = html;
        drawnRound = round;
        G.mount?.(root, pub.g, v);
      }
      G.live?.(root, pub.g, v);
    } finally { rendering = false; }
  }
  function apply(p: Pub) {
    // La TV de la laptop recibe el estado por dos caminos y el de la red llega más tarde: no retroceder.
    if (pub && p.now < pub.now && pub.now - p.now < 5000) return;
    clearTimeout(waiting);
    states++;
    pub = p; offset = p.now - Date.now();
    if (p.game !== lastGame) { lastGame = p.game; stopFireworks(); lastKey = ''; root.classList.add('enter'); setTimeout(() => root.classList.remove('enter'), 1400); }
    const mine = p.players[net.id]; if (role === 'player' && mine) { if (prevPts != null && mine.p > prevPts) gainToast(mine.p - prevPts); prevPts = mine.p; }
    bar?.(p, !['lobby', 'podium', 'descanso'].includes(p.game) && !p.trans);
    if (p.rk !== lastRk) {
      saveLocal(); lastRk = p.rk;
      const board = ['memorama', 'sopa'].includes(p.game) ? p.g.seed : (p.g.roundId ?? p.rk);
      storageKey = JSON.stringify(['sat-board', code, net.id, p.game, p.g.edition, board]);
      try { local = role === 'player' ? JSON.parse(localStorage.getItem(storageKey) || '{}') : {}; } catch { local = {}; }
    }
    const tk = p.trans ? `${p.trans.id}:${p.trans.until}` : '';
    if (tk !== lastTrans) {
      lastTrans = tk;
      if (p.trans && p.trans.until - now() > 0) { const G = BY_ID[p.trans.id]; runTransition(G.name, G.icon, p.trans.until, now); } else if (!p.trans && inTransition()) stopTransition();
    }
    render(); onState?.(p);
  }
  const handle = (m: any) => {
    if (m.to && m.to !== net.id) return;
    if (m.t === 'state') return apply(m as Pub);
    if (m.t === 'party') { confetti(150); sfx.win(); return; }
    if (m.t === 'cheer') { if (role === 'tv') cheer(m.n, m.pts, m.g); return; }
    if (m.t === 'fw' && role === 'tv') return fireworks();
    if (pub) BY_ID[pub.game]?.raw?.(root, m, view());
  };
  net.onMsg(handle);
  // Segunda ventana de la consola en la misma laptop: BroadcastChannel (sin internet y sin retraso).
  if (role === 'tv' && typeof BroadcastChannel === 'function') { const bc = new BroadcastChannel('sat-tv-' + code); bc.onmessage = (e) => { if (e.data?.t) handle(e.data); }; bc.postMessage('hello'); }
  // Pide el estado al conectar y repite si la consola no contesta. Al reconectar espera un rato al azar
  // y, si el estado ya llegó porque otro celular lo pidió, no pregunta.
  let asking = 0, connected = false;
  const askState = (delay: number, again = 3000) => {
    clearTimeout(asking);
    const before = states;
    const ask = () => {
      if (states !== before) return;
      send({ t: 'hello' });
      if (again < 20_000) asking = window.setTimeout(() => { if (states === before) askState(0, again * 2); }, again);
    };
    if (delay) asking = window.setTimeout(ask, delay); else ask();
  };
  net.onStatus((ok) => {
    $('#st')?.classList.toggle('on', ok); conn(ok);
    if (!ok) return clearTimeout(asking);
    askState(connected ? spread() : 0); connected = true;
  });

  // Clicks de los juegos: data-s manda un mensaje, data-l además guarda la selección local.
  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-s]'); if (!el || !pub || (el as HTMLButtonElement).disabled) return;
    const raw = el.dataset.v ?? '', val = /^\d+$/.test(raw) ? +raw : raw;
    if (el.dataset.l) { local[el.dataset.l] = val; saveLocal(); }
    send({ t: el.dataset.s, v: val });
    navigator.vibrate?.(12); lastKey = ''; render();
  });
  // Cuenta regresiva viva: <span class="cds" data-until="..."> se actualiza sola.
  setInterval(() => document.querySelectorAll<HTMLElement>('.cds').forEach((el) => { el.textContent = String(Math.max(0, Math.ceil((+el.dataset.until! - now()) / 1000))); }), 200);
  setInterval(() => document.querySelectorAll<HTMLElement>('.cdm').forEach((el) => { const t = Math.max(0, Math.ceil((+el.dataset.until! - now()) / 1000)); el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }), 250);
  // La TV necesita un toque para activar el audio del navegador.
  if (role === 'tv') {
    const hint = document.createElement('button'); hint.id = 'snd'; hint.textContent = '🔊 Toca la pantalla para activar el sonido';
    document.body.appendChild(hint);
    const t = setInterval(() => { if (audioReady()) { hint.remove(); clearInterval(t); } }, 500);
    addEventListener('pointerdown', () => setTimeout(() => audioReady() && (sfx.pop(), hint.remove()), 100), { once: true });
  }
  return { net, view };
}

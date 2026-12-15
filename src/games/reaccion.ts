// Reacción en vivo: la TV da la señal (se pone verde) y gana quien toca primero su celular.
// Cinco rondas; cada una reparte puntos de ronda y al final el top 5 recibe el podio de la guía (10·7·5·3·3).
// Mensajes: cada celular manda un solo «tap» por ronda (cuesta 2 mensajes con la consola como única oyente).
import '../styles/juegos-nuevos.css';
import { esc } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn, cd } from './helpers';
import { PTS } from './guia';
import { portadaExtra } from './show';
import type { Game } from './types';

const ROUNDS = 5, READY_MS = 3000, GO_MS = 3500, REV_MS = 7000;
/** Puntos de cada ronda por lugar (solo sirven para ordenar la partida; el podio final usa PTS). */
const ROUND_PTS = [5, 3, 2, 1, 1];
/** Un toque a menos de esto desde la señal no es una reacción: se tocó antes de verla. */
const MIN_MS = 60;
const sec = (ms: number) => (ms / 1000).toFixed(3).replace(/^0/, '0');

/** Orden de la partida: más puntos de ronda; a igual puntaje, mejor tiempo. */
function standings(g: any): string[] {
  return Object.keys(g.tot).filter((id) => g.tot[id] > 0)
    .sort((a, b) => g.tot[b] - g.tot[a] || (g._best[a] ?? 1e9) - (g._best[b] ?? 1e9));
}
function startRound(c: any, g: any) {
  g.round++; g.ph = 'ready'; g.ends = c.now() + READY_MS;
  g.early = []; g.order = []; g.ms = {}; g.n = 0; g.goAt = 0; g._rt = {}; g._goAt = 0;
  c.newRound(); sfx.tone(523, .15); c.push();
}
function closeRound(c: any, g: any) {
  const rt: Record<string, number> = g._rt;
  const order = Object.keys(rt).sort((a, b) => rt[a] - rt[b]);
  g.order = order; g.ms = Object.fromEntries(order.map((id) => [id, Math.round(rt[id])]));
  order.forEach((id, i) => {
    g.tot[id] = (g.tot[id] ?? 0) + (ROUND_PTS[i] ?? 0);
    g._best[id] = Math.min(g._best[id] ?? 1e9, rt[id]);
  });
  for (const id of g.early) g.tot[id] ??= 0;
  g.ph = 'rev'; g.ends = c.now() + REV_MS; sfx.win(); c.push();
}
function finish(c: any, g: any) {
  if (g.ph === 'end') return;
  const ids = standings(g).filter((id) => c.room.players[id]).slice(0, 5);
  ids.forEach((id, i) => c.award(id, PTS[i], `Reacción en vivo · lugar ${i + 1}`));
  g.pod = ids; g.ph = 'end'; g.ends = 0; c.newRound(); sfx.win();
  if (ids.length) { c.bcast({ t: 'party' }); c.bcast({ t: 'cheer', n: c.nm(ids[0]), pts: PTS[0], g: 'Reacción en vivo' }); }
  c.push();
}
const advance = (c: any, g: any) => (g.round >= ROUNDS ? finish(c, g) : startRound(c, g));

export const reaccion: Game = {
  id: 'reaccion', name: 'Reacción en vivo', icon: '⚡', theme: 'luces', blurb: 'Toca cuando la TV se ponga verde: gana el más rápido',
  volatile: ['n'],
  init: () => ({ ph: 'idle', round: 0, rounds: ROUNDS, ends: 0, goAt: 0, n: 0, early: [], order: [], ms: {}, tot: {}, pod: [], _rt: {}, _best: {}, _goAt: 0 }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'tap' || g._rt[pid] != null || g.early.includes(pid)) return;
    if (g.ph === 'wait') { g.early = [...g.early, pid]; return; }   // se adelantó: sin puntos esta ronda
    if (g.ph !== 'go') return;
    const ahora = c.now(), visto = Number.isFinite(+m.at) ? Math.min(+m.at, ahora) : ahora;
    const ms = visto - g.goAt;
    if (ms < MIN_MS) { g.early = [...g.early, pid]; return; }
    g._rt[pid] = ms; g.n = Object.keys(g._rt).length;
    if (g.n + g.early.length >= c.ids().length) closeRound(c, g);
  },
  tick(c, g) {
    const t = c.now();
    if (g.ph === 'ready' && t >= g.ends) { g.ph = 'wait'; g._goAt = t + 2000 + Math.random() * 4000; c.push(); }
    else if (g.ph === 'wait' && t >= g._goAt) { g.ph = 'go'; g.goAt = t; g.ends = t + GO_MS; sfx.bells(); c.push(); }
    else if (g.ph === 'go' && t >= g.ends) closeRound(c, g);
    else if (g.ph === 'rev' && t >= g.ends) advance(c, g);
  },
  panel(c, g) {
    const label: Record<string, string> = { idle: 'Sin empezar', ready: 'Prepárense…', wait: 'Esperando la señal (¡no avisar!)', go: '¡Señal dada!', rev: 'Mostrando resultados', end: 'Terminado' };
    const next = g.ph === 'idle' ? 'Empezar la primera ronda' : g.ph === 'end' ? 'Jugar otra vez (botón de abajo)' : g.round >= ROUNDS ? 'Podio final' : `Ronda ${g.round + 1} de ${ROUNDS}, sola`;
    return `<div class="rx-ahora"><p><span>Ahora</span> <b>${g.ph === 'idle' ? '—' : `Ronda ${Math.max(1, g.round)} de ${ROUNDS} · `}${label[g.ph]}</b></p><p><span>Sigue</span> <b>${next}</b></p></div>
      <div class="row">${g.ph === 'idle' || g.ph === 'end' ? btn('start', g.ph === 'end' ? '🔁 Jugar otra vez' : '⚡ Empezar (5 rondas)', 'pri') : btn('skip', 'Saltar a la siguiente ronda', '', '', g.ph === 'ready')}${btn('stop', 'Terminar y dar el podio', '', '', g.ph === 'idle' || g.ph === 'end')}</div>
      <p>Tocaron esta ronda: <b>${Object.keys(g._rt).length}</b> · Se adelantaron: <b>${g.early.length}</b></p>`;
  },
  act(c, g, a) {
    if (a === 'start' && (g.ph === 'idle' || g.ph === 'end')) { Object.assign(g, reaccion.init()); startRound(c, g); }
    if (a === 'skip' && (g.ph === 'wait' || g.ph === 'go' || g.ph === 'rev')) { if (g.ph === 'go') closeRound(c, g); else if (g.ph === 'rev') advance(c, g); else { g._goAt = c.now(); } }
    if (a === 'stop' && g.ph !== 'idle') finish(c, g);
    c.push();
  },
  tv(g, v) {
    const P = v.pub.players, name = (id: string) => esc(P[id]?.n ?? '—');
    const head = (t: string) => `<h1 class="title">⚡ ${t}</h1>`;
    if (g.ph === 'idle') return portadaExtra('⚡ Reacción en vivo', 'Mira la pantalla: ¡el más rápido gana!', [['🔴', 'Espera: la pantalla está roja'], ['🟢', 'Cuando se ponga verde, toca tu celular lo más rápido que puedas'], ['🚫', 'Si tocas antes, pierdes esa ronda']]);
    if (g.ph === 'ready') return `${head(`Ronda ${g.round} de ${g.rounds}`)}<div class="rx-sig rx-listo"><b>¡Prepara el dedo!</b><span>Empieza en ${cd(g.ends)}</span></div>`;
    if (g.ph === 'wait') return `${head(`Ronda ${g.round} de ${g.rounds}`)}<div class="rx-sig rx-espera"><i aria-hidden="true">✋</i><b>ESPERA…</b><span>No toques todavía</span></div>
      ${g.early.length ? `<p class="rx-early" data-fit>🚫 Se adelantaron: ${g.early.slice(0, 8).map(name).join(', ')}${g.early.length > 8 ? ` y ${g.early.length - 8} más` : ''}</p>` : ''}`;
    if (g.ph === 'go') return `${head(`Ronda ${g.round} de ${g.rounds}`)}<div class="rx-sig rx-ya"><i aria-hidden="true">👆</i><b>¡TOCA YA!</b><span><em class="rx-cnt">${g.n}</em> ya tocaron</span></div>`;
    if (g.ph === 'rev') {
      const top = g.order.slice(0, 5), tot = Math.max(1, v.pub.players ? Object.keys(P).length : 1);
      return `${head(`Ronda ${g.round} de ${g.rounds}`)}<div class="rks wide rx-res" data-fit><h3>Los más rápidos</h3>${top.map((id: string, i: number) => `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${name(id)}</span><i>${sec(g.ms[id])} s</i></div>`).join('') || '<p class="mute big">Nadie tocó a tiempo 😅</p>'}</div>
        <p class="rx-nota" data-fit>Tocaron ${g.order.length} de ${tot}${g.early.length ? ` · 🚫 Se adelantaron: ${g.early.slice(0, 6).map(name).join(', ')}${g.early.length > 6 ? ` y ${g.early.length - 6} más` : ''}` : ''}</p>
        <p class="rx-nota">${g.round >= g.rounds ? 'Sigue: ¡el podio!' : `Sigue: ronda ${g.round + 1} en ${cd(g.ends)} s`}</p>`;
    }
    const ids: string[] = g.pod;
    return `${head('¡Podio de reflejos!')}<div class="est-pod">${ids.map((id, i) => `<div class="pp ${['gold', 'silver', 'bronze', 'plain', 'plain'][i]}" style="--i:${i}"><span class="pm">${['🥇', '🥈', '🥉', '4', '5'][i]}</span><span class="pn">${name(id)}</span><span class="pv">+${PTS[i]}</span></div>`).join('') || '<p class="big">Nadie sumó puntos 😅</p>'}</div>`;
  },
  live(root, g) { const e = root.querySelector('.rx-cnt'); if (e) e.textContent = String(g.n); },
  play(g, v) {
    const me = v.me, mine = v.local;
    if (g.ph === 'ready') return `<div class="huge pop">⚡</div><h2>Ronda ${g.round} de ${g.rounds}</h2><p>Mira la TV y prepara el dedo · ${cd(g.ends)}</p>`;
    if (g.ph === 'wait' || g.ph === 'go') {
      if (mine.early) return `<div class="huge pop">🚫</div><h2>Te adelantaste</h2><p>Sin puntos esta ronda. Espera a la siguiente.</p>`;
      if (mine.tapped) return `<div class="huge pop">✅</div><h2>¡Tocaste!</h2><p>Esperando a los demás…</p>`;
      const go = g.ph === 'go';
      return `<p class="mute">Ronda ${g.round} de ${g.rounds}</p><button class="tapbtn rx-btn ${go ? 'rx-go' : 'rx-wait'}" id="rx"><span aria-hidden="true">${go ? '🟢' : '🔴'}</span>${go ? '¡TOCA!' : 'Espera la señal de la TV'}</button>`;
    }
    if (g.ph === 'rev') {
      const pos = g.order.indexOf(me), early = g.early.includes(me);
      if (early) return `<div class="huge pop">🚫</div><h2>Te adelantaste</h2><p>Sin puntos esta ronda</p>`;
      if (pos < 0) return `<div class="huge">🐌</div><h2>No alcanzaste a tocar</h2><p>Siguiente ronda: ¡más rápido!</p>`;
      return `<div class="huge pop">${['🥇', '🥈', '🥉'][pos] ?? '⚡'}</div><h2>${sec(g.ms[me])} s</h2><p>Fuiste el ${pos + 1}.º más rápido de la ronda</p>`;
    }
    if (g.ph === 'end') { const i = g.pod.indexOf(me); return `<div class="huge pop">${i >= 0 ? ['🥇', '🥈', '🥉', '🏅', '🏅'][i] : '⚡'}</div><h2>${i >= 0 ? `¡Lugar ${i + 1}!` : 'Fin de Reacción en vivo'}</h2><p>+${v.pub.players[me]?.last ?? 0} pts</p>`; }
    return `<div class="huge">⚡</div><h2>Mira la pantalla</h2>`;
  },
  mount(root, g, v) {
    const b = root.querySelector<HTMLElement>('#rx'); if (!b) return;
    b.onpointerdown = (e) => {
      e.preventDefault();
      if (v.local.tapped || v.local.early) return;
      navigator.vibrate?.(30);
      if (g.ph === 'go') v.local.tapped = true; else v.local.early = true;
      v.send({ t: 'tap', at: v.now() });
      v.rerender();
    };
  },
};

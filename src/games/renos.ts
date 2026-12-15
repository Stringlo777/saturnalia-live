import { esc } from '../shared/util';
import { sfx } from '../shared/audio';
import { AHORRO } from '../shared/net';
import { btn, cd, sorted } from './helpers';
import type { Game, Paso } from './types';

const GOAL = 60, SECS = 45000, PTS = [600, 450, 350, 250, 200, 150, 100];
/** Cada cuánto manda un celular sus toques. En Supabase se juntan en paquetes de 2.5–3 s para no pasar el límite. */
const lote = () => (AHORRO ? 2500 + Math.random() * 500 : 500);
function end(c: any, g: any) {
  if (g.ph !== 'run') return;
  g.ph = 'end';
  // quien no llegó recibe puntos según su avance
  for (const [id, n] of Object.entries<number>(g.prog)) if (!g.fin.includes(id) && n > 0) c.award(id, Math.round((n / GOAL) * 80), 'Carrera de renos');
  sfx.win(); c.newRound(); c.push();
}
export const renos: Game = {
  id: 'renos', name: 'Carrera de renos', icon: '🦌', theme: 'ventisca', blurb: 'Toca tu pantalla lo más rápido que puedas',
  volatile: ['prog'],
  init: () => ({ ph: 'idle', goal: GOAL, ends: 0, prog: {}, fin: [], _t0: 0 }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'taps' || g.ph !== 'run') return;
    // anti-trampa: máximo ~12 toques por segundo desde el inicio
    const cap = Math.ceil(((c.now() - g._t0) / 1000) * 12) + 3, n = Math.min(GOAL, +m.v || 0, cap);
    if (n > (g.prog[pid] || 0)) g.prog[pid] = n;
    if (n >= GOAL && !g.fin.includes(pid)) {
      g.fin.push(pid); c.award(pid, PTS[g.fin.length - 1] ?? 60, `Carrera #${g.fin.length}`); sfx.bells();
      if (g.fin.length >= Math.min(c.ids().length, 5)) return end(c, g);
    }
    c.push();
  },
  tick(c, g) { if (g.ph === 'run' && c.now() > g.ends) end(c, g); },
  paso: (_c, g): Paso => g.ph === 'run'
    ? { ahora: `Llegaron ${g.fin.length}`, reloj: g.ends, accion: { a: 'stop', label: 'Terminar' }, sigue: 'Cerrar la carrera', texto: 'La TV muestra los lugares.', di: '¡Toquen, toquen, toquen!', luego: 'Siguiente juego', auto: 'Termina sola con 5 llegadas o al acabarse el tiempo.' }
    : { ahora: g.ph === 'end' ? 'Terminó la carrera' : 'Lista', accion: { a: 'start', label: '¡Largada!' }, sigue: 'Dar la largada', texto: 'Todos tocan su pantalla lo más rápido posible.', di: 'Carrera de renos: en sus marcas… ¡listos… ya!', luego: 'Cerrar la carrera' },
  panel: (_c, g) => `<div class="row">${btn('start', '🏁 ¡Largada!', 'pri', '', g.ph === 'run')}${btn('stop', 'Terminar', '', '', g.ph !== 'run')}</div><p>Llegaron: ${g.fin.length}</p>`,
  act(c, g, a) {
    if (a === 'start') { Object.assign(g, renos.init(), { ph: 'run', ends: c.now() + SECS, _t0: c.now() }); c.newRound(); }
    if (a === 'stop') return end(c, g);
    c.push();
  },
  tv(g, v) {
    if (g.ph === 'idle') return `<h1 class="title">🦌 Carrera de renos</h1><p class="big">¡Prepara el dedo!</p>`;
    const ids = Object.keys(v.pub.players).sort();
    return `<h1 class="title">🦌 Carrera de renos <span class="timer">${g.ph === 'run' ? cd(g.ends) : '¡Fin!'}</span></h1><div class="track">${ids.map((id) => `<div class="lane" data-id="${id}"><span class="ln">${esc(v.pub.players[id].n)}</span><span class="rd">🦌</span></div>`).join('')}<div class="flag">🏁</div></div>`;
  },
  live(root, g, v) {
    root.querySelectorAll<HTMLElement>('.lane').forEach((l) => {
      const p = (g.prog[l.dataset.id!] || 0) / GOAL, rd = l.querySelector('.rd') as HTMLElement;
      if (AHORRO) rd.style.transition = 'left 2.8s linear';   // el avance llega por tramos: el reno sigue corriendo entre uno y otro
      rd.style.left = `calc(${p} * (100% - 190px) + 120px)`;
      l.classList.toggle('fin', g.fin.includes(l.dataset.id));
    });
    const me = root.querySelector('#myprog') as HTMLElement | null; if (me) me.textContent = `${Math.round(((g.prog[v.me] || 0) / GOAL) * 100)}%`;
  },
  play(g, v) {
    if (g.ph === 'run') return `<p class="mute">${cd(g.ends)} s</p><div class="bar"><i id="bar" style="width:0"></i></div><button class="tapbtn" id="tap">🦌<br>¡TOCA!</button><p class="mute"><span id="cnt">0</span> toques</p>`;
    if (g.ph === 'end') { const r = g.fin.indexOf(v.me); return `<div class="huge pop">${r >= 0 ? '🏁' : '🦌'}</div><h2>${r >= 0 ? `Llegaste #${r + 1}` : 'No llegaste a la meta'}</h2><p>+${v.pub.players[v.me]?.last ?? 0} pts</p>`; }
    return `<div class="huge">🦌</div><h2>Mira la pantalla</h2>`;
  },
  mount(root, g, v) {
    const b = root.querySelector('#tap') as HTMLElement | null; if (!b) return;
    let n = Math.max(v.local.taps || 0, g.prog[v.me] || 0);
    const paint = () => {
      (root.querySelector('#cnt') as HTMLElement).textContent = String(n);
      (root.querySelector('#bar') as HTMLElement).style.width = `${(n / GOAL) * 100}%`;
    };
    paint();
    // Turno y último envío se guardan en `local`: la pantalla se vuelve a montar cada vez que alguien llega a la meta.
    const send = () => { if (n <= Math.max(v.local.sent || 0, g.prog[v.me] || 0)) return; v.local.sent = n; v.saveLocal(); v.send({ t: 'taps', v: n }); };
    b.onpointerdown = (e) => {
      e.preventDefault(); if (n >= GOAL) return; n++; navigator.vibrate?.(8);
      v.local.taps = n; v.saveLocal(); paint();
      if (n % 5 === 0) sfx.tone(600 + n * 6, .05, 'square', .06);
      if (n === GOAL) send();                          // la llegada no espera: decide los lugares
    };
    v.local.next ??= v.now() + Math.random() * lote();   // cada celular en su momento, no los 30 a la vez
    const lastCall = g.ends - 700 - Math.random() * 600;   // y lo último, justo antes de que acabe el tiempo
    const t = window.setInterval(() => {
      if (!document.body.contains(b)) return clearInterval(t);
      const closing = !v.local.closed && v.now() >= lastCall;
      if (!closing && v.now() < v.local.next) return;
      if (closing) v.local.closed = true;
      v.local.next = v.now() + lote();
      send();
    }, 100);
  },
};
void sorted;

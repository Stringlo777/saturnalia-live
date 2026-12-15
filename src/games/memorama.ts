import { esc, rng, shuffle } from '../shared/util';
import { sfx } from '../shared/audio';
import { MEMO } from './data';
import { btn, cd, sorted } from './helpers';
import { portadaExtra } from './show';
import type { Game, Paso } from './types';

const SECS = 150000;
const deck = (seed: number) => shuffle([...MEMO, ...MEMO], rng(seed));

export const memorama: Game = {
  id: 'memorama', name: 'Memorama', icon: '🃏', theme: 'luces', blurb: 'Encuentra todas las parejas lo más rápido que puedas',
  persist: ['done'], volatile: ['prog', 'fin'],
  init: () => ({ ph: 'idle', seed: 1, ends: 0, prog: {}, fin: [] }),
  onMsg(c, g, pid, m) {
    if (g.ph !== 'play') return;
    if (m.t === 'prog') { g.prog[pid] = Math.min(MEMO.length, +m.v || 0); c.push(); }
    if (m.t === 'done' && !g.fin.includes(pid)) {
      g.fin.push(pid); g.prog[pid] = MEMO.length;
      c.award(pid, Math.max(100, 500 - (g.fin.length - 1) * 60), `Memorama #${g.fin.length}`);
      if (g.fin.length >= c.ids().length) { g.ph = 'end'; c.newRound(); }
      c.push();
    }
  },
  tick(c, g) { if (g.ph === 'play' && c.now() > g.ends) { g.ph = 'end'; sfx.win(); c.newRound(); c.push(); } },
  paso: (c, g): Paso => g.ph === 'play'
    ? { ahora: `Terminaron ${g.fin.length} de ${c.ids().length}`, reloj: g.ends, accion: { a: 'stop', label: 'Terminar ya' }, sigue: 'Cerrar el memorama', texto: 'La TV muestra quién terminó.', di: '¡Sigan buscando parejas! El más rápido gana más puntos.', luego: 'Siguiente juego', auto: 'Termina sola cuando todos acaban o se acaba el tiempo.' }
    : { ahora: g.ph === 'end' ? 'Terminó el memorama' : 'Listo', accion: { a: 'start', label: g.ph === 'end' ? 'Jugar otra vez' : 'Empezar' }, sigue: 'Empezar el memorama', texto: 'Las cartas aparecen en todos los celulares.', di: 'Memorama: encuentren todas las parejas lo más rápido que puedan. ¡Ya!', luego: 'Cerrar el memorama' },
  panel: (c, g) => `<div class="row">${btn('start', '▶ Empezar', 'pri', '', g.ph === 'play')}${btn('stop', 'Terminar', '', '', g.ph !== 'play')}</div><p>Terminaron: ${g.fin.length} de ${c.ids().length}</p>`,
  act(c, g, a) {
    if (a === 'start') { Object.assign(g, memorama.init(), { seed: Math.floor(Math.random() * 1e9), ph: 'play', ends: c.now() + SECS }); c.newRound(); sfx.tone(660, .2); }
    if (a === 'stop') { g.ph = 'end'; c.newRound(); }
    c.push();
  },
  tv(g, v) {
    if (g.ph === 'idle') return portadaExtra('🃏 Memorama', 'Prepárate…', [['📱', 'Voltea cartas en tu celular'], ['👯', 'Encuentra todas las parejas'], ['⚡', 'Quien termine primero gana más puntos']]);
    return `<h1 class="title">🃏 Memorama <span class="timer">${g.ph === 'play' ? cd(g.ends) : '¡Fin!'}</span></h1><div class="bars" id="mprog"></div>`;
  },
  live(root, g, v) {
    const b = root.querySelector('#mprog'); if (!b) return;
    b.innerHTML = sorted(v).sort((x, y) => (g.prog[y[0]] || 0) - (g.prog[x[0]] || 0)).slice(0, 10).map(([id, e]) => `<div class="brow"><span>${g.fin.includes(id) ? '✅ ' : ''}${esc(e.n)}</span><i style="width:${((g.prog[id] || 0) / MEMO.length) * 70}%">${g.prog[id] || 0}/${MEMO.length}</i></div>`).join('');
  },
  play(g, v) {
    if (g.ph === 'idle') return `<div class="huge">🃏</div><h2>Mira la pantalla</h2>`;
    if (g.ph === 'end' && !v.local.over) return `<div class="huge">⏱️</div><h2>¡Terminó el tiempo!</h2>`;
    if (v.local.over) return `<div class="huge pop">🎉</div><h2>¡Terminaste en ${Math.round(v.local.over.ms / 1000)} s!</h2><p>${v.local.over.moves} intentos</p>`;
    return `<p class="mute">${cd(g.ends)} s · <span id="mv">0</span> intentos</p><div class="memo" id="memo">${deck(g.seed).map((e, i) => `<button data-i="${i}" data-e="${e}">❄️</button>`).join('')}</div>`;
  },
  mount(root, g, v) {
    const m = root.querySelector('#memo') as HTMLElement | null; if (!m || g.ph !== 'play') return;
    const state: { matched: number[]; open: number[]; moves: number } = v.local.memo ??= { matched: [], open: [], moves: 0 };
    const buttons = Array.from(m.querySelectorAll('button'));
    const paint = () => {
      buttons.forEach((b, i) => {
        const ok = state.matched.includes(i), up = state.open.includes(i);
        b.classList.toggle('ok', ok); b.classList.toggle('up', up || ok);
        b.textContent = up || ok ? b.dataset.e! : '❄️';
      });
      root.querySelector('#mv')!.textContent = String(state.moves);
    };
    const resolvePair = () => setTimeout(() => {
      if (!m.isConnected || state.open.length !== 2) return;
      const [a, b] = state.open;
      state.open = [];
      if (buttons[a].dataset.e === buttons[b].dataset.e) {
        state.matched.push(a, b); sfx.good();
        v.send({ t: 'prog', v: state.matched.length / 2 });
        if (state.matched.length === buttons.length) {
          v.local.over = { ms: Math.max(0, SECS - (g.ends - v.now())), moves: state.moves };
          v.send({ t: 'done', ...v.local.over }); sfx.win(); v.rerender(); return;
        }
      }
      v.saveLocal(); paint();
    }, 650);
    paint();
    if (state.open.length === 2) resolvePair();
    m.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLElement | null;
      if (!b || state.open.length === 2 || b.classList.contains('up')) return;
      state.open.push(Number(b.dataset.i)); sfx.pop();
      if (state.open.length === 2) { state.moves++; resolvePair(); }
      v.saveLocal(); paint();
    };
  },
};

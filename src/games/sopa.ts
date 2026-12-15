import { esc, rng, shuffle } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn, cd, sorted } from './helpers';
import { portadaExtra } from './show';
import type { Game, Paso, View } from './types';

const N = 11, SECS = 120000;
const DIRS = [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1], [-1, 1]];
/** Reconstruye el tablero a partir de su semilla y conserva el algoritmo de las rondas guardadas. */
export function makeGrid(seed: number, words: string[], complete = true, personal = false) {
  const r = rng(seed), g: string[][] = Array.from({ length: N }, () => Array(N).fill(''));
  for (const w of words) {
    let placed = false;
    for (let t = 0; t < 200; t++) {
      const [dr, dc] = DIRS[Math.floor(r() * (personal ? DIRS.length : 5))], R = Math.floor(r() * N), C = Math.floor(r() * N);
      const er = R + dr * (w.length - 1), ec = C + dc * (w.length - 1);
      if (er < 0 || er >= N || ec < 0 || ec >= N) continue;
      if ([...w].some((ch, i) => g[R + dr * i][C + dc * i] && g[R + dr * i][C + dc * i] !== ch)) continue;
      [...w].forEach((ch, i) => (g[R + dr * i][C + dc * i] = ch)); placed = true; break;
    }
    if (!placed && complete) {
      // Cada lista del programa tiene ocho palabras de hasta once letras.
      // Una fila por palabra garantiza un tablero resoluble incluso con una semilla difícil.
      g.forEach(row => row.fill(''));
      const rows = shuffle(Array.from({ length: N }, (_, i) => i), r);
      words.forEach((word, i) => {
        const start = Math.floor(r() * (N - word.length + 1));
        const letters = [...word];
        if (r() < 0.5) letters.reverse();
        letters.forEach((ch, j) => { g[rows[i]][start + j] = ch; });
      });
      break;
    }
  }
  const L = personal ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZÁÉÍÓÚÑ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return g.map((row) => row.map((ch) => ch || L[Math.floor(r() * L.length)]));
}
const grupos = [
  ['RENO', 'ÁRBOL', 'BELÉN', 'MAGOS', 'ÁNGEL', 'NIEVE', 'ROSCA', 'LUCES'],
  ['POSADA', 'TRINEO', 'DUENDE', 'TURRÓN', 'PONCHE', 'REGALO', 'PIÑATA', 'CORONA'],
  ['CAMPANA', 'PESEBRE', 'PASTORELA', 'ESTRELLA', 'MUÉRDAGO', 'GUIRNALDA', 'ESFERAS', 'NATIVIDAD'],
  ['AGUINALDO', 'NACIMIENTO', 'VILLANCICO', 'NOCHEBUENA', 'CASCABELES', 'PEREGRINOS', 'CAMPANADAS', 'POLVORONES'],
];
const objetivo = 8;

export function tableroPersonal(g: any, pid: string) {
  if (g.gridVersion !== 3) return g;
  let seed = g.seed >>> 0;
  for (const letra of pid) seed = Math.imul(seed ^ letra.charCodeAt(0), 16777619) >>> 0;
  const azar = rng(seed);
  const words = shuffle(grupos.flatMap(grupo => shuffle(grupo, azar).slice(0, 2)), azar);
  return { ...g, seed, words };
}

function seleccionValida(gr: string[][], word: string, extremos: unknown) {
  if (!Array.isArray(extremos) || extremos.length !== 4 ||
      !extremos.every(n => Number.isInteger(n) && n >= 0 && n < N)) return false;
  const [r, c, finR, finC] = extremos;
  const alto = finR - r, ancho = finC - c;
  if (alto && ancho && Math.abs(alto) !== Math.abs(ancho)) return false;
  if (Math.max(Math.abs(alto), Math.abs(ancho)) + 1 !== word.length) return false;
  const linea = [...word].map((_, i) => gr[r + i * Math.sign(alto)][c + i * Math.sign(ancho)]).join('');
  return linea === word || [...linea].reverse().join('') === word;
}

const grid = (g: any) => makeGrid(g.seed, g.words, g.gridVersion >= 2, g.gridVersion === 3);
const cells = (gr: string[][], found: Set<string>, words: string[]) => `<div class="sopa" id="sopa" style="--n:${N}">${gr.map((row, r) => row.map((ch, c) => `<i data-r="${r}" data-c="${c}">${ch}</i>`).join('')).join('')}</div>`;

export const sopa: Game = {
  id: 'sopa', name: 'Sopa de letras', icon: '🔤', theme: 'aurora', blurb: 'Encuentra las palabras antes de que acabe el tiempo',
  persist: ['found', 'hits'], volatile: ['prog'],
  init: () => ({ ph: 'idle', seed: 1, words: [], ends: 0, prog: {}, _f: {} }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'found' || g.ph !== 'play' || c.now() >= g.ends) return;
    const w = String(m.v), f: string[] = (g._f[pid] ||= []);
    const personal = tableroPersonal(g, pid);
    if (!personal.words.includes(w) || f.includes(w)) return;
    if (g.gridVersion === 3 && !seleccionValida(grid(personal), w, m.extremos)) return;
    f.push(w); g.prog[pid] = f.length;
    c.award(pid, 100 + Math.round(Math.max(0, g.ends - c.now()) / 2000), 'Palabra encontrada');
    if (f.length === personal.words.length) { c.award(pid, 300, '¡Sopa completa!'); }
    c.push();
  },
  tick(c, g) { if (g.ph === 'play' && c.now() > g.ends) { g.ph = 'end'; sfx.win(); c.newRound(); c.push(); } },
  paso: (_c, g): Paso => g.ph === 'play'
    ? { ahora: 'Buscando palabras', reloj: g.ends, accion: { a: 'stop', label: 'Terminar ya' }, sigue: 'Cerrar la sopa', texto: 'La TV muestra el resultado.', di: '¡Sigan buscando! Quien las encuentre todas suma 300.', luego: 'Siguiente juego', auto: 'Termina sola al acabarse los 2 minutos.' }
    : { ahora: g.ph === 'end' ? 'Terminó la sopa' : 'Lista', accion: { a: 'start', label: g.ph === 'end' ? 'Otra sopa (2 min)' : 'Empezar (2 min)' }, sigue: 'Empezar la sopa', texto: 'Cada invitado recibe ocho palabras en su propio tablero.', di: 'Sopa de letras: busquen las palabras en su celular. ¡Ya!', luego: 'Cerrar la sopa' },
  panel: (_c, g) => `<div class="row">${btn('start', '▶ Empezar (2 min)', 'pri', '', g.ph === 'play')}${btn('stop', 'Terminar', '', '', g.ph !== 'play')}</div><p>${g.gridVersion === 3 ? 'Cada invitado busca ocho palabras navideñas en su propio tablero.' : g.words.join(' · ')}</p>`,
  act(c, g, a) {
    if (a === 'start') {
      g.gridVersion = 3; g.seed = Math.floor(Math.random() * 1e9); g.words = [];
      g.prog = {}; g._f = {}; g.ph = 'play'; g.ends = c.now() + SECS; c.newRound(); sfx.tone(660, .2);
    }
    if (a === 'stop') { g.ph = 'end'; c.newRound(); }
    c.push();
  },
  tv(g, v) {
    if (g.ph === 'idle') return portadaExtra('🔤 Sopa de letras', 'Prepárate…', [['🔎', 'Busca las palabras en tu celular'], ['⚡', 'Entre más rápido las encuentres, más puntos'], ['🏆', 'Si las encuentras todas, +300']]);
    if (g.gridVersion === 3) return `<h1 class="title">Sopa navideña</h1><p class="big">${g.ph === 'play' ? cd(g.ends) : '¡Tiempo!'}</p><p>Ocho palabras por invitado</p><div class="prog" id="prog"></div>`;
    return `<div class="sopa-tv"><div>${cells(grid(g), new Set(), g.words)}</div><div class="side"><div class="timer">${g.ph === 'play' ? cd(g.ends) : '¡Fin!'}</div>
      <div class="wl">${g.words.map((w: string) => `<span>${w}</span>`).join('')}</div><div class="prog" id="prog"></div></div></div>`;
  },
  live(root, g, v) {
    const p = root.querySelector('#prog'); if (!p) return;
    p.innerHTML = sorted(v).slice(0, 6).map(([id, e]) => `<div class="brow"><span>${esc(e.n)}</span><i style="width:${((g.prog[id] || 0) / (g.gridVersion === 3 ? objetivo : g.words.length)) * 100}%">${g.prog[id] || 0}</i></div>`).join('');
  },
  play(g, v) {
    g = tableroPersonal(g, v.me);
    if (g.ph === 'idle') return `<div class="huge">🔤</div><h2>Mira la pantalla</h2>`;
    if (g.ph === 'end') return `<div class="huge pop">⏱️</div><h2>¡Se acabó!</h2><p>Encontraste ${g.prog[v.me] || 0} de ${g.words.length}</p>`;
    const f: string[] = v.local.found || [];
    return `<p class="mute">${cd(g.ends)} s · ${f.length}/${g.words.length}</p><div class="wl">${g.words.map((w: string) => `<span class="${f.includes(w) ? 'done' : ''}">${w}</span>`).join('')}</div>${cells(grid(g), new Set(), g.words)}`;
  },
  mount(root, g, v) {
    g = tableroPersonal(g, v.me);
    const el = root.querySelector('#sopa') as HTMLElement | null; if (!el || v.role === 'tv' || g.ph !== 'play') return;
    const f: string[] = (v.local.found ||= []);
    const mark = (list: Element[]) => list.forEach((x) => x.classList.add('hit'));
    const at = (r: number, c: number) => el.querySelector(`[data-r="${r}"][data-c="${c}"]`)!;
    const mem: Record<string, number[][]> = (v.local.hits ||= {});
    Object.values(mem).forEach((cs) => mark(cs.map(([r, c]) => at(r, c))));
    let start: Element | null = null, path: Element[] = [];
    const cellOf = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-r]') as HTMLElement | null;
    const line = (a: HTMLElement, b: HTMLElement) => {
      const r0 = +a.dataset.r!, c0 = +a.dataset.c!, r1 = +b.dataset.r!, c1 = +b.dataset.c!, dr = r1 - r0, dc = c1 - c0, n = Math.max(Math.abs(dr), Math.abs(dc));
      if (dr && dc && Math.abs(dr) !== Math.abs(dc)) return [a];
      return Array.from({ length: n + 1 }, (_, i) => at(r0 + Math.sign(dr) * i, c0 + Math.sign(dc) * i));
    };
    const paint = () => el.querySelectorAll('i').forEach((x) => x.classList.toggle('sel', path.includes(x)));
    el.onpointerdown = (e) => { if (!e.isPrimary || e.button !== 0) return; start = cellOf(e); if (start) { el.setPointerCapture(e.pointerId); path = [start]; paint(); } };
    el.onpointercancel = el.onlostpointercapture = () => { start = null; path = []; paint(); };
    el.onpointermove = (e) => { const c = cellOf(e); if (start && c) { path = line(start as HTMLElement, c); paint(); } };
    el.onpointerup = () => {
      if (!start || v.now() >= g.ends) { start = null; path = []; paint(); return; }
      const w = path.map((x) => x.textContent).join(''), rw = [...w].reverse().join('');
      const hit = g.words.find((x: string) => (x === w || x === rw) && !f.includes(x));
      if (hit) { f.push(hit); mem[hit] = path.map((x) => [+(x as HTMLElement).dataset.r!, +(x as HTMLElement).dataset.c!]); mark(path); v.send({ t: 'found', v: hit, extremos: [...mem[hit][0], ...mem[hit][mem[hit].length - 1]] }); sfx.good(); v.rerender(); }
      start = null; path = []; paint();
    };
  },
};
export type { View };

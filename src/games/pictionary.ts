import { esc, pick } from '../shared/util';
import { sfx } from '../shared/audio';
import { PALABRAS } from './data';
import { btn, cd, norm } from './helpers';
import type { Game } from './types';

const SECS = 75000;
let myWord = '', cache: HTMLCanvasElement | null = null, cacheKey = '';
const COLS = ['#111111', '#e63946', '#2a9d8f', '#1d4ed8', '#f4a261'];
function end(c: any, g: any) {
  if (g.ph !== 'draw') return;
  g.ph = 'rev'; g.word = g._word; sfx.win(); c.newRound(); c.push();
}
function draw(cv: HTMLCanvasElement, m: any) {
  const x = cv.getContext('2d')!;
  if (m.t === 'clear') return x.clearRect(0, 0, cv.width, cv.height);
  x.strokeStyle = m.col; x.lineWidth = m.w * cv.width; x.lineCap = x.lineJoin = 'round'; x.beginPath();
  m.pts.forEach(([a, b]: number[], i: number) => (i ? x.lineTo(a * cv.width, b * cv.height) : x.moveTo(a * cv.width, b * cv.height)));
  if (m.pts.length === 1) x.lineTo(m.pts[0][0] * cv.width + 0.1, m.pts[0][1] * cv.height); x.stroke();
}
export const pictionary: Game = {
  id: 'pictionary', name: 'Pictionary', icon: '🎨', theme: 'galeria', blurb: 'Dibuja en tu celular, la TV lo muestra en vivo',
  persist: ['guess'],
  init: () => ({ ph: 'idle', actor: '', hint: '', word: '', ends: 0, solved: [], feed: [], _word: '' }),
  onMsg(c, g, pid, m) {
    if (m.t === 'getWord' && g.ph === 'draw' && pid === g.actor) return c.to(pid, { t: 'word', w: g._word });
    if (g.ph !== 'draw' || pid === g.actor || m.t !== 'guess' || g.solved.includes(pid)) return;
    const txt = String(m.v ?? '').slice(0, 40);
    if (norm(txt) === norm(g._word)) {
      const n = g.solved.length; g.solved.push(pid);
      c.award(pid, Math.max(100, 400 - n * 100), 'Adivinó'); c.award(g.actor, 100, 'Dibujo adivinado');
      if (g.solved.length >= c.ids().length - 1) return end(c, g);
    } else g.feed = [...g.feed, { n: c.nm(pid), t: txt }].slice(-6);
    c.push();
  },
  tick(c, g) { if (g.ph === 'draw' && c.now() > g.ends) end(c, g); },
  panel: (c, g) => `<div class="row">${btn('new', '🎨 Nuevo dibujante', 'pri')}${btn('end', 'Terminar ya', '', '', g.ph !== 'draw')}</div>
    <p>Dibuja: <b>${g.actor ? esc(c.nm(g.actor)) : '—'}</b> · Palabra: <b>${esc(g._word)}</b></p><p>Adivinaron: ${g.solved.length}</p>`,
  act(c, g, a) {
    if (a === 'new') {
      const ids = c.ids().filter((i) => i !== g.actor); if (!ids.length) return;
      g._word = pick(PALABRAS); g.actor = pick(ids); g.word = ''; g.solved = []; g.feed = []; g._strokes = [];
      g.hint = g._word.replace(/[^ ]/g, '_'); g.ends = c.now() + SECS; g.ph = 'draw';
      c.newRound(); c.to(g.actor, { t: 'word', w: g._word }); sfx.tone(660, .2);
    }
    if (a === 'end') return end(c, g);
    c.push();
  },
  tv(g, v) {
    const who = esc(v.pub.players[g.actor]?.n ?? '');
    return `<div class="split-v"><div class="hdr"><h1 class="title">🎨 ${who ? `Dibuja ${who}` : 'Pictionary'}</h1><span class="timer">${g.ph === 'draw' ? cd(g.ends) : ''}</span></div>
      <canvas id="board" class="board" width="960" height="600"></canvas>
      <div class="hint">${g.ph === 'rev' ? `Era: <b>${esc(g.word)}</b>` : esc((g.hint || '').split('').join(' '))}</div>
      <div class="feed">${g.feed.map((f: any) => `<span class="chip">${esc(f.n)}: ${esc(f.t)}</span>`).join('')}<span class="chip ok">✓ ${g.solved.length} adivinaron</span></div></div>`;
  },
  volatile: ['feed', 'solved'],
  raw(root, m, v) {
    if (m.rk != null && m.rk !== v.pub.rk) return;
    if (m.t === 'board') {
      const cv = root.querySelector<HTMLCanvasElement>('#pad, #board');
      if (cv && Array.isArray(m.strokes)) {
        cv.getContext('2d')!.clearRect(0, 0, cv.width, cv.height);
        for (const stroke of m.strokes) draw(cv, stroke);
      }
      return;
    }
    if (m.t === 'word') { myWord = m.w; const w = root.querySelector('#myword'); if (w) w.textContent = myWord; }
    if (cache && (m.t === 'stroke' || m.t === 'clear')) draw(cache, m);
  },
  live(root, g) {
    const f = root.querySelector('.feed'); if (!f) return;
    f.innerHTML = g.feed.map((x: any) => `<span class="chip">${esc(x.n)}: ${esc(x.t)}</span>`).join('') + `<span class="chip ok">✓ ${g.solved.length} adivinaron</span>`;
  },
  play(g, v) {
    if (g.ph === 'draw' && g.actor === v.me) return `<p class="mute">Tu palabra: <b class="word" id="myword">${esc(myWord || '…')}</b> · ${cd(g.ends)} s</p>
      <canvas id="pad" class="pad" width="600" height="600"></canvas><div class="pal">${COLS.map((c) => `<button data-col="${c}" style="background:${c}"></button>`).join('')}<button data-col="#ffffff">⌫</button><button id="clr">🗑️</button></div>`;
    if (g.ph === 'draw') return `<p class="mute">${esc(v.pub.players[g.actor]?.n ?? '')} está dibujando · ${cd(g.ends)} s</p><h2>${esc((g.hint || '').split('').join(' '))}</h2>
      ${g.solved.includes(v.me) ? '<div class="huge pop">¡Adivinaste!</div>' : `<form id="gf"><input id="gv" autocomplete="off" placeholder="¿Qué es?" required><button class="pri">Enviar</button></form>`}`;
    if (g.ph === 'rev') return `<h2>Era: ${esc(g.word)}</h2><p>${g.solved.includes(v.me) ? '¡Lo adivinaste! 🎉' : ''}</p>`;
    return `<div class="huge">🎨</div><h2>Mira la pantalla</h2>`;
  },
  mount(root, g, v) {
    if (v.role === 'tv') {
      // el lienzo de la TV se conserva entre redibujados para no perder el dibujo
      const key = g.actor + ':' + g.ends, el = root.querySelector('#board') as HTMLCanvasElement | null;
      if (!el) return;
      if (!cache || key !== cacheKey) { cache = el; cacheKey = key; v.send({ t: 'getBoard' }); } else el.replaceWith(cache);
      return;
    }
    const f = root.querySelector('#gf') as HTMLFormElement | null;
    if (f) f.onsubmit = (e) => { e.preventDefault(); const i = f.querySelector('input')!; v.send({ t: 'guess', v: i.value }); i.value = ''; };
    const cv = root.querySelector('#pad') as HTMLCanvasElement | null; if (!cv) return;
    v.send({ t: 'getWord' }); v.send({ t: 'getBoard' });
    const x = cv.getContext('2d')!; let col = COLS[0], down = false, buf: number[][] = [], timer = 0;
    const flush = () => { if (buf.length) { const m = { t: 'stroke', pts: buf, col, w: col === '#ffffff' ? 0.05 : 0.012 }; draw(cv, m); v.send(m); buf = buf.slice(-1); } };
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    cv.onpointerdown = (e) => { down = true; cv.setPointerCapture(e.pointerId); buf = [pos(e)]; timer = window.setInterval(flush, 90); };
    cv.onpointermove = (e) => { if (down) buf.push(pos(e)); };
    cv.onpointerup = () => { down = false; flush(); clearInterval(timer); buf = []; };
    root.querySelectorAll<HTMLElement>('[data-col]').forEach((b) => (b.onclick = () => (col = b.dataset.col!)));
    (root.querySelector('#clr') as HTMLElement).onclick = () => { x.clearRect(0, 0, cv.width, cv.height); v.send({ t: 'clear' }); };
  },
};

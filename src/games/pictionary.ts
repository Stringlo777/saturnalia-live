import { esc, pick } from '../shared/util';
import { sfx } from '../shared/audio';
import { AHORRO } from '../shared/net';
import { PALABRAS } from './data';
import { btn, cd, norm } from './helpers';
import type { Game, Paso } from './types';

const SECS = 75000;
/** Cada cuánto manda el dibujante su trazo. En Supabase, en paquetes más grandes para no pasar el límite. */
const SEND_MS = AHORRO ? 400 : 90;
/** La palabra que me tocó y de qué ronda es (su hora de cierre). */
let myWord = '', myWordFor = 0, cache: HTMLCanvasElement | null = null, cacheKey = '';
// El trazo llega a la TV en paquetes: se pinta poco a poco para que se vea como una mano dibujando.
let queue: any[] = [];
function paintQueue() {
  for (const piece of queue.splice(0, Math.ceil(queue.length / 8))) if (cache) draw(cache, piece);
  if (queue.length) requestAnimationFrame(paintQueue);
}
function enqueue(m: any) {
  if (!queue.length) requestAnimationFrame(paintQueue);
  if (m.pts.length === 1) queue.push(m);
  for (let i = 1; i < m.pts.length; i++) queue.push({ ...m, pts: [m.pts[i - 1], m.pts[i]] });
}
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
    if (m.t === 'getWord' && g.ph === 'draw' && pid === g.actor) return c.to(pid, { t: 'word', w: g._word, e: g.ends });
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
  paso: (c, g): Paso => g.ph === 'draw'
    ? { ahora: `Dibuja ${c.nm(g.actor)}`, reloj: g.ends, accion: { a: 'end', label: 'Terminar ya' }, sigue: 'Mostrar qué era', texto: 'La TV muestra la respuesta.', di: '¿Qué está dibujando? Escriban su respuesta en el celular.', luego: 'Nuevo dibujante', auto: 'Termina sola cuando todos aciertan o se acaba el reloj.' }
    : { ahora: g.ph === 'rev' ? 'Se reveló el dibujo' : 'Lista', accion: { a: 'new', label: 'Nuevo dibujante' }, sigue: 'Elegir a quien dibuja', texto: 'Recibe su tema en el celular; la TV muestra el dibujo.', di: 'Va un nuevo dibujante. ¡Atentos a la pantalla!', luego: 'Mostrar qué era' },
  panel: (c, g) => `<div class="row">${btn('new', '🎨 Nuevo dibujante', 'pri')}${btn('end', 'Terminar ya', '', '', g.ph !== 'draw')}</div>
    <p>Dibuja: <b>${g.actor ? esc(c.nm(g.actor)) : '—'}</b> · Palabra: <b>${esc(g._word)}</b></p><p>Adivinaron: ${g.solved.length}</p>`,
  act(c, g, a) {
    if (a === 'new') {
      const ids = c.ids().filter((i) => i !== g.actor); if (!ids.length) return;
      g._word = pick(PALABRAS); g.actor = pick(ids); g.word = ''; g.solved = []; g.feed = []; g._strokes = [];
      g.hint = g._word.replace(/[^ ]/g, '_'); g.ends = c.now() + SECS; g.ph = 'draw';
      c.newRound(); c.to(g.actor, { t: 'word', w: g._word, e: g.ends }); sfx.tone(660, .2);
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
        queue = [];
        cv.getContext('2d')!.clearRect(0, 0, cv.width, cv.height);
        for (const stroke of m.strokes) draw(cv, stroke);
      }
      return;
    }
    if (m.t === 'word') { myWord = m.w; myWordFor = m.e; const w = root.querySelector('#myword'); if (w) w.textContent = myWord; }
    if (!cache) return;
    if (m.t === 'clear') { queue = []; draw(cache, m); }
    // Con la ventana oculta el navegador no anima: se pinta de una vez.
    if (m.t === 'stroke') document.hidden ? draw(cache, m) : enqueue(m);
  },
  live(root, g) {
    const f = root.querySelector('.feed'); if (!f) return;
    f.innerHTML = g.feed.map((x: any) => `<span class="chip">${esc(x.n)}: ${esc(x.t)}</span>`).join('') + `<span class="chip ok">✓ ${g.solved.length} adivinaron</span>`;
  },
  play(g, v) {
    if (g.ph === 'draw' && g.actor === v.me) return `<p class="mute">Tu palabra: <b class="word" id="myword">${esc(myWordFor === g.ends ? myWord : '…')}</b> · ${cd(g.ends)} s</p>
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
      if (!cache || key !== cacheKey) { cache = el; cacheKey = key; queue = []; v.send({ t: 'getBoard' }); } else el.replaceWith(cache);
      return;
    }
    const f = root.querySelector('#gf') as HTMLFormElement | null;
    if (f) f.onsubmit = (e) => { e.preventDefault(); const i = f.querySelector('input')!; v.send({ t: 'guess', v: i.value }); i.value = ''; };
    const cv = root.querySelector('#pad') as HTMLCanvasElement | null; if (!cv) return;
    if (myWordFor !== g.ends) v.send({ t: 'getWord' });   // la consola ya la manda al empezar: solo si no llegó (recarga)
    v.send({ t: 'getBoard' });
    const x = cv.getContext('2d')!; let col = COLS[0], down = false, buf: number[][] = [], unsent = false, timer = 0;
    const stroke = (pts: number[][]) => ({ t: 'stroke', pts, col, w: col === '#ffffff' ? 0.05 : 0.012 });
    // En este celular el trazo se ve al instante; hacia la TV sale en paquetes (y nada si el dedo está quieto).
    const flush = () => { if (!unsent) return; unsent = false; v.send(stroke(buf)); buf = buf.slice(-1); };
    const lift = () => { flush(); down = false; clearInterval(timer); buf = []; };
    const pos = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(), round = (n: number) => Math.round(n * 1000) / 1000;   // tres decimales sobran y pesan menos
      return [round((e.clientX - r.left) / r.width), round((e.clientY - r.top) / r.height)];
    };
    cv.onpointerdown = (e) => {
      lift(); down = true; cv.setPointerCapture(e.pointerId); buf = [pos(e)]; unsent = true; draw(cv, stroke(buf));
      timer = window.setInterval(() => (cv.isConnected ? flush() : lift()), SEND_MS);
    };
    cv.onpointermove = (e) => { if (!down) return; const p = pos(e); draw(cv, stroke([buf[buf.length - 1], p])); buf.push(p); unsent = true; };
    cv.onpointerup = cv.onpointercancel = lift;
    root.querySelectorAll<HTMLElement>('[data-col]').forEach((b) => (b.onclick = () => (col = b.dataset.col!)));
    (root.querySelector('#clr') as HTMLElement).onclick = () => { buf = []; unsent = false; x.clearRect(0, 0, cv.width, cv.height); v.send({ t: 'clear' }); };
  },
};

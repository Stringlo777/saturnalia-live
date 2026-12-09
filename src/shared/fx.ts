import { sfx } from './audio';

// ---------- Confeti y fuegos artificiales en canvas ----------
type Pt = { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; sz: number; grav: number };
let cv: HTMLCanvasElement | null = null, cx: CanvasRenderingContext2D | null = null, pts: Pt[] = [], raf = 0, fwTimer = 0;
const COLS = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#f8f9fa', '#c77dff', '#ff9f1c'];
const quiet = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensure() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90';
  document.body.appendChild(cv); cx = cv.getContext('2d');
  const fit = () => { cv!.width = innerWidth; cv!.height = innerHeight; };
  fit(); addEventListener('resize', fit);
}
function loop() {
  if (!cx || !cv) return;
  cx.globalCompositeOperation = 'source-over';
  cx.clearRect(0, 0, cv.width, cv.height);
  cx.globalCompositeOperation = 'lighter';
  pts = pts.filter((p) => p.life < p.max);
  for (const p of pts) {
    p.life++; p.vy += p.grav; p.x += p.vx; p.y += p.vy; p.vx *= 0.99;
    cx.globalAlpha = Math.max(0, 1 - p.life / p.max); cx.fillStyle = p.col;
    cx.save();
    cx.translate(p.x, p.y);
    cx.rotate(p.life * .045 + p.max);
    cx.fillRect(-p.sz / 2, -p.sz / 4, p.sz, p.sz * (.35 + .55 * Math.abs(Math.cos(p.life * .07))));
    cx.restore();
  }
  cx.globalAlpha = 1;
  raf = pts.length || fwTimer ? requestAnimationFrame(loop) : 0;
}
const kick = () => { ensure(); if (!raf) raf = requestAnimationFrame(loop); };

export function confetti(n = 120) {
  if (quiet()) return;
  kick();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI - Math.PI, s = 6 + Math.random() * 9;
    pts.push({ x: innerWidth / 2, y: innerHeight * 0.6, vx: Math.cos(a) * s * 1.3, vy: Math.sin(a) * s, life: 0, max: 90 + Math.random() * 60, col: COLS[i % COLS.length], sz: 5 + Math.random() * 6, grav: 0.22 });
  }
}
export function burst(x: number, y: number, n = 70) {
  if (quiet()) return;
  kick(); sfx.boom();
  const col = COLS[Math.floor(Math.random() * COLS.length)];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 6;
    pts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 60 + Math.random() * 40, col: Math.random() < 0.3 ? '#fff' : col, sz: 2.5 + Math.random() * 2.5, grav: 0.05 });
  }
}
/** Fuegos artificiales continuos (podio). Devuelve función para detenerlos. */
export function fireworks() {
  if (quiet()) return;
  kick(); stopFireworks();
  const go = () => { burst(innerWidth * (0.15 + Math.random() * 0.7), innerHeight * (0.1 + Math.random() * 0.45)); fwTimer = window.setTimeout(go, 350 + Math.random() * 600); };
  go();
}
export function stopFireworks() { clearTimeout(fwTimer); fwTimer = 0; }

// ---------- Telón + cuenta regresiva 3-2-1 ----------
export const TRANS_MS = 4600;
let tEl: HTMLElement | null = null, tTimer = 0, lastDigit = '';
/**
 * Dibuja el telón según el tiempo restante hasta `until` (hora local ya corregida).
 * 0–0.8 s cierra · 0.8–3.8 s cuenta 3-2-1-¡Ya! · 3.8–4.6 s abre.
 */
export function runTransition(title: string, icon: string, until: number, now: () => number, onDone?: () => void) {
  stopTransition();
  tEl = document.createElement('div'); tEl.id = 'curtain';
  tEl.innerHTML = `<div class="cp l"></div><div class="cp r"></div><div class="ct"><div class="ci">${icon}</div><div class="cn">${title}</div><div class="cd" id="cd"></div></div>`;
  document.body.appendChild(tEl);
  lastDigit = '';
  const step = () => {
    const el = tEl; if (!el) return;
    const e = TRANS_MS - (until - now());             // ms transcurridos
    if (e >= TRANS_MS) { stopTransition(); onDone?.(); return; }
    el.classList.toggle('closed', e >= 0 && e < TRANS_MS - 800);
    const d = e < 800 ? '' : e < 1800 ? '3' : e < 2800 ? '2' : e < 3800 ? '1' : '¡YA!';
    if (d !== lastDigit) {
      lastDigit = d; const cd = el.querySelector('#cd') as HTMLElement;
      cd.textContent = d; cd.classList.remove('beat'); void cd.offsetWidth; cd.classList.add('beat');
      if (d === '3' || d === '2' || d === '1') sfx.count(1); else if (d === '¡YA!') { sfx.count(0); confetti(60); }
    }
    tTimer = window.setTimeout(step, 80);
  };
  step();
}
export function stopTransition() { clearTimeout(tTimer); tEl?.remove(); tEl = null; }
export const inTransition = () => !!tEl;

// Capa visual compartida: destellos de ambiente, barra de campeones de la TV, avisos de puntos y números que cuentan.
import type { Pub } from './types';
import { sfx } from './audio';
import { confetti } from './fx';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Destellos dorados muy sutiles detrás de todo (menos densos en el celular para cuidar la batería). */
export function startAmbient(role: 'tv' | 'player') {
  if (calm()) return;
  const cv = document.createElement('canvas'); cv.id = 'ambient';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  document.body.appendChild(cv);
  const cx = cv.getContext('2d')!; let W = 0, H = 0;
  const fit = () => { const r = Math.min(devicePixelRatio, 2); W = cv.width = innerWidth * r; H = cv.height = innerHeight * r; };
  fit(); addEventListener('resize', fit);
  const N = role === 'tv' ? 90 : 34;
  const fl = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 2.2, v: .015 + Math.random() * .05, a: Math.random() * 6.28, s: Math.random() < .12 }));
  let last = 0;
  const loop = (t: number) => {
    requestAnimationFrame(loop);
    if (document.hidden || t - last < 33) return; last = t;
    cx.clearRect(0, 0, W, H);
    for (const f of fl) {
      f.y += f.v * .033; f.a += .02; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
      const x = (f.x + Math.sin(f.a) * .01) * W, y = f.y * H, r = f.r * (W / 1200 + .6);
      cx.globalAlpha = f.s ? .55 + Math.sin(f.a * 4) * .4 : .55; cx.fillStyle = f.s ? '#ffe39a' : '#fff';
      cx.beginPath(); cx.arc(x, y, f.s ? r * .8 : r, 0, 6.28); cx.fill();
    }
  };
  requestAnimationFrame(loop);
}

/** Cuenta de un número a otro (puntos que suben). */
export function countTo(el: Element, to: number, ms = 650) {
  const e = el as HTMLElement & { _v?: number }, from = e._v ?? to; e._v = to;
  if (from === to || calm()) { e.textContent = String(to); return; }
  const t0 = performance.now();
  const step = (t: number) => { const k = Math.min(1, (t - t0) / ms), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); e.textContent = String(v); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump');
}

/** Barra de campeones fija abajo en la TV: el top 5 se reordena con animación. */
export function scoreBar() {
  const el = document.createElement('div'); el.id = 'tbar'; document.body.appendChild(el);
  const nodes = new Map<string, HTMLElement>();
  return (pub: Pub, show: boolean) => {
    el.classList.toggle('show', show && pub.top.length > 0);
    const top = pub.top.slice(0, 5), before = new Map<string, number>();
    nodes.forEach((n, id) => before.set(id, n.getBoundingClientRect().left));
    top.forEach((id, i) => {
      let n = nodes.get(id);
      if (!n) { n = document.createElement('div'); n.className = 'tb'; n.innerHTML = '<b></b><span></span><i>0</i>'; nodes.set(id, n); el.appendChild(n); }
      n.style.order = String(i); n.classList.toggle('lead', i === 0);
      n.children[0].textContent = ['🥇', '🥈', '🥉', '4', '5'][i]; n.children[1].textContent = pub.players[id]?.n ?? '';
      countTo(n.children[2], pub.players[id]?.p ?? 0);
    });
    nodes.forEach((n, id) => { if (!top.includes(id)) { n.remove(); nodes.delete(id); } });
    if (!calm()) top.forEach((id) => { const n = nodes.get(id)!, b = before.get(id); if (b == null) return; const d = b - n.getBoundingClientRect().left; if (d) n.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1)' }); });
  };
}

/** «+10» flotante en el celular cuando suben tus puntos. */
export function gainToast(n: number) {
  const t = document.createElement('div'); t.className = 'gain'; t.textContent = `+${n}`; document.body.appendChild(t);
  setTimeout(() => t.remove(), 1900); sfx.good(); if (n >= 7) confetti(60); navigator.vibrate?.([30, 40, 30]);
}

/** Mantiene la pantalla encendida (TV, celulares y consola). Solo existe en HTTPS/localhost: si no, se ignora. */
export function keepAwake() {
  let lock: { release(): Promise<void> } | null = null;
  const ask = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* sin permiso o sin soporte */ } };
  void ask(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void ask(); });
  void lock;
}

/** Aviso «Reconectando…» arriba cuando se cae la conexión (y vuelve solo). */
export function connBanner() {
  const el = document.createElement('div'); el.id = 'conn'; el.setAttribute('role', 'status'); el.innerHTML = '<span class="spin">⟳</span> Reconectando…'; document.body.appendChild(el);
  let t = 0, seen = false;
  return (ok: boolean) => {
    if (ok) {
      clearTimeout(t); t = 0; seen = true; el.classList.remove('show');
    } else if (seen && !t) {
      t = window.setTimeout(() => el.classList.add('show'), 1800);
    }
  };
}

/** TV: pantalla completa con la tecla F (o doble toque) y el cursor se esconde solo. */
export function tvKiosk() {
  const fs = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); };
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) fs(); });
  addEventListener('dblclick', fs);
  let t = 0; const show = () => { document.body.classList.remove('idle'); clearTimeout(t); t = window.setTimeout(() => document.body.classList.add('idle'), 3000); };
  addEventListener('mousemove', show); show();
}

/** Anuncio grande en la TV: «🥇 Ana · +10» al registrar un podio. */
export function cheer(who: string, pts: number, game: string) {
  const el = document.createElement('div'); el.className = 'cheer';
  el.innerHTML = `<div class="ch-in"><div class="ch-m">🥇</div><div class="ch-t"><small>${game.replace(/[<>&]/g, '')}</small><b>${who.replace(/[<>&]/g, '')}</b><i>+${pts}</i></div></div>`;
  document.body.appendChild(el); sfx.win(); confetti(140); setTimeout(() => el.remove(), 3600);
}

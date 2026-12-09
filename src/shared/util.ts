export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const uid = () => Math.random().toString(36).slice(2, 8);
export const QS = new URLSearchParams(location.search);
export const CATS = ['Peques', 'Chavos', 'Adultos', 'Sabios'] as const;
export const CATC: Record<string, string> = { Peques: '#F6B8C8', Chavos: '#A8E2CB', Adultos: '#B9D8F2', Sabios: '#D5C6F0' };
export const CATAGE = ['hasta 9', '10 a 17', '18 a 59', '60 y más'];
export const ACOL = ['#99263d', '#285171', '#815b22', '#316342'];
export const ASHP = ['▲', '◆', '●', '■'];

/** Generador pseudo-aleatorio con semilla: mismo tablero en todos los celulares. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const shuffle = <T,>(a: T[], r: () => number = Math.random) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
export const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** UUID v4 que funciona también en páginas http:// por IP (crypto.randomUUID solo existe en HTTPS o localhost). */
export function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'));
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`;
}
/** Copia texto al portapapeles; navigator.clipboard tampoco existe en http:// por IP, así que hay un respaldo. */
export async function copyText(t: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true; } } catch { /* sigue al respaldo */ }
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); return ok;
}

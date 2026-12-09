import { esc } from '../shared/util';
import type { View } from './types';

export const btn = (a: string, label: string, cls = '', v = '', dis = false) =>
  `<button class="${cls}" data-a="${a}" data-v="${esc(v)}" ${dis ? 'disabled' : ''}>${label}</button>`;
/** Botón de celular: manda {t:s, v} al anfitrión; si l, guarda también la selección local. */
export const sbtn = (s: string, label: string, v: string | number = '', cls = '', style = '', l = '', dis = false) =>
  `<button class="${cls}" data-s="${s}" data-v="${esc(v)}" ${l ? `data-l="${l}"` : ''} style="${style}" ${dis ? 'disabled' : ''}>${label}</button>`;
/** Tiempo que falta como mm:ss (descansos largos); el reloj de la página lo actualiza solo. */
export const cdm = (until: number) => `<span class="cdm" data-until="${until}"></span>`;
/** Segundos que faltan; el reloj de la página los actualiza solo. */
export const cd = (until: number) => `<span class="cds" data-until="${until}"></span>`;
export const name = (v: View, id: string) => esc(v.pub.players[id]?.n ?? '—');
export const sorted = (v: View) => Object.entries(v.pub.players).sort((a, b) => b[1].p - a[1].p || a[1].n.localeCompare(b[1].n));
/** Texto sin acentos ni mayúsculas, para comparar respuestas escritas. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, '').trim();
export const medal = (i: number) => ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;

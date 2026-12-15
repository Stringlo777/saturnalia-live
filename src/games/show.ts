// Piezas de HTML del «show de TV». Solo las usan las vistas de la TV.
import QRCode from 'qrcode';
import { esc } from '../shared/util';
import { stepsBlock } from './estacion';
import type { Def } from './guia';
import type { Pub, PubPlayer } from '../shared/types';

const ESTRELLA = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1l4.6 11.2L36 8.4l-4.6 11.2L39 28l-12-.9L24 39l-4-10.5L10 36l1.6-11.9L1 20l10.6-4.1L8 5l10 6.6z" fill="#ffc928"/><circle cx="20" cy="20" r="5" fill="#fff7e4"/></svg>';
export const CORONA = '<svg class="corona" viewBox="0 0 100 62" aria-hidden="true"><path d="M6 56L2 12l26 20L50 2l22 30 26-20-4 44z" fill="#ffc928" stroke="#fff7e4" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="42" r="7" fill="#cc0f38"/><circle cx="26" cy="44" r="5" fill="#08763a"/><circle cx="74" cy="44" r="5" fill="#1450d2"/></svg>';

export const logo = () => `<div class="logo">${ESTRELLA}¡Io, Saturnalia!</div>`;

/** Inicial sobre el color de la categoría. La letra va en un atributo para no mezclarse con el nombre. */
export const avatar = (p?: PubPlayer) =>
  `<i class="avatar cat-${p?.c ?? 'Adultos'}" data-i="${esc([...(p?.n ?? '?')][0]?.toUpperCase() ?? '?')}" aria-hidden="true"></i>`;

/** Los nombres largos usan letra algo menor y dos renglones: nunca se cortan. */
export const largo = (n = '') => (n.length > 18 ? 'largo2' : n.length > 12 ? 'largo1' : '');

export const miles = (n: number) => n.toLocaleString('es-MX');

/** Portada de un juego extra: título, una línea y cómo se juega en tres pasos. */
export const portadaExtra = (titulo: string, linea: string, pasos: [string, string][]) =>
  `<div class="portada" data-fit><p class="sobre">Juego extra</p><h1 class="title">${titulo}</h1><p class="big">${linea}</p>${stepsBlock({ steps: pasos } as unknown as Def)}</div>`;

let qrDe = '', qrSvg = '';
/** QR pequeño como SVG (sin canvas: sobrevive a que la pantalla se redibuje). */
function qrMini(url: string) {
  if (url !== qrDe) {
    const { size, data } = QRCode.create(url, { errorCorrectionLevel: 'L' }).modules;
    let trazo = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) trazo += `M${x} ${y}h1v1h-1z`;
    const lado = size + 4;
    qrSvg = `<svg class="entrada-qr" viewBox="-2 -2 ${lado} ${lado}" shape-rendering="crispEdges" aria-hidden="true"><path d="M-2-2h${lado}v${lado}h-${lado}z" fill="#fff"/><path d="${trazo}" fill="#170a38"/></svg>`;
    qrDe = url;
  }
  return qrSvg;
}

/** Cómo entra quien llega tarde. */
export function entrada(pub: Pub) {
  const url = pub.join || `${location.origin}/?c=${pub.code}`;
  let host = '';
  try { host = new URL(url).host; } catch { /* sin enlace: basta el código */ }
  return `<div class="entrada">${qrMini(url)}<div><small>¿Llegas tarde? Entra en</small><strong>${esc(host)}</strong></div><b class="entrada-c">${esc(pub.code)}</b></div>`;
}

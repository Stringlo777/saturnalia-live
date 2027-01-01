import { bienvenida } from './bienvenida';
import QRCode from 'qrcode';
import { esc, CATC } from '../shared/util';
import { btn } from './helpers';
import type { Game } from './types';

export const lobby: Game = {
  id: 'lobby', name: 'Bienvenida y lobby', icon: '🎆', theme: 'aurora', mins: 10, blurb: 'Pantalla de bienvenida con QR y discurso de apertura',
  init: () => ({}),
  panel: () => `<p>Muestra la TV: aparece el QR y los nombres entran con animación.</p>
    ${bienvenida}
    <div class="row">${btn('resetPts', 'Reiniciar puntos')}${btn('clearPlayers', 'Borrar jugadores')}${btn('party', '🎉 Confeti', 'gold')}</div>`,
  act(c, _g, a) {
    if (a === 'resetPts') { c.room.ledger.forEach((e) => (e.void = true)); }
    if (a === 'clearPlayers') c.room.players = {};
    if (a === 'party') c.bcast({ t: 'party' });
    c.push();
  },
  tv: (_g, v) => {
    const names = Object.values(v.pub.players);
    return `<div class="lobby ${names.length >= 12 ? 'lobby-full' : ''}"><div class="qrbox"><canvas id="qr" width="260" height="260"></canvas><div class="code">${esc(v.pub.code)}</div></div>
      <div class="lobby-r"><h1 class="title">¡Io, Saturnalia!</h1><p class="lobby-sub">Noche de Año Nuevo</p><p class="big">Escanea el QR con tu celular</p><p class="mute" id="url"></p>
      <div class="names">${names.map((p, i) => `<span class="chip pop" style="background:${CATC[p.c]};animation-delay:${Math.min(i, 30) * 30}ms">${esc(p.n)}</span>`).join('')}</div>
      <p class="big">${names.length} jugador${names.length === 1 ? '' : 'es'} dentro</p></div></div>`;
  },
  mount(root, _g, v) {
    const url = v.pub.join || `${location.origin}/?c=${v.pub.code}`;
    const el = root.querySelector('#url'); if (el) el.textContent = url;
    const cv = root.querySelector('#qr') as HTMLCanvasElement | null;
    if (cv && v.role === 'tv') void QRCode.toCanvas(cv, url, { width: 260, margin: 1 });
  },
  play: (_g, v) => `<div class="huge pop">🎆</div><h2 class="pop">¡Ya estás dentro!</h2><p class="mute">Espera a que empiece el juego.<br>Lugar #${v.pub.top.indexOf(v.me) + 1} · ${v.pub.players[v.me]?.p ?? 0} pts</p>`,
};

import { bienvenida } from './bienvenida';
import QRCode from 'qrcode';
import { esc, CATC } from '../shared/util';
import { btn } from './helpers';
import type { Game, Paso } from './types';

export const lobby: Game = {
  id: 'lobby', name: 'Bienvenida y lobby', icon: '🎄', theme: 'aurora', mins: 10, blurb: 'Pantalla de bienvenida con QR y discurso de apertura',
  init: () => ({}),
  paso: (): Paso => ({ ahora: 'Bienvenida', accion: 'next', di: 'Miren la tele, que ahí viene el primer juego. ¡Que empiece la fiesta!' }),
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
    const names = Object.values(v.pub.players), n = names.length;
    return `<div class="lobby ${n >= 12 ? 'lobby-full' : ''}">
      <div class="qrbox"><p class="qr-t">Escanea y juega</p><canvas id="qr" width="260" height="260"></canvas><p class="qr-o">o escribe el código</p><div class="code">${esc(v.pub.code)}</div><p class="url" id="url"></p></div>
      <div class="lobby-r"><h1 class="title">¡Io, Saturnalia!</h1>
        <ol class="como"><li><b>1</b>Escanea el código con tu cámara</li><li><b>2</b>Escribe tu nombre</li><li><b>3</b>Mira esta pantalla</li></ol>
        <div class="names" data-fit>${n ? names.map((p, i) => `<span class="chip ${i === n - 1 ? 'pop' : ''}" style="background:${CATC[p.c]}">${esc(p.n)}</span>`).join('') : '<p class="mute">Aquí aparecerán los nombres. ¿Quién entra primero?</p>'}</div>
        <p class="cuantos"><b>${n}</b> jugador${n === 1 ? '' : 'es'} dentro</p></div></div>`;
  },
  mount(root, _g, v) {
    const url = v.pub.join || `${location.origin}/?c=${v.pub.code}`;
    const el = root.querySelector('#url'); if (el) el.textContent = url;
    const cv = root.querySelector('#qr') as HTMLCanvasElement | null;
    // se dibuja grande y el CSS lo ajusta al hueco: nítido también en 1080p
    if (cv && v.role === 'tv') void QRCode.toCanvas(cv, url, { width: 600, margin: 1, color: { dark: '#170a38', light: '#ffffff' } });
  },
  play: (_g, v) => `<div class="huge pop">🎄</div><h2 class="pop">¡Ya estás dentro!</h2><p class="mute">Espera a que empiece el juego.<br>Lugar #${v.pub.top.indexOf(v.me) + 1} · ${v.pub.players[v.me]?.p ?? 0} pts</p>`,
};

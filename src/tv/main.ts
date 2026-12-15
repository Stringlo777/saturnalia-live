import { startSurface } from '../shared/surface';
import { roomCode, roomEntry } from '../shared/room-entry';
import { $ } from '../shared/util';
import { autoFit, relojes } from './fit';

const code = roomCode(), root = $('#stage');
autoFit(root);
relojes();
if (!code) {
  root.classList.add('tv-idle');
  roomEntry(root, true);
} else {
  void startSurface('tv', code).catch(() => {
    root.innerHTML = '<div class="card"><h2>La TV perdió la conexión</h2><p>Revisa la red y vuelve a abrir la sala.</p><button class="pri">Reintentar</button></div>';
    $('button', root).onclick = () => location.reload();
  });
}

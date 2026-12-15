import { esc, pick } from '../shared/util';
import { sfx } from '../shared/audio';
import { CANCIONES } from './data';
import { btn, sbtn, cd } from './helpers';
import { portadaExtra } from './show';
import type { Game, Paso } from './types';

const SING = 60000, VOTE = 15000;
function reveal(c: any, g: any) {
  if (g.ph !== 'vote') return;
  const vals = Object.values<number>(g._v), avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  g.avg = Math.round(avg * 10) / 10; g.ph = 'rev';
  c.award(g.singer, Math.round(avg * 80), 'Karaoke');
  Object.keys(g._v).forEach((id) => c.award(id, 20, 'Votó en karaoke'));
  sfx.win(); c.newRound(); c.push();
}
export const karaoke: Game = {
  id: 'karaoke', name: 'Karaoke', icon: '🎤', theme: 'teatro', blurb: 'Canta frente a todos y el público te califica',
  persist: ['stars'],
  init: () => ({ ph: 'idle', singer: '', song: 0, ends: 0, n: 0, avg: 0, _v: {} }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'stars' || g.ph !== 'vote' || pid === g.singer) return;
    g._v[pid] = Math.max(1, Math.min(5, +m.v)); g.n = Object.keys(g._v).length;
    if (g.n >= c.ids().length - 1) reveal(c, g); else c.push();
  },
  tick(c, g) {
    if (g.ph === 'sing' && c.now() > g.ends) { g.ph = 'vote'; g.ends = c.now() + VOTE; g._v = {}; g.n = 0; c.newRound(); c.push(); }
    if (g.ph === 'vote' && c.now() > g.ends) reveal(c, g);
  },
  paso: (c, g): Paso => g.ph === 'sing' ? { ahora: `Canta ${c.nm(g.singer)}`, reloj: g.ends, accion: { a: 'vote', label: 'Abrir los votos' }, sigue: 'Abrir los votos', texto: 'Todos califican de 1 a 5 estrellas.', di: '¡Un aplauso para quien canta! Preparen sus estrellas.', luego: 'Revelar el puntaje' }
    : g.ph === 'vote' ? { ahora: `Votan ${g.n}`, reloj: g.ends, accion: { a: 'rev', label: 'Revelar el puntaje' }, sigue: 'Revelar el puntaje', texto: 'La TV muestra las estrellas.', di: '¿Cuántas estrellas se lleva? Califiquen en su celular.', luego: 'Nuevo cantante' }
    : { ahora: g.ph === 'rev' ? 'Se reveló el puntaje' : 'Lista', accion: { a: 'new', label: 'Nuevo cantante' }, sigue: 'Elegir a quien canta', texto: 'La TV muestra la letra.', di: 'Karaoke: ¿quién se anima a cantar?', luego: 'Abrir los votos' },
  panel: (c, g) => `<div class="row">${btn('new', '🎤 Nuevo cantante', 'pri')}${btn('vote', 'Abrir votos ya', '', '', g.ph !== 'sing')}${btn('rev', 'Revelar ya', '', '', g.ph !== 'vote')}</div><p>Canta: <b>${g.singer ? esc(c.nm(g.singer)) : '—'}</b> · ${esc(CANCIONES[g.song].t)}</p><p>Votos: ${g.n}</p>`,
  act(c, g, a) {
    if (a === 'new') {
      const ids = c.ids().filter((i) => i !== g.singer); if (!ids.length) return;
      g.singer = pick(ids); g.song = Math.floor(Math.random() * CANCIONES.length); g.ph = 'sing'; g.ends = c.now() + SING; g.n = 0; g._v = {}; c.newRound(); sfx.bells();
    }
    if (a === 'vote') { g.ends = c.now(); }
    if (a === 'rev') return reveal(c, g);
    c.push();
  },
  tv(g, v) {
    const who = esc(v.pub.players[g.singer]?.n ?? ''), S = CANCIONES[g.song];
    if (g.ph === 'idle') return portadaExtra('🎤 Karaoke', '¿Quién se anima?', [['🎤', 'Alguien canta frente a todos'], ['⭐', 'Califica de 1 a 5 en tu celular'], ['🏆', 'Entre más estrellas, más puntos para quien canta']]);
    if (g.ph === 'sing') return `<h1 class="title">🎤 ${who} canta</h1><h2 class="song">${esc(S.t)}</h2><div class="lyrics">${S.l.map((l) => `<p>${esc(l)}</p>`).join('')}</div><p class="big">${cd(g.ends)} s</p>`;
    if (g.ph === 'vote') return `<h1 class="title">¡Califica a ${who}!</h1><p class="big">⭐ Votos: ${g.n} · ${cd(g.ends)} s</p>`;
    return `<h1 class="title">${who}</h1><div class="huge pop">${'⭐'.repeat(Math.round(g.avg))}</div><p class="big">${g.avg} de 5</p>`;
  },
  play(g, v) {
    if (g.ph === 'sing') return g.singer === v.me ? `<div class="huge pop">🎤</div><h2>¡Te toca cantar!</h2><div class="lyrics">${CANCIONES[g.song].l.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : `<div class="huge">🎤</div><h2>${esc(v.pub.players[g.singer]?.n ?? '')} está cantando</h2><p class="mute">Prepara tus estrellas</p>`;
    if (g.ph === 'vote') return g.singer === v.me ? `<div class="huge">⏳</div><h2>El público te califica…</h2>` : `<h2>¿Cuántas estrellas?</h2><div class="stars">${[1, 2, 3, 4, 5].map((n) => sbtn('stars', '⭐'.repeat(n), n, `star ${v.local.mine === n ? 'sel' : ''}`, '', 'mine')).join('')}</div>`;
    if (g.ph === 'rev') return `<div class="huge pop">${'⭐'.repeat(Math.round(g.avg))}</div><h2>${g.avg} de 5</h2><p>+${v.pub.players[v.me]?.last ?? 0} pts</p>`;
    return `<div class="huge">🎤</div><h2>Mira la pantalla</h2>`;
  },
};

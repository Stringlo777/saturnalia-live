import { esc, shuffle } from '../shared/util';
import { sfx } from '../shared/audio';
import { PROBABLE } from './data';
import { btn, sbtn, cd, medal } from './helpers';
import { portadaExtra } from './show';
import type { Game, Paso } from './types';

const SECS = 25000;
function reveal(c: any, g: any) {
  if (g.ph !== 'vote') return;
  const tally: Record<string, number> = {};
  Object.values<string>(g._v).forEach((t) => (tally[t] = (tally[t] || 0) + 1));
  g.res = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ id, n }));
  const top = g.res[0];
  if (top) {
    c.award(top.id, 150, '¡El más probable!');
    for (const [voter, t] of Object.entries<string>(g._v)) if (t === top.id) c.award(voter, 50, 'Votó con la mayoría');
  }
  g.ph = 'rev'; sfx.win(); c.newRound(); c.push();
}
export const probable: Game = {
  id: 'probable', name: '¿Quién es más probable?', icon: '🤔', theme: 'galeria', blurb: 'Voten entre ustedes: ¿quién es el más probable?',
  persist: ['vote'],
  init: () => ({ ph: 'idle', q: '', qi: -1, n: 0, ends: 0, res: [], _v: {}, order: shuffle(PROBABLE.map((_, i) => i)) }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'vote' || g.ph !== 'vote' || m.v === pid || !c.room.players[m.v]) return;
    g._v[pid] = m.v; g.n = Object.keys(g._v).length;
    if (g.n >= c.ids().length) reveal(c, g); else c.push();
  },
  tick(c, g) { if (g.ph === 'vote' && c.now() > g.ends) reveal(c, g); },
  paso: (_c, g): Paso => g.ph === 'vote'
    ? { ahora: `Votan ${g.n}`, reloj: g.ends, accion: { a: 'rev', label: 'Revelar el resultado' }, sigue: 'Revelar quién ganó', texto: 'La TV muestra los más votados.', di: g.q || '', luego: 'Otra pregunta', auto: 'Se revela sola cuando votan todos o se acaba el reloj.' }
    : { ahora: g.ph === 'rev' ? 'Resultado' : 'Lista', accion: { a: 'q', label: 'Nueva pregunta' }, sigue: 'Otra pregunta', texto: 'Aparece en la TV y todos votan en su celular.', di: '¿Quién es más probable…? Voten en su celular.', luego: 'Revelar quién ganó' },
  panel: (_c, g) => `<p>Pregunta: <b>${esc(g.q || '—')}</b></p><p>Votos: ${g.n}</p><div class="row">${btn('q', g.ph === 'vote' ? 'Otra pregunta' : 'Nueva pregunta', 'pri')}${btn('rev', 'Revelar ya', '', '', g.ph !== 'vote')}</div>`,
  act(c, g, a) {
    if (a === 'q') { g.qi = (g.qi + 1) % g.order.length; g.q = PROBABLE[g.order[g.qi]]; g.ph = 'vote'; g._v = {}; g.n = 0; g.res = []; g.ends = c.now() + SECS; c.newRound(); sfx.tone(523, .15); }
    if (a === 'rev') return reveal(c, g);
    c.push();
  },
  tv(g, v) {
    if (g.ph === 'idle') return portadaExtra('🤔 ¿Quién es más probable…?', 'Vota por alguien de la sala', [['📱', 'Vota en tu celular'], ['👑', 'La persona más votada gana 150 puntos'], ['🤝', 'Si votaste por ella, ganas 50']]);
    const max = g.res[0]?.n || 1;
    return `<h1 class="q frame">${esc(g.q)}</h1>${g.ph === 'vote' ? `<p class="big">Votos: ${g.n}/${Object.keys(v.pub.players).length} · ${cd(g.ends)} s</p>`
      : `<div class="bars">${g.res.map((r: any, i: number) => `<div class="brow"><span>${medal(i)} ${esc(v.pub.players[r.id]?.n ?? '')}</span><i style="width:${(r.n / max) * 70}%">${r.n}</i></div>`).join('') || '<p class="big">Nadie votó 😅</p>'}</div>`}`;
  },
  play(g, v) {
    if (g.ph === 'vote') {
      const mine = v.local.mine;
      return `<h2>${esc(g.q)}</h2><div class="grid2">${Object.entries(v.pub.players).filter(([id]) => id !== v.me).map(([id, p]) => sbtn('vote', esc(p.n), id, mine === id ? 'sel' : '', '', 'mine')).join('')}</div>${mine ? '<p class="pop">¡Voto enviado! Puedes cambiarlo.</p>' : ''}`;
    }
    if (g.ph === 'rev') return `<div class="huge pop">${g.res[0]?.id === v.me ? '😳' : '🎉'}</div><h2>${g.res[0] ? `¡Ganó ${esc(v.pub.players[g.res[0].id]?.n ?? '')}!` : 'Sin votos'}</h2><p>+${v.pub.players[v.me]?.last ?? 0} pts</p>`;
    return `<div class="huge">🤔</div><h2>Mira la pantalla</h2>`;
  },
};

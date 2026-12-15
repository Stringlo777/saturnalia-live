import { esc, shuffle, pick } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn, sbtn, cd } from './helpers';
import { portadaExtra } from './show';
import type { Game, Paso } from './types';

const WRITE = 90000, VOTE = 30000;
function reveal(c: any, g: any) {
  if (g.ph !== 'vote') return;
  g.ph = 'rev'; g.lie = g._lie; g.dist = [0, 0, 0];
  let fooled = 0;
  for (const [id, v] of Object.entries<number>(g._v)) {
    g.dist[v]++;
    if (v === g._lie) c.award(id, 150, 'Descubrió la mentira'); else fooled++;
  }
  if (fooled) c.award(g.who, Math.min(500, fooled * 100), 'Engañó al público');
  sfx.win(); c.newRound(); c.push();
}
export const verdades: Game = {
  id: 'verdades', name: 'Dos verdades y una mentira', icon: '🕯️', theme: 'fogata', blurb: 'Cuenta 3 cosas de ti… una es mentira',
  persist: ['vote'],
  init: () => ({ ph: 'idle', who: '', stm: [], lie: -1, ends: 0, n: 0, dist: null, used: [], _lie: -1, _v: {} }),
  onMsg(c, g, pid, m) {
    if (m.t === 'stm' && g.ph === 'write' && pid === g.who && Array.isArray(m.s) && m.s.length === 3) {
      g.stm = m.s.map((x: string) => String(x).slice(0, 90)); g._lie = Math.max(0, Math.min(2, +m.lie || 0));
      g._v = {}; g.n = 0; g.ph = 'vote'; g.ends = c.now() + VOTE; c.newRound(); sfx.tone(660, .2); c.push();
    }
    if (m.t === 'vote' && g.ph === 'vote' && pid !== g.who) {
      g._v[pid] = +m.v; g.n = Object.keys(g._v).length;
      if (g.n >= c.ids().length - 1) reveal(c, g); else c.push();
    }
  },
  tick(c, g) {
    if (g.ph === 'vote' && c.now() > g.ends) reveal(c, g);
    if (g.ph === 'write' && c.now() > g.ends) { g.ph = 'idle'; c.push(); }
  },
  paso: (c, g): Paso => g.ph === 'write' ? { ahora: `${c.nm(g.who)} escribe sus frases`, reloj: g.ends, espera: 'Esperando sus 3 frases…', sigue: 'Votar la mentira', texto: 'Todos votan cuál es la mentira.', di: `${c.nm(g.who)} va a contarnos tres cosas… una es mentira.` }
    : g.ph === 'vote' ? { ahora: `Votan ${g.n}`, reloj: g.ends, accion: { a: 'rev', label: 'Revelar la mentira' }, sigue: 'Revelar la mentira', texto: 'La TV marca la mentira y reparte puntos.', di: '¿Cuál es la mentira? Voten ya en su celular.', luego: 'Nuevo participante' }
    : { ahora: g.ph === 'rev' ? 'Se reveló la mentira' : 'Lista', accion: { a: 'new', label: 'Nuevo participante' }, sigue: 'Elegir a quien cuenta', texto: 'Escribe sus 3 frases en el celular.', di: 'Dos verdades y una mentira: ¿quién se anima?', luego: 'Votar la mentira' },
  panel: (c, g) => `<div class="row">${btn('new', '🕯️ Nuevo participante', 'pri')}${btn('rev', 'Revelar ya', '', '', g.ph !== 'vote')}</div><p>Participante: <b>${g.who ? esc(c.nm(g.who)) : '—'}</b> · ${g.ph}</p><p>Votos: ${g.n}</p>`,
  act(c, g, a) {
    if (a === 'new') {
      const left = c.ids().filter((i) => !g.used.includes(i)), ids = left.length ? left : c.ids(); if (!ids.length) return;
      if (!left.length) g.used = [];
      g.who = pick(ids); g.used.push(g.who); g.ph = 'write'; g.stm = []; g.lie = -1; g.dist = null; g.ends = c.now() + WRITE; c.newRound(); sfx.bells();
    }
    if (a === 'rev') return reveal(c, g);
    c.push();
  },
  tv(g, v) {
    const who = esc(v.pub.players[g.who]?.n ?? '');
    if (g.ph === 'idle') return portadaExtra('🕯️ Dos verdades y una mentira', '¿Quién engaña mejor?', [['✍️', 'Alguien escribe 3 cosas: una es mentira'], ['🕵️', 'Vota cuál crees que es la mentira'], ['🎯', 'Ganas si la descubres; si te engaña, gana quien la contó']]);
    if (g.ph === 'write') return `<h1 class="title">🕯️ ${who} está escribiendo…</h1><p class="big">${cd(g.ends)} s</p>`;
    const tot = Math.max(1, Object.keys(v.pub.players).length - 1);
    return `<h1 class="title">¿Cuál es la mentira de ${who}?</h1><div class="stm">${g.stm.map((s: string, i: number) => `<div class="s ${g.ph === 'rev' ? (i === g.lie ? 'lie' : 'truth') : ''}"><b>${i + 1}</b> ${esc(s)}${g.dist ? `<em>${g.dist[i]} votos</em>` : ''}</div>`).join('')}</div>
      <p class="big">${g.ph === 'vote' ? `Votos ${g.n}/${tot} · ${cd(g.ends)} s` : '¡Esa era la mentira!'}</p>`;
  },
  play(g, v) {
    if (g.ph === 'write' && g.who === v.me) return `<h2>Tus 3 frases</h2><p class="mute">Marca cuál es la mentira · ${cd(g.ends)} s</p><form id="sf">${[0, 1, 2].map((i) => `<label class="lr"><input type="radio" name="lie" value="${i}" ${i === 2 ? 'checked' : ''}><input class="t" maxlength="90" required placeholder="Frase ${i + 1}"></label>`).join('')}<button class="pri">¡Listo!</button></form><p class="mute">El círculo marca tu mentira</p>`;
    if (g.ph === 'vote' && g.who !== v.me) { const my = v.local.mine; return `<h2>¿Cuál es la mentira?</h2>${g.stm.map((s: string, i: number) => sbtn('vote', `${i + 1}. ${esc(s)}`, i, `stmb ${my === i ? 'sel' : ''}`, '', 'mine')).join('')}`; }
    if (g.ph === 'vote' || g.ph === 'write') return `<div class="huge">🕯️</div><h2>${g.who === v.me ? 'El público está votando…' : 'Espera a que escriba…'}</h2>`;
    if (g.ph === 'rev') return `<div class="huge pop">🤥</div><h2>La mentira era la ${g.lie + 1}</h2><p>+${v.pub.players[v.me]?.last ?? 0} pts</p>`;
    return `<div class="huge">🕯️</div><h2>Mira la pantalla</h2>`;
  },
  mount(root, _g, v) {
    const f = root.querySelector('#sf') as HTMLFormElement | null; if (!f) return;
    f.onsubmit = (e) => {
      e.preventDefault();
      const s = [...f.querySelectorAll<HTMLInputElement>('.t')].map((i) => i.value.trim()), lie = +(f.querySelector('input[name=lie]:checked') as HTMLInputElement).value;
      v.send({ t: 'stm', s, lie });
    };
  },
};
void shuffle;

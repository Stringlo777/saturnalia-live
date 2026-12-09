import { fireworks } from '../shared/fx';
import { sfx } from '../shared/audio';
import { esc, CATC, CATS } from '../shared/util';
import { btn, sorted, medal, cdm } from './helpers';
import type { Game } from './types';

const best = (v: Parameters<typeof sorted>[0], cat: string) => sorted(v).find(([, p]) => p.c === cat);

/** Premiación (guía): tabla final → mejor de cada edad → ceremonia de diplomas 3.º, 2.º y 1.º con fuegos artificiales. */
export const podium: Game = {
  id: 'podium', name: 'Premiación y diplomas', icon: '🏆', theme: 'luces', mins: 15, blurb: 'Tabla final, mejor de cada edad y ceremonia de diplomas',
  init: () => ({ ph: 'tabla', step: 0 }),
  panel: (_c, g) => `<div class="row">${btn('tabla', '📊 Tabla final', g.ph === 'tabla' ? 'gold' : '')}${btn('edad', '🎂 Mejor de cada edad', g.ph === 'edad' ? 'gold' : '')}${btn('dip', '🎓 Ceremonia de diplomas', g.ph === 'dip' ? 'gold' : '')}</div>
    ${g.ph === 'dip' ? `<div class="row">${btn('next', g.step >= 3 ? '✓ Ceremonia completa' : g.step === 0 ? '▶ Revelar 3.er lugar' : g.step === 1 ? '▶ Revelar 2.º lugar' : '▶ Revelar al CAMPEÓN', 'pri', '', g.step >= 3)}${btn('back', '↩ Atrás', '', '', g.step <= 0)}</div>` : ''}
    <div class="row">${btn('fw', '🎆 Más fuegos', 'gold')}</div>
    <p class="mute">Orden de la guía: 1) entregar los premios que falten · 2) reconocer al mejor de cada edad · 3) diplomas (3.º, 2.º y 1.º) · 4) foto grupal.</p>`,
  act(c, g, a) {
    if (a === 'fw') return c.bcast({ t: 'fw' });
    if (a === 'tabla' || a === 'edad') { g.ph = a; g.step = 0; }
    if (a === 'dip') { g.ph = 'dip'; g.step = 0; }
    if (a === 'next' && g.step < 3) { g.step++; sfx.bells(); if (g.step === 3) c.bcast({ t: 'party' }); }
    if (a === 'back' && g.step > 0) g.step--;
    c.push();
  },
  tv(g, v) {
    const s = sorted(v);
    if (g.ph === 'edad') return `<h1 class="title">🎂 El mejor de cada edad</h1><div class="cats">${CATS.map((cat) => { const b = best(v, cat); return `<div class="catcard" style="--c:${CATC[cat]}"><h3>${cat}</h3>${b ? `<div class="cn2">${esc(b[1].n)}</div><div class="cp2">${b[1].p} pts</div>` : '<div class="mute">—</div>'}</div>`; }).join('')}</div>`;
    if (g.ph === 'dip') {
      const pod = [1, 0, 2].map((i) => ({ i, e: s[i], shown: g.step >= 3 - i }));
      return `<h1 class="title">🎓 Ceremonia de diplomas</h1><div class="podium">${pod.map(({ i, e, shown }) => e ? `<div class="pcol p${i + 1}"><div class="pname">${shown ? esc(e[1].n) : '¿?'}</div><div class="ppts">${shown ? `${e[1].p} pts` : ''}</div><div class="pbar ${shown ? '' : 'veil'}" style="--h:${[78, 56, 42][i]}%">${shown ? medal(i) : '❔'}</div></div>` : '<div class="pcol"></div>').join('')}</div>${g.step >= 3 ? `<p class="big">¡Felicidades, ${esc(s[0]?.[1].n ?? '')}!</p>` : ''}`;
    }
    return `<h1 class="title">🏆 Tabla final</h1><div class="final-t">${s.slice(0, 10).map((e, i) => `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${esc(e[1].n)} <span class="pill" style="background:${CATC[e[1].c]}">${e[1].c}</span></span><i>${e[1].p} pts</i></div>`).join('')}</div>`;
  },
  mount(_r, g, v) { if (v.role === 'tv' && g.ph === 'dip' && g.step >= 3) fireworks(); },
  play(g, v) {
    const me = v.pub.players[v.me], pos = v.pub.top.indexOf(v.me) + 1, mine = best(v, me?.c ?? '');
    const catBest = mine && mine[0] === v.me && me.p > 0;
    return `<div class="huge pop">${pos <= 3 ? medal(pos - 1) : '🏆'}</div><h2>Lugar #${pos}</h2><p class="big">${me?.p ?? 0} puntos</p>
      ${catBest ? `<div class="mine gold pop">🎂 ¡Mejor de ${esc(me.c)}!</div>` : ''}${me?.x ? `<p class="mute">+${me.x} pts en juegos extra</p>` : ''}<p class="mute">¡Gracias por jugar, reír y estar aquí!</p>`;
  },
};

/** Descanso y cena: temporizador y la tabla en vivo (el MC dice «así va la tabla»). */
export const descanso: Game = {
  id: 'descanso', name: 'Descanso y cena', icon: '🍽️', theme: 'fogata', mins: 20, blurb: 'Cena con temporizador y tabla en vivo',
  init: () => ({ ends: 0, total: 0 }),
  panel: (_c, g) => `<div class="row">${btn('go', '▶ Empezar descanso (20 min)', 'pri', '20')}${btn('go', '10 min', '', '10')}${btn('stop', '■ Terminar', '', '', !g.ends)}</div>
    <p class="mute">MC: «Así va la tabla… ¡pero todavía falta mucho!». Mientras cenan puedes lanzar un juego extra desde el programa.</p>`,
  act(c, g, a, v) { if (a === 'go') { g.total = +v * 60000; g.ends = c.now() + g.total; } if (a === 'stop') g.ends = 0; c.push(); },
  tv(g, v) {
    const s = sorted(v).slice(0, 5);
    return `<h1 class="title">🍽️ Descanso y cena</h1>${g.ends ? `<p class="timer big-t">${cdm(g.ends)}</p>` : '<p class="big">¡Buen provecho!</p>'}<div class="final-t narrow"><h3>Así va la tabla</h3>${s.map((e, i) => `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${esc(e[1].n)}</span><i>${e[1].p} pts</i></div>`).join('')}</div>`;
  },
  play: (_g, v) => `<div class="huge pop">🍽️</div><h2>¡Buen provecho!</h2><p class="big">Vas en el lugar #${v.pub.top.indexOf(v.me) + 1}</p><p class="mute">${v.pub.players[v.me]?.p ?? 0} puntos</p>`,
};

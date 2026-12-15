import { fireworks } from '../shared/fx';
import { sfx } from '../shared/audio';
import { esc, CATC, CATS } from '../shared/util';
import { btn, sorted, medal, cdm } from './helpers';
import { avatar, CORONA, largo } from './show';
import type { Game, Paso, View } from './types';

const best = (v: View, cat: string) => sorted(v).find(([, p]) => p.c === cat);

/** TV: podio que se va destapando (3.º, 2.º, 1.º). Con el campeón a la vista aparecen los demás reconocimientos. */
function ceremonia(g: any, v: View) {
  const s = sorted(v), completa = g.step >= 3;
  const columnas = [1, 0, 2].map((i) => {
    const e = s[i], visto = g.step >= 3 - i;
    if (!e) return '<div class="pcol"></div>';
    return `<div class="pcol p${i + 1}">${visto && i === 0 ? CORONA : ''}${visto ? avatar(e[1]) : ''}
      <div class="pname ${visto ? largo(e[1].n) : ''}">${visto ? esc(e[1].n) : '¿?'}</div><div class="ppts">${visto ? `${e[1].p} pts` : ''}</div>
      <div class="pbar ${visto ? '' : 'veil'}">${visto ? i + 1 : '?'}</div></div>`;
  }).join('');
  const edades = `<aside class="lado"><h2>Lo mejor de cada edad</h2><ul class="edades" data-fit>${CATS.map((cat) => { const b = best(v, cat); return `<li style="--c:${CATC[cat]}"><small>${cat}</small><strong>${b ? esc(b[1].n) : '—'}</strong><b>${b ? `${b[1].p} pts` : ''}</b></li>`; }).join('')}</ul></aside>`;
  const resto = `<aside class="lado"><h2>Del 4.º al 10.º</h2><ol class="resto" data-fit>${s.slice(3, 10).map(([, p], i) => `<li><b>${i + 4}</b>${avatar(p)}<span>${esc(p.n)}</span><em>${p.p}</em></li>`).join('')}</ol></aside>`;
  return `<div class="gala ${completa ? 'completa' : ''}">
    <header><h1 class="title">${completa ? '¡El podio de la noche!' : '🎓 Ceremonia de diplomas'}</h1>${completa ? `<p class="felicidades">¡Felicidades, ${esc(s[0]?.[1].n ?? '')}!</p>` : ''}</header>
    <div class="gala-c">${completa ? edades : ''}<div class="podium">${columnas}</div>${completa ? resto : ''}</div>
  </div>`;
}

/** Premiación (guía): tabla final → mejor de cada edad → ceremonia de diplomas 3.º, 2.º y 1.º con fuegos artificiales. */
export const podium: Game = {
  id: 'podium', name: 'Premiación y diplomas', icon: '🏆', theme: 'luces', mins: 15, blurb: 'Tabla final, mejor de cada edad y ceremonia de diplomas',
  init: () => ({ ph: 'tabla', step: 0 }),
  paso: (_c, g): Paso => g.ph === 'tabla' ? { ahora: 'Tabla final', accion: { a: 'edad', label: 'Mejor de cada edad' }, sigue: 'Mejor de cada edad', texto: 'La TV muestra al mejor de cada categoría.', di: 'Esta es la tabla final. Ahora reconozcamos al mejor de cada edad.', luego: 'Ceremonia de diplomas' }
    : g.ph === 'edad' ? { ahora: 'Mejor de cada edad', accion: { a: 'dip', label: 'Ceremonia de diplomas' }, sigue: 'Ceremonia de diplomas', texto: 'Se revelan 3.º, 2.º y 1.º lugar.', di: '¡Es la hora de los diplomas! Tercer lugar…', luego: 'Revelar el 3.er lugar' }
    : g.step < 3 ? { ahora: `Diplomas · ${g.step} de 3`, accion: { a: 'next', label: ['Revelar el 3.er lugar', 'Revelar el 2.º lugar', 'Revelar al CAMPEÓN'][g.step] }, sigue: ['Tercer lugar', 'Segundo lugar', 'El campeón'][g.step], texto: 'La TV descubre el lugar.', di: ['Y en tercer lugar…', 'En segundo lugar…', 'Y el campeón de la noche es…'][g.step], avance: [g.step + 1, 3] }
    : { ahora: '¡Tenemos campeón!', accion: { a: 'fw', label: 'Más fuegos artificiales' }, sigue: 'Foto grupal', texto: 'Reúnan a todos frente a la pantalla.', di: '¡Gracias por jugar, reír y estar aquí! ¡Io, Saturnalia!' },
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
    if (g.ph === 'edad') return `<h1 class="title">🎂 El mejor de cada edad</h1><div class="cats">${CATS.map((cat) => { const b = best(v, cat); return `<div class="catcard" style="--c:${CATC[cat]}" data-fit><h3>${cat}</h3>${b ? `${avatar(b[1])}<div class="cn2">${esc(b[1].n)}</div><div class="cp2">${b[1].p} pts</div>` : '<div class="cn2">—</div>'}</div>`; }).join('')}</div>`;
    if (g.ph === 'dip') return ceremonia(g, v);
    return `<h1 class="title">🏆 Tabla final</h1><div class="final-t" data-fit>${s.slice(0, 10).map((e, i) => `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${esc(e[1].n)} <span class="pill" style="background:${CATC[e[1].c]}">${e[1].c}</span></span><i>${e[1].p} pts</i></div>`).join('')}</div>`;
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
  paso: (_c, g): Paso => g.ends ? { ahora: 'Cena en curso', reloj: g.ends, accion: 'next', sigue: undefined, di: 'Terminamos de cenar. ¡Vamos con el siguiente juego!' } : { ahora: 'Antes de cenar', accion: { a: 'go', v: '20', label: 'Empezar descanso (20 min)' }, sigue: 'Empezar el descanso', texto: 'La TV muestra el reloj y la tabla.', di: '¡A cenar! Tenemos 20 minutos. Así va la tabla… pero todavía falta mucho.', luego: 'Siguiente juego' },
  panel: (_c, g) => `<div class="row">${btn('go', '▶ Empezar descanso (20 min)', 'pri', '20')}${btn('go', '10 min', '', '10')}${btn('stop', '■ Terminar', '', '', !g.ends)}</div>
    <p class="mute">MC: «Así va la tabla… ¡pero todavía falta mucho!». Mientras cenan puedes lanzar un juego extra desde el programa.</p>`,
  act(c, g, a, v) { if (a === 'go') { g.total = +v * 60000; g.ends = c.now() + g.total; } if (a === 'stop') g.ends = 0; c.push(); },
  tv(g, v) {
    const s = sorted(v).slice(0, 5);
    return `<h1 class="title">🍽️ Descanso y cena</h1>${g.ends ? `<p class="timer big-t">${cdm(g.ends)}</p>` : '<p class="big">¡Buen provecho!</p>'}<div class="final-t narrow" data-fit><h3>Así va la tabla</h3>${s.map((e, i) => `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${esc(e[1].n)}</span><i>${e[1].p} pts</i></div>`).join('')}</div>`;
  },
  play: (_g, v) => `<div class="huge pop">🍽️</div><h2>¡Buen provecho!</h2><p class="big">Vas en el lugar #${v.pub.top.indexOf(v.me) + 1}</p><p class="mute">${v.pub.players[v.me]?.p ?? 0} puntos</p>`,
};

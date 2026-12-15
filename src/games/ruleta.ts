import { esc, shuffle, pick } from '../shared/util';
import { sfx } from '../shared/audio';
import { confetti } from '../shared/fx';
import { RETOS } from './data';
import { btn } from './helpers';
import type { Game, Paso } from './types';

const SEG = 8, MS = 5000;
const COL = ['#c1121f', '#2a9d8f', '#e9c46a', '#264653', '#e76f51', '#7b2cbf', '#118ab2', '#06d6a0'];

export const ruleta: Game = {
  id: 'ruleta', name: 'Ruleta de retos', icon: '🎡', theme: 'teatro', blurb: 'Gira la ruleta: ¡un jugador cumple el reto!',
  init: () => ({ ph: 'idle', who: '', seg: [], idx: 0, at: 0, spin: 0 }),
  paso(c, g): Paso {
    if (g.ph === 'done') return { ahora: `Le toca a ${c.nm(g.who)}`, accion: { a: 'ok', label: 'Cumplió +200' }, sigue: 'Dar los 200 puntos', texto: 'Si no cumple, toca «No cumplió».', di: `¡Le toca a ${c.nm(g.who)}! ${g.seg[g.idx]}`, luego: 'Girar otra vez' };
    if (g.ph === 'spin') return { ahora: 'La ruleta gira', espera: 'Girando…', sigue: 'Leer el reto', texto: 'Se muestra al detenerse.', di: '¡Y la ruleta gira! ¿A quién le tocará?' };
    return { ahora: 'Lista para girar', accion: { a: 'spin', label: 'Girar la ruleta' }, sigue: 'Elegir a alguien al azar', texto: 'La TV gira la ruleta y elige un reto.', di: '¡Gira la ruleta de retos!', luego: 'Cumple o no cumple' };
  },
  panel(c, g) {
    return `<div class="row">${btn('spin', g.ph === 'spin' ? 'Girando…' : '🎡 Girar', 'pri', '', g.ph === 'spin')}${btn('ok', '✓ Cumplió +200', 'gold', '', g.ph !== 'done')}${btn('no', '✗ No cumplió', '', '', g.ph !== 'done')}</div>
    <p class="big">${g.who ? esc(c.nm(g.who)) : '—'}</p><p>${g.ph === 'done' ? esc(g.seg[g.idx]) : ''}</p>`;
  },
  act(c, g, a) {
    if (a === 'spin') {
      const ids = c.ids(); if (!ids.length) return;
      g.seg = shuffle(RETOS).slice(0, SEG); g.idx = Math.floor(Math.random() * SEG); g.who = pick(ids);
      g.at = c.now(); g.ph = 'spin'; g.spin++; c.newRound(); sfx.bells();
    }
    if (a === 'ok' && g.who) { c.award(g.who, 200, 'Reto cumplido'); g.ph = 'idle'; c.bcast({ t: 'party' }); }
    if (a === 'no') g.ph = 'idle';
    c.push();
  },
  tick(c, g) { if (g.ph === 'spin' && c.now() > g.at + MS) { g.ph = 'done'; sfx.win(); c.push(); } },
  tv(g, v) {
    // La rueda lleva números: el texto del reto no cabe en una rebanada y se lee completo al caer.
    const wheel = `<div class="wheel-wrap"><div class="pin">▼</div><div class="wheel" id="wheel" style="background:conic-gradient(${COL.map((c, i) => `${c} ${i * 45}deg ${(i + 1) * 45}deg`).join(',')})">${Array.from({ length: SEG }, (_, i) => `<span style="transform:rotate(${i * 45 + 22.5}deg) translateY(-34%)"><b>${g.seg[i] ? i + 1 : '🎁'}</b></span>`).join('')}</div></div>`;
    const who = g.who ? esc(v.pub.players[g.who]?.n ?? '') : '';
    return `<h1 class="title">🎡 Ruleta de retos</h1><div class="split">${wheel}<div class="res">${g.ph === 'done' ? `<div class="pop"><p class="big">¡Te toca, ${who}!</p><p class="reto">${esc(g.seg[g.idx])}</p></div>` : g.ph === 'spin' ? '<p class="big">…</p>' : '<p class="big">¡Gira la ruleta!</p>'}</div></div>`;
  },
  mount(root, g, v) {
    const w = root.querySelector('#wheel') as HTMLElement | null; if (!w) return;
    const target = 360 * 6 - (g.idx * 45 + 22.5);
    if (g.ph === 'spin') {
      const elapsed = Math.max(0, v.now() - g.at);
      w.style.transition = 'none'; w.style.transform = 'rotate(0deg)'; void w.offsetWidth;
      w.style.transition = `transform ${Math.max(0.2, (MS - elapsed) / 1000)}s cubic-bezier(.1,.7,.1,1)`; w.style.transform = `rotate(${target}deg)`;
    } else if (g.ph === 'done') { w.style.transform = `rotate(${target}deg)`; confetti(80); }
  },
  play(g, v) {
    const me = g.who === v.me;
    if (g.ph === 'done') return me ? `<div class="huge pop">¡Te toca!</div><div class="word pop">${esc(g.seg[g.idx])}</div><p class="mute">Cúmplelo frente a todos</p>` : `<div class="huge">🎡</div><h2>Le toca a ${esc(v.pub.players[g.who]?.n ?? '')}</h2><p>${esc(g.seg[g.idx])}</p>`;
    return `<div class="huge ${g.ph === 'spin' ? 'spin' : ''}">🎡</div><h2>${g.ph === 'spin' ? '¡Girando!' : 'Mira la pantalla'}</h2>`;
  },
};

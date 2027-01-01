// Copa de Medianoche: 4 relevos seguidos en la cancha con los mismos equipos. La consola arma de 2 a 4 equipos
// mezclando edades, anota el orden de cada relevo y reparte 5·3·2·1 a cada integrante al final.
import { esc, shuffle } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn } from './helpers';
import { ringHtml } from './estacion';
import type { Game, HostCtx, View } from './types';

export const EQUIPOS = [{ n: 'Rojo', k: 'rojo' }, { n: 'Dorado', k: 'dorado' }, { n: 'Negro', k: 'negro' }, { n: 'Blanco', k: 'blanco' }];
interface Relevo { icon: string; name: string; steps: string[]; judge: string; tap: string; timer?: number; x: number }
export const RELEVOS: Relevo[] = [
  { icon: '🥄', name: 'Moño en cuchara', x: 1, steps: ['Lleva el moño en la cuchara, ida y vuelta', 'Si se cae, regresas a la salida', 'Pasa la cuchara a quien sigue'],
    judge: 'Una sola mano en la cuchara y la otra atrás. Gana el primer equipo que termina.', tap: 'Toca los equipos conforme terminan' },
  { icon: '🥤', name: 'Torre de medianoche', x: 1, steps: ['Corre y pon un solo vaso', 'Armen la pirámide 4-3-2-1', 'Si se cae, la reconstruyen'],
    judge: 'Son 10 vasos por equipo. La pirámide debe aguantar 5 segundos sin que nadie la toque.', tap: 'Toca los equipos conforme aguanta su pirámide' },
  { icon: '🎁', name: 'El regalo humano', x: 1, timer: 120, steps: ['Corre con un moño y cinta', 'Pégalo en la ropa de tu capitán', 'Tienen 2 minutos'],
    judge: 'Nada en la cara ni en el pelo. Solo cuentan los moños que siguen pegados al final. Empate: un moño más, a la carrera.', tap: 'Toca los equipos de más a menos moños' },
  { icon: '🎀', name: 'Las 12 campanadas', x: 2, steps: ['Lleva un moño al siguiente vaso', 'En orden, del 1 al 12', 'Al llenar el 12: ¡FELIZ AÑO!'],
    judge: 'Un moño por viaje y sin saltarse vasos. Gana el primer equipo completo en gritar.', tap: 'Toca los equipos conforme gritan' },
];
const PTS_RELEVO = [3, 2, 1, 0], PTS_COPA = [5, 3, 2, 1];
const MAT = ['Por equipo: 25 moños, 12 vasos desechables y 1 cuchara de plástico', 'Cinta adhesiva', 'Plumón para numerar los vasos del 1 al 12', 'Una mesa o caja por equipo al otro lado de la cancha', 'Conos o masking para la salida'];
const last = RELEVOS.length - 1;

export const totals = (g: any): number[] => g.teams.map((_: unknown, t: number) =>
  g.res.reduce((sum: number, order: number[], i: number) => sum + (order.includes(t) ? PTS_RELEVO[order.indexOf(t)] * RELEVOS[i].x : 0), 0));
/** Mejores primero. Un empate lo gana quien quedó mejor en Las 12 campanadas. */
export const standings = (g: any): number[] => {
  const sum = totals(g), pos = (t: number) => (g.res[last].includes(t) ? g.res[last].indexOf(t) : 9);
  return g.teams.map((_: unknown, t: number) => t).sort((a: number, b: number) => sum[b] - sum[a] || pos(a) - pos(b) || a - b);
};
const teamOf = (g: any, id: string) => g.teams.findIndex((t: string[]) => t.includes(id));
const captain = (cat: (id: string) => string | undefined, team: string[]) =>
  team.find((id) => cat(id) === 'Sabios') ?? team.find((id) => cat(id) === 'Peques') ?? team[0];

function makeTeams(c: HostCtx, k: number): string[][] {
  const order = ['Peques', 'Chavos', 'Adultos', 'Sabios'], teams: string[][] = Array.from({ length: k }, () => []);
  shuffle(c.ids()).sort((a, b) => order.indexOf(c.room.players[a].c) - order.indexOf(c.room.players[b].c)).forEach((id, i) => teams[i % k].push(id));
  return teams.map((t) => shuffle(t));
}
const pending = (c: HostCtx, g: any) => c.ids().filter((id) => teamOf(g, id) < 0 && !g.rest.includes(id));
const stopClock = (g: any) => { g.clock = ''; g.ends = 0; };
const chip = (t: number) => `<span class="eq eq-${EQUIPOS[t].k}">${EQUIPOS[t].n}</span>`;

const legSteps = (g: any) => `<div class="steps compact">${RELEVOS[g.leg].steps.map((s, i) => `<div class="stp" style="--i:${i}"><div class="stp-n">${i + 1}</div><div class="stp-e">${RELEVOS[g.leg].icon}</div><p>${esc(s)}</p></div>`).join('')}</div>`;
const legStrip = (g: any) => `<div class="copa-legs">${RELEVOS.map((r, i) => `<span class="${g.ph !== 'play' ? '' : i === g.leg ? 'now' : i < g.leg ? 'past' : ''}">${r.icon} ${esc(r.name)}${r.x > 1 ? ' <b>×2</b>' : ''}</span>`).join('')}</div>`;
const board = (g: any) => {
  const sum = totals(g);
  return `<div class="copa-board">${standings(g).map((t) => { const p = g.res[g.leg].indexOf(t);
    return `<div class="copa-row eq-${EQUIPOS[t].k}"><span>Equipo ${EQUIPOS[t].n}</span><small>${p >= 0 && !g.done ? `${p + 1}.º en este relevo` : ''}</small><b>${sum[t]}</b></div>`; }).join('')}</div>`;
};
const members = (g: any, v: View, t: number) => {
  const cap = captain((id) => v.pub.players[id]?.c, g.teams[t]);
  return g.teams[t].map((id: string) => `<li>${esc(v.pub.players[id]?.n ?? '—')}${id === cap ? ' <em>⭐ capitán</em>' : ''}</li>`).join('');
};

export const copa: Game = {
  id: 'copa', name: 'Copa de Medianoche', icon: '🏆', theme: 'anonuevo', mins: 30, keep: true, blurb: 'Cancha · 4 relevos por equipos · 5·3·2·1 por integrante',
  init: () => ({ ph: 'setup', teams: [], rest: [], leg: 0, res: RELEVOS.map(() => []), clock: '', ends: 0, total: 0, done: false, prize: '', given: false }),
  tick(c, g) { if (g.clock === 'run' && c.now() > g.ends) { g.clock = 'time'; sfx.bells(); c.push(); } },
  panel(c, g) {
    const prize = `<div class="row"><input class="prz" placeholder="🎁 Premio del equipo ganador (opcional)" data-a="prize" value="${esc(g.prize)}">${btn('given', g.given ? '✓ Premio entregado' : 'Marcar entregado', g.given ? 'gold' : '', '', !g.prize)}</div>`;
    const help = `<details class="mute"><summary>Materiales · seguridad · ajustes</summary><p><b>Materiales:</b> ${MAT.map(esc).join(' · ')}</p><p><b>Seguridad:</b> cancha seca, con luz y sin nada tirado. Solo vasos y cubiertos desechables; las tijeras se quedan en la mesa.</p><p><b>Peques y mayores:</b> corren media cancha, o van de capitán.</p><p><b>Equipos disparejos:</b> en el equipo con menos gente, alguien corre dos veces.</p><p><b>Empate final:</b> gana quien quedó mejor en Las 12 campanadas.</p></details>`;
    const n = c.ids().length;
    if (g.ph === 'setup' && !g.teams.length) return `<p class="mc">🎤 «¡Todos a la cancha! Cuatro relevos, mismos equipos y un solo campeón: bienvenidos a la Copa de Medianoche.»</p>
      <h3>¿Cuántos equipos?</h3><div class="row">${[2, 3, 4].map((k) => btn('teams', `${k} equipos`, 'pri', String(k), n < k)).join('')}</div>
      <p class="mute">${n} jugadores. La app reparte las edades entre los equipos.</p>${prize}${help}`;
    const cat = (id: string) => c.room.players[id]?.c, late = pending(c, g);
    const roster = g.teams.map((t: string[], i: number) => `<div class="pl"><span>${chip(i)} <small>${t.map((id) => esc(c.nm(id)) + (id === captain(cat, t) ? ' ⭐' : '')).join(' · ') || 'Sin integrantes'}</small></span><b>${t.length}</b></div>`).join('');
    if (g.done) return `<h3>Copa registrada</h3>${standings(g).map((t, i) => `<div class="pl"><span>${i + 1}.º ${chip(t)}</span><b>${totals(g)[t]} pts · +${PTS_COPA[i]} c/u</b></div>`).join('')}
      <div class="row">${btn('reopen', 'Reabrir para corregir…')}${btn('reset', 'Jugar otra Copa')}</div>${prize}`;
    const move = `<details data-corrections class="copa-move"><summary>Cambiar a alguien de equipo</summary>${c.ids().sort((a, b) => c.nm(a).localeCompare(c.nm(b))).map((id) => { const at = teamOf(g, id);
      return `<label class="pl"><span>${esc(c.nm(id))}</span><select data-a="mv:${esc(id)}">${g.teams.map((_: unknown, i: number) => `<option value="${i}" ${at === i ? 'selected' : ''}>${EQUIPOS[i].n}</option>`).join('')}<option value="-1" ${at < 0 ? 'selected' : ''}>No corre</option></select></label>`; }).join('')}</details>`;
    const extra = late.length ? btn('late', `Dar equipo a pendientes (${late.length})`) : '';
    if (g.ph === 'setup') return `<h3>Equipos</h3>${roster}<div class="row">${btn('go', '▶ Empezar la Copa', 'pri', '', g.teams.some((t: string[]) => !t.length))}${btn('teams', '🔀 Mezclar otra vez', '', String(g.teams.length))}${btn('clear', 'Cambiar número de equipos')}${extra}</div>${move}${prize}${help}`;
    const r = RELEVOS[g.leg], order: number[] = g.res[g.leg], full = order.length === g.teams.length;
    return `<h3>Relevo ${g.leg + 1} de ${RELEVOS.length} · ${r.icon} ${esc(r.name)}${r.x > 1 ? ' · vale doble' : ''}</h3>
      <p class="mc">🎤 «${r.steps.map(esc).join('. ')}.»</p><p><b>Juez:</b> ${esc(r.judge)}</p>
      ${r.timer ? `<div class="row">${btn('timer', `▶ Cronómetro ${r.timer / 60} min`, 'pri')}${btn('tstop', '■ Parar')}</div>` : ''}
      <p class="big">${r.tap}</p><div class="chips-in">${g.teams.map((_: unknown, t: number) => { const p = order.indexOf(t); return `<button class="eq eq-${EQUIPOS[t].k}" data-a="place" data-v="${t}" ${p >= 0 ? 'disabled' : ''}>${p >= 0 ? `${p + 1}.º ` : ''}${EQUIPOS[t].n}</button>`; }).join('')}</div>
      <div class="row">${btn('unplace', '↩ Quitar el último', '', '', !order.length)}${btn('leg', '← Relevo anterior', '', '-1', g.leg === 0)}${g.leg < last ? btn('leg', 'Siguiente relevo →', 'pri', '1', !full) : btn('podio', '🏆 Registrar la Copa (5·3·2·1)', 'pri', '', g.res.some((x: number[]) => x.length !== g.teams.length))}</div>
      <h3>Marcador</h3>${standings(g).map((t) => `<div class="pl"><span>${chip(t)}</span><b>${totals(g)[t]}</b></div>`).join('')}
      <h3>Equipos</h3>${roster}<div class="row">${extra}${btn('reset', 'Reiniciar juego')}</div>${move}${prize}${help}`;
  },
  act(c, g, a, v) {
    if (a === 'prize') { g.prize = v.slice(0, 60); return c.push(); }
    if (a === 'given') { g.given = !g.given; return c.push(); }
    if (g.done) {
      if (a !== 'reopen') return;
      const entries = c.room.ledger.filter((e) => !e.void && e.game === 'copa' && e.edition === g.edition);
      if (!window.confirm(`¿Reabrir la Copa? Se retirarán ${entries.length} movimientos de puntos. Corrige y vuelve a registrarla.`)) return;
      for (const e of entries) c.revokeEntry(e.id);
      g.done = false; g.given = false; g.ph = 'play'; g.leg = last;
      return c.push();
    }
    if (a.startsWith('mv:')) {
      const id = a.slice(3), to = Number(v);
      if (!c.room.players[id] || !Number.isInteger(to) || to >= g.teams.length) return;
      g.teams = g.teams.map((t: string[]) => t.filter((x) => x !== id)); g.rest = g.rest.filter((x: string) => x !== id);
      if (to >= 0) g.teams[to].push(id); else g.rest.push(id);
      return c.push();
    }
    const order: number[] = g.res[g.leg];
    switch (a) {
      case 'teams': { const k = Number(v); if (g.ph === 'setup' && k >= 2 && k <= 4 && c.ids().length >= k) { g.teams = makeTeams(c, k); g.rest = []; sfx.good(); } break; }
      case 'clear': if (g.ph === 'setup') { g.teams = []; g.rest = []; } break;
      case 'late': for (const id of pending(c, g)) [...g.teams].sort((x: string[], y: string[]) => x.length - y.length)[0].push(id); break;
      case 'go': if (g.ph === 'setup' && g.teams.length && g.teams.every((t: string[]) => t.length)) { g.ph = 'play'; sfx.bells(); } break;
      case 'timer': if (RELEVOS[g.leg].timer) { g.total = RELEVOS[g.leg].timer! * 1000; g.ends = c.now() + g.total; g.clock = 'run'; sfx.tick(); } break;
      case 'tstop': stopClock(g); break;
      case 'place': { const t = Number(v); if (g.ph === 'play' && g.teams[t] && !order.includes(t)) { order.push(t); if (order.length === 1) { c.bcast({ t: 'party' }); sfx.win(); } else sfx.good(); } break; }
      case 'unplace': order.pop(); break;
      case 'leg': { const to = g.leg + Number(v); if (RELEVOS[to] && (to < g.leg || order.length === g.teams.length)) { g.leg = to; stopClock(g); } break; }
      case 'podio': {
        if (g.ph !== 'play' || g.res.some((x: number[]) => x.length !== g.teams.length)) break;
        const rank = standings(g);
        rank.forEach((t, i) => g.teams[t].forEach((id: string) => c.award(id, PTS_COPA[i], `Copa de Medianoche · Equipo ${EQUIPOS[t].n} ${i + 1}.º`)));
        g.done = true; stopClock(g); sfx.win(); c.bcast({ t: 'party' }); c.bcast({ t: 'cheer', n: `Equipo ${EQUIPOS[rank[0]].n}`, pts: PTS_COPA[0], g: 'Copa de Medianoche' });
      }
    }
    c.push();
  },
  tv(g, v) {
    const r = RELEVOS[g.leg], playing = g.ph === 'play' && !g.done;
    const head = `<div class="est-h"><div class="est-n">🏆</div><div class="est-t"><h1>${playing ? `${r.icon} ${esc(r.name)}` : 'Copa de Medianoche'}</h1>
      <div class="est-c"><span>${playing ? `Copa de Medianoche · relevo ${g.leg + 1} de ${RELEVOS.length}` : '4 relevos en la cancha'}</span>${playing && r.x > 1 ? '<span class="pts">¡Vale doble!</span>' : ''}</div></div>${playing ? ringHtml({ ph: g.clock, ends: g.ends, total: g.total }, v) : ''}</div>`;
    let body: string;
    if (g.done) body = `<div class="est-pod copa-pod">${standings(g).map((t, i) => `<div class="copa-row eq-${EQUIPOS[t].k}"><strong>${['🥇', '🥈', '🥉', '4'][i]}</strong><span>Equipo ${EQUIPOS[t].n}<small>${g.teams[t].map((id: string) => esc(v.pub.players[id]?.n ?? '—')).join(' · ')}</small></span><b>+${PTS_COPA[i]}</b></div>`).join('')}</div>${g.prize ? `<div class="prize ${g.given ? 'given' : ''}">🎁 ${esc(g.prize)}${g.given ? ' · entregado ✓' : ''}</div>` : ''}`;
    else if (playing) body = `<div class="est-split">${legSteps(g)}${board(g)}</div>`;
    else if (g.teams.length) body = `<div class="copa-teams" style="--k:${g.teams.length}">${g.teams.map((_: unknown, t: number) => `<section class="eq-${EQUIPOS[t].k}"><h2>Equipo ${EQUIPOS[t].n}</h2><ul>${members(g, v, t)}</ul></section>`).join('')}</div>`;
    else body = `<div class="copa-intro">${RELEVOS.map((x, i) => `<div class="stp" style="--i:${i}"><div class="stp-e">${x.icon}</div><p>${esc(x.name)}</p></div>`).join('')}</div>`;
    const foot = g.done ? '¡Felicidades a todos los equipos!' : 'Cada relevo da 3 · 2 · 1 al equipo. Las 12 campanadas valen doble.';
    return `<div class="est copa">${head}${g.done ? '' : legStrip(g)}<div class="est-b">${body}</div><div class="est-f">🏆 ${foot}</div></div>`;
  },
  play(g, v) {
    const t = teamOf(g, v.me), r = RELEVOS[g.leg];
    const head = `<div class="ph-h"><span class="ph-n">🏆</span><div><h2>Copa de Medianoche</h2><small>4 relevos en la cancha</small></div></div>`;
    if (!g.teams.length) return `<div class="ph-card">${head}<div class="mine">Espera: el anfitrión está por armar los equipos.</div><div class="steps-ph">${RELEVOS.map((x) => `<div class="stp"><span>${x.icon}</span><p>${esc(x.name)}</p></div>`).join('')}</div></div>`;
    const place = t >= 0 ? standings(g).indexOf(t) : -1;
    const end = g.done ? (t >= 0 ? `<div class="mine ${place === 0 ? 'gold' : ''} pop">${place === 0 ? '🥇 ¡Tu equipo ganó la Copa!' : `Tu equipo quedó en ${place + 1}.º lugar`} <b>+${PTS_COPA[place]}</b></div>` : '<div class="mine">¡Terminó la Copa!</div>') : '';
    const mine = t < 0 ? '<div class="mine">Hoy te toca la porra: ¡anima a tu equipo favorito!</div>'
      : `<section class="copa-mine eq-${EQUIPOS[t].k}"><small>Tu equipo</small><strong>${EQUIPOS[t].n}</strong>${g.done ? '' : `<p>Sales en el lugar ${g.teams[t].indexOf(v.me) + 1}${captain((id) => v.pub.players[id]?.c, g.teams[t]) === v.me ? ' · ⭐ eres capitán' : ''}</p>`}<ol>${members(g, v, t)}</ol></section>`;
    const clock = !g.done && g.clock === 'run' ? `<div class="ph-timer"><span class="cds" data-until="${g.ends}"></span><small>segundos</small></div>` : !g.done && g.clock === 'time' ? '<div class="ph-timer end">¡TIEMPO!</div>' : '';
    const leg = g.ph === 'play' && !g.done ? `<h3 class="copa-leg">${r.icon} ${esc(r.name)}${r.x > 1 ? ' · vale doble' : ''}</h3><div class="steps-ph">${r.steps.map((s, i) => `<div class="stp"><b>${i + 1}</b><p>${esc(s)}</p></div>`).join('')}</div>` : '';
    return `<div class="ph-card">${head}${end}${clock}${mine}${leg}${g.ph === 'play' ? board(g) : ''}</div>`;
  },
};

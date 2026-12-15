// Motor de las «estaciones»: los juegos físicos de la guía (casitas, puzzle, carreras, torre…) con ayuda digital:
// rondas armadas mezclando edades, cronómetro con anillo en la TV, marcas / orden de llegada / eliminados,
// podio automático 10·7·5·3·3 (doble en la gran final), votación del público y premio del juego.
import { esc, CATC, shuffle } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn, cd, sbtn } from './helpers';
import { DEFS, PTS, PTS_FINAL, pad2, type Def } from './guia';
import type { Game, HostCtx, Paso, View } from './types';

/** Ganchos que usan los juegos con una parte digital propia (bingo, caja fuerte, botón de canción, baile congelado). */
export interface Extra {
  init?: () => Record<string, any>;
  onMsg?(c: HostCtx, g: any, pid: string, m: any): void;
  tick?(c: HostCtx, g: any): void;
  panel?(c: HostCtx, g: any): string;
  act?(c: HostCtx, g: any, a: string, v: string): boolean;
  tv?(g: any, v: View): string | undefined;
  play?(g: any, v: View): string | undefined;
  mount?(root: HTMLElement, g: any, v: View): void;
  raw?(root: HTMLElement, m: any, v: View): void;
  /** Paso propio del juego digital; si devuelve algo, manda sobre el genérico. */
  paso?(c: HostCtx, g: any, def: Def): Paso | undefined;
  /** Oculta el capturador de marcas / orden (cuando el juego digital ya lo hace solo). */
  hideEntry?: boolean;
  volatile?: string[];
}

export const ptsOf = (def: Def) => (def.n === 14 ? PTS_FINAL : PTS);
export const mult = (def: Def) => (def.n === 14 ? 2 : 1);

export const fmtVal = (def: Def, x: number) => (def.met === 'time' ? `${(+x).toFixed(1)} s` : `${x}${def.unit ? ' ' + def.unit : ''}`);

/** Mejores primero. */
export function rank(def: Def, g: any, exists: (id: string) => boolean): string[] {
  let ids: string[];
  if (def.met === 'order') ids = [...g.order];
  else if (def.met === 'elim') ids = [...g.alive, ...[...g.out].reverse()];
  else {
    const e = Object.entries<number>(g.marks).filter(([, v]) => Number.isFinite(v));
    e.sort((a, b) => (def.met === 'time' ? a[1] - b[1] : b[1] - a[1]));
    ids = e.map(([id]) => id);
  }
  return ids.filter(exists);
}
export const participants = (g: any): string[] => [...new Set([...(g.heatParticipants ?? []), ...Object.keys(g.marks), ...g.order, ...g.alive, ...g.out])];

/** Cada plaza conserva su grupo de origen. El juez puede resolver un empate antes de llamar la final. */
function finalSlots(def: Def, g: any, ranked: string[], names: string[]) {
  if (g.finalists || g.done) return [];
  const globalPlaces = ({ 2: 4, 8: 6, 10: 5 } as Record<number, number>)[def.n];
  const grouped = g.rounds?.length && g.turn === g.rounds.length;
  if (g.rounds && !grouped) return [];
  if (!globalPlaces && !grouped) return [];
  const groups: string[][] = globalPlaces ? [ranked] : g.rounds;
  return groups.flatMap((group, index) => {
    const eligible = group.filter(id => names.includes(id));
    const ordered = ranked.filter(id => eligible.includes(id));
    const count = Math.min(eligible.length, globalPlaces || (def.n === 7 ? 2 : 1));
    return Array.from({ length: count }, (_, i) => {
      const key = `${index}-${i}`;
      const choice = g.picks?.[key] ?? (def.met === 'elim' ? '' : ordered[i]);
      const selected = eligible.includes(choice) ? choice : '';
      return { key, eligible, selected, label: globalPlaces ? `Plaza ${i + 1}` : `Grupo ${index + 1}${count > 1 ? ` · plaza ${i + 1}` : ''}` };
    });
  });
}

/** Reparte a todos en rondas del tamaño pedido, mezclando edades (Peques, Chavos, Adultos, Sabios). */
export function makeRounds(c: HostCtx, size: number): string[][] {
  const order = ['Peques', 'Chavos', 'Adultos', 'Sabios'], ids = c.ids();
  const sorted = shuffle(ids).sort((a, b) => order.indexOf(c.room.players[a].c) - order.indexOf(c.room.players[b].c));
  const k = Math.max(1, Math.ceil(sorted.length / size)), out: string[][] = Array.from({ length: k }, () => []);
  sorted.forEach((id, i) => out[i % k].push(id));
  return out;
}

const place = (i: number) => ['1.º', '2.º', '3.º', '4.º', '5.º'][i];
const canAward = (def: Def, g: any, ranked: string[]) => !!ranked.length && !g.done && !(g.rounds?.length > 1) &&
  (def.met !== 'elim' || (g.alive.length > 0 && g.alive.length <= (def.n === 5 ? 5 : 1))) &&
  (!g.finalists || ranked.length === g.finalists.length);

// ---------- bloques de pantalla reutilizables ----------
export const ptsChips = (def: Def) => `<span class="pts">${ptsOf(def).join(' · ')}${def.n === 14 ? ' (doble)' : ''}</span>`;
export const estHead = (def: Def, right = '') =>
  `<div class="est-h"><div class="est-n">${pad2(def.n)}</div><div class="est-t"><h1>${def.icon} ${esc(def.name)}</h1>
    <div class="est-c"><span>${esc(def.block)}</span>${def.fmt !== def.block ? `<span>${esc(def.fmt)}</span>` : ''}<span>⏱ ${def.mins} min</span>${ptsChips(def)}</div></div>${right}</div>`;
export const stepsBlock = (def: Def, cls = '') =>
  `<div class="steps ${cls}">${def.steps.map(([e, t], i) => `<div class="stp" style="--i:${i}"><div class="stp-n">${i + 1}</div><div class="stp-e">${e}</div><p>${esc(t)}</p></div>`).join('')}</div>`;
export const ringHtml = (g: any, v: View) => {
  if (g.ph === 'run') {
    const el = Math.max(0, v.now() - (g.ends - g.total));
    return `<div class="ring go" style="--d:${g.total}ms;--e:${el}ms"><svg viewBox="0 0 100 100"><circle class="rb" r="44" cx="50" cy="50"/><circle class="rf" r="44" cx="50" cy="50" pathLength="100"/></svg><b>${cd(g.ends)}</b></div>`;
  }
  if (g.ph === 'time') return `<div class="ring end"><svg viewBox="0 0 100 100"><circle class="rb" r="44" cx="50" cy="50"/></svg><b>¡TIEMPO!</b></div>`;
  return '';
};
const medalCls = ['gold', 'silver', 'bronze', 'plain', 'plain'];
export const rankList = (def: Def, g: any, v: View, ids: string[], max = 6) =>
  ids.slice(0, max).map((id, i) => {
    const val = def.met === 'time' || def.met === 'count' || def.met === 'score' ? fmtVal(def, g.marks[id]) : '';
    return `<div class="rk ${medalCls[i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${esc(v.pub.players[id]?.n ?? '—')}</span><i>${esc(val)}</i></div>`;
  }).join('');
export function roundsGrid(g: any, v: View) {
  const turn = g.turn ?? 0;
  const total = g.rounds.length;
  if (turn >= total) return `<section class="heat-board"><h2>Turnos terminados</h2><p>Han pasado los ${total} grupos.</p></section>`;
  return `<section class="heat-board"><div class="heat-heading"><h2>Turno ${turn + 1} de ${total}</h2>
    <progress value="${turn + 1}" max="${total}" aria-label="Turno actual"></progress></div>
    ${g.rounds.slice(turn, turn + 2).map((group: string[], i: number) => `<div class="heat-group"><h3>${i ? 'Prepárense' : 'Juegan ahora'}</h3>
    <div class="heat-names">${group.map(id => `<span style="--cat:${CATC[v.pub.players[id]?.c] ?? '#bbb'}">${esc(v.pub.players[id]?.n ?? '—')}</span>`).join('')}</div></div>`).join('')}</section>`;
}
const voteBars = (g: any, v: View) => {
  const t = Object.entries<number>(g.tally ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = Math.max(1, ...t.map((x) => x[1]));
  return `<div class="bars votes"><p class="big">🗳️ ¡Vota en tu celular!</p>${t.map(([id, n]) => `<div class="brow"><span>${esc(v.pub.players[id]?.n ?? '—')}</span><i style="width:${(n / mx) * 100}%">${n}</i></div>`).join('') || '<p class="mute">Esperando votos…</p>'}</div>`;
};
export const podiumBlock = (def: Def, g: any, players: Record<string, { n: string }>) =>
  `<div class="est-pod">${g.pod.map((id: string, i: number) => `<div class="pp ${medalCls[i]}" style="--i:${i}"><span class="pm">${['🥇', '🥈', '🥉', '4', '5'][i]}</span><span class="pn">${esc(players[id]?.n ?? '—')}</span><span class="pv">+${ptsOf(def)[i]}</span></div>`).join('')}</div>
  ${g.prize ? `<div class="prize ${g.given ? 'given' : ''}">🎁 ${esc(g.prize)}${g.given ? ' · entregado ✓' : ''}</div>` : ''}`;

/** Registra el podio (top 5) en la bitácora con los puntos de la guía. */
export function registerPodium(c: HostCtx, g: any, def: Def, ids: string[]) {
  if (g.done || !ids.length) return;
  const pts = ptsOf(def);
  ids.slice(0, 5).forEach((id, i) => c.award(id, pts[i], `${def.n}. ${def.name} · ${place(i)}`));
  g.pod = ids.slice(0, 5); g.done = true; sfx.win(); c.bcast({ t: 'party' }); c.bcast({ t: 'cheer', n: c.nm(ids[0]), pts: pts[0], g: def.name });
}
/** +1 (o +2 en la gran final) a quien jugó y no entró al podio. */
export function registerParticipation(c: HostCtx, g: any, def: Def, ids: string[]) {
  if (g.part) return;
  const top = new Set(ids.slice(0, 5)), p = mult(def);
  participants(g).filter((id) => !top.has(id) && c.room.players[id]).forEach((id) => c.award(id, p, `${def.n}. ${def.name} · participó`));
  g.part = true;
}

/** Línea que lee el MC antes de empezar (guion de la guía). */
const mcLine = (def: Def) => `🎤 «Juego número ${def.n}: ${def.name}. Se juega así: ${def.steps.map(([, t]) => t.replace(/\.$/, '')).join('; ')}. ${def.win} El primer lugar se lleva su premio.»`;

export function makeStation(def: Def, ex: Extra = {}): Game {
  const id = `g${pad2(def.n)}`;
  const baseInit = () => ({ ph: 'idle', marks: {}, order: [], out: [], alive: [], rounds: null, turn: 0, finalists: null, _heats: null, heatParticipants: [], picks: {}, ends: 0, total: 0, done: false, pod: [], part: false, prize: '', given: false, vote: null, voted: false, tally: {}, _v: {}, ...(ex.init?.() ?? {}) });

  const game: Game = {
    id, n: def.n, mins: def.mins, keep: true, name: `${pad2(def.n)}. ${def.name}`, icon: def.icon, theme: def.theme,
    blurb: `${def.block} · ${def.fmt}`,
    volatile: ex.volatile,
    init: baseInit,
    onMsg(c, g, pid, m) {
      if (g.done) return;
      if (m.t === 'vote' && g.vote?.open && typeof m.v === 'string' && m.v !== pid && c.room.players[m.v]) {
        g._v[pid] = m.v; g.tally = {};
        for (const t of Object.values<string>(g._v)) g.tally[t] = (g.tally[t] ?? 0) + 1;
        return;
      }
      ex.onMsg?.(c, g, pid, m);
    },
    tick(c, g) {
      if (g.done) return;
      if (g.ph === 'run' && c.now() > g.ends) { g.ph = 'time'; sfx.bells(); c.push(); }
      ex.tick?.(c, g);
    },
    panel(c, g) {
      const prize = `<div class="row"><input class="prz" placeholder="🎁 Premio de este juego (opcional)" data-a="prize" value="${esc(g.prize)}">${btn('given', g.given ? '✓ Premio entregado' : 'Marcar entregado', g.given ? 'gold' : '', '', !g.prize)}</div>`;
      if (g.done) return `<h3>Podio registrado</h3>${podiumBlock(def, g, c.room.players)}
        <div class="row">${btn('part', g.part ? 'Participación registrada' : `+${mult(def)} a quienes jugaron`, '', '', g.part)}${g.edition != null ? btn('reopen', 'Reabrir para corregir…') : ''}${btn('reset', 'Reiniciar juego')}</div>${prize}`;
      const ids = rank(def, g, (x) => !!c.room.players[x]), names: string[] = [...(g.finalists ?? c.ids())].sort((a, b) => c.nm(a).localeCompare(c.nm(b)));
      const duration = g.finalists && def.n === 10 ? 20 : def.timer;
      const timer = duration ? `<div class="row">${btn('timer', `▶ Cronómetro ${duration} s`, 'pri', String(duration))}${btn('timer', `+15 s (${duration + 15})`, '', String(duration + 15))}${btn('tstop', '■ Parar')}</div>` : '';
      const turn = g.turn ?? 0;
      const assigned = new Set<string>(g.rounds?.flat() ?? []);
      const waiting = g.rounds ? names.filter(id => !assigned.has(id)) : [];
      const slots = finalSlots(def, g, ids, names);
      const picked = slots.map(s => s.selected);
      const issue = picked.includes('') ? 'Elige a una persona para cada plaza.' : new Set(picked).size !== picked.length ? 'Una persona ocupa más de una plaza. Revisa los nombres.' : '';
      const finalPanel = slots.length ? `<section class="final-call"><h3>Clasificados a la final</h3><div class="final-picks">${slots.map(s =>
        `<label>${s.label}<select data-a="pick:${s.key}"><option value="">Elegir finalista</option>${s.eligible.map(id => `<option value="${esc(id)}" ${id === s.selected ? 'selected' : ''}>${esc(c.nm(id))}</option>`).join('')}</select></label>`).join('')}</div>
        ${issue ? `<p role="status">${issue}</p>` : ''}${btn('final', 'Llamar a la final', 'pri', '', !!issue)}</section>` : '';
      const rounds = g.finalists ? `<section class="final-call"><h3>Final en juego</h3><p>${g.finalists.map((id: string) => esc(c.nm(id))).join(' · ')}</p>
        ${btn('backHeats', g.order.length || g.out.length || Object.keys(g.marks).length ? 'Descartar esta final…' : 'Corregir finalistas')}</section>` : !def.group ? '' : g.rounds ? `<div class="heat-control"><b>${turn < g.rounds.length ? `Turno ${turn + 1} de ${g.rounds.length}` : 'Turnos terminados'}</b>
        <div class="row">${btn('turn', '← Anterior', '', String(turn - 1), turn === 0)}${btn('turn', turn + 1 === g.rounds.length ? 'Cerrar último turno' : 'Llamar al siguiente grupo →', 'pri', String(turn + 1), turn >= g.rounds.length)}
        ${waiting.length && !g.done ? btn('assignLate', `Dar turno a pendientes (${waiting.length})`) : ''}
        ${btn('norounds', 'Quitar rondas')}</div></div>` : `<div class="row">${btn('rounds', `Armar rondas de ${def.group}`, '', '', !names.length)}</div>`;
      let entry = '';
      if (!ex.hideEntry) {
        const current: string[] = g.done ? [] : g.rounds?.[turn]?.filter((id: string) => c.room.players[id]) ?? [];
        const groupEntry = (title: string, status: string, all: string[], render: (ids: string[]) => string) => {
          if (!current.length) return render(all);
          const others = all.filter(id => !current.includes(id));
          return `<section aria-label="${title}"><h3>${title} ${turn + 1}</h3><p class="mute">${status}</p>${render(current)}</section>
            ${others.length ? `<h3>Otros jugadores</h3>${render(others)}` : ''}`;
        };
        if (def.met === 'order') {
          const arrivals = (players: string[]) => `<div class="chips-in">${players.map(id => {
            const place = g.order.indexOf(id);
            return `<button class="${place >= 0 ? 'sel' : ''}" data-a="ord" data-v="${id}" ${place >= 0 ? 'disabled' : ''}>${place >= 0 ? `<b>${place + 1}</b> ` : ''}${esc(c.nm(id))}</button>`;
          }).join('')}</div>`;
          const count = current.filter(id => g.order.includes(id)).length;
          entry = `<p class="big">Orden de llegada (toca en orden)</p>${groupEntry('Llegadas del turno', `${count} de ${current.length} registradas`, names, arrivals)}
            <div class="row">${btn('unord', '↩ Quitar el último')}</div>`;
        } else if (def.met === 'elim') {
          const started = g.alive.length || g.out.length;
          const remaining = (players: string[]) => `<div class="chips-in">${players.filter(id => g.alive.includes(id)).map(id =>
            `<button data-a="out" data-v="${id}" ${g.alive.length === 1 ? 'disabled' : ''}>❌ ${esc(c.nm(id))}</button>`).join('')}</div>`;
          const count = current.filter(id => g.alive.includes(id)).length;
          entry = `${btn('begin', started ? '↻ Volver a empezar' : '▶ Empezar (todos en pie)', 'pri')}
            <p class="big">En pie: ${g.alive.length} · fuera: ${g.out.length}</p>
            ${started ? groupEntry('Eliminaciones del turno', `${count} de ${current.length} en pie`, names, remaining) : ''}
            <div class="row">${btn('unout', '↩ Regresar al último eliminado')}</div>`;
        } else {
          const unit = def.met === 'time' ? 'segundos' : def.unit || 'puntos';
          const markGrid = (players: string[]) => `<div class="mks">${players.map(id =>
            `<label class="mk"><span>${esc(c.nm(id))}</span><input type="number" min="0" step="${def.met === 'time' ? '0.1' : '1'}" inputmode="decimal" data-a="m:${id}" value="${g.marks[id] ?? ''}"></label>`
          ).join('')}</div>`;
          const captured = current.filter(id => Number.isFinite(g.marks[id])).length;
          entry = `<p class="big">Marca de cada quien (${esc(unit)})</p>${groupEntry('Marcas del turno', `${captured} de ${current.length} registradas`, names, markGrid)}`;
        }
      }
      const vote = def.vote !== undefined ? `<section class="vote-control">${g.vote ? `<p role="status"><b>${g.vote.open ? 'Votación abierta' : 'Votación cerrada'}</b> · <span data-vote-count></span> de ${names.length} votos</p>` : ''}
        ${g.vote?.open ? btn('vclose', def.vote && !g.voted ? `Cerrar y dar +${def.vote} al top 3` : 'Cerrar votación', 'gold') : btn('vopen', g.voted ? '🗳️ Votar otra vez (sin más puntos)' : '🗳️ Abrir votación del público')}</section>` : '';
      return `${timer}${rounds}${finalPanel}${vote}${ex.panel?.(c, g) ?? ''}${entry}
        <h3>Ranking</h3>${ids.length ? ids.slice(0, 5).map((x, i) => `<div class="pl"><span>${i + 1}. ${esc(c.nm(x))}</span><b>+${ptsOf(def)[i]}${def.met === 'time' || def.met === 'count' || def.met === 'score' ? ` · ${esc(fmtVal(def, g.marks[x]))}` : ''}</b></div>`).join('') : '<p class="mute">Aún no hay resultados.</p>'}
        <div class="row">${btn('podio', `🏆 Registrar podio (${ptsOf(def).join('·')})`, 'pri', '', !canAward(def, g, ids))}${btn('reset', 'Reiniciar juego')}</div>
        ${ids.length && !canAward(def, g, ids) ? btn('earlyPodium', 'Cerrar con el ranking actual…') : ''}
        ${prize}
        <details class="mc"><summary>Guion para leer en voz alta</summary><p>${esc(mcLine(def))}</p></details>
        <details class="mute"><summary>Reglas completas · materiales · ajustes</summary><ol>${def.full.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><p><b>Materiales:</b> ${def.mat.map(esc).join(' · ')}</p><p><b>Peques:</b> ${esc(def.peques)}</p><p><b>Mayores:</b> ${esc(def.mayores)}</p><p><b>Tip:</b> ${esc(def.tip)}</p></details>`;
    },
    paso(c, g) {
      const own = ex.paso?.(c, g, def);
      if (own) return own;
      const ids = rank(def, g, (x) => !!c.room.players[x]);
      const top = ids.slice(0, 3).map((x) => c.nm(x));
      const podioDi = top.length ? `El podio es: ${top.map((n, i) => `${['primero', 'segundo', 'tercero'][i]} ${n}`).join(', ')}. ¡Un aplauso!` : '¡Un aplauso para todos!';
      const turn = g.turn ?? 0, total = g.rounds?.length ?? 0;
      const pts = ptsOf(def).join('·');
      if (g.vote?.open) return { ahora: 'Votación abierta', accion: { a: 'vclose' }, sigue: 'Cerrar la votación', texto: def.vote && !g.voted ? `Los 3 más votados suman +${def.vote}.` : 'Se cierra y la TV deja de mostrar votos.', di: 'Último aviso: ¡voten ya en su celular!', luego: 'Registrar el podio' };
      if (g.done) {
        if (!g.part) return { ahora: 'Podio registrado', accion: { a: 'part' }, sigue: 'Sumar la participación', texto: `+${mult(def)} a quienes jugaron y no entraron al podio.`, di: '¡Y gracias a todos los que jugaron! Cada quien se lleva su puntito de participación.', luego: 'Pasar al siguiente juego' };
        return { ahora: 'Juego terminado', accion: 'next' };
      }
      if (g.ph === 'run') return { ahora: def.met === 'elim' || def.met === 'order' ? 'En juego' : 'Corre el tiempo', reloj: g.ends, espera: 'Corre el tiempo…', sigue: 'Anotar el resultado', texto: 'Cuando suene el tiempo, anota la marca de quien jugó.', di: '¡Ya! Tienen el tiempo corriendo.', avance: total ? [Math.min(turn + 1, total), total] : undefined };
      const names: string[] = [...(g.finalists ?? c.ids())];
      const slots = finalSlots(def, g, ids, names);
      const duration = g.finalists && def.n === 10 ? 20 : def.timer;
      const can = canAward(def, g, ids);
      const cur: string[] = g.rounds?.[turn]?.filter((id: string) => c.room.players[id]) ?? [];
      const captured = def.met === 'order' ? cur.filter((id) => g.order.includes(id)).length : def.met === 'elim' ? cur.filter((id) => g.out.includes(id)).length : cur.filter((id) => Number.isFinite(g.marks[id])).length;
      const podio = (ahora: string): Paso => ({ ahora, accion: { a: 'podio' }, sigue: 'Registrar el podio', texto: `Se suman ${pts} puntos y la TV muestra el podio.`, di: podioDi, luego: 'Sumar la participación' });
      if (g.finalists) {
        if (duration && g.ph === 'idle' && !ids.length) return { ahora: 'Gran final', accion: { a: 'timer', v: String(duration) }, sigue: `Cronómetro de ${duration} s`, texto: 'La TV muestra el reloj.', di: `Gran final: ${g.finalists.map((x: string) => c.nm(x)).join(', ')}. En sus marcas… ¡ya!`, luego: 'Anotar las marcas y registrar el podio' };
        return podio(can ? 'Final · lista para cerrar' : 'Final · anota los resultados');
      }
      if (def.group && !g.rounds) return { ahora: 'Antes de empezar', accion: { a: 'rounds' }, sigue: `Armar rondas de ${def.group}`, texto: 'Reparte a todos en grupos mezclando edades.', di: 'Vamos a armar grupos mezclando edades. Cuando oigan su nombre, pasan a la pista.', luego: duration ? 'Cronómetro del primer grupo' : 'Llamar al primer grupo' };
      if (g.rounds) {
        const di = `Grupo ${turn + 1}, a la pista: ${cur.slice(0, 6).map((x) => c.nm(x)).join(', ')}.`;
        if (turn >= total) return slots.length ? { ahora: 'Clasificatorias terminadas', accion: { a: 'final' }, sigue: 'Llamar a la final', texto: 'Los mejores de cada grupo juegan la gran final.', di: 'Se acabaron las clasificatorias. Pasan a la gran final los mejores de cada grupo.', luego: 'Anotar la final' } : podio('Turnos terminados');
        if (duration && g.ph === 'idle' && !captured) return { ahora: `Grupo ${turn + 1} de ${total}`, accion: { a: 'timer', v: String(duration) }, sigue: `Cronómetro de ${duration} s`, texto: 'La TV muestra el reloj del grupo.', di: `${di} En sus marcas… ¡ya!`, luego: 'Anotar las marcas', avance: [turn + 1, total] };
        const last = turn + 1 === total;
        return { ahora: `Grupo ${turn + 1} de ${total}${captured ? ` · ${captured} anotados` : ''}`, accion: { a: 'turn', v: String(turn + 1) }, sigue: last ? 'Cerrar el último turno' : `Llamar al grupo ${turn + 2}`, texto: last ? 'Terminan los turnos y se arma la final.' : 'La TV pasa al siguiente grupo.', di: last ? '¡Último grupo listo! Un aplauso para todos.' : `Gracias, grupo ${turn + 1}. Grupo ${turn + 2}, ¡a la pista!`, luego: last ? (slots.length ? 'Llamar a la final' : 'Registrar el podio') : `Grupo ${turn + 3 <= total ? turn + 3 : 'final'}`, avance: [turn + 1, total] };
      }
      if (def.met === 'elim' && !g.alive.length && !g.out.length) return { ahora: 'Antes de empezar', accion: { a: 'begin' }, sigue: 'Empezar: todos en pie', texto: 'Anota quién va quedando fuera.', di: 'Todos de pie. Quien se mueva, hable o se ría, sale.', luego: 'Anotar eliminados' };
      if (slots.length && ids.length >= slots.length && !(duration && g.ph === 'idle' && ids.length < slots.length)) return { ahora: 'Clasificatoria', accion: { a: 'final' }, sigue: 'Llamar a la final', texto: 'Pasan a la final los mejores de la clasificatoria.', di: `Pasan a la gran final: ${slots.map((s) => c.nm(s.selected)).filter(Boolean).join(', ')}.`, luego: 'Anotar la final' };
      if (duration && g.ph === 'idle') return { ahora: 'Siguiente intento', accion: { a: 'timer', v: String(duration) }, sigue: `Cronómetro de ${duration} s`, texto: 'La TV muestra el reloj.', di: 'En sus marcas… ¡listos… ya!', luego: 'Anotar la marca y registrar el podio' };
      return podio(can ? 'Lista para cerrar' : 'Anota los resultados');
    },
    act(c, g, a, v) {
      if (a === 'reopen' && g.done && g.edition != null) {
        const entries = c.room.ledger.filter(e => !e.void && e.game === id && e.edition === g.edition);
        if (!window.confirm(`¿Reabrir el resultado? Se retirarán ${entries.length} movimientos del juego. Revisa las marcas y vuelve a registrar el podio.`)) return;
        for (const entry of entries) c.revokeEntry(entry.id);
        g.done = false; g.pod = []; g.part = false; g.given = false;
        c.newRound();
        return c.push();
      }
      if (g.done && !['prize', 'given', 'part', 'reset'].includes(a)) return;
      if (ex.act?.(c, g, a, v)) return c.push();
      const ids = () => rank(def, g, (x) => !!c.room.players[x]);
      if (a.startsWith('pick:') || a === 'final') {
        const slots = finalSlots(def, g, ids(), c.ids());
        if (a !== 'final') {
          const slot = slots.find(s => s.key === a.slice(5));
          if (slot && (!v || slot.eligible.includes(v))) (g.picks ??= {})[slot.key] = v;
        } else if (slots.length && slots.every(s => s.eligible.includes(s.selected))) {
          const finalists = slots.map(s => s.selected);
          if (new Set(finalists).size !== finalists.length) return;
          g._heats = { rounds: g.rounds, turn: g.turn, marks: g.marks, order: g.order, alive: g.alive, out: g.out };
          g.heatParticipants = [...new Set([...participants(g), ...finalists])];
          Object.assign(g, { finalists, rounds: null, turn: 0, marks: {}, order: [], out: [], alive: def.met === 'elim' ? finalists.slice() : [], ph: 'idle' });
        }
        return c.push();
      }
      if (g.finalists && (a === 'rounds' || (a === 'ord' || a === 'out') && !g.finalists.includes(v) || a.startsWith('m:') && !g.finalists.includes(a.slice(2)))) return;
      if (a.startsWith('m:')) { const id = a.slice(2), n = parseFloat(v); if (v === '' || Number.isNaN(n)) delete g.marks[id]; else g.marks[id] = Math.max(0, n); return c.push(); }
      switch (a) {
        case 'backHeats':
          if (g._heats && !g.done && ((!g.order.length && !g.out.length && !Object.keys(g.marks).length) ||
            window.confirm('¿Descartar los resultados de esta final y recuperar las clasificatorias?'))) {
            Object.assign(g, g._heats, { _heats: null, finalists: null, heatParticipants: [], ph: 'idle' });
            c.newRound();
          }
          break;
        case 'rounds': if (!g.rounds && c.ids().length) { g.rounds = makeRounds(c, def.group ?? 5); g.turn = 0; } break;
        case 'norounds': g.picks = {}; g.rounds = null; g.turn = 0; break;
        case 'assignLate': {
          if (!def.group || !g.rounds || g.done) break;
          const assigned = new Set<string>(g.rounds.flat());
          const firstAvailable = Math.min((g.turn ?? 0) + 1, g.rounds.length);
          for (const id of c.ids().filter(id => !assigned.has(id))) {
            // No cambiar los grupos que ya jugaron ni el que está en pista.
            const open = g.rounds.find((r: string[], i: number) => i >= firstAvailable && r.length < def.group!);
            if (def.met === 'elim' && (g.alive.length || g.out.length) && !g.alive.includes(id) && !g.out.includes(id)) {
              g.alive.push(id);
            }
            if (open) open.push(id);
            else g.rounds.push([id]);
          }
          break;
        }
        case 'turn': {
          const target = Number(v);
          if (g.rounds && Number.isInteger(target) && target >= 0 && target <= g.rounds.length && Math.abs(target - (g.turn ?? 0)) === 1) {
            g.turn = target;
            if (g.ph === 'run' || g.ph === 'time') g.ph = 'idle';
          }
          break;
        }
        case 'timer': g.total = (+v || def.timer || 30) * 1000; g.ends = c.now() + g.total; g.ph = 'run'; sfx.tick(); break;
        case 'tstop': g.ph = 'idle'; break;
        case 'ord': if (!g.order.includes(v)) g.order.push(v); break;
        case 'unord': g.order.pop(); break;
        case 'begin': g.alive = g.finalists?.slice() ?? c.ids(); g.out = []; break;
        case 'out': if (g.alive.length <= 1 || !g.alive.includes(v)) break; g.alive = g.alive.filter((x: string) => x !== v); if (!g.out.includes(v)) g.out.push(v); sfx.bad(); break;
        case 'unout': { const x = g.out.pop(); if (x) g.alive.push(x); break; }
        case 'podio': if (canAward(def, g, ids())) registerPodium(c, g, def, ids()); break;
        case 'earlyPodium': {
          const ranking = ids();
          if (!ranking.length || canAward(def, g, ranking)) break;
          const places = ranking.slice(0, 5).map((pid, i) => `${place(i)} ${c.nm(pid)} (+${ptsOf(def)[i]})`).join('\n');
          if (window.confirm(`¿Terminar ahora y premiar en este orden?\n\n${places}`)) registerPodium(c, g, def, ranking);
          break;
        }
        case 'part': if (g.done) registerParticipation(c, g, def, g.pod); break;
        case 'reset': c.newRound(); Object.assign(g, baseInit(), { prize: g.prize, edition: c.room.rk }); break;
        case 'prize': g.prize = v.slice(0, 60); break;
        case 'given': g.given = !g.given; break;
        case 'vopen': g.vote = { open: true }; g._v = {}; g.tally = {}; break;
        case 'vclose': {
          g.vote = { open: false };
          if (def.vote && !g.voted && Object.keys(g.tally).length) {
            Object.entries<number>(g.tally).sort((x, y) => y[1] - x[1]).slice(0, 3).forEach(([id]) => { g.marks[id] = (g.marks[id] ?? 0) + def.vote!; });
            g.voted = true;
          }
          break;
        }
      }
      c.push();
    },
    tv(g, v) {
      const ids = rank(def, g, (x) => !!v.pub.players[x]);
      const right = ringHtml(g, v);
      const main = ex.tv?.(g, v);
      let body: string;
      if (g.done) body = podiumBlock(def, g, v.pub.players);
      else if (g.finalists) body = `<section class="heat-board final-board"><h2>Finalistas</h2><div class="heat-names">${g.finalists.map((id: string) => `<span>${esc(v.pub.players[id]?.n)}</span>`).join('')}</div>${ids.length ? rankList(def, g, v, ids) : ''}</section>`;
      else if (g.vote?.open) body = voteBars(g, v);
      else if (main !== undefined) body = main;
      else if (g.rounds) body = `<div class="est-split">${stepsBlock(def, 'compact')}${roundsGrid(g, v)}</div>`;
      else if (ids.length) body = `<div class="est-split">${stepsBlock(def, 'compact')}<div class="rks"><h3>${def.met === 'elim' ? 'Siguen en pie' : 'Ranking en vivo'}</h3>${rankList(def, g, v, ids)}</div></div>`;
      else body = stepsBlock(def);
      return `<div class="est">${estHead(def, right)}<div class="est-b" data-fit>${body}</div><div class="est-f">🏆 ${esc(def.win)}</div></div>`;
    },
    play(g, v) {
      const me = v.pub.players[v.me], cat = me?.c;
      const ids = g.done ? g.pod : rank(def, g, (x) => !!v.pub.players[x]), k = ids.indexOf(v.me);
      const ri = g.rounds ? g.rounds.findIndex((r: string[]) => r.includes(v.me)) : -1;
      const adapt = cat === 'Peques' ? ['🧒 Para peques', def.peques] : cat === 'Sabios' ? ['🌟 Para mayores', def.mayores] : ['💡 Tip', def.tip];
      let top = '';
      if (!g.done && g.ph === 'run') top = `<div class="ph-timer"><span class="cds" data-until="${g.ends}"></span><small>segundos</small></div>`;
      else if (!g.done && g.ph === 'time') top = `<div class="ph-timer end">¡TIEMPO!</div>`;
      const my = g.done && k >= 0 && k < 5 ? `<div class="mine gold pop">${['🥇', '🥈', '🥉', '🏅', '🏅'][k]} ¡Quedaste ${place(k)}! <b>+${ptsOf(def)[k]}</b></div>`
        : g.done ? `<div class="mine">Juego terminado${g.part && participants(g).includes(v.me) ? ` · +${mult(def)} por participar` : ''}</div>`
        : ex.hideEntry ? ''   // los juegos con parte digital propia muestran su estado por su cuenta
        : g.marks[v.me] != null ? `<div class="mine">Tu marca: <b>${esc(fmtVal(def, g.marks[v.me]))}</b>${k >= 0 ? ` · lugar #${k + 1}` : ''}</div>`
        : def.met === 'elim' && g.out.includes(v.me) ? `<div class="mine out">Quedaste fuera · ¡gracias por jugar!</div>`
        : def.met === 'order' && k >= 0 ? `<div class="mine">Vas en el lugar <b>#${k + 1}</b></div>` : '';
      const turn = g.turn ?? 0;
      const round = g.finalists && !g.done ? `<div class="heat-ticket ${g.finalists.includes(v.me) ? 'active' : ''}"><small>Final</small><strong>${g.finalists.includes(v.me) ? '¡Juegas la final!' : 'Juegan los finalistas'}</strong></div>` : ri >= 0 && !g.done ? `<div class="heat-ticket ${ri === turn ? 'active' : ''}">
        <small>Tu turno · ${ri + 1} de ${g.rounds.length}</small><strong>${ri < turn ? 'Tu grupo ya pasó' : ri === turn ? '¡Te toca jugar!' : ri === turn + 1 ? 'Prepárate, sigues tú' : `Van en el turno ${turn + 1}`}</strong>
        <span>${g.rounds[ri].filter((x: string) => x !== v.me).map((x: string) => esc(v.pub.players[x]?.n ?? '')).join(' · ')}</span></div>` : g.rounds && !g.done ? '<div class="heat-ticket"><strong>Esperando turno</strong><span>El anfitrión puede incorporarte a una ronda.</span></div>' : '';
      let vote = '';
      if (!g.done && g.vote?.open) {
        const sel = v.local.myv;
        vote = `<h3>🗳️ ¿Cuál te gustó más?</h3><div class="votes-ph">${Object.entries(v.pub.players).filter(([id]) => id !== v.me).sort((a, b) => a[1].n.localeCompare(b[1].n)).map(([id, p]) => sbtn('vote', esc(p.n), id, sel === id ? 'sel' : '', '', 'myv')).join('')}</div>`;
      }
      const special = g.done ? '' : ex.play?.(g, v);
      return `<div class="ph-card"><div class="ph-h"><span class="ph-n">${pad2(def.n)}</span><div><h2>${def.icon} ${esc(def.name)}</h2><small>${esc(def.fmt)} · ${ptsOf(def).join('·')}</small></div></div>
        ${top}${my}${round}${vote}${special ?? `<div class="steps-ph">${def.steps.map(([e, t]) => `<div class="stp"><span>${e}</span><p>${esc(t)}</p></div>`).join('')}</div>`}
        <div class="adapt"><b>${adapt[0]}:</b> ${esc(adapt[1])}</div></div>`;
    },
    mount(root, g, v) {
      if (v.role === 'tv' && g.ph === 'time') sfx.bells();
      ex.mount?.(root, g, v);
    },
    raw: ex.raw,
  };
  return game;
}

/** Estaciones sin parte digital propia (las que tienen una la agregan en su archivo). */
export const PLAIN_IDS = [1, 2, 3, 6, 7, 8, 9, 10, 15, 16, 17, 18, 19, 20];
export const plainStations = PLAIN_IDS.map((n) => makeStation(DEFS.find((d) => d.n === n)!));

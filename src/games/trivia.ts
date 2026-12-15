import { esc, ACOL, ASHP, shuffle } from '../shared/util';
import { sfx } from '../shared/audio';
import { confetti } from '../shared/fx';
import { TRIVIA } from './data';
import { btn, sbtn, cd } from './helpers';
import { triviaTv } from './trivia-tv';
import type { Game, HostCtx, Paso } from './types';

const TOTAL = 20000;
function answerPoints(g: any, left: number, total: number) {
  return Math.round((500 + 500 * Math.min(1, Math.max(0, left) / total)) * (!g.guia && TRIVIA[g.ri].x2 ? 2 : 1));
}
function correctAnswer(c: HostCtx, g: any, action: string, value: string) {
  const [, index, id] = action.split(':');
  const question = g._history?.[index];
  const answer = question?.answers[id], choice = Number(value);
  if (!answer || !c.room.players[id] || !Number.isInteger(choice) || choice < 0 || choice >= question.cur.a.length || answer.a === choice) return;
  const wasRight = answer.a === question.right;
  const isRight = choice === question.right;
  const points = answerPoints({ guia: g.guia, ri: question.ri }, answer.left, question.total);
  const delta = (Number(isRight) - Number(wasRight)) * points;
  answer.a = choice;
  if (g.guia) {
    const total = (g._tot[id] ?? 0) + delta;
    if (total > 0) g._tot[id] = total;
    else delete g._tot[id];
    g.tot = { ...g._tot };
    g.top = Object.keys(g._tot).sort((a, b) => g._tot[b] - g._tot[a]);
  } else if (delta) c.award(id, delta, 'Corrección de trivia');
  let streak = g._initialStreaks?.[id] ?? 0;
  for (const item of g._history) streak = item.answers[id]?.a === item.right ? streak + 1 : 0;
  (g.streaks ??= {})[id] = streak;
  if (g.ph === 'rev' && question.qi === g.qi) {
    g.dist[g.choices[id]]--; g.dist[choice]++;
    g._ans[id].a = choice; g.choices[id] = choice;
    g.earned[id] = isRight ? points : 0;
  }
}
function correctionPanel(c: HostCtx, g: any) {
  if (!g._history?.length) return '';
  return '<details data-corrections><summary>Corregir respuestas reveladas</summary>' + g._history.map((item: any, i: number) =>
    `<fieldset><legend>${item.qi + 1}. ${esc(item.cur.q)}</legend>${Object.entries<any>(item.answers).filter(([id]) => c.room.players[id]).map(([id, answer]) =>
      `<label>${esc(c.nm(id))}<select data-a="correct:${i}:${esc(id)}">${item.cur.a.map((a: string, j: number) => `<option value="${j}" ${answer.a === j ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>`
    ).join('') || 'Sin respuestas registradas'}</fieldset>`).join('') + '</details>';
}
function next(c: any, g: any) {
  const R = TRIVIA[g.ri];
  g.qi++;
  if (g.qi >= R.q.length) { g.ph = 'end'; g.top = Object.keys(g._tot).sort((a, b) => g._tot[b] - g._tot[a]); c.push(); return; }
  const [q, a] = R.q[g.qi], idx = shuffle([0, 1, 2, 3].slice(0, a.length));
  g.cur = { q, a: idx.map((i) => a[i]) }; g._c = idx.indexOf(0);
  g._ans = {}; g.received = {}; g.choices = {}; g.earned = {}; g.answered = 0; g.dist = null; g.right = -1;
  g.ph = 'q'; g.total = g.duration ?? TOTAL; g.ends = c.now() + g.total;
  c.newRound(); sfx.tone(523, .15); c.push();
}
function reveal(c: any, g: any) {
  if (g.ph !== 'q') return;
  g.ph = 'rev'; g.right = g._c; g.dist = [0, 0, 0, 0];
  g.choices = {};
  const streaks: Record<string, number> = {};
  if (!g._history?.length) g._initialStreaks = { ...g.streaks };
  (g._history ??= []).push({ qi: g.qi, ri: g.ri, cur: g.cur, right: g._c, total: g.total, answers: JSON.parse(JSON.stringify(g._ans)) });
  for (const [id, a] of Object.entries<any>(g._ans)) {
    g.dist[a.a]++;
    g.choices[id] = a.a;
    if (a.a === g._c) {
      const pts = answerPoints(g, a.left, g.total);
      streaks[id] = (g.streaks?.[id] ?? 0) + 1;
      (g.earned ??= {})[id] = pts;
      if (g.guia) { g._tot[id] = (g._tot[id] ?? 0) + pts; g.tot[id] = g._tot[id]; } else c.award(id, pts, 'Trivia');
    }
  }
  g.streaks = streaks;
  // La selección del celular pertenece a esta pregunta hasta que empiece la siguiente.
  c.push();
}

export const base = (ri: number, guia: number) => ({ ri, guia, qi: -1, ph: 'idle', cur: null, answered: 0, ends: 0, total: TOTAL, dist: null, right: -1, _ans: {}, _c: 0, _tot: {}, tot: {}, top: [], done: false, part: false });
export const trivia: Game = {
  id: 'trivia', name: 'Trivia navideña', icon: '🧠', theme: 'aurora', blurb: 'Pregunta con 4 opciones, gana el más rápido',
  persist: ['ans'],
  init: () => base(0, 0),
  onMsg(c, g, pid, m) {
    if (m.t !== 'ans' || g.ph !== 'q' || pid in g._ans) return;
    const left = g.ends - c.now();
    if (left <= 0) return reveal(c, g);
    if (!Number.isInteger(m.v) || m.v < 0 || m.v >= g.cur.a.length) return;
    g._ans[pid] = { a: m.v, left };
    if (g.guia) (g._played ??= {})[pid] = true;
    (g.received ??= {})[pid] = true;
    g.answered = Object.keys(g._ans).length;
    if (g.answered >= c.ids().length) reveal(c, g); else c.push();
  },
  tick(c, g) { if (g.ph === 'q' && c.now() > g.ends) reveal(c, g); },
  paso(c, g): Paso {
    const R = TRIVIA[g.ri], n = R.q.length, last = g.qi + 1 >= n;
    if (g.ph === 'q') return { ahora: `Pregunta ${g.qi + 1} de ${n}`, reloj: g.ends, accion: { a: 'reveal', label: 'Revelar respuesta' }, sigue: 'Revelar la respuesta', texto: 'La TV marca la correcta y actualiza el marcador.', di: '¡Últimos segundos! Ya casi se acaba el tiempo.', luego: last ? 'resultado de la ronda' : `pregunta ${g.qi + 2} de ${n}`, auto: 'Se revela sola si todos contestan o cuando el reloj llegue a cero.', avance: [g.qi + 1, n] };
    if (g.ph === 'rev') return { ahora: `Respuesta de la ${g.qi + 1}`, accion: { a: 'next', label: last ? 'Ver el resultado' : 'Siguiente pregunta' }, sigue: last ? 'Terminar la ronda' : `Pregunta ${g.qi + 2} de ${n}`, texto: last ? 'La TV muestra los mejores de la ronda.' : 'La TV muestra la pregunta y empieza el reloj.', di: last ? '¡Se acabaron las preguntas! Veamos quién ganó.' : `La respuesta era ${g.cur.a[g.right]}. ¡Un aplauso a quienes acertaron! Va la siguiente.`, avance: [g.qi + 1, n] };
    if (g.ph === 'end') return { ahora: 'Ronda terminada', accion: 'next', avance: [n, n] };
    return { ahora: 'Lista para empezar', accion: { a: 'next', label: 'Primera pregunta' }, sigue: 'Primera pregunta', texto: 'La TV la muestra y corre el reloj.', di: `Trivia: ${n} preguntas. Entre más rápido aciertan, más puntos. ¡Celulares listos!`, luego: 'Revelar la respuesta' };
  },
  panel(c, g) {
    const R = TRIVIA[g.ri];
    return `<div class="row"><select data-a="round">${TRIVIA.map((r, i) => `<option value="${i}" ${i === g.ri ? 'selected' : ''}>${esc(r.r)} (${r.q.length})</option>`).join('')}</select>${btn('start', 'Empezar ronda')}</div>
    <label class="trivia-pace">Tiempo por pregunta <select data-a="duration" ${g.ph === 'q' ? 'disabled' : ''}>${[15,20,30,45].map(s => `<option value="${s}" ${s * 1000 === (g.duration ?? TOTAL) ? 'selected' : ''}>${s} segundos</option>`).join('')}</select></label>
    <p class="big">${g.ph === 'q' ? `Pregunta ${g.qi + 1}/${R.q.length}` : g.ph === 'rev' ? 'Respuesta revelada' : g.ph === 'end' ? 'Ronda terminada' : 'Lista'}</p>
    ${g.cur && g.ph !== 'idle' && g.ph !== 'end' ? `<p><b>${esc(g.cur.q)}</b></p>${g.cur.a.map((a: string, i: number) => `<div class="opt" style="background:${ACOL[i]}">${ASHP[i]} ${esc(a)}${i === g._c ? ' ✓' : ''}</div>`).join('')}<p>Respondieron: ${g.answered} de ${c.ids().length}</p>` : ''}
    <div class="row">${btn('next', g.qi < 0 ? 'Primera pregunta' : 'Siguiente pregunta', 'pri', '', g.ph === 'q' || g.ph === 'end')}${btn('reveal', 'Revelar ya', '', '', g.ph !== 'q')}</div>${correctionPanel(c,g)}`;
  },
  act(c, g, a, v) {
    if (a.startsWith('correct:')) { correctAnswer(c, g, a, v); return c.push(); }
    if (a === 'duration') {
      if (g.ph !== 'q' && [15,20,30,45].includes(+v)) g.duration = +v * 1000;
      return c.push();
    }
    if (a === 'round') { g.ri = +v; return c.push(); }
    if (a === 'start') Object.assign(g, base(g.ri, g.guia), { streaks: {}, choices: {}, _played: {} });
    if (a === 'next') return next(c, g);
    if (a === 'reveal') return reveal(c, g);
    c.push();
  },
  tv: triviaTv,
  play(g, v) {
    const mine = v.local.mine as number | undefined;
    if (g.ph === 'q' && g.received?.[v.me]) return `<div class="vote-ticket" role="status"><small>Pregunta ${g.qi + 1}</small><h2>Respuesta recibida</h2>${mine != null ? `<p>${ASHP[mine]} ${esc(g.cur.a[mine])}</p>` : ''}<span>${g.answered} de ${Object.keys(v.pub.players).length} han respondido</span></div>`;
    if (g.ph === 'q') return `<p class="mute">Pregunta ${g.qi + 1} · ${cd(g.ends)} s</p><h2>${esc(g.cur.q)}</h2>
      <div class="ans ${mine != null ? 'lock' : ''}">${g.cur.a.map((a: string, i: number) => sbtn('ans', `<span class="sh">${ASHP[i]}</span>${esc(a)}`, i, mine === i ? 'sel' : '', `background:${ACOL[i]}`, 'mine', mine != null)).join('')}</div>
      ${mine != null ? '<p class="pop">¡Respuesta enviada! Mira la pantalla.</p>' : ''}`;
    if (g.ph === 'rev') {
      const my = g.choices ? g.choices[v.me] : mine, ok = my === g.right;
      if (ok) setTimeout(() => confetti(100), 50);
      return ok ? `<div class="huge pop hit-title">¡Correcto!</div><p class="answer-name">${esc(g.cur.a[g.right])}</p><p class="pop">+${g.earned?.[v.me] ?? v.pub.players[v.me]?.last ?? 0} puntos de trivia</p>${g.streaks?.[v.me] > 1 ? `<p class="trivia-streak">${g.streaks[v.me]} aciertos seguidos</p>` : ''}`
        : my != null ? `<div class="huge shake">Casi…</div><p>Era: <b>${esc(g.cur.a[g.right])}</b></p>`
        : `<div class="huge">¡Uy!</div><p>No alcanzaste a contestar. Era: <b>${esc(g.cur.a[g.right])}</b></p>`;
    }
    return `<div class="huge pop">🧠</div><h2>${g.ph === 'end' ? '¡Fin de la ronda!' : 'Prepárate para la trivia…'}</h2>`;
  },
};

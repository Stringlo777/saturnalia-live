// Juegos de la guía que tienen una parte digital propia: la tarjeta de bingo en el celular, la caja fuerte de medianoche,
// el botón «¡IO!» de «Atínale a la canción» y el hielo del baile congelado. Todos usan el motor de estaciones
// (rondas, podio 10·7·5·3·3, premio) y solo agregan lo que es distinto.
import { esc, rng, shuffle, pick } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn, sbtn } from './helpers';
import { BINGO_BUSCAR, BINGO_RETOS, CANCIONES_G, DEFS, GRINCH, RETOS_BAILE } from './guia';
import { makeStation, rankList, roundsGrid, stepsBlock } from './estacion';
import type { Game, View } from './types';

const def = (n: number) => DEFS.find((d) => d.n === n)!;
const hash = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const store = {
  get: (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set: (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
};

// ---------- 04 · Bingo humano: tarjeta digital de 4×4 en cada celular ----------
const LINES = [...Array(4)].flatMap((_, i) => [[0, 1, 2, 3].map((j) => i * 4 + j), [0, 1, 2, 3].map((j) => j * 4 + i)]).concat([[0, 5, 10, 15], [3, 6, 9, 12]]);
/** Casillas de mini reto: toda fila, columna y diagonal lleva 2 de buscar y 2 retos. */
const RETO_AT = [0, 1, 6, 7, 10, 11, 12, 13];
const cardOf = (pid: string) => {
  const r = rng(hash(pid)), buscar = shuffle(BINGO_BUSCAR, r), retos = shuffle(BINGO_RETOS, r);
  return Array.from({ length: 16 }, (_, i) => { const reto = RETO_AT.includes(i); return { reto, t: (reto ? retos : buscar).pop()! }; });
};
const hasLine = (m: boolean[]) => LINES.some((l) => l.every((i) => m[i]));
const bingoKey = (g: any, v: View) => `bingo-an-${v.pub.code}-${v.me}${g.edition ? '-' + g.edition : ''}`;

export const bingo: Game = makeStation(def(4), {
  hideEntry: true,
  init: () => ({ claims: [], rej: [] }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'bingo' || g.order.includes(pid) || g.claims.includes(pid)) return;
    g.claims.push(pid); g.rej = g.rej.filter((x: string) => x !== pid); sfx.tone(988, .3, 'square', .12); c.push();
  },
  panel: (c, g) => `<h3>Bingos por validar</h3>${g.claims.length ? g.claims.map((id: string) => `<div class="pl"><span>🔔 ${esc(c.nm(id))}</span><span class="row">${btn('bok', '✓ Válido', 'gold', id)}${btn('bno', '✗ No', '', id)}</span></div>`).join('') : '<p class="mute">Nadie ha cantado bingo todavía. Para validar: que presente a una persona que firmó y repitan un reto de su línea.</p>'}`,
  act(c, g, a, v) {
    if (a === 'bok') { g.claims = g.claims.filter((x: string) => x !== v); if (!g.order.includes(v)) { g.order.push(v); c.bcast({ t: 'party' }); } sfx.good(); return true; }
    if (a === 'bno') { g.claims = g.claims.filter((x: string) => x !== v); if (!g.rej.includes(v)) g.rej.push(v); sfx.bad(); return true; }
    return false;
  },
  tv: (g, v) => {
    const d = def(4);
    const claims = g.claims.map((id: string) => `<div class="ticker pop">🔔 <b>${esc(v.pub.players[id]?.n ?? '')}</b> canta ¡FELIZ AÑO! · esperando al juez…</div>`).join('');
    const ids = g.order.filter((x: string) => v.pub.players[x]);
    return `<div class="est-split">${stepsBlock(d, 'compact')}<div class="rks"><h3>Bingos válidos</h3>${claims}${ids.length ? rankList(d, g, v, ids) : claims ? '' : '<p class="mute big">Todavía nadie…<br>¡a buscar gente y cumplir retos!</p>'}</div></div>`;
  },
  play(g, v) {
    const card = cardOf(v.me), key = bingoKey(g, v);
    const m: boolean[] = v.local.ban ?? (v.local.ban = store.get(key) ?? Array(16).fill(false));
    const k = g.order.indexOf(v.me), line = hasLine(m);
    const state = k >= 0 ? `<div class="mine gold pop">🎉 ¡Bingo válido! Lugar <b>#${k + 1}</b></div>`
      : g.claims.includes(v.me) ? `<div class="mine">⏳ Ve con el juez y lleva a alguien de tu línea…</div>`
      : g.rej.includes(v.me) ? `<div class="mine out">El juez dice que aún no · sigue completando casillas</div>` : '';
    return `${state}<div class="bkey"><span>🔎 Encuentra a alguien que…</span><span class="bk-reto">⚡ Hagan juntos…</span></div><div class="bgrid">${card.map(({ t, reto }, i) => `<button class="bc ${reto ? 'bc-reto' : ''} ${m[i] ? 'on' : ''} ${line && LINES.some((l) => l.includes(i) && l.every((j) => m[j])) ? 'win' : ''}" data-i="${i}" aria-pressed="${m[i]}" aria-label="${reto ? 'Reto' : 'Buscar'}: ${esc(t)}"><small aria-hidden="true">${reto ? '⚡' : '🔎'}</small>${m[i] ? '<em aria-hidden="true">✓</em>' : ''}<span>${esc(t)}</span></button>`).join('')}</div>
      <p class="mute">Una persona distinta por casilla; tócala al cumplirla. ${m.filter(Boolean).length}/16</p>
      ${line && k < 0 ? `<button class="pri bingo-btn" data-s="bingo" ${g.claims.includes(v.me) ? 'disabled' : ''}>🥂 ¡FELIZ AÑO!</button>` : ''}`;
  },
  mount(root, g, v) {
    const key = bingoKey(g, v);
    root.querySelectorAll<HTMLElement>('.bc').forEach((el) => {
      el.onclick = () => { const m: boolean[] = v.local.ban; const i = +el.dataset.i!; m[i] = !m[i]; store.set(key, m); navigator.vibrate?.(15); v.rerender(); };
    });
  },
});

// ---------- 05 · Baile congelado: el hielo llega a todas las pantallas ----------
export const congelado: Game = makeStation(def(5), {
  init: () => ({ frz: false, ch: '', auto: false, _next: 0 }),
  tick(c, g) {
    if (!g.auto || c.now() < g._next) return;
    g.frz = !g.frz; g.ch = g.frz ? pick(RETOS_BAILE) : ''; g._next = c.now() + (g.frz ? 3500 + Math.random() * 2000 : 5000 + Math.random() * 7000);
    if (g.frz) sfx.bad(); else sfx.bells();
    c.push();
  },
  panel: (_c, g) => `<div class="row">${btn('freeze', '❄️ ¡CONGELA!', 'pri', '', g.frz)}${btn('music', '🎶 ¡Sigue la música!', 'gold', '', !g.frz)}${btn('auto', g.auto ? '⏸ Quitar modo automático' : '🎲 Modo automático (sorpresa)')}</div>
    <p class="mute">Estado: <b>${g.frz ? `❄️ congelados · ${esc(g.ch)}` : '🎶 bailando'}</b>. Toca el nombre de quien se mueva, hable o se ría para sacarlo.</p>`,
  act(c, g, a) {
    if (a === 'freeze') { g.frz = true; g.ch = pick(RETOS_BAILE); sfx.bad(); return true; }
    if (a === 'music') { g.frz = false; g.ch = ''; sfx.bells(); return true; }
    if (a === 'auto') { g.auto = !g.auto; g._next = c.now() + 3000; return true; }
    return false;
  },
  tv: (g, v) => {
    const d = def(5), alive = g.alive.filter((x: string) => v.pub.players[x]);
    const stage = g.frz ? `<div class="ice pop"><div class="ice-e">❄️</div><h2>¡CONGELADOS!</h2><p class="reto">${esc(g.ch)}</p></div>` : `<div class="dance"><div class="dance-e">💃</div><h2>¡A bailar como si ya fueran las 12!</h2></div>`;
    return `<div class="est-split">${stage}<div class="rks"><h3>${alive.length || g.out.length ? `Siguen en pie: ${alive.length}` : 'Todos a la pista'}</h3><div class="alive">${alive.map((id: string) => `<span class="chip">${esc(v.pub.players[id].n)}</span>`).join('')}</div>${stepsBlock(d, 'compact')}</div></div>`;
  },
  play: (g, v) => {
    const out = g.out.includes(v.me);
    if (out) return `<div class="mine out">❌ Quedaste fuera · ahora eres juez ayudante</div>`;
    return g.frz ? `<div class="ice-ph pop"><div class="huge">❄️</div><h2>¡CONGELADO!</h2><p class="big">${esc(g.ch)}</p><p>No te muevas, no hables, no te rías…</p></div>`
      : `<div class="dance-ph"><div class="huge">💃</div><h2>¡Baila!</h2><p>Como si ya fueran las 12. Cuando la pantalla se congele, ¡alto!</p></div>`;
  },
  mount: (_r, g, v) => { if (v.role === 'player' && g.frz && !g.out.includes(v.me)) navigator.vibrate?.([200, 80, 200]); },
});

// ---------- 12 · Caja fuerte de medianoche: caja fuerte con 4 pruebas ----------
export const grinch: Game = makeStation(def(12), {
  hideEntry: true,
  init: () => ({ go: false, _tr: {} }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'code' || !g.go || g.order.includes(pid)) return;
    const t = (g._tr[pid] ??= { n: 0, until: 0 });
    if (c.now() < t.until) return c.to(pid, { t: 'gno', s: Math.ceil((t.until - c.now()) / 1000) });
    if (String(m.v).trim() === GRINCH.code) { g.order.push(pid); sfx.bells(); c.to(pid, { t: 'gok' }); return; }
    t.n++; const s = Math.min(2 + 2 * t.n, 12); t.until = c.now() + s * 1000; c.to(pid, { t: 'gno', s });
  },
  panel: (_c, g) => `<div class="row">${btn('ggo', g.go ? '✓ Pruebas abiertas' : '🔓 ¡YA! Mostrar las pruebas', 'pri', '', g.go)}</div>
    <p class="mc">🔐 Solución (solo moderación): <b>${GRINCH.code.split('').join(' – ')}</b> · ${GRINCH.tests.map((t, i) => `${i + 1}) ${t.t}`).join(' · ')}. Tras un código mal puesto, hay una pausa creciente de 4 a 12 s.</p>`,
  act(c, g, a) { if (a === 'ggo') { g.go = true; sfx.count(0); c.bcast({ t: 'party' }); return true; } return false; },
  tv(g, v) {
    const d = def(12), ids = g.order.filter((x: string) => v.pub.players[x]);
    return `<div class="est-split"><div class="safe ${g.go ? 'open' : ''}"><div class="safe-e">🔐</div><div class="digits">${GRINCH.code.split('').map(() => '<span>?</span>').join('')}</div><p class="big">${g.go ? '¡Resuelve las 4 pruebas en tu celular!' : 'Prepárense… la caja fuerte del Grinch'}</p></div>
      <div class="rks"><h3>Cajas abiertas</h3>${ids.length ? rankList(d, g, v, ids) : '<p class="mute big">Nadie la ha abierto…</p>'}${stepsBlock(d, 'compact')}</div></div>`;
  },
  play(g, v) {
    const k = g.order.indexOf(v.me);
    if (k >= 0) return `<div class="mine gold pop">🔓 ¡Abriste la caja fuerte! Lugar <b>#${k + 1}</b></div>`;
    if (!g.go) return `<div class="huge pulse">🔐</div><h2>Prepárate…</h2><p>Cuando el moderador diga «¡ya!», aparecen las 4 pruebas. Cada una da un dígito.</p>`;
    return `<div class="gtests">${GRINCH.tests.map((t, i) => `<div class="gt"><span class="gi">${t.icon}</span><div><b>${i + 1}. ${esc(t.t)}</b><p>${esc(t.q)}</p></div></div>`).join('')}</div>
      <div class="gcode"><input id="gc" inputmode="numeric" maxlength="4" pattern="[0-9]*" placeholder="· · · ·" autocomplete="off"><button class="pri" id="gb">Abrir</button></div><p id="gmsg" class="mute">Los 4 dígitos, en el orden de las pruebas.</p>`;
  },
  mount(root, _g, v) {
    const b = root.querySelector('#gb') as HTMLButtonElement | null, i = root.querySelector('#gc') as HTMLInputElement | null;
    if (!b || !i) return;
    const go = () => { if (i.value.length === 4) v.send({ t: 'code', v: i.value }); };
    b.onclick = go; i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  },
  raw(root, m) {
    const el = root.querySelector('#gmsg') as HTMLElement | null; if (!el) return;
    if (m.t === 'gno') { el.textContent = `Esa no es… espera ${m.s} s y revisa tus respuestas.`; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 600); sfx.bad(); }
  },
});

// ---------- 13 · Atínale a la canción: botón «¡IO!» ----------
export const cancion: Game = makeStation(def(13), {
  hideEntry: true,
  init: () => ({ si: -1, sp: 'idle', buz: '', lock: [], emo: '', title: '', _seq: shuffle(CANCIONES_G.map((_, i) => i)) }),
  onMsg(c, g, pid, m) {
    if (m.t !== 'buzz' || g.sp !== 'play' || g.buz || g.lock.includes(pid)) return;
    g.buz = pid; g.sp = 'buzz'; sfx.tone(988, .35, 'square', .15); c.push();
  },
  panel(c, g) {
    const cur = g.si >= 0 ? CANCIONES_G[g._seq[g.si]] : null;
    return `<div class="row">${btn('snext', g.si < 0 ? '▶ Primera canción' : '⏭ Siguiente canción', 'pri', '', g.si >= CANCIONES_G.length - 1 && g.sp !== 'rev' && g.sp !== 'idle')}${btn('sclue', '💡 Pista en emojis', '', '', g.sp !== 'play' && g.sp !== 'buzz')}${btn('sreveal', 'Revelar título', '', '', !cur || g.sp === 'rev')}</div>
      ${cur ? `<p class="big">Canción ${g.si + 1}/${CANCIONES_G.length}: <b>${esc(cur.t)}</b> ${cur.e}</p><p class="mute">DJ: pon los primeros 5 segundos${g.sp === 'buzz' ? '' : '; si nadie atina, deja sonar 5 más'}.</p>` : '<p class="mute">Pon la bocina y empieza.</p>'}
      ${g.sp === 'buzz' ? `<div class="judge"><b>🔔 ${esc(c.nm(g.buz))}</b> dice que se la sabe. ¿Acertó el título?<div class="row">${btn('sok', '✓ Acertó (+1 ficha)', 'gold')}${btn('sno', '✗ Falló', 'pri')}</div></div>` : ''}
      <p class="mute">Fichas: ${Object.entries<number>(g.marks).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) => `${esc(c.nm(id))} ${n}`).join(' · ') || '—'}</p>`;
  },
  act(c, g, a) {
    const cur = () => CANCIONES_G[g._seq[g.si]];
    if (a === 'snext') { if (g.si >= CANCIONES_G.length - 1 && g.sp !== 'idle' && g.sp !== 'rev') return true; g.si++; g.sp = 'play'; g.buz = ''; g.lock = []; g.emo = ''; g.title = ''; sfx.tone(660, .2); return true; }
    if (a === 'sclue' && g.si >= 0) { g.emo = cur().e; return true; }
    if (a === 'sreveal' && g.si >= 0) { g.sp = 'rev'; g.title = cur().t; return true; }
    if (a === 'sok' && g.buz) { g.marks[g.buz] = (g.marks[g.buz] ?? 0) + 1; g.sp = 'rev'; g.title = cur().t; sfx.good(); return true; }
    if (a === 'sno' && g.buz) { g.lock.push(g.buz); g.buz = ''; g.sp = 'play'; sfx.bad(); return true; }
    return false;
  },
  tv(g, v) {
    const d = def(13), ids = Object.keys(g.marks).filter((x) => v.pub.players[x]).sort((a, b) => g.marks[b] - g.marks[a]);
    const who = g.buz ? esc(v.pub.players[g.buz]?.n ?? '') : '';
    const stage = g.sp === 'idle' ? `<div class="disc"><div class="disc-e">🎧</div><h2>DJ, ¡pon el primer disco!</h2></div>`
      : g.sp === 'buzz' ? `<div class="buzzed pop"><div class="disc-e">🔔</div><h2>¡${who}!</h2><p class="big">¿Cuál es el título?</p></div>`
      : g.sp === 'rev' ? `<div class="disc rev pop"><div class="disc-e">🎶</div><h2>${esc(g.title)}</h2></div>`
      : `<div class="disc play"><div class="disc-e spin-slow">💿</div><h2>Canción ${g.si + 1} de ${CANCIONES_G.length}</h2>${g.emo ? `<p class="emo pop">${g.emo}</p>` : '<p class="mute big">¡Toca «¡IO!» en tu celular cuando la reconozcas!</p>'}</div>`;
    return `<div class="est-split">${stage}<div class="rks"><h3>Fichas</h3>${ids.length ? ids.slice(0, 8).map((id, i) => `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}"><b>${i + 1}</b><span class="rn">${esc(v.pub.players[id].n)}</span><i>${g.marks[id]} 🎫</i></div>`).join('') : stepsBlock(d, 'compact')}</div></div>`;
  },
  play(g, v) {
    const mine = g.marks[v.me] ?? 0, tok = `<div class="mine">🎫 Tus fichas: <b>${mine}</b></div>`;
    if (g.sp === 'idle') return `${tok}<div class="huge">🎧</div><h2>Escucha con atención…</h2>`;
    if (g.sp === 'rev') return `${tok}<div class="huge">🎶</div><h2>${esc(g.title)}</h2>`;
    if (g.sp === 'buzz') return `${tok}<div class="huge ${g.buz === v.me ? 'pop' : ''}">${g.buz === v.me ? '🎤' : '🔔'}</div><h2>${g.buz === v.me ? '¡Eres tú! Di el título en voz alta' : `Contestó ${esc(v.pub.players[g.buz]?.n ?? '')}`}</h2>`;
    const locked = g.lock.includes(v.me);
    return `${tok}${g.emo ? `<p class="emo">${g.emo}</p>` : ''}<button class="io" data-s="buzz" ${locked ? 'disabled' : ''}>${locked ? 'Ya fallaste<br>en esta canción' : '¡IO!'}</button><p class="mute">${locked ? 'Espera la siguiente' : 'Toca cuando reconozcas la canción'}</p>`;
  },
});
void roundsGrid;

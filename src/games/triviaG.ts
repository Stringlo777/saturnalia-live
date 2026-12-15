// Juegos 11 y 14 de la guía: la trivia de la app (sin Kahoot) con el podio de la guía: 10·7·5·3·3 (doble en la gran final).
import { esc } from '../shared/util';
import { sfx } from '../shared/audio';
import { btn } from './helpers';
import { base, trivia } from './trivia';
import { DEFS, pad2 } from './guia';
import { TRIVIA } from './data';
import { estHead, podiumBlock, ptsOf, mult, rankList, registerPodium } from './estacion';
import type { Game, Paso } from './types';

export function guiaTrivia(n: number, ri: number): Game {
  const d = DEFS.find((x) => x.n === n)!;
  const exists = (c: { players: Record<string, unknown> }) => (id: string) => !!c.players[id];
  return {
    ...trivia, id: `g${pad2(n)}`, n, mins: d.mins, keep: true, name: `${pad2(n)}. ${d.name}`, icon: d.icon, theme: d.theme, blurb: `${d.block} · ${d.fmt}`,
    init: () => base(ri, n),
    paso(c, g): Paso {
      if (g.ph !== 'end') return trivia.paso!(c, g);
      const top = (g.top as string[]).filter(exists(c.room)).map((id) => c.nm(id));
      const di = top.length ? `El podio de la trivia: primero ${top[0]}${top[1] ? `, segundo ${top[1]}` : ''}${top[2] ? `, tercero ${top[2]}` : ''}. ¡Un aplauso!` : '¡Gracias por jugar!';
      if (!g.done) return { ahora: 'Resultado de la trivia', accion: { a: 'podio' }, sigue: 'Registrar el podio', texto: `Se suman ${ptsOf(d).join('·')} puntos al campeonato.`, di, luego: 'Sumar la participación' };
      if (!g.part) return { ahora: 'Podio registrado', accion: { a: 'part' }, sigue: 'Sumar la participación', texto: `+${mult(d)} a todos los que jugaron.`, di: '¡Y gracias a todos los que jugaron! Cada quien suma su punto de participación.', luego: 'Pasar al siguiente juego' };
      return { ahora: 'Juego terminado', accion: 'next' };
    },
    panel(c, g) {
      const inner = trivia.panel(c, g).replace(/<select[\s\S]*?<\/select>/, `<b>${esc(TRIVIA[ri].r)} · ${TRIVIA[ri].q.length} preguntas</b>`);
      const top = (g.top as string[]).filter(exists(c.room));
      const end = g.ph === 'end' ? `<h3>Resultado de la trivia ${g.done ? '· registrado ✓' : ''}</h3>${top.slice(0, 5).map((id, i) => `<div class="pl"><span>${i + 1}. ${esc(c.nm(id))}</span><b>+${ptsOf(d)[i]} · ${g.tot[id]} pts de trivia</b></div>`).join('') || '<p class="mute">Nadie acertó.</p>'}
        <div class="row">${btn('podio', `🏆 Registrar podio (${ptsOf(d).join('·')})`, 'pri', '', g.done || !top.length)}${btn('part', `+${mult(d)} a todos los que jugaron`, '', '', g.part)}</div>` : '<p class="mute">Al terminar las preguntas aparece el botón para registrar el podio de la guía.</p>';
      return `<p class="mc">🎤 «Juego número ${n}: ${esc(d.name)}. ${esc(d.win)}»</p>${inner}${end}`;
    },
    act(c, g, a, v) {
      if (a.startsWith('correct:')) {
        const previous = g.top.slice(0, 5).join(',');
        trivia.act(c, g, a, v);
        if (previous !== g.top.slice(0, 5).join(',') && (g.done || g._podiumRegistered || g.part)) {
          const podium = g.done || g._podiumRegistered, participation = g.part;
          g._podiumRegistered = podium;
          for (const entry of c.room.ledger) {
            if (!entry.void && entry.game === c.room.game && entry.edition === g.edition && entry.why.startsWith(`${n}. ${d.name} · `)) c.revokeEntry(entry.id);
          }
          g.done = false; g.part = false; g.pod = [];
          if (podium) this.act(c, g, 'podio', '');
          if (participation) this.act(c, g, 'part', '');
        }
        return;
      }
      if (a === 'round') return;
      if (a === 'podio') { registerPodium(c, g, d, (g.top as string[]).filter(exists(c.room))); return c.push(); }
      if (a === 'part') {
        if (!g.part && g.ph === 'end') {
          const top = new Set((g.top as string[]).slice(0, 5));
          const played = new Set([...Object.keys(g._played ?? {}), ...Object.keys(g._tot), ...Object.keys(g._ans)]);
          for (const id of played) {
            if (!top.has(id) && c.room.players[id]) c.award(id, mult(d), `${n}. ${d.name} · participó`);
          }
          g.part = true; sfx.good();
        }
        return c.push();
      }
      trivia.act(c, g, a, v);
    },
    tv(g, v) {
      if (g.ph !== 'end') return trivia.tv(g, v);
      const top = (g.top as string[]).filter((id) => v.pub.players[id]);
      return `<div class="est ${d.n === 14 ? 'final-doble' : ''}">${estHead(d)}<div class="est-b" data-fit>${g.done ? podiumBlock(d, { ...g, prize: '' }, v.pub.players) : `<div class="rks wide"><h3>¡Fin de la ronda!</h3>${rankList(d, { marks: g.tot }, v, top)}</div>`}</div><div class="est-f">🏆 ${esc(d.win)}</div></div>`;
    },
    play(g, v) {
      if (g.ph === 'end' && g.done) { const k = (g.pod as string[]).indexOf(v.me); return k >= 0 ? `<div class="huge pop">${['🥇', '🥈', '🥉', '🏅', '🏅'][k]}</div><h2>¡Quedaste ${k + 1}.º en la trivia!</h2><p class="big">+${ptsOf(d)[k]} puntos</p>` : `<div class="huge">🧠</div><h2>¡Gracias por jugar!</h2>`; }
      return trivia.play(g, v);
    },
  };
}
export const g11 = guiaTrivia(11, 1);
export const g14 = guiaTrivia(14, 3);

// Pantallas de TV de la trivia: portada con instrucciones, pregunta, respuesta revelada y fin de ronda.
import { esc, ASHP } from '../shared/util';
import { TRIVIA } from './data';
import { DEFS, pad2 } from './guia';
import { stepsBlock } from './estacion';
import { avatar, entrada, largo, logo, miles } from './show';
import type { View } from './types';

const FORMA = ['a', 'b', 'c', 'd'];

/** Mejores primero. La trivia de la guía lleva su propio total; la extra suma a los puntos extra. */
function tabla(g: any, v: View): [string, number][] {
  const de = (id: string): number => (g.guia ? g.tot?.[id] : v.pub.players[id].x) ?? 0;
  return Object.keys(v.pub.players).map((id): [string, number] => [id, de(id)])
    .sort((a, b) => b[1] - a[1] || v.pub.players[a[0]].n.localeCompare(v.pub.players[b[0]].n));
}

function portada(g: any) {
  const R = TRIVIA[g.ri], d = g.guia ? DEFS.find((x) => x.n === g.guia) : undefined;
  const doble = d?.n === 14 ? 'Gran final: los puntos valen doble' : !d && R.x2 ? 'Cada respuesta vale doble' : '';
  const pasos = d ?? { steps: [['📱', 'Contesta en tu celular'], ['⚡', 'Entre más rápido aciertas, más puntos'], ['👀', 'Sigue el marcador en esta pantalla']] as [string, string][] };
  return `<div class="portada ${doble ? 'final-doble' : ''}" data-fit>
    <p class="sobre">${d ? `Juego ${pad2(d.n)} · ${esc(d.block)}` : 'Juego extra'}</p>
    <h1 class="title">🧠 ${esc(R.r.replace(' (vale doble)', ''))}</h1>
    ${doble ? `<p class="doble">✨ ${doble} ✨</p>` : ''}
    <p class="big">${R.q.length} preguntas</p>
    ${stepsBlock(pasos as Parameters<typeof stepsBlock>[0])}
    ${d ? `<p class="premio">🏆 ${esc(d.win)}</p>` : ''}
  </div>`;
}

function finDeRonda(g: any, v: View) {
  return `<h1 class="title">¡Fin de la ronda!</h1><div class="final-t narrow" data-fit>${tabla(g, v).slice(0, 5).map(([id, n], i) =>
    `<div class="rk ${['gold', 'silver', 'bronze'][i] ?? 'plain'}" style="--i:${i}"><b>${i + 1}</b><span class="rn">${esc(v.pub.players[id].n)}</span><i>${miles(n)} pts</i></div>`).join('')}</div>`;
}

function pregunta(g: any, v: View) {
  const R = TRIVIA[g.ri], rev = g.ph === 'rev';
  const ids = Object.keys(v.pub.players), tot = Math.max(1, ids.length);
  const total = Math.max(1, Math.round((g.total ?? 20000) / 1000));
  const seg = Math.max(0, Math.ceil((g.ends - v.now()) / 1000));

  const respuestas = g.cur.a.map((a: string, i: number) =>
    `<div class="a4 resp-${FORMA[i]} ${rev ? (i === g.right ? 'ok' : 'no') : ''}" data-fit><span class="forma ${FORMA[i]}" role="img" aria-label="${ASHP[i]}"></span><span class="a4-t">${esc(a)}</span>${g.dist ? `<b class="cnt">${g.dist[i]}</b>` : ''}</div>`).join('');

  const quienes = ids.map((id) => {
    const contesto = !!g.received?.[id];
    const estado = rev ? (g.choices?.[id] === g.right ? 'acerto' : contesto ? 'fallo' : 'falta') : contesto ? 'ya' : 'falta';
    return `<li class="${estado}">${estado === 'acerto' ? '✓ ' : ''}${esc(v.pub.players[id].n)}</li>`;
  }).join('');

  const orden = tabla(g, v);
  const filas = orden.slice(0, 10).map(([id, n], i) => {
    const p = v.pub.players[id], gano = rev ? g.earned?.[id] : 0;
    return `<li class="${largo(p.n)}"><b>${i + 1}</b>${avatar(p)}<span class="tn">${esc(p.n)}</span><span class="tp">${miles(n)}${gano ? `<small>+${miles(gano)}</small>` : ''}</span></li>`;
  }).join('');
  const mas = orden.length - 10;

  return `<div class="trv ${rev ? 'revelada' : ''} ${ids.length > 16 ? 'muchos' : ''}">
    <header class="trv-h">${logo()}
      <div class="ronda"><span>${esc(R.r.replace(' (vale doble)', ''))}</span><b>Pregunta ${g.qi + 1} de ${R.q.length}</b>${R.x2 ? '<em>Vale doble</em>' : ''}</div>
      ${entrada(v.pub)}
    </header>
    <div class="trv-main">
      <div class="trv-centro">
        <div class="pregunta">
          <div class="reloj ${rev ? 'listo' : ''}" data-total="${total}" style="--p:${rev ? 100 : Math.min(100, (seg / total) * 100)}" role="timer">${rev ? '<span>✓</span>' : `<span class="cds" data-until="${g.ends}">${seg}</span>`}</div>
          <div class="q-caja" data-fit><h1 class="q">${esc(g.cur.q)}</h1></div>
        </div>
        <div class="ans4">${respuestas}</div>
        <div class="quien">
          <div class="quien-h"><p><b>${g.answered} de ${tot}</b> han respondido</p>${rev
            ? `<div class="vote-summary"><strong>${g.answered ? Math.round((100 * g.dist[g.right]) / g.answered) + '% de aciertos' : 'Sin respuestas'}</strong></div>`
            : `<div class="barra" aria-hidden="true"><i style="width:${(g.answered / tot) * 100}%"></i></div><span>${tot - g.answered > 0 ? `Faltan ${tot - g.answered}` : '¡Todos!'}</span>`}</div>
          <ul class="quienes" data-fit>${quienes}</ul>
        </div>
      </div>
      <aside class="tabla" aria-label="Marcador">
        <h2>${g.guia ? 'Marcador' : 'Puntos extra'}</h2>
        <ol>${filas}</ol>
        <p>${mas > 0 ? `Y ${mas} más en la pelea` : '¡A sumar puntos!'}</p>
      </aside>
    </div>
  </div>`;
}

export function triviaTv(g: any, v: View) {
  if (g.ph === 'idle') return portada(g);
  if (g.ph === 'end') return finDeRonda(g, v);
  return pregunta(g, v);
}

import { esc } from '../shared/util';
import { btn, sbtn, name } from './helpers';
import { PTS } from './guia';
import type { Game } from './types';

export const invitado: Game = {
  id: 'invitado', name: 'Adivina el invitado', icon: '🔍', theme: 'galeria', blurb: 'Reconoce a un invitado a partir de una pista',
  init: () => ({ ph: 'setup', clue: '', _target: '', _votes: {}, answer: '', winners: [] }),
  panel(c,g) {
    if (g.ph === 'vote') return '<p>Votación abierta</p>' + btn('reveal','Cerrar y revelar','pri');
    if (g.ph === 'end') return btn('reset','Preparar otra pista','pri');
    return '<label>Invitado <select data-a="target"><option value="">Elige</option>' +
      c.ids().map(id => '<option value="'+esc(id)+'" '+(g._target===id?'selected':'')+'>'+esc(c.nm(id))+'</option>').join('') +
      '</select></label><label>Pista <input type="text" maxlength="180" data-a="clue" value="'+esc(g.clue)+'"></label>' +
      btn('open-vote','Abrir votación','pri','',!g.clue || !c.room.players[g._target]);
  },
  act(c,g,a,v) {
    if (a==='reset' && g.ph==='end') Object.assign(g,invitado.init());
    if (g.ph==='setup') {
      if (a==='target' && c.room.players[v]) g._target=v;
      if (a==='clue') g.clue=v.trim().slice(0,180);
      if (a==='open-vote' && g.clue && c.room.players[g._target]) { g.ph='vote'; c.newRound(); }
    }
    if (a==='reveal' && g.ph==='vote') {
      g.ph='end'; g.answer=g._target;
      g.winners=Object.keys(g._votes).filter(id=>g._votes[id]===g.answer && c.room.players[id]).slice(0,5);
      g.winners.forEach((id:string,i:number)=>c.award(id,PTS[i],'Adivinó al invitado'));
    }
    c.push();
  },
  onMsg(c,g,id,m) {
    if (m.t==='guess' && g.ph==='vote' && !Object.hasOwn(g._votes,id) && id!==m.v && c.room.players[m.v]) g._votes[id]=m.v;
  },
  tv(g,v) {
    if(g.ph==='setup') return '<h1>Adivina el invitado</h1><p class="big">Lee la pista y vota desde tu celular. Los primeros cinco aciertos ganan puntos.</p>';
    return '<h1 class="q">'+esc(g.clue)+'</h1>'+(g.ph==='end'?'<h2>Era '+name(v,g.answer)+'</h2><p>'+g.winners.map((id:string,i:number)=>name(v,id)+' +'+PTS[i]).join(' · ')+'</p>':'<p class="big">¿Quién es?</p>');
  },
  play(g,v) {
    if(g.ph!=='vote' || v.local.mine) return g.ph==='vote'?'<h2>Voto enviado</h2>':invitado.tv(g,v);
    return '<h2>'+esc(g.clue)+'</h2><div class="grid2">'+Object.entries(v.pub.players).filter(([id])=>id!==v.me).map(([id,p])=>sbtn('guess',esc(p.n),id,'','','mine')).join('')+'</div>';
  },
};


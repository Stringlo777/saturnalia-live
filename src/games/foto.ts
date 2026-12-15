import { esc } from '../shared/util';
import { btn, sbtn, name } from './helpers';
import { PTS } from './guia';
import type { Game } from './types';

// El binario vive sólo en RAM. Ni room.g ni view.local se usan para las imágenes.
const images = new Map<string,string>();
let roundKey = '';
function prepare(key:string) {
  if (roundKey !== key) { images.clear(); roundKey=key; }
}
async function compress(file:File):Promise<string> {
  const url=URL.createObjectURL(file);
  try {
    const img=new Image(); img.src=url; await img.decode();
    const canvas=document.createElement('canvas');
    for(const side of [900,650,440,300]) {
      const scale=Math.min(1,side/Math.max(img.width,img.height));
      canvas.width=Math.max(1,Math.round(img.width*scale)); canvas.height=Math.max(1,Math.round(img.height*scale));
      const ctx=canvas.getContext('2d'); if(!ctx) throw Error();
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const jpeg=canvas.toDataURL('image/jpeg',.7);
      if(jpeg.length<=60000 && jpeg.startsWith('data:image/jpeg;base64,')) return jpeg;
    }
    throw Error();
  } finally { URL.revokeObjectURL(url); }
}
export const foto:Game={
  id:'foto',name:'Foto-reto',icon:'📷',theme:'galeria',blurb:'Fotografía la consigna y vota por tu favorita',
  init:()=>({ph:'idle',prompt:'El adorno más curioso',ids:[],slide:0,_votes:{},winners:[]}),
  panel(c,g){
    if(g.ph==='idle') return '<label>Consigna <input type="text" data-a="prompt" maxlength="120" value="'+esc(g.prompt)+'"></label>'+btn('start','Recibir fotos','pri');
    if(g.ph==='end') return btn('reset','Otro reto','pri');
    if(g.ph==='collect') return '<p>Fotos recibidas: '+g.ids.length+'</p>'+btn('gallery','Mostrar galería','pri','',!g.ids.length);
    return '<p>Foto '+(g.slide+1)+' de '+g.ids.length+'</p>'+btn('next-photo','Siguiente foto')+btn('finish-photo','Cerrar votación','pri');
  },
  act(c,g,a,v){
    if(a==='prompt' && g.ph==='idle') g.prompt=v.trim().slice(0,120);
    if(a==='start' && g.ph==='idle' && g.prompt) { c.newRound(); prepare(c.room.code+':'+c.room.rk); g.ph='collect'; }
    if(a==='gallery' && g.ph==='collect' && g.ids.length) g.ph='vote';
    if(a==='next-photo' && g.ph==='vote') g.slide=(g.slide+1)%g.ids.length;
    if(a==='finish-photo' && g.ph==='vote') {
      const tally=new Map<string,number>();
      for(const id of Object.values<string>(g._votes)) tally.set(id,(tally.get(id)??0)+1);
      g.winners=g.ids.filter((id:string)=>tally.has(id) && c.room.players[id]).sort((a:string,b:string)=>tally.get(b)!-tally.get(a)!).slice(0,5);
      g.winners.forEach((id:string,i:number)=>c.award(id,PTS[i],'Foto-reto'));
      images.clear(); g.ph='end';
    }
    c.push();
  },
  onMsg(c,g,id,m) {
    prepare(c.room.code+':'+c.room.rk);
    if(m.t==='photo' && g.ph==='collect' && typeof m.jpeg==='string' && m.jpeg.length<=60000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(m.jpeg)) {
      images.set(id,m.jpeg);
      if(!g.ids.includes(id)) g.ids.push(id);
    }
    if(m.t==='pick-photo' && g.ph==='vote' && id!==m.v && g.ids.includes(m.v)) g._votes[id]=m.v;
  },
  tick(c,g) {
    if(g.ph==='collect' || g.ph==='vote') {
      prepare(c.room.code+':'+c.room.rk);
      if(g.ids.length && !images.size) { g.ids=[];g._votes={};g.ph='collect';g.slide=0;c.newRound();c.push(); }
    }
  },
  tv(g,v) {
    if(g.ph==='vote') return '<h1>Foto '+(g.slide+1)+' de '+g.ids.length+'</h1><img alt="Foto presentada al concurso" id="foto-tv" style="max-width:85vw;max-height:65vh;object-fit:contain"><p>Vota por el número de tu favorita</p>';
    if(g.ph==='end') return '<h1>Resultado del Foto-reto</h1>'+g.winners.map((id:string,i:number)=>'<p>'+name(v,id)+' +'+PTS[i]+'</p>').join('');
    return '<h1>Foto-reto</h1><h2>'+esc(g.prompt)+'</h2><p>'+g.ids.length+' fotos recibidas</p>';
  },
  play(g,v){
    if(g.ph==='collect') return '<h2>'+esc(g.prompt)+'</h2><label>Tomar o elegir una foto <input type="file" accept="image/*" capture="environment"></label><p role="status">'+(g.ids.includes(v.me)?'Foto recibida':'Tu foto se mostrará en la TV')+'</p>';
    if(g.ph==='vote') return '<h2>Elige tu favorita</h2>'+g.ids.map((id:string,i:number)=>sbtn('pick-photo','Foto '+(i+1),id,v.local.mine===id?'sel':'','','mine',id===v.me)).join('');
    return foto.tv(g,v);
  },
  mount(root,g,v){
    const input=root.querySelector<HTMLInputElement>('input[type=file]');
    if(input) input.onchange=async()=>{
      const file=input.files?.[0]; if(!file)return;
      const status=root.querySelector('[role=status]')!;
      status.textContent='Preparando foto…';
      try {v.send({t:'photo',jpeg:await compress(file)});status.textContent='Enviando foto…';}
      catch {status.textContent='No se pudo leer esa foto. Elige otra imagen.';}
    };
    if(v.role==='tv' && g.ph==='vote') v.send({t:'show-photo'});
  },
  raw(root,m,v){
    if(v.role==='tv' && m.t==='photo-tv' && m.rk===v.pub.rk && m.id===v.pub.g.ids[v.pub.g.slide]) {
      const img=root.querySelector<HTMLImageElement>('#foto-tv'); if(img) img.src=m.jpeg;
    }
  }
};
export function currentPhoto(code:string,rk:number,id:string) {
  return roundKey===code+':'+rk ? images.get(id) : undefined;
}

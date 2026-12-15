import { test, expect } from '@playwright/test';
import WebSocket from 'ws';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { playGame, type Party } from './helpers';

test('30 invitados suben fotos, votan y reaccionan juntos', async ({browser,baseURL})=>{
  test.setTimeout(120000);
  const ctx=await browser.newContext();
  await ctx.addInitScript(()=>{ (window as any).SAT_RITMO_NUBE=true; });
  const traffic:number[]=[];
  const record=()=>traffic.push(Date.now());
  ctx.on('page',page=>page.on('websocket',ws=>{ws.on('framesent',record); ws.on('framereceived',record);}));
  const clients:WebSocket[]=[];
  let state:any, leaked=false;
  async function phase(label:string,run:()=>Promise<void>){
    await delay(1100);
    const start=traffic.length;
    await run();await delay(1100);
    const ts=traffic.slice(start);
    let left=0,peak=0;
    ts.forEach((t,i)=>{while(t-ts[left]>=1000) left++; peak=Math.max(peak,i-left+1);});
    console.log(label,{peak,total:ts.length});
  }
  function send(i:number,body:Record<string,unknown>){
    record(); clients[i].send(JSON.stringify({game:state?.game,rk:state?.rk,from:'c'+i,_ch:'up',...body}));
  }
  try {
    const host=await ctx.newPage();await host.goto(baseURL+'/host');
    const code=host.locator('#code');await expect(code).toHaveText(/^[A-Z]{4}$/);
    const room=await code.innerText();
    const [tv]=await Promise.all([host.waitForEvent('popup'),host.click('[data-h=tv]')]);
    const party={host,tv} as Party;
    for(let i=0;i<30;i++){
      const ws=new WebSocket(baseURL!.replace('http','ws')+'/ws?room='+room+'&sub=down');
      clients.push(ws);
      ws.on('message',data=>{record();const m=JSON.parse(data.toString()); if(m.t==='state')state=m;if(data.toString().includes('data:image/jpeg')) leaked=true;});
      await once(ws,'open');send(i,{t:'join',name:'Persona '+i});
    }
    await expect(host.locator('#cnt')).toHaveText('(30)');
    await playGame(party,'foto'); await host.click('#cur [data-a=start]');
    await expect.poll(()=>state.g.ph).toBe('collect');
    const jpgs=await host.evaluate(()=>Array.from({length:30},(_,i)=>{
      const c=document.createElement('canvas');c.width=100+i;c.height=180;
      const graphics=c.getContext('2d')!;graphics.fillStyle='hsl('+i*12+' 85% 50%)';graphics.fillRect(0,0,c.width,c.height);
      const jpeg=c.toDataURL('image/jpeg');
      if(i!==29)return jpeg;
      const prefix='data:image/jpeg;base64,';
      const binary=atob(jpeg.slice(prefix.length));
      const padding=44982-binary.length;
      const length=padding-2;
      const comment=String.fromCharCode(255,254,length>>8,length&255)+'x'.repeat(padding-4);
      return prefix+btoa(binary.slice(0,2)+comment+binary.slice(2));
    }));
    send(0,{t:'photo',jpeg:jpgs[29]+'AAAA'});await delay(300);expect(state.g.ids.length).toBe(0);
    await phase('30 fotos',async()=>{jpgs.forEach((jpeg,i)=>send(i,{t:'photo',jpeg}));await expect.poll(()=>state.g.ids.length).toBe(30);});
    await host.click('#cur [data-a=gallery]');
    for(let i=0;i<30;i++){
      await expect.poll(()=>tv.locator('#foto-tv').evaluate((n:HTMLImageElement)=>n.naturalWidth)).toBe(100+Number(state.g.ids[i].slice(1)));
      if(i<29) await host.click('#cur [data-a=next-photo]');
    }
    await phase('30 votos',async()=>{clients.forEach((_,i)=>send(i,{t:'pick-photo',v:i===0?'c1':'c0'}));await delay(350);});
    await host.click('#cur [data-a=finish-photo]');await expect(tv.getByText('Persona 0 +10',{exact:true})).toBeVisible();expect(leaked).toBe(false);
    await playGame(party,'reaccion');await host.click('#cur [data-a=start]');
    await expect.poll(()=>state.g.ph,{timeout:15000}).toBe('go');
    await phase('30 toques',async()=>{clients.forEach((_,i)=>send(i,{t:'tap',at:Date.now()}));await expect.poll(()=>state.g.order.length).toBe(30);});
  }finally{clients.forEach(ws=>ws.close());await ctx.close();}
});


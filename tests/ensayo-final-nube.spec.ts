import {test, expect} from '@playwright/test';
test('32 invitados en producción en una sala exclusiva de ensayo', async ({browser})=>{
 test.setTimeout(900000);
 const origin='https://saturnalia-live.vercel.app';
 const hostCtx=await browser.newContext();
 const host=await hostCtx.newPage(), tv=await hostCtx.newPage();
 const guests=[];
 const options={timeout:40000};
 try {
  await host.goto(origin+'/host');
  await expect(host.locator('#code')).toHaveText(/^[A-Z]{4}$/,options);
  const code=await host.locator('#code').innerText();
  if(code==='HTJP') throw Error('La sala está reservada');
  await tv.goto(origin+'/tv?c='+code);
  let limited=false;
  for(let i=0;i<32;i++){
   if (i > 0) await new Promise(resolve => setTimeout(resolve, 12500));
   const context=await browser.newContext({viewport:{width:390,height:800}});
   const page=await context.newPage();
   page.on('response',r=>{if(r.status()===429)limited=true});
   await page.goto(origin+'/?c='+code);
   await page.locator('#jn').fill('Ensayo '+(i+1));await page.locator('.join-go').click();
   try {await expect(host.locator('#cnt')).toHaveText('('+(i+1)+')',{timeout:12000});}
   catch(err){if(!limited) throw err;await context.close();break;}
   guests.push(page);
   console.log('ALTAS_DIGITALES',guests.length);
  }
  const seat=host.frameLocator('#seat-frame');
  for(let i=guests.length;i<32;i++){
   await host.getByRole('button',{name:'Registrar sin teléfono'}).click();
   await seat.getByLabel('Tu nombre').fill('Ensayo '+(i+1));await seat.locator('.join-go').click();
   await expect(seat.locator('#me')).toContainText('Ensayo '+(i+1));
   await host.getByRole('button',{name:'Cerrar',exact:true}).click();
  }
  await expect(host.locator('#cnt')).toHaveText('(32)',options);
  const row=host.locator('#plist .pl').first();
  await row.locator('[data-h=plus]').click();
  await expect(tv.locator('#tbar .tb i').first()).toHaveText('3',options);
  await host.locator('[data-h=play][data-v=g11]').first().click();
  await host.locator('#cur [data-a=start]').click();await host.locator('#cur [data-a=next]').click();
  await Promise.all(guests.map(page=>page.locator('[data-s=ans]').first().click()));
  for(let i=guests.length;i<32;i++){
   const r=host.locator('#plist .pl').filter({has:host.getByRole('button',{name:'Editar a Ensayo '+(i+1),exact:true})});
   await r.getByText('Jugar aquí').click();await seat.locator('[data-s=ans]').first().click();await host.locator('[data-h=seat-close]').click();
  }
  await expect(tv.locator('.trv')).toContainText('32 de 32 han respondido',options);
  await guests[0].reload(); await expect(guests[0].locator('#me')).toContainText('Ensayo 1',options);
  await host.reload();await expect(host.locator('#cnt')).toHaveText('(32)',options);
  await expect(host.locator('#code')).toHaveText(code);
  console.log('RESULTADO: 32/32 respuestas; digitales='+guests.length+', asientos='+(32-guests.length)+', HTTP429='+limited);
 }finally{await hostCtx.close()}
});

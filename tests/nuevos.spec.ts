import { test, expect } from '@playwright/test';
import { openParty, closeParty, playGame, act } from './helpers';

test('Adivina el invitado conserva la pista, acepta votos y revela al invitado', async ({ browser }) => {
  const p=await openParty(browser);
  try {
    await playGame(p,'invitado');
    await p.host.locator('select[data-a=target]').selectOption({label:'Ana'});
    await p.host.locator('[data-a=clue]').fill('Toca el bajo');
    await p.host.locator('[data-a=clue]').press('Tab');
    await act(p,'open-vote');
    await expect(p.tv.getByText('Toca el bajo')).toBeVisible();
    for (const phone of p.phones.slice(1)) await phone.getByRole('button',{name:'Ana',exact:true}).click();
    await act(p,'reveal');
    await expect(p.tv.getByText('Era Ana')).toBeVisible();
    await expect(p.tv.getByText(/Beto \+10/)).toBeVisible();
  } finally { await closeParty(p); }
});
test('Reacción en vivo permite jugar y cerrar una ronda', async ({browser})=>{
  const p=await openParty(browser);
  try {
    await playGame(p,'reaccion'); await act(p,'start');
    await expect(p.tv.getByText('¡TOCA YA!')).toBeVisible({timeout:15000});
    for(const phone of p.phones) await phone.locator('#rx').tap();
    await expect(p.tv.getByText('Los más rápidos')).toBeVisible();
    await act(p,'stop'); await expect(p.tv.getByText(/Podio de reflejos/)).toBeVisible();
  } finally { await closeParty(p); }
});
test('Foto-reto recibe una foto, la muestra en TV y puntúa el voto', async ({browser})=>{
  const p=await openParty(browser);
  try {
    await playGame(p,'foto');await act(p,'start');
    const image=await p.phones[0].evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=160;canvas.height=100;
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await p.phones[0].locator('input[type=file]').setInputFiles({name:'adorno.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
    await expect(p.host.locator('#cur')).toContainText('Fotos recibidas: 1');
    await act(p,'gallery');
    await expect.poll(()=>p.tv.locator('#foto-tv').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(160);
    await p.phones[1].getByRole('button',{name:'Foto 1'}).click();
    await act(p,'finish-photo');
    await expect(p.tv.getByText('Ana +10')).toBeVisible();
    for (const page of [p.host,p.tv,...p.phones]) {
      expect(await page.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).not.toContain('data:image/jpeg');
    }
  } finally { await closeParty(p); }
});

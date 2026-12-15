import { roomCode, roomEntry } from '../shared/room-entry';
import { startSurface } from '../shared/surface';
import { AS, insist, playerJoin, spread } from '../shared/net';
import { $, CATAGE, CATC, CATS, esc } from '../shared/util';

const code = roomCode();
const main = $('#stage');
let me: { name: string; cat: string } | null = null;
try { me = JSON.parse(localStorage.getItem('satme' + AS) || 'null'); } catch { /* sin datos guardados */ }

const CAT_EMO: Record<string, string> = { Peques: '🧸', Chavos: '🎮', Adultos: '🎄', Sabios: '🌟' };
function joinForm() {
  main.innerHTML = `<div class="join pop"><div class="entry-photo" aria-hidden="true"></div><h1 class="title">¡Io, Saturnalia!</h1><p class="mute join-sub">Sala <b>${esc(code)}</b> · escribe cómo quieres que te llamen en la pantalla</p>
    <form id="jf"><label class="join-l">Tu nombre<input id="jn" maxlength="24" required autocomplete="nickname" placeholder="Ej. Abuela Lupe" value="${esc(me?.name || '')}"></label>
    <p class="join-q">¿En qué categoría juegas?</p><div class="join-cats" id="cats">${CATS.map((c, i) => `<button type="button" data-c="${c}" class="${(me?.cat || (AS.startsWith('seat-') ? 'Peques' : 'Adultos')) === c ? 'sel' : ''}" style="--c:${CATC[c]}"><span class="ce">${CAT_EMO[c]}</span><b>${c}</b><small>${CATAGE[i]}</small></button>`).join('')}</div>
    <button class="pri join-go">Entrar a la fiesta →</button></form></div>`;
  $<HTMLInputElement>('#jn').oninput = e => (e.currentTarget as HTMLInputElement).setCustomValidity('');
  let cat = me?.cat || (AS.startsWith('seat-') ? 'Peques' : 'Adultos');
  $('#cats').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-c]'); if (!b) return; cat = b.dataset.c!; [...$('#cats').children].forEach((x) => x.classList.toggle('sel', x === b)); };
  $('#jf').onsubmit = (e) => {
    e.preventDefault();
    const field = $<HTMLInputElement>('#jn'), name = field.value.trim();
    if (!name) {
      field.setCustomValidity('Escribe tu nombre para entrar.');
      field.reportValidity();
      return;
    }
    me = { name, cat };
    localStorage.setItem('satme' + AS, JSON.stringify(me));
    connect();
  };
}
async function start() {
  main.innerHTML = '<div class="huge pop">Conectando…</div>';
  let found: boolean;
  try {
    // Sin red o con demasiada gente entrando a la vez (error 429): se reintenta solo.
    found = await insist(() => playerJoin(code, me!.name, me!.cat), (fallo, s) => {
      main.innerHTML = `<div class="card" role="status"><h2>Ya casi entras, ${esc(me!.name)}</h2><p>${esc(fallo.message)}</p><p>No recargues ni vuelvas a escribir tu nombre: lo intentamos otra vez solos en ${s} s.</p></div>`;
    });
  } catch (e) {
    main.innerHTML = `<div class="card"><h2>No se pudo entrar</h2><p>${esc((e as Error).message)}</p><button class="pri" id="join-retry">Volver a intentar</button></div>`;
    $('#join-retry').onclick = () => void start();
    return;
  }
  if (!found) {
    main.innerHTML = '<div class="card"><h2>No se pudo entrar a la sala</h2><p>Comprueba el código y la conexión.</p><button id="join-retry" class="pri">Reintentar</button><button id="join-code">Escribir otro código</button></div>';
    $('#join-retry').onclick = connect;
    $('#join-code').onclick = () => roomEntry(main);
    return;
  }
  let soon = 0;
  const s = await startSurface('player', code, (p) => {
    const mine = p.players[s.net.id];
    if (mine && (mine.n !== me!.name || mine.c !== me!.cat)) {
      me = { name: mine.n, cat: mine.c };
      localStorage.setItem('satme' + AS, JSON.stringify(me));
    }
    $('#me').innerHTML = `<span class="pill" style="background:${CATC[me!.cat]}">${esc(me!.cat)}</span>${esc(me!.name)}`;
    $('#sc').textContent = mine ? `Campeonato · ${mine.p} pts · #${p.top.indexOf(s.net.id) + 1}` : '';
    if (!mine) joinSoon();                              // la consola no nos conoce (se reinició): volver a entrar
    else { clearTimeout(soon); soon = 0; }              // ya nos tiene: no hace falta volver a pedirlo
  });
  let lastJoin = 0, connected = false;
  const join = () => { if (Date.now() - lastJoin > 2000) { lastJoin = Date.now(); s.net.send({ t: 'join', from: s.net.id, name: me!.name, cat: me!.cat, seat: AS.startsWith('seat-') ? AS : undefined }); } };
  // En Supabase se reparten en 0–5 s para que 30 celulares no entren de golpe (en local es inmediato).
  const joinSoon = () => { soon ||= window.setTimeout(() => { soon = 0; join(); }, spread()); };
  s.net.onStatus((ok) => {
    if (!ok) return;
    if (connected) joinSoon(); else join();
    connected = true;
  });
  join();
  setInterval(() => s.net.send({ t: 'hb', from: s.net.id }), 30_000);   // la consola da por desconectado a los 70 s
}
function connect() {
  void start().catch(() => {
    main.innerHTML = '<div class="card"><h2>Se interrumpió la conexión</h2><p>Revisa la red y vuelve a entrar con el mismo navegador.</p><button class="pri">Reintentar</button></div>';
    $('button', main).onclick = () => location.reload();
  });
}
if (!code) roomEntry(main); else if (me?.name) connect(); else joinForm();

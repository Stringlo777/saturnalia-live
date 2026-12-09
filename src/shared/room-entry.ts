import { $ } from './util';

export function roomCode() {
  const value = new URL(location.href).searchParams.get('c')?.trim().toUpperCase() ?? '';
  return /^[A-Z]{4}$/.test(value) ? value : '';
}

export function roomEntry(root: HTMLElement, tv = false) {
  root.innerHTML = `<div class="card entry-card pop"><div class="entry-photo" aria-hidden="true"></div><h1 class="entry-brand">Saturnalia</h1>
    <h2>${tv ? 'Conectar la TV' : 'Entra a la fiesta'}</h2><p class="mute">${tv ? 'Escribe el código que aparece en la consola del anfitrión.' : 'Escanea el QR de la pantalla o escribe el código de 4 letras.'}</p>
    <form id="cf"><label class="section-label" for="cc">Código de sala</label><input id="cc" maxlength="4" pattern="[A-Za-z]{4}" title="Escribe las cuatro letras del código" autocomplete="off" autocapitalize="characters" placeholder="ABCD" style="text-align:center;font:34px Georgia;letter-spacing:.3em;text-transform:uppercase" required>
    <button class="pri" style="width:100%;margin-top:12px">${tv ? 'Conectar pantalla' : 'Continuar'}</button></form></div>`;
  $('#cf',root).onsubmit = e => {
    e.preventDefault();
    const url = new URL(location.href);
    url.searchParams.set('c', $<HTMLInputElement>('#cc',root).value.toUpperCase());
    location.assign(url);
  };
}

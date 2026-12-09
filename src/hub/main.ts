import './playbook';
// Si ya hay una sala abierta en este navegador, el botón de TV apunta directo a ella.
const code = localStorage.getItem('sat-room');
const tv = document.getElementById('tvlink') as HTMLAnchorElement | null;
if (tv && code) { tv.href = `/tv?c=${code}`; tv.querySelector('small')!.textContent = `Sala ${code} abierta · tócalo para abrir la TV`; }

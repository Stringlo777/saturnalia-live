// La TV no tiene barra de desplazamiento: lo que no cabe, se pierde. Cada zona marcada con data-fit
// (y la escena completa) reduce su letra, con la variable --k, hasta que todo entra: 30 jugadores,
// nombres de 24 letras y las preguntas más largas.
const MINIMO = 0.45;
const sobra = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;

function ajustar(el: HTMLElement) {
  el.style.removeProperty('--k');
  if (!el.clientHeight || !sobra(el)) return;
  let cabe = MINIMO, noCabe = 1;
  for (let i = 0; i < 6; i++) {
    const k = (cabe + noCabe) / 2;
    el.style.setProperty('--k', k.toFixed(3));
    if (sobra(el)) noCabe = k; else cabe = k;
  }
  el.style.setProperty('--k', cabe.toFixed(3));
}

export function autoFit(root: HTMLElement) {
  let pendiente = 0;
  // la escena también cambia de hueco sin tocar su contenido (p. ej. al aparecer la barra de campeones)
  const huecos = new ResizeObserver(() => pedir());
  const vistos = new WeakSet<Element>();
  // los relojes cambian varias veces por segundo y nunca cambian de tamaño
  const observer = new MutationObserver((cambios) => {
    if (cambios.some((c) => !(c.target instanceof Element ? c.target : c.target.parentElement)?.closest('.cds, .cdm, .reloj'))) pedir();
  });
  const vigilar = () => observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] });
  const aplicar = () => {
    pendiente = 0;
    observer.disconnect();
    // las animaciones de entrada mueven cosas: se mide con todo en su lugar
    root.classList.add('midiendo');
    const zonas = [...root.querySelectorAll<HTMLElement>('.tvwrap, [data-fit]')];
    // primero lo de adentro, al final la escena
    [...zonas].reverse().forEach(ajustar);
    root.classList.remove('midiendo');
    zonas.filter((z) => z.matches('.tvwrap') && !vistos.has(z)).forEach((z) => { vistos.add(z); huecos.observe(z); });
    vigilar();
  };
  const pedir = () => { pendiente ||= requestAnimationFrame(aplicar); };
  vigilar();
  addEventListener('resize', pedir);
  document.fonts?.ready.then(pedir);
  document.fonts?.addEventListener?.('loadingdone', pedir);
}

/** Anillo del reloj de la trivia: sigue al número que ya actualiza la página. */
export function relojes() {
  setInterval(() => document.querySelectorAll<HTMLElement>('.reloj[data-total]').forEach((el) => {
    const quedan = el.querySelector('.cds')?.textContent;
    if (quedan) el.style.setProperty('--p', String(Math.min(100, (Number(quedan) / Number(el.dataset.total)) * 100)));
  }), 250);
}

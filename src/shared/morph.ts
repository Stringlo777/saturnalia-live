// Pulido 2026-12-05: actualizar la pantalla cambiando solo lo que cambió (como una app nativa), en lugar de reemplazar
// todo con innerHTML en cada estado. Así no se pierde el foco ni lo escrito en un campo, el scroll no salta y las
// animaciones de entrada (.pop) no se repiten cada vez que alguien suma puntos.
const same = (a: Node, b: Node) =>
  a.nodeType === b.nodeType && a.nodeName === b.nodeName &&
  (a.nodeType !== 1 || ((a as Element).id === (b as Element).id && (a as Element).getAttribute('data-k') === (b as Element).getAttribute('data-k')));

function attrs(a: Element, b: Element) {
  for (const { name } of Array.from(a.attributes)) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of Array.from(b.attributes)) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) {
    // lo que la persona está escribiendo manda; si no tiene el foco, vale lo nuevo
    if (document.activeElement !== a) {
      const v = (b as HTMLInputElement).getAttribute('value') ?? '';
      if (!(a instanceof HTMLSelectElement) && a.value !== v && b.hasAttribute('value')) a.value = v;
    }
  }
}
function kids(a: Node, b: Node) {
  const an = Array.from(a.childNodes), bn = Array.from(b.childNodes);
  for (let i = 0; i < bn.length; i++) {
    const x = an[i], y = bn[i];
    if (!x) a.appendChild(y.cloneNode(true));
    else if (!same(x, y)) a.replaceChild(y.cloneNode(true), x);
    else node(x, y);
  }
  for (let i = an.length - 1; i >= bn.length; i--) a.removeChild(an[i]);
}
function node(a: Node, b: Node) {
  if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.nodeType !== 1) return;
  const ea = a as HTMLElement, eb = b as HTMLElement;
  // las cuentas regresivas vivas (.cds/.cdm) las actualiza el reloj local: no se pisan con el número del servidor
  const vivo = ['cds', 'cdm'].some(cls => ea.classList.contains(cls) && eb.classList.contains(cls)) && ea.dataset.until === eb.dataset.until;
  attrs(ea, eb);
  if (!vivo) kids(ea, eb);
}
export function morph(root: HTMLElement, html: string) {
  const t = document.createElement('template');
  t.innerHTML = html;
  kids(root, t.content);
}

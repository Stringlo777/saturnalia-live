import { DEFS, pad2, type Def } from '../games/guia';

const picker = document.querySelector<HTMLSelectElement>('#game-picker')!;
const sheet = document.querySelector<HTMLElement>('#game-sheet')!;
const checked = new Set<string>();
const storageKey = 'sat-station-materials-v1';
let persistent = true;
try {
  const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (Array.isArray(saved)) {
    for (const key of saved) if (typeof key === 'string') checked.add(key);
  }
} catch { /* A fresh checklist also works without storage. */ }

function show(game: Def) {
  // The guide ships with the app. All markup below comes from that guide.
  sheet.innerHTML = `
    <header><small>${game.block} · ${game.mins} min</small>
      <h3>${game.icon} ${game.name}</h3></header>
    <div class="sheet-columns"><div><h4>Cómo se juega</h4>
      <ol>${game.steps.map(([icon, step]) => `<li>${icon} ${step}</li>`).join('')}</ol>
      <p><strong>Cómo se gana</strong><br>${game.win}</p></div>
    <fieldset><legend>Materiales</legend><div class="materials"></div>
      <small role="status"></small></fieldset></div>
    <details><summary>Reglas y ajustes por edad</summary>
      <ol>${game.full.map(rule => `<li>${rule}</li>`).join('')}</ol>
      <p><strong>Peques</strong> · ${game.peques}</p>
      <p><strong>Mayores</strong> · ${game.mayores}</p>
      <p><strong>Para el anfitrión</strong> · ${game.tip}</p></details>`;
  const materials = sheet.querySelector('.materials')!;
  const status = sheet.querySelector('[role=status]')!;
  const keyFor = (item: string) => `${game.n}/${item}`;
  function updateCount() {
    const count = game.mat.filter(item => checked.has(keyFor(item))).length;
    status.textContent = `${count} de ${game.mat.length} listos${persistent ? '' : ' · Solo durante esta visita'}`;
  }
  for (const item of game.mat) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    const key = keyFor(item);
    box.type = 'checkbox';
    box.checked = checked.has(key);
    box.onchange = () => {
      if (box.checked) checked.add(key);
      else checked.delete(key);
      try {
        localStorage.setItem(storageKey, JSON.stringify([...checked]));
        persistent = true;
      } catch { persistent = false; }
      updateCount();
    };
    label.append(box, item);
    materials.append(label);
  }
  updateCount();
}

for (const game of DEFS) picker.add(new Option(`${pad2(game.n)} · ${game.name}`, String(game.n)));
picker.onchange = () => show(DEFS[picker.selectedIndex]);
show(DEFS[0]);

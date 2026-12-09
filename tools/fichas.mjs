// Regenera el respaldo de mesa a partir de las mismas reglas que usa la consola.
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { DEFS, pad2 } from '../src/games/guia.ts';

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const list = items => items.map(item => '<li>' + escape(item) + '</li>').join('');
const sheets = DEFS.map(game => `<article><header>SATURNALIA · FICHA ${pad2(game.n)} DE 20</header>
<h1>${escape(game.name)}</h1><p>${escape(game.block)} · ${game.mins} min · ${escape(game.fmt)}</p>
<h2>Preparar la mesa</h2><ul class="materials">${list(game.mat)}</ul>
<h2>Dirigir la ronda</h2><ol>${list(game.full)}</ol>
<h2>Cómo se gana</h2><p>${escape(game.win)}</p>
<h2>Ajustes por edad</h2><p><b>Peques</b> · ${escape(game.peques)}</p><p><b>Mayores</b> · ${escape(game.mayores)}</p>
<footer>${escape(game.tip)}</footer></article>`).join('');
const rows = Array.from({length:30},(_,i)=>`<tr><td>${i+1}</td><td></td><td></td><td></td><td></td></tr>`).join('');
const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Saturnalia · Fichas y hoja de marcas</title><style>
@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:12pt/1.4 "Segoe UI",sans-serif;color:#172e28;margin:0}
article{break-after:page}article:last-child{break-after:auto}header{font-size:10pt;font-weight:700;letter-spacing:1.5px;border-bottom:2px solid #346051;padding-bottom:3mm}
h1{font: bold 24pt Georgia;margin:6mm 0 1mm}h2{font-size:14pt;margin:5mm 0 1mm}p,ol,ul{margin:1mm 0}li{margin:1.2mm 0}
.materials{list-style-type:"□  "}footer{border-top:1px solid #798a81;margin-top:7mm;padding-top:3mm}
table{width:100%;border-collapse:collapse;margin-top:4mm;font-size:9pt}td,th{border:1px solid #64746a;padding:0 2mm;height:6.4mm;text-align:left}th:nth-child(2){width:36%}</style>
${sheets}<article><header>SATURNALIA · RESPALDO DE PUNTUACIÓN</header><h1>Hoja de marcas</h1>
<p>Juego _____________________ Ronda ______ Juez _____________________</p>
<p>Imprime una copia por ronda. Anota la unidad y conserva la hoja para conciliar los puntos con la consola.</p>
<table><thead><tr><th>N.º</th><th>Participante</th><th>Marca / unidad</th><th>Puesto</th><th>Puntos</th></tr></thead><tbody>${rows}</tbody></table></article></html>`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(html);
  await mkdir('public/materiales',{recursive:true});
  await page.pdf({path:'public/materiales/fichas-y-marcas.pdf',preferCSSPageSize:true,printBackground:true});
} finally { await browser.close(); }

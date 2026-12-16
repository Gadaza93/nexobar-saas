// scratch/test-cierre-efectivo-esperado.js
// Con el cierre de caja abierto, un redibujado (p. ej. llega algo de la nube) reescribía «Efectivo esperado» con solo
// las ventas en efectivo de hoy, sin la base ni los gastos (16-12-2026: $68.000 pasaba a $18.000).
// Se ejecutan las funciones reales de app.js y la línea real de modules.js.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = leer('app.js'), modules = leer('modules.js');
const linea = prefijo => {
  const l = app.split(/\r?\n/).find(x => x.startsWith(prefijo));
  assert.ok(l, `app.js ya no tiene: ${prefijo}`);
  return l;
};

const els = {};
const el = () => ({ textContent: '', innerHTML: '', value: '', className: '', open: false, showModal() { this.open = true; } });
const ctx = vm.createContext({
  document: { querySelector: s => (els[s] ||= el()) },
  money: { format: n => `$${n}` },
  moneyInputValue: v => Number(String(v).replace(/\D/g, '')) || 0,
  resetCashCounter() {},
  openShiftDialog() {},
  state: {
    cashShift: { id: 't1', status: 'open', openingCash: 50000 },
    payments: [{ shiftId: 't1', method: 'Efectivo', amount: 18000 }],
    expenses: [{ shiftId: 't1', method: 'Efectivo', amount: 5000 }],
    purchases: []
  }
});
ctx.globalThis = ctx;
const funciones = [
  'function isShiftOpen', 'function currentShiftPayments', 'function expectedCash',
  'function openCloseDialog', 'function checkCashDifference'
].map(linea);
const bloque = (desde, hasta) => app.slice(app.indexOf(desde), app.indexOf(hasta));
vm.runInContext([
  bloque('function cashSalesToday', 'function expectedCash'),
  ...funciones,
  app.includes('function renderCloseSummary') ? linea('function renderCloseSummary') : ''
].join('\n'), ctx);

// La línea de renderReports que toca el diálogo de cierre, tal como está en modules.js
const enReportes = modules.split(/\r?\n/).filter(x => /expectedCashInClose|renderCloseSummary/.test(x)).join('\n');
ctx.paymentsToday = () => ctx.state.payments;
const redibujar = () => vm.runInContext(`{ const $ = s => document.querySelector(s);\n${enReportes}\n}`, ctx);

vm.runInContext('openCloseDialog()', ctx);
els['#closeDialog'].open = true;
assert.strictEqual(els['#expectedCashInClose'].textContent, '$63000');
redibujar();
assert.strictEqual(els['#expectedCashInClose'].textContent, '$63000', 'un redibujado no debe quitar la base ni los gastos');
console.log('✓ un redibujado con el cierre abierto conserva el efectivo esperado (base + ventas − gastos)');

// Llega de otra caja una venta en efectivo del mismo turno: el esperado, el resumen y la diferencia se actualizan
els['#countedCash'].value = '63000';
vm.runInContext('checkCashDifference()', ctx);
assert.strictEqual(els['#cashDifference'].textContent, 'Caja cuadrada.');
ctx.state.payments.push({ shiftId: 't1', method: 'Efectivo', amount: 7000 });
redibujar();
assert.strictEqual(els['#expectedCashInClose'].textContent, '$70000');
assert.ok(els['#closeSummary'].innerHTML.includes('$25000'), 'el resumen muestra las ventas en efectivo al día');
assert.strictEqual(els['#cashDifference'].textContent, 'Faltante: $7000');
assert.strictEqual(els['#countedCash'].value, '63000', 'lo que el cajero ya contó no se toca');
console.log('✓ si llega una venta del turno, se actualizan esperado, resumen y diferencia sin borrar lo contado');

// scratch/test-efectivo-recibido-vacio.js
// «Efectivo recibido» del cobro abre siempre vacío: no arrastra lo digitado en la cuenta cobrada antes.
// Usa el código REAL de app.js y modules.js (contexto vm, orden de index.html).

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const els = {};
function mockElement() {
  return {
    value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, open: false, style: {}, dataset: {}, checked: false, className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {}, toggleAttribute() {},
    showModal() { this.open = true; }, close() { this.open = false; }, focus() {}, closest: () => null,
    querySelector: () => mockElement(), querySelectorAll: () => [], append() {}, appendChild() {}, matches: () => false
  };
}
const document = {
  querySelector: sel => (els[sel] = els[sel] || mockElement()), querySelectorAll: () => [], addEventListener() {},
  createElement: () => mockElement(), body: mockElement(), documentElement: mockElement(), visibilityState: 'visible'
};
const memoryStorage = () => { const d = {}; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; } }; };
const ctx = {
  console, document, window: { location: { search: '' }, addEventListener() {}, confirm: () => true }, navigator: { onLine: false },
  localStorage: memoryStorage(), sessionStorage: memoryStorage(), setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0,
  structuredClone, Intl, crypto: globalThis.crypto, URLSearchParams, __IS_NODE_TEST__: true
};
ctx.globalThis = ctx; ctx.window.document = document;
vm.createContext(ctx);
for (const file of ['demo-mode.js', 'storage.js', 'modules.js', 'print.js', 'app.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
const run = code => vm.runInContext(code, ctx);

run(`
  renderAll = () => {}; renderOrderDialog = () => {}; showToast = () => {};
  state = normalizeState({ ...structuredClone(defaultState), orders: [], payments: [] });
  state.cashShift = { id: 'shift_t', status: 'open', openingCash: 0, openedAt: Date.now() };
  state.products = [{ id: 'p1', name: 'Cerveza', category: 'Cervezas', price: 6000, cost: 3000, stock: 100, inventoryId: 'inv1' }];
  state.inventory = [{ id: 'inv1', name: 'Cerveza', qty: 100, min: 5, unit: 'und' }];
  function nuevaCuenta(id) {
    state.orders.push({ id, tableId: 't_' + id, tableName: 'Mesa ' + id, status: 'open', createdAt: Date.now(), items: [{ productId: 'p1', name: 'Cerveza', price: 6000, cost: 3000, qty: 2, inventoryId: 'inv1' }] });
    state.currentOrderId = id;
  }
`);

// 1) Primera cuenta: se escribe un efectivo recibido y se cobra
run(`nuevaCuenta('a'); openPayment();`);
document.querySelector('#tenderCashReceived').value = '50.000';
run(`confirmPayment();`);
assert.strictEqual(run(`state.payments.length`), 1, 'la primera cuenta quedó cobrada');

// 2) Segunda cuenta: el campo debe abrir vacío, no con 50.000
run(`nuevaCuenta('b'); openPayment();`);
assert.strictEqual(document.querySelector('#tenderCashReceived').value, '', 'efectivo recibido abre vacío en la cuenta siguiente');

// 3) Cancelar el cobro con algo escrito y volver a abrir: también vacío
document.querySelector('#tenderCashReceived').value = '20.000';
run(`openPayment();`);
assert.strictEqual(document.querySelector('#tenderCashReceived').value, '', 'tras cancelar y reabrir sigue vacío');

// 4) Vacío = sin vueltas: cobra exacto, recibido = total
run(`confirmPayment();`);
const pago = JSON.parse(run(`JSON.stringify(state.payments[state.payments.length - 1].payments[0])`));
assert.strictEqual(pago.received, pago.amount, 'campo vacío cobra el monto exacto');
assert.strictEqual(pago.change, 0, 'sin vueltas');

console.log('OK: «Efectivo recibido» abre vacío en cada cobro');

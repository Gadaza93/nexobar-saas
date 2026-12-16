// scratch/test-numeracion-caja-nueva.js
// Una caja recién vinculada no puede facturar con números ya usados: el historial baja de la nube sin número
// (ventas anteriores a la columna meta) y la numeración tiene que quedar lista al terminar la descarga, sin recargar.

const assert = require('assert');
const { createMockSupabase } = require('./mock-supabase.js');

global.window = global;
global.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, readyState: 'loading' };
global.navigator = { onLine: true };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.today = () => '2026-12-16';
global.showToast = () => {};
global.scheduleSave = () => {};
global.renderAll = () => {};
global.__FORCE_DEMO_MODE__ = false;
global.paymentTimestamp = p => p.paidAt || p.createdAt; // vive en app.js
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[NexoSync]')) orig(...a); })(console.log);

require('../modules.js');
assert.strictEqual(typeof numerarFacturas, 'function');

const BID = 'bar_numeros';
const base = Date.parse('2026-12-10T20:00:00-05:00');
const fila = (i, meta = null) => {
  const fecha = new Date(base + i * 60000).toISOString();
  return { id: `pay-${i}`, business_id: BID, order_id: `o-${i}`, total: 4000, method: 'Efectivo', payments: [], items: [], customer: '', fecha, created_at: fecha, updated_at: fecha, ...(meta ? { meta } : {}) };
};
async function cajaNueva(filas) {
  const sb = createMockSupabase({ businessId: BID, metaVentasGastos: true });
  (sb.__tables.ventas ||= []).push(...filas);
  delete require.cache[require.resolve('../sync.js')];
  global.supabase = { createClient: () => sb };
  const sync = require('../sync.js');
  global.state = { profile: { syncId: BID, name: 'Bar', sync_status: 'synced' }, terminal: { businessId: BID }, products: [], inventory: [], categories: [], payments: [], expenses: [], purchases: [], suppliers: [], stockLog: [], orders: [], invoiceCounter: 0 };
  assert.strictEqual((await sync.pullAllFromSupabase(BID)).ok, true);
  return global.state;
}
const numero = (st, i) => st.payments.find(p => p.id === `pay-${i}`).invoiceNo;
const ok = msg => console.log(`  ✓ ${msg}`);

(async () => {
  let st = await cajaNueva([1, 2, 3, 4, 5].map(i => fila(i)));
  assert.strictEqual(st.invoiceCounter, 5);
  assert.strictEqual(numero(st, 1), 'FAC-00001');
  assert.strictEqual(numero(st, 5), 'FAC-00005');
  ok('historial sin números: apenas termina la descarga, la siguiente factura continúa');

  st = await cajaNueva([...[1, 2, 3, 4, 5].map(i => fila(i)), fila(6, { invoiceNo: 'FAC-01770' }), fila(7, { invoiceNo: 'FAC-01771' })]);
  assert.strictEqual(st.invoiceCounter, 1771);
  assert.strictEqual(numero(st, 5), 'FAC-01769');
  assert.strictEqual(numero(st, 1), 'FAC-01765');
  assert.strictEqual(new Set(st.payments.map(p => p.invoiceNo)).size, 7);
  ok('historial mixto: las viejas quedan antes de la primera numerada y el consecutivo no salta');

  st = await cajaNueva([...[1, 2, 3, 4, 5].map(i => fila(i)), fila(6, { invoiceNo: "FAC-00001" }), fila(7, { invoiceNo: "FAC-01770" })]);
  assert.strictEqual(st.invoiceCounter, 1770);
  assert.strictEqual(numero(st, 5), "FAC-01769");
  ok("una factura que otra caja numeró desde 1 no hace saltar el consecutivo");

  // Solo bajaron 3 de las 1.800 ventas del negocio (ventana de 90 días)
  let s = { invoiceCounter: 0, payments: [1, 2, 3].map(i => ({ id: i, paidAt: base + i })) };
  numerarFacturas(s, { totalNube: 1800 });
  assert.deepStrictEqual(s.payments.map(p => p.invoiceNo), ['FAC-01798', 'FAC-01799', 'FAC-01800']);
  assert.strictEqual(s.invoiceCounter, 1800);
  s = { invoiceCounter: 0, payments: [] };
  numerarFacturas(s, { totalNube: 1800 });
  assert.strictEqual(s.invoiceCounter, 1800);
  ok('con solo los últimos meses en la caja, cuenta desde el total de la nube');

  s = { invoiceCounter: 40, payments: [{ id: 'a', paidAt: base, invoiceNo: 'FAC-00040' }, { id: 'b', paidAt: base + 1 }] };
  numerarFacturas(s);
  assert.strictEqual(s.payments[1].invoiceNo, 'FAC-00041');
  numerarFacturas(s);
  assert.strictEqual(s.invoiceCounter, 41);
  ok('en una caja que ya venía numerando no cambia nada');
  process.exit(0);
})().catch(e => { console.error('✗', e); process.exit(1); });

// scratch/test-sync-entre-cajas.js
// Lo que una caja registra tiene que llegar igual a la otra (dos instancias reales de sync.js contra una misma nube):
// 1. Gastos y compras conservan medio de pago y turno (antes bajaban como «Efectivo» y sin turno).
// 2. Las facturas conservan número y mesero (antes la otra caja les ponía otro número y perdía el mesero).
// 3. Una factura corregida llega a la otra caja, por descarga y en tiempo real (antes solo bajaban ids nuevos).
// 4. Sin la columna meta (SQL del 16-12 sin aplicar) todo sigue subiendo; al aplicarla, se detecta sola.

const assert = require('assert');
const { createMockSupabase } = require('./mock-supabase.js');

console.log('=== PRUEBAS: SINCRONIZACIÓN ENTRE CAJAS (GASTOS Y FACTURAS) ===\n');

global.window = global;
global.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, readyState: 'complete' };
global.navigator = { onLine: true };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.today = () => '2026-12-16';
global.showToast = () => {};
global.scheduleSave = () => {};
global.renderAll = () => {};
global.__FORCE_DEMO_MODE__ = false;
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[NexoSync]')) orig(...a); })(console.log);

const BID = 'bar_cajas';
function nuevaCaja(nombre, sb) {
  delete require.cache[require.resolve('../sync.js')];
  global.supabase = { createClient: () => sb };
  const sync = require('../sync.js');
  const st = { profile: { syncId: BID, name: 'Bar', sync_status: 'synced' }, terminal: { businessId: BID }, products: [], inventory: [], categories: [], payments: [], expenses: [], purchases: [], suppliers: [], stockLog: [], orders: [], invoiceCounter: 0 };
  const usar = () => { global.state = st; global.supabase = { createClient: () => sb }; };
  return {
    st, sync, usar,
    async descargar() { usar(); const r = await sync.pullAllFromSupabase(BID); assert.strictEqual(r.ok, true, `${nombre}: descarga`); },
    async subir() { usar(); return sync.syncAll(); },
    venta: id => st.payments.find(p => p.id === id)
  };
}
const ahora = Date.now();
const venta = (id, invoiceNo) => ({ id, invoiceNo, amount: 18000, method: 'Efectivo', payments: [{ method: 'Efectivo', amount: 18000 }], items: [{ productId: 'p1', name: 'Corona', price: 9000, qty: 2 }], customer: 'Mesa 1', waiterId: 'u_ana', waiterName: 'Ana', cashierId: 'u_luis', cashierName: 'Luis', shiftId: 'turno-1', date: '2026-12-16', paidAt: ahora, sync_status: 'pending' });
const gasto = (id, method) => ({ id, category: 'Insumos', description: 'Hielo', amount: 30000, method, date: '2026-12-16', createdAt: ahora, shiftId: 'turno-1', sync_status: 'pending' });
// Como saveInvoiceEdit (modules.js)
let reloj = ahora;
function corregir(p, qty, method) {
  reloj += 5000;
  p.items = [{ ...p.items[0], qty }]; p.amount = 9000 * qty; p.method = method; p.payments = [{ method, amount: p.amount }];
  p.sync_status = 'pending'; p.editedAt = reloj; p.editedBy = 'Admin'; p.updated_at = new Date(reloj).toISOString();
}
let pasadas = 0;
const ok = msg => { pasadas++; console.log(`  ✓ ${msg}`); };

(async () => {
  const sb = createMockSupabase({ businessId: BID, metaVentasGastos: true });
  const A = nuevaCaja('A', sb), B = nuevaCaja('B', sb);

  // 1. Gastos y compras
  A.st.expenses.push(gasto('expense-nequi', 'Nequi'), gasto('expense-efectivo', 'Efectivo'));
  A.st.purchases.push({ id: 'pur-1', supplier: 'Bavaria', date: '2026-12-16', method: 'Transferencia', lines: [], total: 120000, createdAt: ahora, shiftId: 'turno-1', sync_status: 'pending' });
  await A.subir(); await B.descargar();
  const porId = id => [...B.st.expenses, ...B.st.purchases].find(g => g.id === id);
  assert.strictEqual(porId('expense-nequi').method, 'Nequi');
  assert.strictEqual(porId('expense-nequi').shiftId, 'turno-1');
  assert.strictEqual(porId('expense-efectivo').method, 'Efectivo');
  assert.strictEqual(porId('expense-efectivo').shiftId, 'turno-1');
  assert.strictEqual(porId('pur-1').method, 'Transferencia');
  assert.strictEqual(porId('pur-1').shiftId, 'turno-1');
  ok('gastos y compras llegan a la otra caja con su medio de pago y su turno');

  // 2. Número y mesero
  A.st.payments.push(venta('pay-1', 'FAC-00041'));
  await A.subir(); await B.descargar();
  assert.strictEqual(B.venta('pay-1').invoiceNo, 'FAC-00041');
  assert.strictEqual(B.venta('pay-1').waiterName, 'Ana');
  assert.strictEqual(B.venta('pay-1').waiterId, 'u_ana');
  assert.strictEqual(B.venta('pay-1').cashierId, 'u_luis');
  assert.strictEqual(B.st.invoiceCounter, 41, 'la siguiente factura de B no repite un número ya usado');
  ok('la factura llega con su número, mesero y cajero, y el consecutivo de la otra caja avanza');

  // 3a. Corrección, por descarga
  corregir(A.venta('pay-1'), 3, 'Nequi');
  await A.subir(); await B.descargar();
  assert.strictEqual(B.venta('pay-1').amount, 27000);
  assert.strictEqual(B.venta('pay-1').method, 'Nequi');
  assert.strictEqual(B.venta('pay-1').items[0].qty, 3);
  assert.deepStrictEqual(B.venta('pay-1').payments, [{ method: 'Nequi', amount: 27000 }]);
  assert.strictEqual(B.venta('pay-1').editedBy, 'Admin');
  assert.strictEqual(B.st.payments.length, 1, 'se actualiza la misma factura, no entra otra');
  ok('una factura corregida en A llega a B con valor, productos y medio de pago nuevos');

  // 3b. Corrección hecha en la caja que la había descargado: vuelve a la que la cobró
  corregir(B.venta('pay-1'), 1, 'Daviplata');
  await B.subir(); await A.descargar();
  assert.strictEqual(A.venta('pay-1').amount, 9000);
  assert.strictEqual(A.venta('pay-1').method, 'Daviplata');
  assert.strictEqual(A.venta('pay-1').invoiceNo, 'FAC-00041');
  ok('también en el otro sentido: corregida en B, llega a la caja que la cobró');

  // 3c. Sin cambios en la nube no se vuelve a bajar ninguna factura
  const fromReal = sb.from;
  let filasPedidas = 0;
  sb.from = table => {
    const q = fromReal(table);
    if (table === 'ventas') { const inReal = q.in; q.in = (col, vals) => { filasPedidas += vals.length; return inReal(col, vals); }; }
    return q;
  };
  await A.descargar(); await B.descargar(); await A.descargar(); await B.descargar();
  assert.strictEqual(filasPedidas, 0, `se volvieron a pedir ${filasPedidas} facturas sin cambios`);
  sb.from = fromReal;
  ok('sin correcciones nuevas, la descarga sigue trayendo solo ids');

  // 3d. Una corrección local sin subir no la pisa lo que llega de la nube
  corregir(A.venta('pay-1'), 5, 'Efectivo');
  await A.subir();
  corregir(B.venta('pay-1'), 7, 'Efectivo');
  await B.descargar();
  assert.strictEqual(B.venta('pay-1').amount, 63000);
  assert.strictEqual(B.venta('pay-1').sync_status, 'pending');
  await B.subir(); await A.descargar();
  assert.strictEqual(A.venta('pay-1').amount, 63000);
  ok('una corrección local sin subir se conserva al descargar y después sube');

  // 3e. Tiempo real
  A.usar();
  // setupRealtime es interno de sync.js: se ejecuta en un contexto propio que comparte los globales de la prueba
  require('vm').runInThisContext(`(function (require, module) {${require('fs').readFileSync(require.resolve('../sync.js'), 'utf8')}\n; setupRealtime(); })`)(require, { exports: {} });
  const fila = { ...sb.__tables.ventas[0], total: 45000, method: 'Transferencia', updated_at: new Date(reloj + 60000).toISOString() };
  sb.__emitir('ventas', 'UPDATE', { new: fila });
  assert.strictEqual(A.venta('pay-1').amount, 45000);
  assert.strictEqual(A.venta('pay-1').method, 'Transferencia');
  sb.__emitir('ventas', 'INSERT', { new: { ...fila, id: 'pay-vivo', meta: { invoiceNo: 'FAC-00050', waiterName: 'Sara' } } });
  assert.strictEqual(A.venta('pay-vivo').invoiceNo, 'FAC-00050');
  assert.strictEqual(A.venta('pay-vivo').waiterName, 'Sara');
  assert.strictEqual(A.st.invoiceCounter, 50);
  ok('en tiempo real llegan la corrección al instante y las ventas nuevas con número y mesero');

  // 4. Sin la columna meta
  const opciones = { businessId: BID, metaVentasGastos: false };
  const viejo = createMockSupabase(opciones);
  const C = nuevaCaja('C', viejo), D = nuevaCaja('D', viejo);
  C.st.payments.push(venta('pay-c', 'FAC-00001'));
  C.st.expenses.push(gasto('expense-c', 'Nequi'));
  let r = await C.subir();
  assert.strictEqual(r.ventas.ok, true); assert.strictEqual(r.gastos.ok, true);
  assert.strictEqual(C.venta('pay-c').sync_status, 'synced');
  assert.ok(!('meta' in viejo.__tables.ventas[0]) && !('meta' in viejo.__tables.gastos[0]));
  await D.descargar();
  assert.strictEqual(D.venta('pay-c').amount, 18000);
  corregir(C.venta('pay-c'), 4, 'Nequi');
  await C.subir(); await D.descargar();
  assert.strictEqual(D.venta('pay-c').amount, 36000);
  ok('sin la columna meta: ventas y gastos suben como antes y las correcciones también llegan');

  // Se aplica el SQL con la app abierta: en menos de 10 minutos empieza a subir meta, sin reiniciar
  viejo.__aplicarMeta();
  const nowReal = Date.now;
  Date.now = () => nowReal() + 11 * 60 * 1000;
  C.st.payments.push(venta('pay-c2', 'FAC-00002'));
  await C.subir();
  Date.now = nowReal;
  assert.strictEqual(viejo.__tables.ventas.find(v => v.id === 'pay-c2').meta.invoiceNo, 'FAC-00002');
  ok('al aplicar el SQL con la app abierta, se detecta sola');

  console.log(`\n${pasadas} PRUEBAS SUPERADAS`);
  process.exit(0);
})().catch(e => { console.error('✗', e); process.exit(1); });

// scratch/test-cierres-entre-cajas.js
// El historial de cierres de caja se arma con turnos_caja: cada equipo baja los cierres de los demás y sube los suyos
// que no llegaron, pero nunca mientras haya una caja abierta (ese aviso en vivo se la cerraría a las otras cajas).

const assert = require('assert');
const { createMockSupabase } = require('./mock-supabase.js');

global.window = global;
global.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, readyState: 'loading' };
global.navigator = { onLine: true };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.scheduleSave = () => {};
global.renderAll = () => {};
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[NexoSync]')) orig(...a); })(console.log);
console.warn = () => {};
global.__FORCE_DEMO_MODE__ = false;

const BID = 'bar_cierres';
const sb = createMockSupabase({ businessId: BID });
global.supabase = { createClient: () => sb };
const equipo = () => ({ profile: { syncId: BID }, terminal: { businessId: BID }, cashShift: { status: 'closed' }, closedShifts: [], users: [] });
const A = equipo(), B = equipo();
global.state = A;
const sync = require('../sync.js');
const correr = async e => { global.state = e; return sync.syncCierres(); };
const ok = msg => console.log(`  ✓ ${msg}`);
const t0 = Date.parse('2026-12-10T22:00:00Z'), H = 3600000;
const cierre = (id, horas, extra = {}) => ({
  id, date: '2026-12-10', openedAt: t0 + horas * H, closedAt: t0 + (horas + 6) * H, openingCash: 70000,
  cashSales: 500000, otherSales: 120000, cashExpenses: 30000, totalSales: 620000, expected: 540000, counted: 535000, difference: -5000, closedBy: 'Ana', ...extra,
});
const turnos = () => sb.__tables.turnos_caja || [];

(async () => {
  A.closedShifts.push(cierre('shift-a1', 0));
  assert.strictEqual((await correr(A)).ok, true);
  assert.strictEqual(turnos().length, 1);
  ok('un cierre que nunca llegó a la nube se sube');

  await correr(B);
  assert.strictEqual(B.closedShifts.length, 1);
  const c = B.closedShifts[0];
  assert.deepStrictEqual([c.openingCash, c.cashSales, c.otherSales, c.cashExpenses, c.totalSales, c.expected, c.counted, c.difference],
    [70000, 500000, 120000, 30000, 620000, 540000, 535000, -5000]);
  assert.strictEqual(c.closedAt, t0 + 6 * H);
  assert.strictEqual(c.remote, true);
  ok('el otro equipo lo recibe con las mismas cifras');

  await correr(A); await correr(B); await correr(B);
  assert.strictEqual(A.closedShifts.length, 1);
  assert.strictEqual(B.closedShifts.length, 1);
  assert.strictEqual(turnos().length, 1);
  assert.ok(!A.closedShifts[0].remote);
  ok('repetir la sincronización no duplica nada ni toca el cierre propio');

  B.closedShifts.push(cierre('shift-b1', -48));
  await correr(B);
  await correr(A);
  assert.deepStrictEqual(A.closedShifts.map(s => s.closedAt), [t0 - 42 * H, t0 + 6 * H]);
  ok('quedan en orden de fecha aunque lleguen en otro');

  A.closedShifts.push(cierre('shift-a2', 24));
  A.cashShift = { status: 'open', id: 'shift-a3' };
  await correr(A);
  assert.strictEqual(turnos().length, 2);
  ok('con la caja abierta en este equipo no se sube ningún cierre viejo');

  A.cashShift = { status: 'closed' };
  turnos().push({ id: 'abierto-en-otro', business_id: BID, estado: 'abierto', monto_apertura: 70000, monto_cierre: null, fecha_cierre: null });
  await correr(A);
  assert.strictEqual(turnos().length, 3);
  ok('con la caja abierta en otro equipo tampoco');

  await correr(B);
  assert.ok(!B.closedShifts.some(s => s.id === 'abierto-en-otro'));
  ok('un turno abierto no aparece como cierre');

  turnos().find(t => t.id === 'abierto-en-otro').estado = 'cerrado';
  await correr(B);
  assert.ok(!B.closedShifts.some(s => s.id === 'abierto-en-otro'));
  ok('un turno marcado cerrado sin arqueo (sin efectivo contado) tampoco');

  await correr(A);
  assert.strictEqual(turnos().length, 4);
  ok('con todas las cajas cerradas, el pendiente sube');
  process.exit(0);
})().catch(e => { console.error('✗', e.stack || e); process.exit(1); });

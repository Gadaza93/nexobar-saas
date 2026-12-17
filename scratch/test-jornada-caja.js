// scratch/test-jornada-caja.js
// «Hoy» es la jornada del bar: de abrir caja a cerrar caja, no de medianoche a medianoche (decisión de la usuaria,
// 17-12-2026). Antes, una noche de bar quedaba partida en dos días en «Ventas hoy» y en Reportes › Hoy.
// Se ejecutan jornadaActual, jornadaAnterior, deJornada, paymentsToday, reportBounds y reportPayments reales de app.js.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const bloque = (desde, hasta) => { const i = app.indexOf(desde), j = app.indexOf(hasta, i + 1); assert.ok(i >= 0 && j > i, desde); return app.slice(i, j); };
const linea = p => { const l = app.split(/\r?\n/).find(x => x.startsWith(p)); assert.ok(l, p); return l; };

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ms = (fecha, hora) => new Date(`${fecha}T${hora}:00`).getTime();
let hoy = '2026-12-17';
const ctx = vm.createContext({ localISO: iso, state: {} });
ctx.today = () => hoy;
ctx.globalThis = ctx;
vm.runInContext([
  bloque('// «Hoy» es la jornada del bar', 'globalThis.jornadaActual'),
  'var reportRange = "today", reportDate = "";',
  linea('function parseISO'), bloque('// «Hoy» en Reportes = la jornada', 'function shortDate'),
].join('\n'), ctx);
const run = c => vm.runInContext(c, ctx);
const venta = (id, fecha, shiftId, amount = 10000) => ({ id, date: fecha, shiftId, amount });

// 1. Turno abierto a las 8 p. m. del 16 que sigue a las 2 a. m. del 17: «Hoy» es toda la noche, no se parte
hoy = '2026-12-17';
ctx.state = {
  cashShift: { id: 'noche', status: 'open', date: '2026-12-16', openedAt: ms('2026-12-16', '20:00'), openingCash: 0 },
  closedShifts: [{ id: 'anterior', openedAt: ms('2026-12-15', '20:00'), closedAt: ms('2026-12-16', '03:00'), date: '2026-12-16' }],
  payments: [venta('a', '2026-12-16', 'noche'), venta('b', '2026-12-17', 'noche'), venta('c', '2026-12-16', 'anterior'), venta('d', '2026-12-15', 'anterior')],
  expenses: [], purchases: [],
};
assert.deepStrictEqual(run('paymentsToday().map(p => p.id)'), ['a', 'b'], 'las ventas antes y después de medianoche son de la misma jornada');
assert.deepStrictEqual(JSON.parse(JSON.stringify(run('reportBounds()'))), { from: '2026-12-16', to: '2026-12-17' });
assert.deepStrictEqual(run('reportPayments().map(p => p.id)'), ['a', 'b'], 'Reportes › Hoy usa el turno');
assert.strictEqual(run('jornadaAnterior().id'), 'anterior');
console.log('✓ con caja abierta, «Hoy» es el turno completo aunque pase la medianoche');

// 2. Una venta del turno anterior con fecha de hoy (madrugada) no se cuela en la jornada nueva
ctx.state.payments.push(venta('e', '2026-12-16', 'anterior'));
assert.ok(!run('paymentsToday().map(p => p.id)').includes('e'));
console.log('✓ las ventas de la madrugada del turno anterior no se cuentan en el turno nuevo');

// 3. Caja cerrada: «Hoy» muestra el último turno cerrado hasta que se abra otro
ctx.state.closedShifts.push({ id: 'noche', openedAt: ms('2026-12-16', '20:00'), closedAt: ms('2026-12-17', '03:30'), date: '2026-12-17' });
ctx.state.cashShift = { status: 'closed', lastClosedAt: ms('2026-12-17', '03:30') };
hoy = '2026-12-17';
const j = run('jornadaActual()');
assert.strictEqual(j.id, 'noche'); assert.strictEqual(j.abierta, false);
assert.deepStrictEqual(run('paymentsToday().map(p => p.id)'), ['a', 'b']);
console.log('✓ con caja cerrada, «Hoy» muestra el último turno hasta abrir el siguiente');

// 4. Gastos: por turno; uno con fecha anterior (fueraDeTurno) no entra en la jornada
const gastoTurno = { shiftId: 'noche', date: '2026-12-17' }, gastoViejo = { fueraDeTurno: true, date: '2026-12-16' };
assert.strictEqual(run(`deJornada(${JSON.stringify(gastoTurno)})`), true);
assert.strictEqual(run(`deJornada(${JSON.stringify(gastoViejo)})`), false);
console.log('✓ los gastos van por turno y los de fecha anterior no entran en la jornada');

// 5. Bar sin turnos todavía: «Hoy» es el día calendario, como antes
ctx.state = { cashShift: { status: 'closed' }, closedShifts: [], payments: [venta('x', '2026-12-17'), venta('y', '2026-12-16')] };
assert.strictEqual(run('jornadaActual()'), null);
assert.deepStrictEqual(run('paymentsToday().map(p => p.id)'), ['x']);
console.log('✓ sin turnos, «Hoy» sigue siendo el día calendario');

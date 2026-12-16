// scratch/test-plano-equipo-nuevo.js
// Un equipo recién vinculado tiene que mostrar el plano de mesas del negocio. La descarga mezcla la configuración
// remota en el perfil antes de aplicar el plano: comparándolo consigo mismo, se quedaban las mesas de fábrica.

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
global.paymentTimestamp = p => p.paidAt || p.createdAt;
global.activeOrderForTable = id => (global.state.orders || []).find(o => o.tableId === id) || null;
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[NexoSync]')) orig(...a); })(console.log);
global.__FORCE_DEMO_MODE__ = false;

require('../modules.js');

const BID = 'bar_plano';
const mesa = (id, name) => ({ id, name, zone: 'Salón', tipo: 'mesa', posX: 30, posY: 40 });
const plano = { updatedAt: 1000, tables: [mesa('m1', 'Mesa 1'), mesa('m8', 'Mesa 8'), mesa('rana1', 'rana 1')] };
const fabrica = () => [mesa('m1', 'Mesa 1'), mesa('t1', 'Terraza 1'), mesa('l1', 'Lounge')];

async function descargar({ tables, floorPlan, orders = [] }) {
  const sb = createMockSupabase({ businessId: BID });
  const negocios = (sb.__tables.negocios ||= []);
  negocios.splice(0, negocios.length, { id: BID, nombre: 'Bar', activo: true, plan: 'pro', configuracion: { floorPlan: structuredClone(plano) } });
  delete require.cache[require.resolve('../sync.js')];
  global.supabase = { createClient: () => sb };
  const sync = require('../sync.js');
  global.state = { profile: { syncId: BID, name: 'Bar', sync_status: 'synced', ...(floorPlan ? { floorPlan } : {}) }, terminal: { businessId: BID }, tables, products: [], inventory: [], categories: [], payments: [], expenses: [], purchases: [], suppliers: [], stockLog: [], orders, invoiceCounter: 0 };
  assert.strictEqual((await sync.pullAllFromSupabase(BID)).ok, true);
  return global.state.tables.map(t => t.name);
}
const ok = msg => console.log(`  ✓ ${msg}`);
const delNegocio = ['Mesa 1', 'Mesa 8', 'rana 1'];

(async () => {
  assert.deepStrictEqual(await descargar({ tables: fabrica() }), delNegocio);
  ok('equipo recién vinculado: baja el plano del negocio');

  assert.deepStrictEqual(await descargar({ tables: fabrica(), floorPlan: structuredClone(plano) }), delNegocio);
  ok('equipo que ya quedó mal (misma fecha, mesas de fábrica): se corrige solo');

  assert.deepStrictEqual(await descargar({ tables: fabrica(), floorPlan: { updatedAt: 500, tables: fabrica() } }), delNegocio);
  ok('equipo con un plano más viejo: recibe el nuevo');

  const propias = [mesa('m1', 'Mesa 1'), mesa('nueva', 'Mesa nueva')];
  assert.deepStrictEqual(await descargar({ tables: structuredClone(propias), floorPlan: { updatedAt: 2000, tables: propias } }), ['Mesa 1', 'Mesa nueva']);
  ok('equipo con un plano más reciente que el del servidor: conserva el suyo');

  const conExtra = [...structuredClone(plano.tables), mesa('x1', 'Mesa con cuenta')];
  assert.deepStrictEqual(await descargar({ tables: conExtra, floorPlan: structuredClone(plano), orders: [{ id: 'o1', tableId: 'x1', status: 'open', items: [{ qty: 1 }] }] }), [...delNegocio, 'Mesa con cuenta']);
  ok('una mesa de más con cuenta abierta se conserva');
  process.exit(0);
})().catch(e => { console.error('✗', e.message || e); process.exit(1); });

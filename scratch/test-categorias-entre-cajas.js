// scratch/test-categorias-entre-cajas.js
// Las categorías viajan entre equipos en negocios.configuracion.categorias (17-12-2026): antes una categoría sin
// productos se quedaba en el equipo donde se creó. Se unen por nombre, gana el cambio más reciente y una borrada o
// renombrada no revive desde otra caja. Dos cajas contra la nube simulada, con marcarCategoria real de app.js.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createMockSupabase } = require('./mock-supabase.js');

global.window = global;
global.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, readyState: 'loading' };
global.navigator = { onLine: true };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.today = () => '2026-12-17';
global.showToast = () => {};
global.saveState = () => {};
global.scheduleSave = () => {};
global.renderAll = () => {};
global.paymentTimestamp = p => p.paidAt || p.createdAt;
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[NexoSync]')) orig(...a); })(console.log);
console.warn = () => {};
global.__FORCE_DEMO_MODE__ = false;

require('../modules.js');
// marcarCategoria real de app.js
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const i = app.indexOf('function marcarCategoria'), j = app.indexOf('function subirCategorias');
(0, eval)(app.slice(i, j));

const BID = 'bar_categorias';
const sb = createMockSupabase({ businessId: BID });
const negocios = (sb.__tables.negocios ||= []);
negocios.splice(0, negocios.length, { id: BID, nombre: 'Bar', activo: true, plan: 'pro', configuracion: {} });
global.supabase = { createClient: () => sb };
const sync = require('../sync.js');

const equipo = id => ({
  profile: { syncId: BID, name: 'Bar', sync_status: 'synced' }, terminal: { businessId: BID }, tables: [], products: [], inventory: [],
  categories: ['Cervezas', 'Licores', 'Otros'], payments: [], expenses: [], purchases: [], suppliers: [], stockLog: [], orders: [], invoiceCounter: 0,
  users: [{ ...newUser('Administrador', 'admin', '1234'), id }],
});
const A = equipo('admin-a'), B = equipo('admin-b');
const usar = e => { global.state = e; };
const bajar = async e => { usar(e); assert.strictEqual((await sync.pullAllFromSupabase(BID)).ok, true); };
const subir = async e => { usar(e); e.profile.sync_status = 'pending'; const r = await sync.syncAll(); assert.strictEqual(r.negocios?.ok, true, JSON.stringify(r)); };
const tiene = (e, c) => e.categories.some(x => x.toLowerCase() === c.toLowerCase());
const ok = msg => console.log(`  ✓ ${msg}`);
const espera = () => new Promise(r => setTimeout(r, 5));

(async () => {
  // 1. Una categoría vacía creada en la caja A llega a la caja B
  usar(A); A.categories.push('Promos'); marcarCategoria('Promos');
  await subir(A);
  await bajar(B);
  assert.ok(tiene(B, 'Promos'), 'la categoría sin productos llega al otro equipo');
  ok('una categoría sin productos creada en un equipo aparece en el otro');

  // 2. Borrada en B: desaparece en A y no revive cuando A vuelve a subir
  await espera();
  usar(B); B.categories = B.categories.filter(c => c !== 'Licores'); marcarCategoria('Licores', true);
  await subir(B);
  await bajar(A);
  assert.ok(!tiene(A, 'Licores'), 'la borrada desaparece en el otro equipo');
  await subir(A);
  await bajar(B);
  assert.ok(!tiene(B, 'Licores'), 'y no revive al volver a subir desde el otro equipo');
  ok('una categoría borrada en un equipo se borra en el otro y no revive');

  // 3. Renombrada en A: el nombre nuevo llega a B y el viejo se va
  await espera();
  usar(A); A.categories = A.categories.map(c => c === 'Promos' ? 'Promociones' : c); marcarCategoria('Promos', true); marcarCategoria('Promociones');
  await subir(A);
  await bajar(B);
  assert.ok(tiene(B, 'Promociones') && !tiene(B, 'Promos'));
  ok('un cambio de nombre llega al otro equipo sin dejar la categoría vieja');

  // 4. Una categoría que usan los productos de este equipo no se pierde aunque otro la haya borrado
  usar(B); B.products.push({ id: 'p1', name: 'Ron', category: 'Rones', price: 1 });
  B.categories.push('Rones');
  await espera(); usar(A); marcarCategoria('Rones', true); await subir(A);
  await bajar(B);
  assert.ok(tiene(B, 'Rones'), 'la categoría de un producto existente se conserva');
  ok('la categoría de un producto existente se conserva aunque otro equipo la haya borrado');

  console.log('\n4 PRUEBAS SUPERADAS');
})().catch(e => { console.error(e); process.exit(1); });

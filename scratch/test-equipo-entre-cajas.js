// scratch/test-equipo-entre-cajas.js
// Meseros y cajeros viajan entre equipos en negocios.configuracion.equipo: se unen por id y gana el cambio más
// reciente de cada persona. El administrador principal de cada equipo sigue con su camino propio (admin_hash).

const assert = require('assert');
const { createMockSupabase } = require('./mock-supabase.js');

global.window = global;
global.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, readyState: 'loading' };
global.navigator = { onLine: true };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.today = () => '2026-12-16';
global.showToast = () => {};
global.saveState = () => {};
global.scheduleSave = () => {};
global.renderAll = () => {};
global.paymentTimestamp = p => p.paidAt || p.createdAt;
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[NexoSync]')) orig(...a); })(console.log);
console.warn = () => {};
global.__FORCE_DEMO_MODE__ = false;

require('../modules.js');

const BID = 'bar_equipo';
const sb = createMockSupabase({ businessId: BID });
const negocios = (sb.__tables.negocios ||= []);
negocios.splice(0, negocios.length, { id: BID, nombre: 'Bar', activo: true, plan: 'pro', configuracion: {} });
global.supabase = { createClient: () => sb };
const sync = require('../sync.js');

const equipo = id => ({
  profile: { syncId: BID, name: 'Bar', sync_status: 'synced' }, terminal: { businessId: BID }, tables: [], products: [], inventory: [], categories: [],
  payments: [], expenses: [], purchases: [], suppliers: [], stockLog: [], orders: [], invoiceCounter: 0,
  users: [{ ...newUser('Administrador', 'admin', '1234'), id }],
});
const A = equipo('admin-a'), B = equipo('admin-b');
const usar = e => { global.state = e; };
const bajar = async e => { usar(e); assert.strictEqual((await sync.pullAllFromSupabase(BID)).ok, true); };
const subir = async e => { usar(e); e.profile.sync_status = 'pending'; const r = await sync.syncAll(); assert.strictEqual(r.negocios?.ok, true, JSON.stringify(r)); };
const buscar = (e, name) => e.users.find(u => u.name === name);
const entra = (u, pin) => u.pinHash === hashPin(pin, u.salt);
const ok = msg => console.log(`  ✓ ${msg}`);

(async () => {
  const ana = newUser('Ana', 'mesero', '1111');
  A.users.push(ana);
  await subir(A);
  assert.deepStrictEqual(negocios[0].configuracion.equipo.map(u => u.name), ['Ana']);
  ok('se suben meseros y cajeros, sin el administrador principal');

  await bajar(B);
  assert.ok(entra(buscar(B, 'Ana'), '1111'));
  assert.deepStrictEqual(B.users.filter(u => u.role === 'admin').map(u => u.id), ['admin-b']);
  ok('el otro equipo recibe a la mesera y entra con el mismo PIN');

  setUserPin(buscar(B, 'Ana'), '2222');
  await subir(B);
  await bajar(A);
  assert.ok(entra(buscar(A, 'Ana'), '2222'));
  ok('un PIN cambiado en el segundo equipo vuelve al primero');

  Object.assign(buscar(A, 'Ana'), { active: false }); tocarUsuario(buscar(A, 'Ana'));
  await subir(A);
  await bajar(B);
  assert.strictEqual(buscar(B, 'Ana').active, false);
  ok('desactivar a alguien lo desactiva en los demás');

  Object.assign(buscar(B, 'Ana'), { name: 'Ana María', active: true }); tocarUsuario(buscar(B, 'Ana María'));
  await subir(B);
  await bajar(A);
  assert.deepStrictEqual(A.users.map(u => u.name), ['Administrador', 'Ana María']);
  ok('cambiar el nombre no duplica a la persona');

  // B crea un cajero; A, que aún no lo ha bajado, reescribe la configuración (p. ej. por abrir caja)
  B.users.push(newUser('Luis', 'cajero', '3333'));
  await subir(B);
  await subir(A);
  assert.deepStrictEqual(negocios[0].configuracion.equipo.map(u => u.name).sort(), ['Ana María', 'Luis']);
  ok('un equipo atrasado que guarda otra cosa no borra a nadie');

  // Una versión vieja de la app (o una escritura a la vez) dejó la lista sin Luis: quien lo tiene lo repone
  negocios[0].configuracion.equipo = negocios[0].configuracion.equipo.filter(u => u.name !== 'Luis');
  await bajar(B);
  assert.ok(buscar(B, 'Luis'));
  assert.strictEqual(B.profile.sync_status, 'pending');
  usar(B); await sync.syncAll();
  assert.ok(negocios[0].configuracion.equipo.some(u => u.name === 'Luis'));
  ok('si la nube pierde a alguien, el equipo que lo tiene lo vuelve a subir');

  await bajar(A);
  await bajar(B);
  assert.strictEqual(B.profile.sync_status, 'synced');
  ok('cuando todos están iguales no queda nada por subir');

  // La misma persona creada por separado en dos equipos antes de esta versión
  const C = equipo('admin-c');
  C.users.push({ ...newUser('luis', 'cajero', '4444'), createdAt: 5 });
  await bajar(C);
  assert.strictEqual(C.users.filter(u => u.name.toLowerCase() === 'luis').length, 1);
  assert.ok(entra(C.users.find(u => u.name.toLowerCase() === 'luis'), '3333'));
  ok('mismo nombre creado en dos equipos: queda uno solo, el más reciente');
  process.exit(0);
})().catch(e => { console.error('✗', e.stack || e); process.exit(1); });

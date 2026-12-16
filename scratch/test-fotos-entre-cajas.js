// scratch/test-fotos-entre-cajas.js
// Las fotos de los productos viajan en su propia tabla (fotos_productos). Sin la tabla, la app no intenta nada.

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

const BID = 'bar_fotos';
const sb = createMockSupabase({ businessId: BID, seed: { productos: [{ id: 'p-cerveza', business_id: BID }, { id: 'p-ron', business_id: BID }] } });
const fromReal = sb.from.bind(sb);
let hayTabla = false, sinRed = false;
sb.from = t => {
  if (t === 'fotos_productos' && !hayTabla) return { select: () => ({ limit: async () => ({ error: { message: 'relation "public.fotos_productos" does not exist' } }) }) };
  const q = fromReal(t);
  if (t === 'fotos_productos' && sinRed) q.upsert = () => ({ select: async () => ({ data: null, error: { message: 'Failed to fetch' } }) });
  return q;
};
global.supabase = { createClient: () => sb };
const cargar = () => { delete require.cache[require.resolve('../sync.js')]; return require('../sync.js'); };

const equipo = () => ({
  profile: { syncId: BID }, terminal: { businessId: BID },
  products: [{ id: 'p-cerveza', sync_status: 'synced', image: null }, { id: 'p-ron', sync_status: 'synced', image: null }],
});
const A = equipo(), B = equipo();
const foto = n => `data:image/webp;base64,${Buffer.from(n).toString('base64')}`;
const de = (e, id = 'p-cerveza') => e.products.find(p => p.id === id);
const ok = msg => console.log(`  ✓ ${msg}`);
let sync;
const correr = async e => { global.state = e; await new Promise(r => setTimeout(r, 5)); return sync.syncFotos(); };

(async () => {
  de(A).image = foto('uno');
  global.state = A;
  sync = cargar();
  assert.strictEqual((await correr(A)).ok, true);
  assert.strictEqual((sb.__tables.fotos_productos || []).length, 0);
  assert.strictEqual(de(A).image, foto('uno'));
  ok('sin la tabla en el servidor no se sube nada ni se toca la foto local');

  hayTabla = true;
  sync = cargar(); // como al volver a abrir la app
  await correr(A);
  assert.deepStrictEqual(sb.__tables.fotos_productos.map(f => [f.id, f.imagen]), [['p-cerveza', foto('uno')]]);
  ok('las fotos que ya había en un equipo suben solas');

  await correr(B);
  assert.strictEqual(de(B).image, foto('uno'));
  assert.strictEqual(de(B, 'p-ron').image, null);
  ok('el otro equipo la recibe, en el producto que es');

  Object.assign(de(B), { image: foto('dos'), imagePending: true });
  await correr(B);
  assert.ok(!de(B).imagePending);
  await correr(A);
  assert.strictEqual(de(A).image, foto('dos'));
  ok('cambiar la foto en el segundo equipo la cambia en el primero');

  Object.assign(de(A), { image: foto('tres'), imagePending: true });
  sinRed = true;
  await correr(A);
  assert.ok(de(A).imagePending);
  assert.strictEqual(de(A).image, foto('tres'));
  sinRed = false;
  await correr(A);
  await correr(B);
  assert.strictEqual(de(B).image, foto('tres'));
  ok('si falla la subida, la foto se queda pendiente y sube después');

  Object.assign(de(A), { image: null, imagePending: true });
  await correr(A);
  await correr(B);
  assert.strictEqual(de(B).image, null);
  ok('quitar la foto la quita en los demás');

  de(A, 'p-ron').image = foto('ron');
  de(A, 'p-ron').sync_status = 'pending';
  await correr(A);
  assert.ok(!sb.__tables.fotos_productos.some(f => f.id === 'p-ron'));
  de(A, 'p-ron').sync_status = 'synced';
  await correr(A);
  assert.ok(sb.__tables.fotos_productos.some(f => f.id === 'p-ron'));
  ok('la foto de un producto nuevo espera a que el producto esté en la nube');

  sb.__tables.fotos_productos.find(f => f.id === 'p-ron').imagen = 'javascript:alert(1)';
  await correr(B);
  assert.strictEqual(de(B, 'p-ron').image, null);
  ok('algo que no es una imagen no llega al equipo');
  process.exit(0);
})().catch(e => { console.error('✗', e.stack || e); process.exit(1); });

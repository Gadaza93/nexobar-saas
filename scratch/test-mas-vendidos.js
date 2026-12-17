// scratch/test-mas-vendidos.js
// Acceso rápido «⭐ Más vendidos» en el pedido (pedido de una cajera, 17-12-2026): pestaña que abre por defecto con
// los productos que más unidades vendieron en 30 días (90 si hay pocas ventas), en orden de ventas; el buscador en
// esa pestaña busca en todo el catálogo; sin ventas no aparece y el pedido abre en «Todos».
// Se ejecutan masVendidosIds, categoriaInicialPedido y renderOrderCatalog reales de app.js.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const bloque = (desde, hasta) => {
  const i = app.indexOf(desde), j = app.indexOf(hasta, i + 1);
  assert.ok(i >= 0 && j > i, `no se encontró ${desde}`);
  return app.slice(i, j);
};

const els = { '#categoryTabs': { innerHTML: '' }, '#productGrid': { innerHTML: '' }, '#productSearch': { value: '' } };
const hoy = new Date();
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const haceDias = n => iso(new Date(Date.now() - n * 86400000));
const productos = ['aguila', 'poker', 'club', 'ron', 'agua', 'michelada', 'gaseosa'].map((id, i) => ({ id, name: id.toUpperCase(), category: i < 3 ? 'Cervezas' : 'Otros', price: 5000, stock: 10 }));
const venta = (dias, items) => ({ id: `v${Math.random()}`, date: haceDias(dias), items: items.map(([productId, qty]) => ({ productId, qty })) });

const ctx = vm.createContext({
  document: { querySelector: s => els[s] || null, activeElement: null },
  localISO: iso, today: () => iso(hoy),
  escapeHtml: s => String(s), money: { format: n => `$${n}` }, formatQty: n => String(n),
  productVisual: () => '', safeImageSrc: () => '',
  state: { products: productos, categories: [], payments: [], activeCategory: 'Todos', search: '' },
});
ctx.getPOSProducts = () => ctx.state.products;
ctx.globalThis = ctx;
vm.runInContext(bloque('// Orden de las listas de productos', 'function renderOrderTicket') + '\nthis.MAS = MAS_VENDIDOS;', ctx);
const MAS = ctx.MAS;
const enGrilla = () => [...els['#productGrid'].innerHTML.matchAll(/data-product="([^"]+)"/g)].map(m => m[1]);

// 1. Sin ventas: no aparece la pestaña y el pedido abre en «Todos»
assert.strictEqual(vm.runInContext('categoriaInicialPedido()', ctx), 'Todos');
vm.runInContext('renderOrderCatalog()', ctx);
assert.ok(!els['#categoryTabs'].innerHTML.includes(MAS), 'sin ventas no hay pestaña de más vendidos');
console.log('✓ sin ventas no aparece «Más vendidos» y el pedido abre en «Todos»');

// 2. Con ventas: abre en «Más vendidos», ordenados por unidades; lo viejo (más de 90 días) no cuenta
ctx.state.payments = [
  venta(1, [['poker', 10], ['aguila', 3]]), venta(2, [['ron', 6], ['aguila', 4]]), venta(5, [['agua', 1], ['club', 2]]),
  venta(10, [['michelada', 5]]), venta(200, [['gaseosa', 99]]),
];
ctx.state.activeCategory = vm.runInContext('categoriaInicialPedido()', ctx);
assert.strictEqual(ctx.state.activeCategory, MAS);
vm.runInContext('renderOrderCatalog()', ctx);
assert.ok(els['#categoryTabs'].innerHTML.indexOf(MAS) < els['#categoryTabs'].innerHTML.indexOf('Todos'), 'es la primera pestaña');
assert.deepStrictEqual(enGrilla(), ['poker', 'aguila', 'ron', 'michelada', 'club', 'agua']);
console.log('✓ con ventas abre en «Más vendidos», en orden de unidades vendidas y sin ventas viejas');

// 3. Escribir en el buscador estando en «Más vendidos» busca en todo el catálogo
ctx.state.search = 'gaseosa';
vm.runInContext('renderOrderCatalog()', ctx);
assert.deepStrictEqual(enGrilla(), ['gaseosa'], 'el buscador encuentra productos que no están entre los más vendidos');
ctx.state.search = '';
console.log('✓ el buscador en «Más vendidos» busca en todo el catálogo');

// 4. Un producto borrado no sale aunque haya vendido, y la lista llega a 12 como máximo
ctx.state.products = productos.filter(p => p.id !== 'poker');
ctx.state.payments.push(venta(0, []));
vm.runInContext('renderOrderCatalog()', ctx);
assert.ok(!enGrilla().includes('poker'), 'un producto borrado no aparece');
assert.ok(vm.runInContext('masVendidosIds().length', ctx) <= 12);
console.log('✓ un producto borrado no aparece y la lista tiene máximo 12');

// 5. Fuera de «Más vendidos» el catálogo va por categoría y nombre (A→Z, con números en orden natural):
//    un producto recién creado no queda de último (pedido de la usuaria, 17-12-2026)
ctx.state.products = [
  { id: 'z', name: 'Zumo', category: 'Otros', price: 1, stock: 1 },
  { id: 'c10', name: 'Cerveza 10', category: 'Cervezas', price: 1, stock: 1 },
  { id: 'a', name: 'águila', category: 'Cervezas', price: 1, stock: 1 },
  { id: 'c2', name: 'Cerveza 2', category: 'Cervezas', price: 1, stock: 1 },
  { id: 'nuevo', name: 'Agua', category: 'Otros', price: 1, stock: 1 }, // el último creado
];
ctx.state.activeCategory = 'Todos';
vm.runInContext('renderOrderCatalog()', ctx);
assert.deepStrictEqual(enGrilla(), ['a', 'c2', 'c10', 'nuevo', 'z']);
ctx.state.activeCategory = 'Otros';
vm.runInContext('renderOrderCatalog()', ctx);
assert.deepStrictEqual(enGrilla(), ['nuevo', 'z'], 'dentro de su categoría, en orden alfabético');
console.log('✓ el catálogo va por categoría y nombre: un producto nuevo queda en su lugar alfabético');

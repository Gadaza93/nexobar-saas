// Los scripts clásicos comparten el ámbito global: una función de app.js con el mismo nombre que una de modules.js
// la pisa en silencio (pasó con draftTotal: «Corregir factura» mostraba $0 de total).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = src('app.js'), modules = src('modules.js');
assert.ok(/^function invoiceDraftTotal\(/m.test(modules), 'modules.js debe definir invoiceDraftTotal');
assert.ok(!/^function invoiceDraftTotal\(/m.test(app), 'app.js no debe redefinir invoiceDraftTotal');
assert.ok(!/^function draftTotal\(/m.test(modules), 'draftTotal es el total de la tanda y vive solo en app.js');
console.log('OK · el total de «Corregir factura» no choca con el de la tanda');

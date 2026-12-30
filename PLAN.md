# PLAN.md — NexoBar POS

Hoja de ruta y estado real del proyecto. **Al empezar cada sesión de trabajo: leer este archivo, seguir con el primer pendiente sin marcar y actualizarlo al terminar.** Las reglas técnicas están en `CLAUDE.md`.

Última verificación: 11-11-2026 (versión 1.2.0, commit `9848045`). Estado de la migración al VPS y de las copias: 17-12-2026 (app publicada: caché `nexobar-pos-v62`, commit `ce541e1`).

## DÓNDE QUEDAMOS (17-12-2026) — leer primero

**Dónde corre NexoBar hoy.** La base y la API están en el VPS de Contabo desde el 16-12-2026 (`https://api-nexobar.netxpremium.com`); la app sigue publicada en Cloudflare (`nexobar.netxpremium.com`, push a `main` despliega). La nube de Supabase (ref `fthjtbhxqqzqpyhtynaa`) está **congelada para escribir** (deshacer: `despliegue/scripts/fase5-descongelar.sql`) y se conserva unas 4 semanas (hasta ~13-01-2027) por seguridad; no borrarla antes. Todo el detalle del servidor, fases y comandos está en `../despliegue/GUIA.md`.

**Acceso al VPS** (89.117.145.7, compartido con NetxStream y NexoRetail): usuario `andres`, llave `~\.ssh\netxstream_vps` (`ssh -i … -o IdentitiesOnly=yes`). NexoBar vive en `/srv/nexobar` (solo root: lo que se hace ahí va con `sudo`, y **la usuaria escribe la contraseña de sudo ella misma en una terminal**; nunca por el chat). Base: contenedor `nexobar-db` (Postgres, rol `supabase_admin`), puerta Kong en el puerto 8200.

**Hecho en la migración y después** (todo verificado en vivo):
- Fases 1–5 de `GUIA.md` (servidor, base restaurada, API, corte) y arreglos de sincronización entre equipos: plano de mesas, meseros y cajeros, fotos de productos (tabla `fotos_productos`), historial de cierres de caja. Ver los `[x]` de P0 más abajo.
- **Copias de seguridad (Fase 6, 17-12-2026):**
  - Local en el VPS: cada 6 h en `/srv/nexobar/copias` (30 días), cron `/etc/cron.d/nexobar-copia`.
  - **Externa y cifrada a Cloudflare R2:** cada 6 h (minuto 47 UTC), cron `/etc/cron.d/nexobar-respaldo-externo`, script `/usr/local/sbin/nexobar-respaldo-externo` (fuente: `../despliegue/scripts/respaldo-externo.sh`). Bucket privado `nexobar-respaldos` (carpetas `diarias/` 14 días, `semanales/` 60, `mensuales/` 365; limpieza automática en R2). Cada copia: `nexobar-<fecha>.dump.age` + `.json` (sha256 y conteos); el script la baja de R2 y compara el sha256. Token de R2 `nexobar-vps-respaldos` (solo ese bucket, solo desde las IP del VPS); su configuración está en `/etc/nexobar/rclone.conf` y `respaldo.env` (solo root).
  - **Llave de cifrado (age):** en el VPS solo está la pública. La **privada** está en el PC de la usuaria, `C:\Users\Jessica Villarreal\age-nexobar\llave-respaldos-nexobar.txt`. **Debe estar también en su gestor de contraseñas y en una copia fuera del PC** (confirmar que lo hizo): sin ella las copias no se abren. No poner ninguna llave en el chat ni en la bóveda.
  - **Ensayo de restauración correcto (17-12-2026):** 6 usuarios, 3 negocios, 244 productos, 1787 ventas, 100 turnos, 9507 movimientos de stock, suma de ventas 29.646.499: idéntico al manifiesto. Se repite con `../despliegue/scripts/respaldo-externo-ensayo.ps1`.
  - **Vigilancia:** `vigilar.sh` en cron cada 5 min (`/etc/cron.d/nexobar-vigilar`) y avisos en healthchecks.io (checks «NexoBar vigilancia» 5 min y «NexoBar copias R2» 6 h, en el proyecto de NetxStream; sus URL, solo en `/etc/nexobar/*.env`). El check de copias se estrena en la corrida de las 18:47 UTC del 17-12: confirmar que quede verde.
  - Para reinstalar o cambiar algo de esto: `../despliegue/scripts/respaldo-externo-desde-pc.ps1` y `vigilar-desde-pc.ps1` (piden sudo y las llaves en la terminal).

**Lo que falta, en este orden:**
1. **Licencia del bar:** renovada el 29-12-2026 (la usuaria dio «+30 días» en Central). Próximo vencimiento hacia el **25-01-2027** (fecha calculada; confirmar en Central). Las licencias se cobran **a mano, sin Wompi** (decisión del 29-12-2026); «Comprar» en la web abre WhatsApp.
2. **Resend al VPS** para que vuelva a funcionar «¿Olvidaste tu contraseña?» (la llave la escribe ella en la terminal). **Antes de apagar la nube vieja de Supabase**, comprobar por dónde entran los avisos de Wompi: las recargas de NetxStream pasan por el `wompi-webhook` de NexoBar. El instalador 1.2.1 va de último, cuando la web esté al 100 % (ver P1).
3. **Ensayo de restauración una vez al mes** y comprobar de vez en cuando que los checks de healthchecks estén verdes. Hacer lo mismo para **NexoRetail** (tiene las copias pendientes; también el arreglo del buffer de nginx que se ofreció y no se hizo).
4. Guardar los valores del `.env` del VPS en el gestor de contraseñas.
5. Menores: comprobar en el bar con dos equipos reales (categorías y corte del día ya resueltos, 17-12-2026).

**Reglas de trabajo con la usuaria:** responder en español sencillo; ella escribe contraseñas de sudo y llaves en la terminal; nada de secretos en el chat ni en `PLAN.md`; decisiones tomadas (p. ej. efectivo contado no obligatorio) están en la bóveda de Obsidian (`10-notas/decisiones/`).

## Cómo trabajamos

**Un chat por área (29-12-2026):** el reparto, los pendientes de cada área y las reglas para no pisarse están en `AREAS.md`.

1. **Una tarea a la vez.** Se termina, se prueba (`npm test`) y se marca aquí antes de empezar otra.
2. **Ideas nuevas van a «Ideas en espera»**, no se meten a mitad de otra tarea.
3. **Orden por capas:** datos → lógica → permisos → nube → reportes → empaque → diseño. Un cambio en una capa de abajo obliga a revisar las de arriba.
4. **Cada arreglo lleva su prueba** en `scratch/test-*.js`.

## Estado por fase

| # | Fase | Estado | Notas |
|---|------|--------|-------|
| 1 | Datos locales (IndexedDB particionado por mes, ventana de 90 días, espejo en disco en Windows, respaldos) | ✅ Completa | Pruebas: storage-particionado, idb-resilience |
| 2 | Lógica de negocio (mesas, pedido por tandas, pago dividido, caja y turnos, mermas, conteo físico, costo promedio, facturas editables) | ✅ Completa | Inventario huérfano: `deleteProduct` ya limpia lo que no tiene producto |
| 3 | Usuarios y permisos (PIN, roles mesero/cajero/admin, recuperar PIN) | ✅ Completa | |
| 4 | Nube (Supabase: sincronización diferida, stock por movimientos, tiempo real, descargas paginadas) | ✅ Completa | Pasos 1–12 de Supabase aplicados según `CLAUDE.md` |
| 5 | Reportes (períodos, comparativo, por hora/categoría/mesero, utilidad neta, Excel/PDF) | ✅ Completa | |
| 6 | SaaS (planes Básico/Pro, licencia y vencimiento, Wompi, contraseña temporal, Netxpremium Central) | ✅ Completa | |
| 7 | Empaque (PWA + instalador Windows) | ⚠️ Pendiente | El instalador está desactualizado y le falta el logo (ver P1) |
| 8 | Diseño (tema Obsidian noche/día, responsive) | ✅ Completa | |

## Resultado de la verificación (11-11-2026)

- **41/41 pruebas pasan** con la zona horaria de Colombia. Sintaxis de todos los `.js` correcta.
- Auditoría de seguridad: **0 hallazgos críticos o altos.** 1 medio ya conocido y aceptado (token de sesión en `localStorage`).
- CSP: el hash del script del tema coincide en `index.html` y `_headers`.
- `admin_delete_negocio` cubre todas las tablas que usa la app.
- `main.js` y `electron/main.js` exponen los mismos canales.

## Pendientes (en orden)

### P0 — De la verificación del 16-12-2026
- [x] «Efectivo esperado» cambiaba con el cierre de caja abierto (`renderCloseSummary`; prueba: cierre-efectivo-esperado).
- [x] Gastos y compras suben con medio de pago y turno (columna `meta`; prueba: sync-entre-cajas).
- [x] Facturas suben con número, mesero y cajero (columna `meta`; prueba: sync-entre-cajas).
- [x] Una factura corregida llega a los otros equipos (por `updated_at` y tiempo real) y ya no se da por subida antes de subir (prueba: sync-entre-cajas, con dos cajas contra la nube simulada).
- [x] **Aplicar `supabase/sql/2026-12-16_meta_ventas_gastos.sql`**: aplicado y verificado en producción el 16-12-2026 con la CLI (`db query --remote=fthjtbhxqqzqpyhtynaa`).
- [x] Publicado el 16-12-2026 (commit `0f096ca`, caché `nexobar-pos-v56`, verificado en `nexobar.netxpremium.com`).
- [x] Migración al VPS, paso previo: copia de producción del 16-12-2026 restaurada y comparada (0 errores, mismas filas), en `Documents\Copias NexoBar\2026-12-16_1636` (ver su `LEEME.txt`). No hay copias automáticas todavía.
- [x] Copias fuera del servidor (17-12-2026): copia cifrada (age) de la base a R2 `nexobar-respaldos` cada 6 h, con ensayo de restauración correcto. `vigilar.sh` en cron (17-12). Avisos de healthchecks activos. Pendiente: ensayo mensual. Ver `../despliegue/GUIA.md` Fase 6.
- [x] **NexoBar corre en el VPS desde el 16-12-2026** (`api-nexobar.netxpremium.com`, app v58 `2ce6e4f`). La API de Supabase en la nube ya no la usa la app. Faltan pagos (Wompi y Resend): ver `../despliegue/GUIA.md`. Las notas de «Operación de Supabase» de `CLAUDE.md` se aplican ahora en el VPS.
- [x] **Plano de mesas en equipos recién vinculados** (16-12-2026, `9c201e6`, caché v59): se quedaban con las mesas de fábrica; los que ya estaban mal se corrigen solos. Prueba `scratch/test-plano-equipo-nuevo.js`.
- [x] **Meseros y cajeros entre equipos** (16-12-2026, `9d09945`, caché v60): viajan en `negocios.configuracion.equipo`, unidos por id (gana el cambio más reciente). Prueba `scratch/test-equipo-entre-cajas.js`.
- [x] **Fotos de productos entre equipos** (16-12-2026, `f78e3ed`, caché v61): tabla `fotos_productos` creada en el VPS y comprobada desde la app. Prueba `scratch/test-fotos-entre-cajas.js`.
- [x] **Historial de cierres de caja entre equipos** (16-12-2026, `ce541e1`, caché v62): se bajan de `turnos_caja` y salen en Reportes. Prueba `scratch/test-cierres-entre-cajas.js`.
- [x] **«Efectivo recibido» abre vacío en cada cobro** (17-12-2026, caché v63): arrastraba el valor de la cuenta anterior (`openPayment` en `app.js`). Prueba `scratch/test-efectivo-recibido-vacio.js`.
- [x] **Retoques visuales, ronda 1** (17-12-2026, caché v64, solo `design.css`, sin cambiar el diseño): botones de sección alineados, tarjetas de inventario parejas, tablas con aire entre columnas y filas que se resaltan, métodos de pago en cuadrícula, foco visible naranja, barras de desplazamiento finas, controles de mesas en celular a todo el ancho. Probado en noche, día y celular en modo demo. Siguiente ronda sugerida: Facturas, Reportes, Mi negocio y el login.
- [x] **Retoques visuales, ronda 2** (17-12-2026, caché v65): pantallas sobrecargadas divididas en sub-pestañas (solo ocultan, todo sigue dibujándose y al imprimir sale completo; `activarSubtab` en `modules.js`, atributos `data-subtab-group`/`data-pane`). Reportes › Resumen: Ventas · Rentabilidad · Tendencias · Cierres e historial (2.448 → ~1.000 px). Mi negocio: Negocio y licencia · Caja e impresión · Datos y respaldos · Mesas, en una columna (1.995 → ~800 px). Inventario: historial de ajustes plegado. «Editar plano» abre la pestaña Mesas. Facturas, Compras y Equipo se dejaron igual (cortas).
- [x] **Retoques visuales, ronda 3** (29-12-2026, caché v72, solo `design.css`): Facturas (resumen en una fila y botones grandes en celular, etiqueta «Editada»), Reportes (pestañas completas, sin desplazamiento lateral en Tendencias, inventario valorizado en fichas), Mi negocio (cuatro pestañas visibles) y detalles del login. Probado en modo demo en computador y celular simulado. Falta verlo en un celular real.
- [x] **Nombres de mesas cortados en el celular** (30-12-2026, caché v73, solo `design.css`): el plano del celular pasa de 560 a 680 px de ancho mínimo (se desliza), los nombres largos usan dos líneas y las barras muestran el total debajo del nombre. Probado en modo demo a 375 px; falta verlo en un celular real.
- [x] **Menú lateral del celular rediseñado** (17-12-2026, caché v66): los emojis de colores pasan a los mismos íconos de línea del menú de escritorio, texto alineado a la izquierda, cabecera y cierre más sobrios (`index.html` cajón móvil + bloque al final de `design.css`).
- [x] **Ingreso fallido de gadaza93@gmail.com** (17-12-2026): la cuenta existía y estaba sana en el VPS (confirmada, sin bloqueo, sin clave temporal); la contraseña no coincidía. Se cambió con `despliegue/scripts/cambiar-clave-cuenta.sh` (la clave se escribe en el terminal, nunca en el chat). **Ojo:** «¿Olvidaste tu contraseña?» NO funciona hasta pasar Resend al VPS (pagos/correos pendientes); mientras tanto, cualquier cliente que olvide su clave se resuelve con ese script o desde Central.
- [x] **Gasto o compra con fecha anterior descontaba de la caja de hoy** (17-12-2026, `808040f`, caché v67; NexoPos `c4fd6a3`, v63): un gasto de ayer registrado hoy quedaba en el turno abierto y el cuadre arrancaba en negativo. Ahora uno con fecha anterior al día de apertura del turno queda sin turno (`fueraDeTurno`, `turnoParaFecha` en `app.js`) y cuenta solo en los reportes por su fecha; los ya guardados así dejan de descontar (`salioDelCajon`). Prueba `scratch/test-gasto-fecha-anterior.js`.
- [x] **Acceso rápido «⭐ Más vendidos» en el pedido** (17-12-2026, caché v68, pedido de una cajera; solo NexoBar): primera pestaña del catálogo y la que abre por defecto, con los 12 productos que más unidades vendieron en 30 días (90 si hay pocas ventas), en orden de ventas; el buscador en esa pestaña busca en todo el catálogo; sin ventas no aparece. `masVendidosIds` y `categoriaInicialPedido` en `app.js`. Prueba `scratch/test-mas-vendidos.js`.
- [x] **Productos en orden alfabético por categoría** (17-12-2026, caché v69; solo NexoBar): un producto nuevo quedaba de último en Productos, Inventario y el catálogo del pedido. Ahora van por categoría y nombre (`compararCatalogo` en `app.js`, español y números en orden natural); «Más vendidos» conserva su orden por ventas. Prueba: caso 5 de `scratch/test-mas-vendidos.js`.
- [x] **Categorías entre equipos** (17-12-2026, caché v71): una categoría sin productos se quedaba en el equipo donde se creó. Ahora viajan en `negocios.configuracion.categorias` como fichas `{ nombre, borrada, updatedAt }` (gana el cambio más reciente; borrar o renombrar no revive desde otra caja; la de un producto existente se conserva). `unirCategorias` / `applyRemoteCategories` en `sync.js`, `marcarCategoria` en `app.js`. Renombrar o borrar una categoría ahora también sube sus productos. Prueba `scratch/test-categorias-entre-cajas.js`.
- [x] Cierre de caja sin contar: se deja como está (decisión de la usuaria, 16-12-2026): el efectivo contado no es obligatorio. No volver a proponerlo salvo que ella lo traiga.
- [x] Arreglo del total en «Corregir factura» (mostraba $0 por dos funciones `draftTotal`), publicado el 16-12-2026 (`9905df0`, caché v57).
- [x] Numeración en una caja recién vinculada (facturaba desde FAC-00001 hasta recargar): se numera al terminar la descarga (`numerarFacturas`). Publicado el 16-12-2026 (`9905df0`), prueba `scratch/test-numeracion-caja-nueva.js`.
- [ ] Comprobar en el bar con dos equipos reales. Las cajas con el instalador de Windows no reciben esto hasta el instalador 1.2.1.
- [x] **Corte del día = cierre de caja** (decisión de la usuaria, 17-12-2026; caché v70): «Ventas hoy», Reportes › Hoy y Utilidad neta › Hoy van de abrir caja a cerrar caja (`jornadaActual`, `deJornada` en `app.js`), no de medianoche a medianoche. Con caja cerrada muestran el último turno; sin turnos, el día calendario. Reportes compara con el turno anterior. Prueba `scratch/test-jornada-caja.js`.

### P1 — Antes de instalar en otro PC o vender
- [ ] **Agregar `brand-mark.svg`, `icon-192.png` e `icon-512.png` a `build.files` en `package.json`.** `index.html` usa `brand-mark.svg` (logo del panel, del login y de la pantalla de carga) desde el 05-11, pero no entra al instalador: en Windows el logo saldría roto.
- [ ] **Generar un instalador nuevo (1.2.1) e instalarlo en los PC de los bares.** El último instalador (`dist/NexoBar-Setup-1.2.0.exe`) es del 04-11 y no trae los arreglos del 05 al 11-11: ventas de la noche en el día equivocado, stock inflado al forzar la sincronización, buscador de «Nuevo pedido», PIN trabado en el celular y 2 usuarios en el Plan Básico.
- [ ] **Hacer commit de los cambios sueltos:** versión 1.2.0 en `package.json`, `package-lock.json` y `.assetsignore` (agrega `comercial-nexobar`). Decidir si `comercial-nexobar/` va al repositorio. Si va, ignorar `out/*.mp4` y `node_modules`.
- [ ] Confirmar que el proyecto de Supabase está en **Plan Pro** con copias diarias (paso 4 de Operación de Supabase) antes del primer cliente pago.

### P2 — Mantenimiento
- [ ] Actualizar `scratch/audit-security-and-bugs.js`: con los campos de dinero con punto de miles, el signo «-» se ignora («-1000» se lee como 1000). Por eso la verificación 3.4 se cae y la del cierre de caja negativo da un falso «vulnerable». En la app no se puede escribir un monto negativo.
- [x] `scratch/test-print-receipt.js` fallaba si el equipo no estaba en hora de Colombia: la prueba fija la zona al inicio (29-12-2026).
- [ ] Reescribir `README.md`: todavía describe el prototipo «Brasa POS» offline sin nube.

### P3 — Mejoras futuras
- [ ] Sesión en cookie `httpOnly` con un proxy propio (sprint de autenticación), para cerrar el hallazgo medio.
- [ ] Factura electrónica DIAN con un proveedor autorizado, si los clientes la necesitan.

## Ideas en espera
_(Anotar aquí lo nuevo que surja; se ordena antes de empezarlo.)_

## Historial
- 11-11-2026: verificación completa y creación de este plan.
- 16-12-2026: migración al VPS y arreglos de sincronización entre equipos (v56 a v62).
- 17-12-2026: copias cifradas a R2, vigilancia y avisos de healthchecks; ensayo de restauración correcto.
- 29-12-2026: trabajo repartido en un chat por área (`AREAS.md`); licencias a mano, sin Wompi.

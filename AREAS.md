# Áreas de NexoBar (29-12-2026)

Un chat por área. `PLAN.md` sigue siendo la fuente de verdad: este archivo solo reparte lo que falta. Las reglas técnicas están en `CLAUDE.md`.
Modelo: **Opus** para dinero, sincronización, contraseñas, accesos, base de datos o servidor; **Sonnet** para lo demás.

## Quién se encarga de qué
| Área | Le toca | Archivos principales |
|---|---|---|
| Caja y operación | Pedidos, cobro, turnos, inventario, reportes, usuarios y sincronización entre equipos | `app.js`, `modules.js`, `sync.js`, `storage.js`, `print.js`, `scratch/` |
| Diseño (PC y celular) | Pantallas, siempre probadas en computador y en celular | `design.css`, `styles.css`, `theme.css`, `index.html` |
| Clientes y licencias | Vencimientos, renovaciones a mano, planes, Central, soporte a los bares | `planes.js`; `central.html` en `Desktop\Netxpremium web` |
| Servidor y despliegue | VPS, copias, vigilancia, correos (Resend), Cloudflare y, de último, el instalador de Windows | `../despliegue/`, `package.json`, `main.js`, `electron/` |
| Seguridad | Accesos, permisos por negocio (RLS), contraseñas, auditorías | `supabase/`, `_headers`, `scratch/audit-*.js` |
| Ventas y marketing | Anuncios, redes, prospectos, video y página de venta | `comercial-nexobar/`, `promo/`; `nexobar.html` en `Desktop\Netxpremium web` |

## Reglas para trabajar a la vez
- Todos los chats comparten la carpeta y la rama `main`; nadie cambia de rama. Antes de editar `app.js`, `modules.js`, `sync.js`, `index.html`, `service-worker.js` o `PLAN.md`, revisar `git status` y avisar a los otros chats. Si otro tiene cambios sin commit en ese archivo, esperar a que termine.
- Commit archivo por archivo (nunca `git add -A`), solo lo propio y con `npm test` en verde. **Un push a `main` publica la app a los bares**: antes, `git pull` y revisar que solo suba lo terminado.
- `CACHE` de `service-worker.js`: sumar 1 a la versión que haya en ese momento, no a la que se recuerde.
- `npm test` y el servidor local (puerto 5173): un chat a la vez.
- Lo que necesite otra área se le pasa a su chat; no se arregla por cuenta propia.
- Solo NexoBar por ahora: no tocar NexoPos ni Nexo Retail hasta que la usuaria lo diga.
- Contraseñas, llaves y `sudo` los escribe la usuaria en la terminal; nunca en el chat ni en archivos.
- El VPS es compartido con NetxStream y NexoRetail: avisar antes de reiniciar o cambiar algo común.

## Pendientes ahora
| Área | Pendiente |
|---|---|
| Clientes y licencias | **Urgente:** el bar vencía ~26-12-2026 y se bloquea a los 3 días. Revisar en Central y, si no se ha renovado, dar «+30 días» |
| Servidor y despliegue | **No apagar la nube vieja de Supabase (prevista ~13-01-2027) sin comprobar antes** por dónde entran los avisos de Wompi: las recargas de NetxStream pasan por el `wompi-webhook` de NexoBar |
| Servidor y despliegue | Pasar Resend al VPS: hoy «¿Olvidaste tu contraseña?» no funciona |
| Servidor y despliegue | Ensayo de restauración de enero y confirmar los avisos de copias y vigilancia en verde |
| Servidor y despliegue | Confirmar que la llave privada `age` y los valores del `.env` del VPS están en el gestor de contraseñas (la usuaria) |
| Caja y operación | Probar en el bar con dos equipos reales: categorías, turno de caja, meseros, fotos, cierres y facturas corregidas |
| Seguridad | Probar el aislamiento entre negocios con dos cuentas de prueba, ahora en el VPS |
| Seguridad | Arreglar `scratch/audit-security-and-bugs.js` (falso aviso con montos negativos) |
| Diseño | Ronda 3 de retoques: Facturas, Reportes, Mi negocio y login; comprobar en un celular real |
| Ventas y marketing | Decidir si `comercial-nexobar/` va al repositorio (sin `node_modules` ni videos) |
| Ventas y marketing | Definir la próxima campaña y el seguimiento de prospectos en Central |

## Después
| Área | Pendiente |
|---|---|
| Caja y operación | `scratch/test-print-receipt.js`: fijar la hora de Colombia; reescribir `README.md` |
| Servidor y despliegue | Cambios sueltos de la versión 1.2.0 (`package.json`, `package-lock.json`, `.assetsignore`) |
| Servidor y despliegue | Instalador 1.2.1 de Windows (agregar antes los íconos a `build.files`): **de último**, cuando la web esté al 100 % |
| Seguridad | Sesión en cookie `httpOnly` con proxy propio |
| Clientes y licencias | Factura electrónica DIAN: en pausa, sin proveedor |

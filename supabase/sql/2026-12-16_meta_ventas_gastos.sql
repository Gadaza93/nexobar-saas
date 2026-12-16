-- NexoBar · 16-12-2026
-- Columna `meta` en ventas y gastos: número de factura, mesero y cajero; medio de pago y turno de gastos y compras.
-- Se pega en Supabase → SQL Editor (proyecto de NexoBar). Solo agrega dos columnas vacías: no cambia ni borra datos,
-- y se puede correr más de una vez.
-- La app la detecta sola (usaMeta en sync.js). Sin este SQL todo sigue subiendo, pero sin esos datos.

alter table public.ventas add column if not exists meta jsonb;
alter table public.gastos add column if not exists meta jsonb;

notify pgrst, 'reload schema';

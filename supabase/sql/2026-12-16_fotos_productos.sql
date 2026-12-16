-- Fotos de los productos, compartidas entre las cajas del negocio (sync.js, sección «Fotos de los productos»).
-- Se borran solas con su producto, así que admin_delete_negocio no necesita cambios. Se puede correr más de una vez.
begin;

create table if not exists public.fotos_productos (
  id text primary key references public.productos (id) on delete cascade,
  business_id text not null,
  imagen text check (imagen is null or (imagen like 'data:image/%;base64,%' and length(imagen) <= 1048576)),
  updated_at timestamptz not null default now()
);
create index if not exists fotos_productos_negocio_idx on public.fotos_productos (business_id, id);

alter table public.fotos_productos enable row level security;
drop policy if exists authenticated_select_fotos_productos on public.fotos_productos;
create policy authenticated_select_fotos_productos on public.fotos_productos
  for select to authenticated using (business_id = (select public.get_business_id()));
drop policy if exists authenticated_insert_fotos_productos on public.fotos_productos;
create policy authenticated_insert_fotos_productos on public.fotos_productos
  for insert to authenticated with check (
    business_id = (select public.get_business_id())
    and exists (select 1 from public.productos p where p.id = fotos_productos.id and p.business_id = fotos_productos.business_id));
drop policy if exists authenticated_update_fotos_productos on public.fotos_productos;
create policy authenticated_update_fotos_productos on public.fotos_productos
  for update to authenticated
  using (business_id = (select public.get_business_id()))
  with check (
    business_id = (select public.get_business_id())
    and exists (select 1 from public.productos p where p.id = fotos_productos.id and p.business_id = fotos_productos.business_id));

revoke all on public.fotos_productos from anon, authenticated;
grant select, insert, update on public.fotos_productos to authenticated;

commit;
notify pgrst, 'reload schema';

-- ============================================================================
-- MOSS · Seguridad de la base de datos (Row Level Security)
-- ============================================================================
-- QUÉ HACE
--   Cierra la base a cualquiera que no haya iniciado sesión en MOSS.
--   * Admin principal y sub-admins: acceso completo (igual que hoy).
--   * Revendedores: solo ven lo necesario para su portal y nunca los PIN,
--     la billetera del admin, proveedores ni sub-admins.
--   * Visitantes sin sesión (la llave pública sola): nada.
--
-- ANTES DE EJECUTARLO (el orden importa, si no la app se queda sin datos):
--   1. En Vercel > Settings > Environment Variables agrega:
--        SUPABASE_SECRET_KEY = (Supabase > Project Settings > API Keys > secret key)
--        MOSS_ADMIN_USUARIO  = tu usuario
--        MOSS_ADMIN_PIN      = tu PIN NUEVO (cámbialo: el viejo estuvo público)
--   2. Vuelve a desplegar (Redeploy) y entra una vez a la app para comprobar.
--   3. Recién entonces pega este archivo completo en Supabase > SQL Editor > Run.
--
-- PARA DESHACERLO: ejecuta supabase/deshacer_rls.sql
-- ============================================================================

-- Funciones de ayuda: leen el rol que el servidor de login pone en la sesión
create or replace function public.moss_rol() returns text
language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'moss_rol', '')
$$;

create or replace function public.moss_es_admin() returns boolean
language sql stable as $$
  select public.moss_rol() in ('admin', 'subadmin')
$$;

create or replace function public.moss_revendedor_id() returns text
language sql stable as $$
  select auth.jwt() -> 'app_metadata' ->> 'revendedor_id'
$$;

-- ---------------------------------------------------------------------------
-- 1) Activar RLS y dar acceso completo a admins en todas las tablas
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'matrices_stock', 'perfiles_matriz', 'suscripciones', 'clientes',
    'proveedores', 'revendedores', 'movimientos_yolo', 'movimientos_revendedor',
    'plataformas', 'ajustes_sistema', 'notificaciones_sistema', 'sub_admins'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists moss_admin_todo on public.%I', t);
    execute format(
      'create policy moss_admin_todo on public.%I for all to authenticated
         using (public.moss_es_admin()) with check (public.moss_es_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2) Permisos del portal de revendedores
-- ---------------------------------------------------------------------------

-- Catálogo, stock y ajustes: solo lectura (los necesita para vender)
drop policy if exists moss_rev_leer on public.plataformas;
create policy moss_rev_leer on public.plataformas for select to authenticated
  using (public.moss_rol() = 'revendedor');

drop policy if exists moss_rev_leer on public.ajustes_sistema;
create policy moss_rev_leer on public.ajustes_sistema for select to authenticated
  using (public.moss_rol() = 'revendedor');

drop policy if exists moss_rev_leer on public.matrices_stock;
create policy moss_rev_leer on public.matrices_stock for select to authenticated
  using (public.moss_rol() = 'revendedor');

drop policy if exists moss_rev_leer on public.perfiles_matriz;
create policy moss_rev_leer on public.perfiles_matriz for select to authenticated
  using (public.moss_rol() = 'revendedor');

-- Marcar perfiles como ocupados/libres al vender o no renovar
drop policy if exists moss_rev_actualizar on public.perfiles_matriz;
create policy moss_rev_actualizar on public.perfiles_matriz for update to authenticated
  using (public.moss_rol() = 'revendedor')
  with check (public.moss_rol() = 'revendedor');

-- Sus propias ventas
drop policy if exists moss_rev_propias on public.suscripciones;
create policy moss_rev_propias on public.suscripciones for all to authenticated
  using (public.moss_rol() = 'revendedor' and revendedor_id::text = public.moss_revendedor_id())
  with check (public.moss_rol() = 'revendedor' and revendedor_id::text = public.moss_revendedor_id());

-- Registrar a sus clientes finales
drop policy if exists moss_rev_clientes on public.clientes;
create policy moss_rev_clientes on public.clientes for all to authenticated
  using (public.moss_rol() = 'revendedor')
  with check (public.moss_rol() = 'revendedor');

-- Su billetera
drop policy if exists moss_rev_movimientos on public.movimientos_revendedor;
create policy moss_rev_movimientos on public.movimientos_revendedor for all to authenticated
  using (public.moss_rol() = 'revendedor' and revendedor_id::text = public.moss_revendedor_id())
  with check (public.moss_rol() = 'revendedor' and revendedor_id::text = public.moss_revendedor_id());

-- Su propio perfil (no ve a los demás revendedores ni sus PIN)
drop policy if exists moss_rev_perfil on public.revendedores;
create policy moss_rev_perfil on public.revendedores for all to authenticated
  using (public.moss_rol() = 'revendedor' and id::text = public.moss_revendedor_id())
  with check (public.moss_rol() = 'revendedor' and id::text = public.moss_revendedor_id());

-- Avisar al admin (crear notificaciones, sin leer las de otros)
drop policy if exists moss_rev_notificar on public.notificaciones_sistema;
create policy moss_rev_notificar on public.notificaciones_sistema for insert to authenticated
  with check (public.moss_rol() = 'revendedor');

-- ---------------------------------------------------------------------------
-- 3) Quitar cualquier permiso abierto que existiera para visitantes (anon)
-- ---------------------------------------------------------------------------
do $$
declare
  p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'matrices_stock', 'perfiles_matriz', 'suscripciones', 'clientes',
        'proveedores', 'revendedores', 'movimientos_yolo', 'movimientos_revendedor',
        'plataformas', 'ajustes_sistema', 'notificaciones_sistema', 'sub_admins')
      and policyname not like 'moss\_%'
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

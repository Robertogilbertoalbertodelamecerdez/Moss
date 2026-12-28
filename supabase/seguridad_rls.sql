-- ============================================================================
-- MOSS · Cerrar la base de datos (Row Level Security)
-- ============================================================================
-- QUÉ HACE
--   * Visitantes con la llave pública sola: no leen ni escriben nada.
--   * Admin principal y sub-admins activos: acceso completo, igual que hoy.
--   * Revendedores activos: solo sus ventas, su billetera y el stock para vender.
--     No pueden marcarse como pagados ni liberar un perfil que usa otro cliente.
--   * Crea el registro de accesos que usan los avisos de seguridad de Telegram.
--
-- ANTES DE EJECUTARLO
--   Entra una vez a MOSS con tu usuario, con la última versión ya en Vercel.
--   Si no hay una sesión segura, este archivo se detiene solo y no cambia nada.
--
-- CÓMO: Supabase > SQL Editor > pega el archivo completo > Run.
-- PARA DESHACERLO: ejecuta supabase/deshacer_rls.sql
-- ============================================================================
begin;

do $$
begin
  if not exists (select 1 from auth.users where raw_app_meta_data ->> 'moss_rol' = 'admin') then
    raise exception 'Primero cierra sesión en MOSS y vuelve a entrar con tu usuario. No se cambió nada.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1) Quién está usando la app (el servidor de login guarda el rol en la sesión)
-- ---------------------------------------------------------------------------
create or replace function public.moss_rol() returns text
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'moss_rol', '')
$$;

create or replace function public.moss_es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.moss_rol() = 'admin' or (public.moss_rol() = 'subadmin' and exists (
    select 1 from public.sub_admins s
    where s.id::text = auth.jwt() -> 'app_metadata' ->> 'admin_key' and s.activo is not false))
$$;

-- Solo devuelve algo si el revendedor sigue activo
create or replace function public.moss_revendedor_id() returns text
language sql stable security definer set search_path = '' as $$
  select r.id::text from public.revendedores r
  where public.moss_rol() = 'revendedor' and r.activo is not false
    and r.id::text = auth.jwt() -> 'app_metadata' ->> 'revendedor_id'
$$;

-- ---------------------------------------------------------------------------
-- 2) Cerrar todas las tablas, quitar permisos viejos y dejar pasar a los admins
-- ---------------------------------------------------------------------------
create table if not exists public.moss_accesos (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  tipo text not null,
  usuario text,
  cuenta text,
  ip text,
  navegador text
);
create index if not exists moss_accesos_fecha on public.moss_accesos (creado_en desc);

do $$
declare
  t record;
  p record;
  de_moss constant text[] := array[
    'matrices_stock', 'perfiles_matriz', 'suscripciones', 'clientes',
    'proveedores', 'revendedores', 'movimientos_yolo', 'movimientos_revendedor',
    'plataformas', 'ajustes_sistema', 'notificaciones_sistema', 'sub_admins', 'moss_accesos'];
begin
  -- Las tablas de MOSS y cualquier otra que hoy esté abierta. Las que ya tienen su propia
  -- seguridad y no son de MOSS no se tocan.
  for t in select tablename from pg_tables
    where schemaname = 'public' and (tablename = any(de_moss) or not rowsecurity)
  loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t.tablename loop
      execute format('drop policy %I on public.%I', p.policyname, t.tablename);
    end loop;
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon', t.tablename);
    if t.tablename <> 'moss_accesos' then
      execute format('create policy moss_admin_todo on public.%I for all to authenticated
        using ((select public.moss_es_admin())) with check ((select public.moss_es_admin()))', t.tablename);
    end if;
  end loop;
end $$;

alter default privileges in schema public revoke all on tables from anon;

-- El registro de accesos solo lo toca el servidor
revoke all on public.moss_accesos from authenticated;
grant select, insert, delete on public.moss_accesos to service_role;

-- ---------------------------------------------------------------------------
-- 3) Permisos del portal de revendedores
-- ---------------------------------------------------------------------------
create policy moss_rev_leer on public.plataformas for select to authenticated
  using ((select public.moss_revendedor_id()) is not null);
create policy moss_rev_leer on public.ajustes_sistema for select to authenticated
  using ((select public.moss_revendedor_id()) is not null);
create policy moss_rev_leer on public.matrices_stock for select to authenticated
  using ((select public.moss_revendedor_id()) is not null and en_papelera is not true);
create policy moss_rev_leer on public.perfiles_matriz for select to authenticated
  using ((select public.moss_revendedor_id()) is not null);

-- Sus ventas: las ve, las crea sin pagar y las edita. No puede borrarlas.
create policy moss_rev_leer on public.suscripciones for select to authenticated
  using (revendedor_id::text = (select public.moss_revendedor_id()));
create policy moss_rev_crear on public.suscripciones for insert to authenticated
  with check (revendedor_id::text = (select public.moss_revendedor_id())
    and tipo_comprador = 'revendedor' and pagado_al_admin is false and perfil_id is not null);
create policy moss_rev_editar on public.suscripciones for update to authenticated
  using (revendedor_id::text = (select public.moss_revendedor_id()))
  with check (revendedor_id::text = (select public.moss_revendedor_id()));

-- Solo los perfiles donde tiene un cliente
create policy moss_rev_editar on public.perfiles_matriz for update to authenticated
  using (exists (select 1 from public.suscripciones s where s.perfil_id = perfiles_matriz.id
    and s.revendedor_id::text = (select public.moss_revendedor_id())));

-- Registra a sus clientes y solo ve los suyos: el portal los guarda como "Ana (Cliente de Tienda)"
create or replace function public.moss_es_cliente_mio(nombre_cliente text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.revendedores r
    where r.id::text = public.moss_revendedor_id() and r.nombre <> ''
      and right(nombre_cliente, length(r.nombre) + 13) = '(Cliente de ' || r.nombre || ')')
$$;
create policy moss_rev_leer on public.clientes for select to authenticated
  using (public.moss_es_cliente_mio(nombre));
create policy moss_rev_crear on public.clientes for insert to authenticated
  with check (public.moss_es_cliente_mio(nombre));

create policy moss_rev_propios on public.movimientos_revendedor for all to authenticated
  using (revendedor_id::text = (select public.moss_revendedor_id()))
  with check (revendedor_id::text = (select public.moss_revendedor_id()));

create policy moss_rev_leer on public.revendedores for select to authenticated
  using (id::text = (select public.moss_revendedor_id()));
create policy moss_rev_editar on public.revendedores for update to authenticated
  using (id::text = (select public.moss_revendedor_id()));

create policy moss_rev_leer on public.notificaciones_sistema for select to authenticated
  using (revendedor_id::text = (select public.moss_revendedor_id()));
create policy moss_rev_crear on public.notificaciones_sistema for insert to authenticated
  with check ((select public.moss_revendedor_id()) is not null and pagado is not true
    and (tipo = 'error' or revendedor_id::text = (select public.moss_revendedor_id())));
create policy moss_rev_editar on public.notificaciones_sistema for update to authenticated
  using (revendedor_id::text = (select public.moss_revendedor_id()) and pagado is not true);

-- ---------------------------------------------------------------------------
-- 4) Lo que un revendedor no puede cambiar aunque la fila sea suya
-- ---------------------------------------------------------------------------
create or replace function public.moss_guardia_suscripciones() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  libre boolean;
begin
  if public.moss_rol() <> 'revendedor' then return new; end if;
  if tg_op = 'INSERT' then
    -- Una matriz vencida (hora de Bolivia) o en papelera no se vende aunque tenga perfiles libres
    if exists (select 1 from public.matrices_stock m where m.id = new.matriz_id
      and (m.en_papelera is true
        or left(m.fecha_corte_matriz::text, 10) < to_char(now() at time zone 'America/La_Paz', 'YYYY-MM-DD'))) then
      raise exception 'Esa cuenta ya venció y no se puede vender. Actualiza la página para ver los cupos disponibles.';
    end if;
    -- Dos ventas a la vez no pueden quedarse con el mismo perfil
    select p.ocupado is not true and p.caido is not true into libre
    from public.perfiles_matriz p where p.id = new.perfil_id and p.matriz_id = new.matriz_id for update;
    if libre is not true then
      raise exception 'Ese perfil se acaba de ocupar. Elige otro.';
    end if;
    update public.perfiles_matriz set ocupado = true where id = new.perfil_id;
    return new;
  end if;
  if new.pagado_al_admin is true and old.pagado_al_admin is not true then
    raise exception 'Solo el administrador puede marcar una cuenta como pagada.' using errcode = '42501';
  end if;
  new.admin_propietario := old.admin_propietario;
  new.tipo_comprador := old.tipo_comprador;
  new.origen := old.origen;
  new.matriz_id := old.matriz_id;
  new.costo_proveedor := old.costo_proveedor;
  new.correo_cuenta := old.correo_cuenta;
  new.password_cuenta := old.password_cuenta;
  new.en_papelera := old.en_papelera;
  if new.perfil_id is not null then new.perfil_id := old.perfil_id; end if;
  return new;
end $$;

create or replace function public.moss_guardia_perfiles() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cambios record;
begin
  -- Las ventas del portal ocupan el perfil desde la guardia de suscripciones
  if public.moss_rol() <> 'revendedor' or pg_trigger_depth() > 1 then return new; end if;
  select new.ocupado as ocupado, new.pin as pin into cambios;
  new := old;
  new.ocupado := cambios.ocupado;
  new.pin := cambios.pin;
  if new.ocupado is not true and exists (
    select 1 from public.suscripciones s
    where s.perfil_id = old.id and s.en_papelera is not true and s.estado in ('Activa', 'Caida')
      and s.revendedor_id::text is distinct from public.moss_revendedor_id()
  ) then
    new.ocupado := true;
  end if;
  return new;
end $$;

create or replace function public.moss_guardia_revendedores() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  billetera text := new.nombre_billetera;
begin
  if public.moss_rol() <> 'revendedor' then return new; end if;
  new := old;
  new.nombre_billetera := billetera;
  return new;
end $$;

create or replace function public.moss_guardia_notificaciones() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  monto numeric := new.monto_cobrar;
begin
  if public.moss_rol() <> 'revendedor' then return new; end if;
  new := old;
  new.monto_cobrar := monto;
  return new;
end $$;

drop trigger if exists moss_guardia on public.suscripciones;
create trigger moss_guardia before insert or update on public.suscripciones
  for each row execute function public.moss_guardia_suscripciones();
drop trigger if exists moss_guardia on public.perfiles_matriz;
create trigger moss_guardia before update on public.perfiles_matriz
  for each row execute function public.moss_guardia_perfiles();
drop trigger if exists moss_guardia on public.revendedores;
create trigger moss_guardia before update on public.revendedores
  for each row execute function public.moss_guardia_revendedores();
drop trigger if exists moss_guardia on public.notificaciones_sistema;
create trigger moss_guardia before update on public.notificaciones_sistema
  for each row execute function public.moss_guardia_notificaciones();

notify pgrst, 'reload schema';
commit;

select 'Base cerrada. Entra a MOSS y revisa tu panel y el portal de un revendedor.' as resultado;

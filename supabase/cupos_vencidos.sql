-- ============================================================================
-- MOSS · Los revendedores no pueden vender cupos de matrices vencidas
-- ============================================================================
-- Actualiza la regla de ventas del portal que creó seguridad_rls.sql.
-- No cambia ni borra ninguna venta, y se puede repetir.
-- CÓMO: Supabase > SQL Editor > pega el archivo completo > Run.
-- ============================================================================
begin;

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

commit;

select 'Listo: el portal ya no puede vender matrices vencidas.' as resultado;

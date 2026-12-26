-- ============================================================================
-- MOSS · Avisos de cambios para los revendedores
-- ============================================================================
-- Cuando cambias la clave, el PIN o el perfil de una cuenta, o la reemplazas,
-- la venta queda marcada y el revendedor la ve arriba en su portal para
-- enviársela a su cliente. Al enviarla, la marca se quita.
--
-- Necesita seguridad_rls.sql ya ejecutado. No borra nada y se puede repetir.
-- CÓMO: Supabase > SQL Editor > pega el archivo completo > Run.
-- ============================================================================
begin;

alter table public.suscripciones add column if not exists aviso_cambio text;

create or replace function public.moss_anotar_cambio() returns trigger
language plpgsql set search_path = '' as $$
declare
  previo text := coalesce(old.aviso_cambio, '');
  clave boolean;
  pin boolean;
begin
  -- Lo que edita el propio revendedor no necesita aviso
  if public.moss_rol() = 'revendedor' or new.tipo_comprador is distinct from 'revendedor'
    or new.estado not in ('Activa', 'Caida') then
    return new;
  end if;
  if coalesce(new.correo_cuenta, '') <> coalesce(old.correo_cuenta, '') or new.perfil_id <> old.perfil_id then
    new.aviso_cambio := 'reemplazo';
  elsif previo <> 'reemplazo' then
    clave := previo like '%clave%' or coalesce(new.password_cuenta, '') <> coalesce(old.password_cuenta, '');
    pin := previo like '%pin%' or coalesce(new.pin_perfil, '') <> coalesce(old.pin_perfil, '')
      or coalesce(new.nombre_perfil, '') <> coalesce(old.nombre_perfil, '');
    new.aviso_cambio := nullif(concat_ws(',', case when clave then 'clave' end, case when pin then 'pin' end), '');
  end if;
  return new;
end $$;

drop trigger if exists moss_anotar_cambio on public.suscripciones;
create trigger moss_anotar_cambio before update on public.suscripciones
  for each row execute function public.moss_anotar_cambio();

notify pgrst, 'reload schema';
commit;

select 'Listo: desde ahora los cambios salen arriba en el portal de cada revendedor.' as resultado;

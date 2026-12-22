-- Guarda plataforma y cupos juntos. Las suscripciones nunca se modifican.
begin;

create or replace function public.moss_editar_matriz_stock(
  p_id text,
  p_plataforma_original text,
  p_cambios jsonb,
  p_cupos integer,
  p_pide_pin boolean
) returns jsonb
language plpgsql
security invoker
set search_path = ''
set lock_timeout = '3s'
as $$
declare
  rol text := auth.jwt() -> 'app_metadata' ->> 'moss_rol';
  propietario text := auth.jwt() -> 'app_metadata' ->> 'admin_key';
  matriz public.matrices_stock%rowtype;
  cambios public.matrices_stock%rowtype;
  perfil record;
  protegidos text[];
  cuenta_completa boolean;
  cambia_plataforma boolean;
  plataforma text;
  largo_pin integer;
  capacidad integer;
  agregados integer := 0;
  retirados integer := 0;
  extra boolean;
  pin_nuevo text;
begin
  if coalesce(rol, '') not in ('admin', 'subadmin') then
    raise exception 'Inicia sesión como administrador para ajustar los cupos.' using errcode = '42501';
  end if;
  cambios := jsonb_populate_record(null::public.matrices_stock, p_cambios);
  if cambios.plataforma is null or btrim(cambios.plataforma) = '' or coalesce(p_cupos, 0) < 1 then
    raise exception 'Selecciona una plataforma y una cantidad válida de cupos.';
  end if;

  lock table public.perfiles_matriz, public.suscripciones in share row exclusive mode;
  select * into matriz from public.matrices_stock
  where id::text = p_id and en_papelera is not true
    and (rol = 'admin' or admin_propietario::text = propietario)
  for no key update;
  if not found or matriz.plataforma is distinct from p_plataforma_original then
    raise exception 'La matriz cambió. Actualiza Stock y vuelve a abrirla.';
  end if;

  cambia_plataforma := matriz.plataforma is distinct from cambios.plataforma;
  plataforma := lower(cambios.plataforma);
  largo_pin := case when plataforma ~ '(\mprime\M|amazon)' then 5 else 4 end;
  select exists (
    select 1 from public.suscripciones s
    where s.matriz_id = matriz.id and s.en_papelera is not true
      and s.estado in ('Activa', 'Caida') and s.tipo_cuenta = 'Cuenta Completa'
  ) into cuenta_completa;
  select coalesce(array_agg(p.id::text), array[]::text[]) into protegidos
  from public.perfiles_matriz p
  where p.matriz_id = matriz.id and (
    cuenta_completa or p.ocupado is true or p.caido is true or exists (
      select 1 from public.suscripciones s where s.perfil_id = p.id
    )
  );
  if matriz.plataforma ~* 'netflix' and exists (
    select 1 from public.perfiles_matriz p where p.matriz_id = matriz.id
      and (p.numero_slot = 1 or p.es_extra_final is true) and p.id::text = any(protegidos)
  ) then
    select protegidos || coalesce(array_agg(p.id::text), array[]::text[]) into protegidos
    from public.perfiles_matriz p
    where p.matriz_id = matriz.id and (p.numero_slot = 1 or p.es_extra_final is true)
      and not (p.id::text = any(protegidos));
  end if;

  select count(*) into capacidad from public.perfiles_matriz where matriz_id = matriz.id;
  delete from public.perfiles_matriz p
  where p.id in (
    select p_libre.id from public.perfiles_matriz p_libre
    where p_libre.matriz_id = matriz.id and not (p_libre.id::text = any(protegidos))
    order by p_libre.numero_slot desc nulls first
    limit greatest(0, capacidad - p_cupos)
  );
  get diagnostics retirados = row_count;
  capacidad := capacidad - retirados;

  for perfil in
    select p.id, p.numero_slot from public.perfiles_matriz p
    where cambia_plataforma and p.matriz_id = matriz.id and not (p.id::text = any(protegidos))
      and p.numero_slot >= 1
    union all
    select null, vacante.slot from (
      select g.slot from generate_series(1, p_cupos) as g(slot)
      where not exists (
        select 1 from public.perfiles_matriz p where p.matriz_id = matriz.id and p.numero_slot = g.slot
      )
      order by g.slot limit greatest(0, p_cupos - capacidad)
    ) as vacante
    order by numero_slot
  loop
    extra := plataforma like '%netflix%' and p_cupos = 6 and perfil.numero_slot = 6;
    pin_nuevo := case
      when extra then coalesce((
        select p.pin from public.perfiles_matriz p where p.matriz_id = matriz.id and p.numero_slot = 1
        order by p.id limit 1
      ), '2020')
      when plataforma ~ '(netflix|disney|hbo|\mmax\M|\mprime\M|amazon|crunchy)' then
        case when perfil.numero_slot = 1 then case when largo_pin = 5 then '20202' else '2020' end
          else left(repeat((perfil.numero_slot - 1)::text, largo_pin), largo_pin) end
      when plataforma ~ '(chat|spotify)' or p_pide_pin is false then ''
      else floor(1000 + random() * 9000)::text
    end;
    if perfil.id is null then
      insert into public.perfiles_matriz (matriz_id, numero_slot, nombre_perfil, pin, es_extra_final, ocupado, caido)
      values (matriz.id, perfil.numero_slot, case when extra then 'Perfil 1 (Extra)' else 'Perfil ' || perfil.numero_slot end,
        pin_nuevo, extra, cuenta_completa, false);
      agregados := agregados + 1;
    else
      update public.perfiles_matriz set
        nombre_perfil = case when extra then 'Perfil 1 (Extra)' else 'Perfil ' || perfil.numero_slot end,
        pin = pin_nuevo, es_extra_final = extra
      where id = perfil.id;
    end if;
  end loop;

  update public.matrices_stock set plataforma = cambios.plataforma, correo = cambios.correo,
    notas = cambios.notas, costo_total = cambios.costo_total, fecha_corte_matriz = cambios.fecha_corte_matriz,
    proveedor_id = cambios.proveedor_id, nombre_proveedor = cambios.nombre_proveedor,
    telefono_proveedor = cambios.telefono_proveedor, capacidad_total = capacidad + agregados
  where id = matriz.id;
  if cambia_plataforma then
    update public.ajustes_sistema set valor = 'false' where clave = 'perfiles_creados_matriz:' || p_id;
  end if;
  return jsonb_build_object('capacidad', capacidad + agregados, 'agregados', agregados, 'retirados', retirados);
end;
$$;

revoke execute on function public.moss_editar_matriz_stock(text, text, jsonb, integer, boolean) from public, anon;
grant execute on function public.moss_editar_matriz_stock(text, text, jsonb, integer, boolean) to authenticated;

commit;

-- Ejecutar una vez para aplicar la configuración de PIN a los perfiles libres.
begin;
set local lock_timeout = '3s';
lock table public.matrices_stock, public.perfiles_matriz, public.suscripciones
  in share row exclusive mode;

with perfiles as (
  select
    p.id,
    p.matriz_id,
    m.plataforma,
    case when p.es_extra_final is true and m.plataforma ~* 'netflix'
      then 1 else p.numero_slot end as perfil_real,
    m.plataforma ~* '(\mprime\M|amazon)' as es_prime,
    p.ocupado is true or p.caido is true or exists (
      select 1
      from public.suscripciones s
      where s.perfil_id = p.id and s.en_papelera is not true
    ) as bloqueado
  from public.perfiles_matriz p
  join public.matrices_stock m on m.id = p.matriz_id
  where m.en_papelera is not true
    and m.plataforma ~* '(netflix|disney|hbo|\mmax\M|\mprime\M|amazon|crunchy)'
    and p.numero_slot >= 1
),
objetivos as (
  select
    p.id,
    p.plataforma,
    case
      when p.perfil_real = 1 then case when p.es_prime then '20202' else '2020' end
      else left(repeat((p.perfil_real - 1)::text, 5), case when p.es_prime then 5 else 4 end)
    end as pin_nuevo
  from perfiles p
  where not exists (
    select 1
    from perfiles otro
    where otro.matriz_id = p.matriz_id and otro.perfil_real = p.perfil_real and otro.bloqueado
  )
),
actualizados as (
  update public.perfiles_matriz p
  set pin = o.pin_nuevo
  from objetivos o
  where p.id = o.id and p.pin is distinct from o.pin_nuevo
  returning o.plataforma
)
select plataforma, count(*) as perfiles_actualizados
from actualizados
group by plataforma
order by plataforma;

commit;

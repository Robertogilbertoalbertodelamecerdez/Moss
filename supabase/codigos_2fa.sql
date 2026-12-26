-- ============================================================================
-- MOSS · Enlace de código 2FA para los clientes
-- ============================================================================
-- Cada venta recibe un enlace propio. El cliente lo abre, toca Iniciar y ve el
-- código durante 3 minutos. Después tiene que pedirte permiso para usarlo otra vez.
--
-- Necesita seguridad_rls.sql ya ejecutado. No borra nada y se puede repetir.
-- CÓMO: Supabase > SQL Editor > pega el archivo completo > Run.
-- ============================================================================
begin;

alter table public.suscripciones
  add column if not exists codigo_token text default replace(gen_random_uuid()::text, '-', ''),
  add column if not exists codigo_inicio timestamptz,
  add column if not exists codigo_pedido_en timestamptz;
create unique index if not exists suscripciones_codigo_token on public.suscripciones (codigo_token);

create or replace function public.moss_codigo() returns trigger
language plpgsql set search_path = '' as $$
declare
  nuevo_token text := replace(gen_random_uuid()::text, '-', '');
begin
  if tg_op = 'INSERT' then
    new.codigo_token := coalesce(new.codigo_token, nuevo_token);
    if public.moss_rol() = 'revendedor' then
      new.codigo_token := nuevo_token;
      new.codigo_inicio := null;
      new.codigo_pedido_en := null;
    end if;
    return new;
  end if;
  -- Un revendedor no puede darse más tiempo
  if public.moss_rol() = 'revendedor' then
    new.codigo_token := old.codigo_token;
    new.codigo_inicio := old.codigo_inicio;
    new.codigo_pedido_en := old.codigo_pedido_en;
    return new;
  end if;
  new.codigo_token := coalesce(new.codigo_token, old.codigo_token, nuevo_token);
  -- Con otra cuenta u otra clave hay que iniciar sesión de nuevo: vuelve a tener sus 3 minutos
  if coalesce(new.correo_cuenta, '') <> coalesce(old.correo_cuenta, '')
    or coalesce(new.password_cuenta, '') <> coalesce(old.password_cuenta, '') then
    new.codigo_inicio := null;
    new.codigo_pedido_en := null;
  end if;
  return new;
end $$;

drop trigger if exists moss_codigo on public.suscripciones;
create trigger moss_codigo before insert or update on public.suscripciones
  for each row execute function public.moss_codigo();

notify pgrst, 'reload schema';
commit;

select 'Listo: los mensajes de entrega de cuentas con 2FA ya llevan su enlace.' as resultado;

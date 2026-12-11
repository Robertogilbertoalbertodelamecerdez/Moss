-- ============================================================================
-- MOSS · Deshacer la seguridad RLS (vuelve la base a estar abierta como antes)
-- Úsalo solo si algo dejó de funcionar después de ejecutar seguridad_rls.sql.
-- ============================================================================
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'matrices_stock', 'perfiles_matriz', 'suscripciones', 'clientes',
    'proveedores', 'revendedores', 'movimientos_yolo', 'movimientos_revendedor',
    'plataformas', 'ajustes_sistema', 'notificaciones_sistema', 'sub_admins'
  ]
  loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t and policyname like 'moss\_%'
    loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
    execute format('alter table public.%I disable row level security', t);
  end loop;
end $$;

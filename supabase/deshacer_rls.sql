-- ============================================================================
-- MOSS · Volver a abrir la base (como estaba antes de seguridad_rls.sql)
-- Úsalo solo si algo dejó de funcionar: cualquiera con la llave pública podrá
-- leer tus datos otra vez. El registro de accesos se queda cerrado.
-- ============================================================================
begin;
do $$
declare
  t text;
  p record;
begin
  for t in select tablename from pg_policies where schemaname = 'public' and policyname = 'moss_admin_todo'
  loop
    execute format('drop trigger if exists moss_guardia on public.%I', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t and policyname like 'moss\_%'
    loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
    execute format('alter table public.%I disable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to anon', t);
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

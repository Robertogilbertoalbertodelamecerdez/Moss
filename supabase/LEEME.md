# Seguridad MOSS: cómo activarla

El código ya está listo. Mientras no hagas estos pasos, la app funciona igual que
antes (base de datos abierta). Hazlos en este orden:

1. **Vercel → Settings → Environment Variables** (Production y Preview):
   - `SUPABASE_SECRET_KEY`: Supabase → Project Settings → API Keys → *Secret key*.
   - `MOSS_ADMIN_USUARIO`: tu usuario de admin.
   - `MOSS_ADMIN_PIN`: un PIN **nuevo** (el anterior estuvo visible en el código).
2. **Redeploy** en Vercel y entra una vez a la app con tu nuevo PIN.
3. **Supabase → SQL Editor**: pega `seguridad_rls.sql` completo y pulsa *Run*.
4. Entra de nuevo y prueba: tu panel, el de un sub-admin y el portal de un revendedor.

Si algo falla después del paso 3, ejecuta `deshacer_rls.sql` y todo vuelve a como estaba.

Para probar en tu PC, agrega las mismas tres variables a `.env.local`.

## Cómo funciona

- `/api/login` (servidor) verifica usuario y PIN. Los PIN ya no se descargan en el navegador.
- Con `SUPABASE_SECRET_KEY`, el login crea una sesión de Supabase Auth con el rol
  (`admin`, `subadmin` o `revendedor`) en `app_metadata.moss_rol`.
- Las reglas RLS de `seguridad_rls.sql` usan ese rol: los admins ven todo y los
  revendedores solo lo de su portal. Sin sesión no se ve nada.

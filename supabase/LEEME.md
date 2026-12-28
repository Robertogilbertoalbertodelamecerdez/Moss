# Cerrar la base de datos de MOSS

1. Sube la última versión y espera a que Vercel termine.
2. En MOSS, **cierra sesión y vuelve a entrar** con tu usuario.
3. En **Supabase → SQL Editor** pega `seguridad_rls.sql` completo y pulsa **Run**.
   Si falta la sesión segura, se detiene solo y no cambia nada.
4. Recarga MOSS y revisa tu panel y el portal de un revendedor.
   A quien tuviera la sesión vencida se le pedirá entrar otra vez.
5. Escribe `/seguridad` al bot de Telegram: debe decir que la base está cerrada.
6. Cambia los PIN de los revendedores: estuvieron visibles mientras la base estaba abierta.

Si algo falla, ejecuta `deshacer_rls.sql` y todo vuelve a como estaba.

## Variables necesarias en Vercel

- `SUPABASE_SECRET_KEY`: Supabase → Project Settings → API Keys → *Secret key*.
- `MOSS_ADMIN_USUARIO` y `MOSS_ADMIN_PIN`: tu acceso. El PIN de respaldo del código es público.

## Cómo funciona

- `/api/login` verifica usuario y PIN en el servidor y crea una sesión con el rol en `app_metadata`.
- Las reglas usan ese rol. Sin sesión no se ve nada; un usuario desactivado deja de ver datos al momento.
- Los intentos fallidos se guardan 30 días en `moss_accesos`, sin el PIN escrito.

## Avisos de cambios para los revendedores

Después de cerrar la base, ejecuta `avisos_cambios.sql` una vez. Desde ese momento, los cambios
de clave, PIN, perfil o los reemplazos salen arriba en el portal de cada revendedor.

## Enlace de código 2FA para los clientes

Ejecuta `codigos_2fa.sql` una vez. Las cuentas cuya matriz tiene la clave 2FA en **Notas / 2FA**
llevan un enlace en el mensaje de entrega. El cliente lo usa 3 minutos y después te pide permiso;
lo apruebas en MOSS o tocando el comando que te llega por Telegram (`/codigos` muestra los pedidos).

## Cupos de matrices vencidas

Ejecuta `cupos_vencidos.sql` una vez. La base rechaza cualquier venta de un revendedor sobre una
matriz vencida o en papelera, aunque tenga abierta una versión anterior del portal.

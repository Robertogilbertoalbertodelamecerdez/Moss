import "server-only";
import { baseDeDatos } from "@/lib/server/informesTelegram";
import { escaparTelegram as escapar, negritaTelegram as negrita } from "@/lib/server/telegramMoss";

const VIGENCIA_MS = 5 * 60 * 1000;
const enviados = new Set(); // evita repetir el mismo aviso (por instancia)

// Prepara el aviso de una venta o renovación recién hecha en el portal.
// El texto sale de la base; del navegador solo se acepta qué cuenta es.
export async function prepararAvisoVenta(token, suscripcionId, ahora = Date.now()) {
  const db = baseDeDatos();
  const { data: sesion, error: errorSesion } = await db.auth.getUser(token);
  const datos = sesion?.user?.app_metadata;
  if (errorSesion || datos?.moss_rol !== "revendedor" || !datos.revendedor_id) return { estado: 401 };

  const { data: avisos, error } = await db.from("notificaciones_sistema")
    .select("id,titulo,mensaje,admin_destino,revendedor_id")
    .eq("tipo", "venta_revendedor").eq("suscripcion_id", suscripcionId)
    .gte("creado_en", new Date(ahora - VIGENCIA_MS).toISOString())
    .order("creado_en", { ascending: false }).limit(1);
  if (error) throw new Error("No se pudo leer el aviso de la venta.");

  const aviso = avisos[0];
  if (!aviso || String(aviso.revendedor_id) !== String(datos.revendedor_id)) return { estado: 404 };
  // El bot es del admin principal: las ventas de otros administradores no se envían
  if ((aviso.admin_destino || "admin") !== "admin" || enviados.has(aviso.id)) return { estado: 204 };

  if (enviados.size > 500) enviados.clear();
  enviados.add(aviso.id);
  const recortar = (texto) => String(texto || "").slice(0, 600);
  return {
    estado: 200,
    texto: `${negrita(recortar(aviso.titulo))}\n${escapar(recortar(aviso.mensaje))}`,
    olvidar: () => enviados.delete(aviso.id)
  };
}

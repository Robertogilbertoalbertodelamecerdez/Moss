import { supabase } from "@/config";
import { liberarPerfil } from "@/utils/perfiles";

export async function guardarRenovacion(suscripcion, cambios, { compartirPerfil = false } = {}) {
  const perfilNuevo = cambios.perfil_id && cambios.perfil_id !== suscripcion.perfil_id
    ? cambios.perfil_id
    : null;

  if (perfilNuevo) {
    let reservar = supabase.from("perfiles_matriz").update({ ocupado: true }).eq("id", perfilNuevo);
    // Al revender, el perfil puede estar ocupado por otro cliente
    if (!compartirPerfil) reservar = reservar.eq("ocupado", false);
    const { data, error } = await reservar
      .not("caido", "is", true)
      .select("id")
      .maybeSingle();
    if (error || !data) throw new Error("No se pudo reservar el perfil de destino. Revisa el stock antes de volver a intentar.");
  }

  let actualizar = supabase.from("suscripciones").update(cambios).eq("id", suscripcion.id);
  for (const campo of ["fecha_corte", "creado_en"]) {
    actualizar = suscripcion[campo] == null
      ? actualizar.is(campo, null)
      : actualizar.eq(campo, suscripcion[campo]);
  }
  const { data: renovada, error, status } = await actualizar.select().maybeSingle();
  if (error || !renovada) {
    // Ante un fallo de red el cambio puede haber llegado al servidor. Conserva la reserva.
    const rechazoConfirmado = !error || (status >= 400 && status < 500);
    if (perfilNuevo && rechazoConfirmado) await liberarPerfil(perfilNuevo);
    if (!rechazoConfirmado) {
      throw new Error("No se pudo confirmar la renovación. Actualiza el panel y revisa la fecha antes de volver a intentar.");
    }
    throw new Error(error ? `No se pudo guardar la renovación: ${error.message}` : "La cuenta cambió. Actualiza el panel antes de renovar.");
  }

  const movimiento = {
    admin_propietario: suscripcion.admin_propietario || "admin",
    afecta_ganancia_neta: true,
    referencia_id: suscripcion.id
  };
  const movimientos = [{
    ...movimiento,
    tipo: "Renovacion",
    monto: Math.abs(cambios.precio_venta),
    descripcion: `Renovación ${suscripcion.plataforma} - ${suscripcion.nombre_cliente}`
  }];
  if (Number(cambios.costo_proveedor) > 0) {
    const proveedor = cambios.nombre_proveedor || suscripcion.nombre_proveedor || "Externo";
    movimientos.push({
      ...movimiento,
      tipo: "Costo Proveedor",
      monto: -Number(cambios.costo_proveedor),
      descripcion: `Pago a proveedor ${proveedor} por renovación ${suscripcion.plataforma} - ${suscripcion.nombre_cliente}`
    });
  }
  const { error: errorBanco } = await supabase.from("movimientos_yolo").insert(movimientos);

  if (suscripcion.perfil_id && Object.hasOwn(cambios, "perfil_id") && renovada.perfil_id !== suscripcion.perfil_id) {
    await liberarPerfil(suscripcion.perfil_id, suscripcion.id);
  }
  return { renovada, errorBanco };
}

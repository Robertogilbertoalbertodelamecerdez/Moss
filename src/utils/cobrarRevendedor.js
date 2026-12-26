import { supabase } from "@/config";

// Cobrar a un revendedor son tres pasos: banco, aviso y cuenta. El dinero va primero y su
// movimiento usa el mismo id que el aviso, así que repetir un cobro cortado por mala señal
// completa lo que falta sin registrar el dinero dos veces.
export async function guardarCobroRevendedor(aviso, adminKey) {
  const avisosDeLaCuenta = () => {
    const consulta = supabase.from("notificaciones_sistema").select("*")
      .eq("suscripcion_id", aviso.suscripcion_id).eq("tipo", "venta_revendedor");
    return adminKey === "admin"
      ? consulta.or("admin_destino.eq.admin,admin_destino.is.null")
      : consulta.eq("admin_destino", adminKey);
  };

  // La cuenta figura pendiente pero no tiene un aviso pendiente: se busca el último que tuvo
  let real = aviso;
  if (aviso.sinNotificacion) {
    const { data, error } = await avisosDeLaCuenta().order("creado_en", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error("No se pudo verificar si esta cuenta tiene un aviso de cobro.");
    if (data && (!aviso.creado_en || Date.parse(data.creado_en) >= Date.parse(aviso.creado_en))) real = data;
  }

  const monto = Number(real.monto_cobrar);
  if (!Number.isFinite(monto) || monto < 0) throw new Error("El cobro debe tener un importe válido.");

  if (aviso.suscripcion_id) {
    const { data: cuenta, error } = await supabase.from("suscripciones")
      .select("estado,en_papelera,pagado_al_admin").eq("id", aviso.suscripcion_id).maybeSingle();
    if (error) throw new Error("No se pudo verificar la cuenta.");
    if (!cuenta || cuenta.en_papelera || cuenta.estado === "Reembolsada") return null;
    if (aviso.sinNotificacion && cuenta.pagado_al_admin === true) return null;
  }
  if (!real.sinNotificacion && !real.pagado) {
    // Otro equipo pudo cobrarlo mientras esta pantalla seguía abierta
    const { data, error } = await supabase.from("notificaciones_sistema").select("pagado").eq("id", real.id).maybeSingle();
    if (error) throw new Error("No se pudo verificar el estado del cobro.");
    if (!data || data.pagado) return null;
  }

  // 1. Banco. Si el aviso ya decía "pagado", o no hay aviso, se revisa antes si el dinero entró.
  let yaEnBanco = monto === 0;
  if (!yaEnBanco && (real.sinNotificacion || real.pagado)) {
    let consulta = supabase.from("movimientos_yolo").select("id")
      .eq("referencia_id", aviso.suscripcion_id).eq("tipo", "Ingreso Venta");
    if (real.creado_en) consulta = consulta.gte("fecha", real.creado_en);
    const { data, error } = await consulta.limit(1);
    if (error) throw new Error("No se pudo revisar el banco.");
    yaEnBanco = data.length > 0;
  }
  if (!yaEnBanco) {
    const movimiento = {
      admin_propietario: adminKey,
      tipo: "Ingreso Venta",
      monto,
      afecta_ganancia_neta: true,
      descripcion: `Pago recibido (${real.nombre_revendedor || "Agente"}): ${real.titulo}`,
      referencia_id: aviso.suscripcion_id
    };
    const { error } = real.sinNotificacion
      ? await supabase.from("movimientos_yolo").insert(movimiento)
      : await supabase.from("movimientos_yolo")
        .upsert({ ...movimiento, id: real.id }, { onConflict: "id", ignoreDuplicates: true }).select("id");
    if (error) throw new Error("No se pudo confirmar el dinero en el banco.");
  }

  // 2. Aviso
  if (!real.sinNotificacion && !real.pagado) {
    const { error } = await supabase.from("notificaciones_sistema").update({ pagado: true, leido: true }).eq("id", real.id);
    if (error) throw new Error("Falta marcar el aviso como pagado.");
  }

  // 3. Cuenta, si no le quedan otros cobros
  if (aviso.suscripcion_id) {
    const { data: pendientes, error } = await avisosDeLaCuenta().not("pagado", "is", true).limit(1);
    if (error) throw new Error("Falta verificar si quedan cobros de esa cuenta.");
    if (!pendientes.length) {
      const { error: errorCuenta } = await supabase.from("suscripciones")
        .update({ pagado_al_admin: true }).eq("id", aviso.suscripcion_id);
      if (errorCuenta) throw new Error("Falta actualizar el estado de la cuenta.");
    }
  }
  return { monto, yaEnBanco: yaEnBanco && monto > 0 };
}

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

// Con mala señal insiste antes de rendirse; repetir es seguro
export async function cobrarConReintentos(aviso, adminKey, esperas = [1000, 3000]) {
  for (let intento = 0; ; intento += 1) {
    try {
      return await guardarCobroRevendedor(aviso, adminKey);
    } catch (error) {
      if (intento >= esperas.length) throw error;
      await esperar(esperas[intento]);
    }
  }
}

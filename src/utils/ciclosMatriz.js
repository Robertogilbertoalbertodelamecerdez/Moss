import { extraerFechaLocalISO, supabase } from "@/config";
import { esReventaSinCobro } from "@/utils/ventasRegistradas";

const etiquetaCiclo = " | Ciclo MOSS: ";

export const limiteHistorialInicial = 1000;

export async function leerHistorialAnteriorStock(corteBanco, corteCuentas) {
  const leer = async (crearConsulta) => {
    const filas = [];
    let ultimoId;
    while (true) {
      let consulta = crearConsulta().order("id", { ascending: true }).limit(500);
      if (ultimoId != null) consulta = consulta.gt("id", ultimoId);
      const { data, error } = await consulta;
      if (error) throw error;
      if (!data.length) return filas;
      filas.push(...data);
      ultimoId = data.at(-1).id;
    }
  };
  return Promise.all([
    corteBanco ? leer(() => supabase.from("movimientos_yolo")
      .select("id,tipo,referencia_id,admin_propietario,descripcion,monto,fecha")
      .in("tipo", ["Costo Matriz", "Ingreso Venta", "Renovacion", "Reembolso"])
      .not("referencia_id", "is", null).lte("fecha", corteBanco)) : [],
    corteCuentas ? leer(() => supabase.from("suscripciones")
      .select("id,matriz_id,en_papelera,estado,origen,precio_venta,tipo_comprador,pagado_al_admin,fecha_venta,creado_en")
      .not("matriz_id", "is", null).lte("creado_en", corteCuentas)) : []
  ]);
}

export function describirRenovacionMatriz(descripcion, ciclo) {
  return `${descripcion}${etiquetaCiclo}${JSON.stringify(ciclo)}`;
}

export function textoMovimientoMatriz(descripcion = "") {
  return String(descripcion || "").split(etiquetaCiclo)[0];
}

export function actualizarTextoMovimientoMatriz(original, texto) {
  const inicio = String(original || "").indexOf(etiquetaCiclo);
  return inicio < 0 ? texto : texto + original.slice(inicio);
}

const puntoEnElTiempo = (fecha, hora = fecha) => ({
  dia: extraerFechaLocalISO(fecha),
  instante: typeof hora === "string" && hora.includes("T") ? Date.parse(hora) : NaN
});

function compararPuntos(a, b) {
  return a.dia.localeCompare(b.dia) || (a.instante - b.instante || 0);
}

function leerRenovacion(movimiento) {
  const [texto, datos] = String(movimiento.descripcion || "").split(etiquetaCiclo);
  const costo = Math.abs(Number(movimiento.monto));
  if (datos) {
    try {
      const ciclo = JSON.parse(datos);
      const inicio = puntoEnElTiempo(ciclo.fecha, ciclo.marca);
      if (inicio.dia) return { inicio, costo, anterior: ciclo.anterior, guardada: true };
    } catch {
      // Si los datos del ciclo no se pueden leer, usa la fecha del banco.
    }
  }
  const inicio = puntoEnElTiempo(movimiento.fecha);
  if (!/^renovaci[oó]n\s/i.test(texto.trim()) || !inicio.dia) return null;
  return { inicio, costo };
}

function perteneceAlCiclo(fecha, inicio, fin) {
  return Boolean(fecha.dia) && compararPuntos(fecha, inicio) >= 0 && (!fin || compararPuntos(fecha, fin) < 0);
}

export function calcularCicloMatriz(matriz, suscripciones, movimientosPorReferencia) {
  const propietario = matriz.admin_propietario || "admin";
  const esDelPropietario = (mov) => (mov.admin_propietario || "admin") === propietario;
  const gastos = (movimientosPorReferencia.get(matriz.id) || [])
    .filter((mov) => mov.tipo === "Costo Matriz" && esDelPropietario(mov));
  const renovaciones = gastos.map(leerRenovacion).filter(Boolean)
    .sort((a, b) => compararPuntos(b.inicio, a.inicio));
  const [renovacionActual, renovacionAnterior] = renovaciones;
  const compra = gastos.find((mov) => /^compra matriz\s/i.test(String(mov.descripcion || "").trim()));
  const inicioCompra = puntoEnElTiempo(matriz.fecha_compra || compra?.fecha);
  const inicioActual = renovacionActual?.inicio ?? inicioCompra;
  const inicioAnterior = renovacionAnterior?.inicio ?? inicioCompra;
  const costoMatriz = renovacionActual && !renovacionActual.guardada
    ? renovacionActual.costo : Number(matriz.costo_total || 0);
  let anterior = renovacionActual?.anterior ?? null;
  const reconstruirAnterior = renovacionActual && !anterior;

  let recuperado = 0;
  let cantVendidos = 0;
  let recuperadoAnterior = 0;
  for (const cuenta of suscripciones) {
    const cuentaVigenteEnRegistro = !cuenta.en_papelera && cuenta.estado !== "Reembolsada";
    let tieneIngresos = false;
    for (const mov of movimientosPorReferencia.get(cuenta.id) || []) {
      if (!esDelPropietario(mov)) continue;
      const monto = Number(mov.monto);
      const esIngreso = ["Ingreso Venta", "Renovacion"].includes(mov.tipo) && monto > 0;
      if (esIngreso) tieneIngresos = true;
      const fecha = puntoEnElTiempo(mov.fecha);
      if (reconstruirAnterior && perteneceAlCiclo(fecha, inicioAnterior, inicioActual)) {
        if (esIngreso) recuperadoAnterior += monto;
        if (mov.tipo === "Reembolso" && Number.isFinite(monto)) recuperadoAnterior -= Math.abs(monto);
      }
      if (cuentaVigenteEnRegistro && esIngreso && perteneceAlCiclo(fecha, inicioActual)) {
        recuperado += monto;
        cantVendidos += 1;
      }
    }
    if (!cuentaVigenteEnRegistro || tieneIngresos || esReventaSinCobro(cuenta)) continue;
    if (cuenta.tipo_comprador === "revendedor" && cuenta.pagado_al_admin === false) continue;
    const fecha = puntoEnElTiempo(cuenta.fecha_venta, cuenta.creado_en);
    if (!perteneceAlCiclo(fecha, inicioActual)) continue;
    const ingreso = Number(cuenta.precio_venta || 0);
    if (ingreso <= 0) continue;
    recuperado += ingreso;
    cantVendidos += 1;
  }

  if (reconstruirAnterior) {
    const costo = renovacionAnterior?.costo ?? (compra ? Math.abs(Number(compra.monto)) : null);
    anterior = {
      costo,
      recuperado: recuperadoAnterior,
      ganancia: costo == null ? null : recuperadoAnterior - costo,
      reconstruido: true,
      desde: inicioAnterior.dia,
      hasta: inicioActual.dia
    };
  }

  return { costoMatriz, recuperado, balance: recuperado - costoMatriz, cantVendidos, anterior };
}

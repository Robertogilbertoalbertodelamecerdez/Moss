import { extraerFechaLocalISO } from "@/config";
import { esReventaSinCobro } from "@/utils/ventasRegistradas";

const etiquetaCiclo = " | Ciclo MOSS: ";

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

export function calcularCicloMatriz(matriz, suscripciones, movimientosPorReferencia) {
  let inicio = extraerFechaLocalISO(matriz.fecha_compra);
  let marca = "";
  const costoMatriz = Number(matriz.costo_total || 0);
  let anterior = null;

  for (const movimiento of movimientosPorReferencia.get(matriz.id) || []) {
    if (movimiento.tipo !== "Costo Matriz") continue;
    const datos = movimiento.descripcion?.split(etiquetaCiclo).at(1);
    if (!datos) continue;
    try {
      const ciclo = JSON.parse(datos);
      if (!ciclo.fecha || !ciclo.marca || ciclo.marca <= marca) continue;
      inicio = ciclo.fecha;
      marca = ciclo.marca;
      anterior = ciclo.anterior;
    } catch {
      // Los movimientos anteriores a este formato se siguen mostrando en el banco.
    }
  }

  const perteneceAlCiclo = (fecha, instante) => {
    if (inicio && (!fecha || fecha < inicio)) return false;
    return !marca || fecha !== inicio || Date.parse(instante) >= Date.parse(marca);
  };

  let recuperado = 0;
  let cantVendidos = 0;
  for (const cuenta of suscripciones) {
    if (cuenta.en_papelera || cuenta.estado === "Reembolsada" || esReventaSinCobro(cuenta)) continue;
    const ingresos = (movimientosPorReferencia.get(cuenta.id) || []).filter((mov) =>
      ["Ingreso Venta", "Renovacion"].includes(mov.tipo) &&
      (mov.admin_propietario || "admin") === (matriz.admin_propietario || "admin") &&
      Number(mov.monto) > 0
    );
    if (ingresos.length) {
      for (const mov of ingresos) {
        if (!perteneceAlCiclo(extraerFechaLocalISO(mov.fecha), mov.fecha)) continue;
        recuperado += Number(mov.monto);
        cantVendidos += 1;
      }
      continue;
    }
    if (cuenta.tipo_comprador === "revendedor" && cuenta.pagado_al_admin === false) continue;
    const fecha = extraerFechaLocalISO(cuenta.fecha_venta);
    if (!perteneceAlCiclo(fecha, cuenta.creado_en)) continue;
    const ingreso = Number(cuenta.precio_venta || 0);
    if (ingreso <= 0) continue;
    recuperado += ingreso;
    cantVendidos += 1;
  }

  return { costoMatriz, recuperado, balance: recuperado - costoMatriz, cantVendidos, anterior };
}

import { extraerFechaLocalISO, formatearFechaDMA } from "@/config";

export function requiereSoporteMatriz(suscripcion, matriz, hoyISO) {
  if (!matriz || matriz.en_papelera || suscripcion.en_papelera) return false;
  const estado = String(suscripcion.estado || "Activa").trim().toLowerCase();
  if (estado !== "activa" && estado !== "caida" && estado !== "caída") return false;

  const corteMatriz = extraerFechaLocalISO(matriz.fecha_corte_matriz);
  const cortePlan = extraerFechaLocalISO(suscripcion.fecha_corte);
  const formatoISO = /^\d{4}-\d{2}-\d{2}$/;
  return formatoISO.test(corteMatriz) && corteMatriz < hoyISO &&
    formatoISO.test(cortePlan) && cortePlan >= hoyISO;
}

const normalizarNombre = (nombre) => String(nombre || "").trim().toLowerCase();

export function listarAvisosProveedor(matrices, proveedores, adminId, hoyISO) {
  const proveedoresPorId = new Map(proveedores.map((proveedor) => [proveedor.id, proveedor]));
  return matrices
    .filter((matriz) =>
      !matriz.en_papelera &&
      (matriz.admin_propietario || "admin") === adminId &&
      extraerFechaLocalISO(matriz.fecha_corte_matriz) === hoyISO
    )
    .map((matriz) => {
      const nombreGuardado = normalizarNombre(matriz.nombre_proveedor);
      const proveedor = proveedoresPorId.get(matriz.proveedor_id) ||
        (nombreGuardado && proveedores.find((item) => normalizarNombre(item.nombre) === nombreGuardado));
      const nombre = proveedor?.nombre || matriz.nombre_proveedor || "";
      const telefono = [proveedor?.telefono, matriz.telefono_proveedor]
        .map((valor) => String(valor || "").replace(/\D/g, ""))
        .find((numero) => numero.length >= 7 && numero.length <= 15) || "";
      const cuenta = matriz.correo ? ` (${matriz.correo})` : "";
      const mensaje = `Hola${nombre ? ` ${nombre}` : ""}, ¿puedo renovar esta cuenta de ${matriz.plataforma}${cuenta}? Vence hoy, ${formatearFechaDMA(hoyISO)}. ¿Me confirmas el precio y cómo te hago el pago? Gracias.`;
      return { id: matriz.id, plataforma: matriz.plataforma, correo: matriz.correo, nombre, telefono, mensaje };
    });
}

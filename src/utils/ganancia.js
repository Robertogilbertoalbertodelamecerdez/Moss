// Ganancia del admin en una venta: lo cobrado menos el costo del cupo o del proveedor
export function calcularGananciaVenta(venta, matriz) {
  const cobrado = Number(venta.precio_venta || 0);
  const conCostoGuardado = cobrado - Number(venta.costo_proveedor || 0);
  if (venta.origen !== "stock" || !venta.matriz_id) return conCostoGuardado;

  // Un subadministrador que vende de una matriz del admin paga el costo pactado
  const vendeSubAdmin = (venta.admin_propietario || "admin") !== "admin";
  if (vendeSubAdmin && (matriz?.admin_propietario || "admin") === "admin") return conCostoGuardado;

  if (matriz && Number(matriz.costo_total) > 0) {
    return cobrado - Number(matriz.costo_total) / Math.max(1, Number(matriz.capacidad_total || 5));
  }
  return conCostoGuardado;
}

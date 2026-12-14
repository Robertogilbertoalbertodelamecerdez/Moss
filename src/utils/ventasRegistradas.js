export function esReventaSinCobro(suscripcion) {
  return suscripcion.origen === "revendida" && Number(suscripcion.precio_venta || 0) === 0;
}

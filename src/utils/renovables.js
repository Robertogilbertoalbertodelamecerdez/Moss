// ChatGPT y Prime no se renuevan: no salen en renovaciones ni en cupos por liberar.
// Las demás se pueden marcar como "No renovable" en Ajustes > Plataformas.
export const esNoRenovablePorDefecto = (nombre = "") => /chat|gpt|prime|amazon/i.test(String(nombre || ""));

export function esClienteDirecto(suscripcion) {
  const tipo = String(suscripcion.tipo_comprador || "").trim().toLowerCase();
  return (!tipo || tipo === "cliente") && !suscripcion.revendedor_id &&
    !suscripcion.nombre_cliente_final && !suscripcion.telefono_cliente_final;
}

export function esRenovable(nombre, plataformas = []) {
  if (esNoRenovablePorDefecto(nombre)) return false;
  const clave = String(nombre || "").trim().toLowerCase();
  return plataformas.find((p) => String(p.nombre || "").trim().toLowerCase() === clave)?.renovable !== false;
}

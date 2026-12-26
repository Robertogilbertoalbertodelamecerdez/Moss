// ChatGPT y Prime no se renuevan: no salen en renovaciones ni en cupos por liberar.
// Las demás se pueden marcar como "No renovable" en Ajustes > Plataformas.
export const esNoRenovablePorDefecto = (nombre = "") => /chat|gpt|prime|amazon/i.test(String(nombre || ""));

export function esRenovable(nombre, plataformas = []) {
  if (esNoRenovablePorDefecto(nombre)) return false;
  const clave = String(nombre || "").trim().toLowerCase();
  return plataformas.find((p) => String(p.nombre || "").trim().toLowerCase() === clave)?.renovable !== false;
}

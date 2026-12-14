export function telefonoSinPrefijoBolivia(valor) {
  const texto = String(valor ?? "").trim();
  if (!/^[+\d\s().-]+$/.test(texto)) return "";
  const digitos = texto.replace(/\D/g, "");
  return digitos.length === 11 && digitos.startsWith("591") ? digitos.slice(3) : digitos;
}

export function coincideBusquedaTelefono(telefono, busqueda) {
  const consulta = telefonoSinPrefijoBolivia(busqueda);
  if (!consulta) return false;
  const numero = telefonoSinPrefijoBolivia(telefono);
  if (numero.includes(consulta)) return true;
  // Permite pegar el prefijo seguido de una parte del número local.
  const parcialBoliviano = consulta.startsWith("591") && consulta.length >= 7 && consulta.length < 11;
  return parcialBoliviano && numero.startsWith(consulta.slice(3));
}

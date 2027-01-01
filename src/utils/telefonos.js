// Los números copiados de WhatsApp traen caracteres invisibles y guiones especiales
const limpiarPegado = (valor) => String(valor ?? "").replace(/\p{Cf}/gu, "").replace(/\p{Pd}/gu, "-").trim();

export function telefonoSinPrefijoBolivia(valor) {
  const texto = limpiarPegado(valor);
  if (!/^[+\d\s().-]+$/.test(texto)) return "";
  const digitos = texto.replace(/\D/g, "");
  return digitos.length === 11 && digitos.startsWith("591") ? digitos.slice(3) : digitos;
}

export function coincideBusquedaTelefono(telefono, busqueda) {
  const consulta = telefonoSinPrefijoBolivia(busqueda);
  if (!consulta) return false;
  // Lo guardado puede traer texto o dos números: se comparan solo los dígitos
  const numero = telefonoSinPrefijoBolivia(telefono) || String(telefono ?? "").replace(/\D/g, "");
  if (!numero) return false;
  if (numero.includes(consulta)) return true;
  // Con código de país al buscar y sin él en lo guardado
  const sinCeros = consulta.replace(/^00/, "");
  if (numero.length >= 7 && sinCeros.length > numero.length && sinCeros.length <= numero.length + 4 && sinCeros.endsWith(numero)) return true;
  // Permite pegar el prefijo seguido de una parte del número local.
  return sinCeros.startsWith("591") && sinCeros.length >= 5 && sinCeros.length < 11 && numero.startsWith(sinCeros.slice(3));
}

// Sin tildes, mayúsculas, espacios de más ni caracteres invisibles
export const normalizarBusqueda = (valor) =>
  limpiarPegado(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");

// Encuentra por número o por palabras en cualquier orden ("perez juan", "ana netflix", "ana 7000")
export function coincideBusqueda(busqueda, campos, telefonos = []) {
  const consulta = normalizarBusqueda(busqueda);
  if (!consulta) return true;
  if (telefonos.some((t) => coincideBusquedaTelefono(t, consulta))) return true;
  const textos = campos.map(normalizarBusqueda);
  return consulta.split(" ").every((palabra) =>
    textos.some((t) => t.includes(palabra)) || telefonos.some((t) => coincideBusquedaTelefono(t, palabra)));
}

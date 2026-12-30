// En Spotify por invitación cada cliente entra con su propia cuenta: el correo y el nombre
// de perfil son suyos, no del cupo de la matriz.
export const esSpotify = (plataforma) => /spotify/i.test(plataforma || "");

const esInvitacionSpotify = (sub) => esSpotify(sub?.plataforma) &&
  (sub.tipo_cuenta === "Por Invitación" || /invitaci/i.test(sub.plataforma));

const NOMBRES_GENERICOS = /^(perfil \d+( \(extra\))?|perfil spotify|1 dispositivo|por invitación|cuenta \/ invitación|cuenta completa)$/i;

// Nombre con el que el cliente se registró en Spotify, o "" si solo se guardó el del cupo
export function nombreEnSpotify(sub) {
  const nombre = String(sub?.nombre_perfil || "").trim();
  return esSpotify(sub?.plataforma) && !NOMBRES_GENERICOS.test(nombre) ? nombre : "";
}

// Al pasar a un cliente a otra matriz de Spotify conserva su correo y su nombre
export function conservarDatosSpotify(sub, matriz, datos) {
  if (!esInvitacionSpotify(sub) || !esSpotify(matriz?.plataforma)) return datos;
  return {
    ...datos,
    correo_cuenta: sub.correo_cuenta || datos.correo_cuenta,
    nombre_perfil: nombreEnSpotify(sub) || datos.nombre_perfil
  };
}

// ---- Link de invitación y calle de la matriz ----
// El link se guarda como contraseña de la matriz; la calle, en cada cupo. Las notas llevan una copia de los dos.
const LINEA_LINK = /^[^\n]*Link Invitación:[^\S\n]*(\S*)[^\n]*$/im;
const LINEA_CALLE = /^[^\n]*📍\s*Dirección:[^\S\n]*([^\n]*)$/im;

export const esMatrizSpotifyInvitacion = (plataforma) => esSpotify(plataforma) && !/asignada/i.test(plataforma);

// Acepta el texto completo que comparte Spotify y se queda con el link
export function limpiarLinkSpotify(texto) {
  const limpio = String(texto || "").trim();
  const link = limpio.match(/https?:\/\/\S+/i)?.[0] || (/^\S*spotify\.\S+$/i.test(limpio) ? `https://${limpio}` : "");
  return /^https?:\/\/([\w-]+\.)*spotify\.(com|link)\//i.test(link) ? link : "";
}

export const linkEnNotas = (notas) => limpiarLinkSpotify(String(notas || "").match(LINEA_LINK)?.[1]);

export const calleDeMatriz = (matriz) =>
  String(matriz?.notas || "").match(LINEA_CALLE)?.[1]?.trim() ||
  (matriz?.perfiles_matriz || []).map((p) => String(p.pin || "").trim()).find((pin) => /[a-z]/i.test(pin)) || "";

export const notasSinInvitacion = (notas) =>
  String(notas || "").split("\n").filter((linea) => !LINEA_LINK.test(linea) && !LINEA_CALLE.test(linea)).join("\n").trim();

export const notasConInvitacion = (notas, link, calle) => [
  notasSinInvitacion(notas),
  link ? `🔗 Link Invitación: ${link}` : "",
  calle ? `📍 Dirección: ${calle}` : ""
].filter(Boolean).join("\n");

// Los mensajes usan el link y la calle actuales de la matriz, no los del día de la venta
export function invitacionDeCuenta(sub, matrices) {
  const matriz = sub.matriz_id ? matrices.find((m) => m.id === sub.matriz_id) : null;
  return {
    linkInvitacion: limpiarLinkSpotify(matriz?.password) || sub.password_cuenta,
    direccion: (matriz && calleDeMatriz(matriz)) || sub.pin_perfil
  };
}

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

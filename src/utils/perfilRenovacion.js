// Renovar a quien ya soltó su perfil (cambio de contraseña, "por revocar", "no renovó" o revendido).
const ESTADOS_QUE_SUELTAN = ["Revocada", "Por Revocar", "No Renovo", "Revendida"];
const normal = (t) => String(t || "").trim().toLowerCase();

export const soltoSuPerfil = (sub) =>
  !sub.perfil_id && sub.tipo_cuenta !== "Cuenta Completa" && ESTADOS_QUE_SUELTAN.includes(sub.estado);

// Una cuenta de proveedor que no renovó puede seguir en la misma; las demás necesitan otro perfil
export const necesitaPerfilNuevo = (sub) =>
  soltoSuPerfil(sub) && Boolean(sub.matriz_id || sub.origen === "stock" || sub.estado === "Revendida");

// Libres de una matriz: primero el perfil que tenía el cliente; los extra, al final
export const perfilesLibresPara = (sub, matriz) =>
  (matriz?.perfiles_matriz || [])
    .filter((p) => !p.ocupado && !p.caido)
    .sort((a, b) => {
      const suyo = (p) => Number(matriz.id === sub.matriz_id && normal(p.nombre_perfil) === normal(sub.nombre_perfil));
      return suyo(b) - suyo(a) ||
        Number(Boolean(a.es_extra_final)) - Number(Boolean(b.es_extra_final)) ||
        Number(a.numero_slot || 0) - Number(b.numero_slot || 0);
    });

// Matrices con cupo: primero la suya, luego las de su plataforma y al final el resto
export function matricesParaRenovar(sub, matrices, esVigente) {
  const cercania = (m) => (m.id === sub.matriz_id ? 0 : normal(m.plataforma) === normal(sub.plataforma) ? 1 : 2);
  return matrices
    .filter((m) => !m.en_papelera && m.estado === "Activa" && esVigente(m) && perfilesLibresPara(sub, m).length > 0)
    .sort((a, b) => cercania(a) - cercania(b));
}

export const esMismaPlataforma = (sub, matriz) => normal(sub.plataforma) === normal(matriz?.plataforma);

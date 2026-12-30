import { extraerFechaLocalISO } from "@/config";
import { ocupantesDePerfil } from "@/utils/perfiles";
import { conservarDatosSpotify } from "@/utils/spotify";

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

// Perfiles ocupados que se pueden compartir al renovar. Primero los que quedan libres antes:
// cuenta el ocupante que vence más tarde, porque hasta entonces el perfil sigue compartido.
export function perfilesParaRevender(sub, matrices, suscripciones, esVigente) {
  return matrices
    .filter((m) => !m.en_papelera && m.estado === "Activa" && esVigente(m) && esMismaPlataforma(sub, m))
    .flatMap((matriz) => (matriz.perfiles_matriz || [])
      .filter((perfil) => perfil.ocupado && !perfil.caido && perfil.id !== sub.perfil_id)
      .map((perfil) => {
        const ocupantes = ocupantesDePerfil(suscripciones, perfil.id).filter((s) => s.id !== sub.id);
        const corte = ocupantes.map((s) => extraerFechaLocalISO(s.fecha_corte)).sort().at(-1);
        return { matriz, perfil, ocupantes, corte };
      }))
    .filter((opcion) => opcion.corte)
    .sort((a, b) => a.corte.localeCompare(b.corte));
}

export const datosDelPerfil = (sub, matriz, perfil, origen) => conservarDatosSpotify(sub, matriz, {
  origen,
  matriz_id: matriz.id,
  perfil_id: perfil.id,
  proveedor_id: matriz.proveedor_id || null,
  nombre_proveedor: matriz.nombre_proveedor || null,
  telefono_proveedor: matriz.telefono_proveedor || null,
  correo_cuenta: matriz.correo,
  password_cuenta: matriz.password,
  nombre_perfil: perfil.nombre_perfil,
  pin_perfil: perfil.pin
});

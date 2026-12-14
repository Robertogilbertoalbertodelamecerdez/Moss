import { supabase } from "@/config";

// Un perfil puede estar compartido (reventa). Estos estados siguen ocupando el perfil.
const ESTADOS_QUE_OCUPAN = ["Activa", "Caida"];

export const ocupantesDePerfil = (suscripciones, perfilId) =>
  suscripciones.filter((s) => s.perfil_id === perfilId && !s.en_papelera && s.estado !== "Reembolsada");

const avisarError = (error) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("moss-error-db", {
      detail: `el perfil quedó ocupado porque no se pudo revisar si lo usa otro cliente (${error.message})`
    })
  );
};

// Libera el perfil solo si no lo usa otro cliente además de los que salen (subsQueSalen).
// Se consulta la base y no la lista en pantalla, que puede estar atrasada o filtrada.
// Devuelve true si quedó libre.
export async function liberarPerfil(perfilId, subsQueSalen, cambios = {}) {
  if (!perfilId) return false;
  const { data, error } = await supabase
    .from("suscripciones")
    .select("id")
    .eq("perfil_id", perfilId)
    .not("en_papelera", "is", true)
    .in("estado", ESTADOS_QUE_OCUPAN);

  if (error) avisarError(error);
  const salen = [].concat(subsQueSalen || []);
  const quedaOtro = Boolean(error) || (data || []).some((s) => !salen.includes(s.id));

  if (quedaOtro) {
    // Sigue ocupado; si el perfil se cayó, la marca sí se guarda
    if (cambios.caido) await supabase.from("perfiles_matriz").update({ caido: true }).eq("id", perfilId);
    return false;
  }
  const { error: errorAlLiberar } = await supabase.from("perfiles_matriz")
    .update({ ...cambios, ocupado: false })
    .eq("id", perfilId);
  return !errorAlLiberar;
}

// Igual que liberarPerfil, para una Cuenta Completa: libera los perfiles que nadie más usa.
export async function liberarPerfilesDeMatriz(matrizId, subsQueSalen) {
  const [perfiles, subs] = await Promise.all([
    supabase.from("perfiles_matriz").select("id").eq("matriz_id", matrizId),
    supabase
      .from("suscripciones")
      .select("id, perfil_id")
      .eq("matriz_id", matrizId)
      .not("en_papelera", "is", true)
      .in("estado", ESTADOS_QUE_OCUPAN)
  ]);
  const error = perfiles.error || subs.error;
  if (error) return avisarError(error);

  const salen = [].concat(subsQueSalen || []);
  const enUso = new Set(subs.data.filter((s) => !salen.includes(s.id)).map((s) => s.perfil_id));
  const libres = perfiles.data.map((p) => p.id).filter((id) => !enUso.has(id));
  if (libres.length > 0) {
    await supabase.from("perfiles_matriz").update({ ocupado: false }).in("id", libres);
  }
}

import { matrizVigente } from "@/config";

// Cuentas que se pueden revender en Ventas: tus matrices vigentes (aunque estén ocupadas;
// las que no se renovaron no salen) y las cuentas de proveedor ya vendidas, cada una con sus perfiles.
const normal = (t) => String(t || "").trim().toLowerCase();
const ESTADOS_SIN_USO = ["Reembolsada", "Revendida", "No Renovo", "Revocada"];

export function listarCuentasReventa({ matrices = [], suscripciones = [], esDePlataforma }) {
  const enUso = suscripciones.filter((s) => !s.en_papelera && !ESTADOS_SIN_USO.includes(s.estado));

  const deMatriz = matrices
    .filter((m) => !m.en_papelera && matrizVigente(m) && esDePlataforma(m.plataforma))
    .map((m) => ({
      key: `m:${m.id}`,
      tipo: "matriz",
      matrizId: m.id,
      correo: m.correo,
      password: m.password || "",
      notas: m.notas || "",
      fechaCorte: m.fecha_corte_matriz,
      caida: m.estado === "Caida",
      propietario: m.admin_propietario || "admin",
      proveedorId: m.proveedor_id || null,
      proveedorNombre: m.nombre_proveedor || null,
      proveedorTelefono: m.telefono_proveedor || null,
      perfiles: [...(m.perfiles_matriz || [])]
        .sort(
          (a, b) =>
            Number(Boolean(a.es_extra_final)) - Number(Boolean(b.es_extra_final)) ||
            Number(a.numero_slot || 0) - Number(b.numero_slot || 0)
        )
        .map((p) => ({
          key: `p:${p.id}`,
          perfilId: p.id,
          nombre: p.nombre_perfil,
          pin: p.pin || "",
          caido: Boolean(p.caido),
          ocupado: Boolean(p.ocupado),
          ocupantes: enUso.filter((s) => s.perfil_id === p.id)
        }))
    }));

  // Cuentas de proveedor: se agrupan por proveedor y correo; cada perfil vendido es una opción
  const porCorreo = new Map();
  for (const s of enUso) {
    if (s.matriz_id || s.origen !== "proveedor" || !s.correo_cuenta || !esDePlataforma(s.plataforma)) continue;
    const key = `c:${s.proveedor_id || ""}:${normal(s.correo_cuenta)}`;
    if (!porCorreo.has(key)) {
      porCorreo.set(key, {
        key,
        tipo: "proveedor",
        matrizId: null,
        correo: s.correo_cuenta,
        password: s.password_cuenta || "",
        notas: s.notas || "",
        fechaCorte: s.fecha_corte,
        caida: false,
        propietario: s.admin_propietario || "admin",
        proveedorId: s.proveedor_id || null,
        proveedorNombre: s.nombre_proveedor || null,
        proveedorTelefono: s.telefono_proveedor || null,
        perfiles: []
      });
    }
    const cuenta = porCorreo.get(key);
    const clavePerfil = `n:${normal(s.nombre_perfil)}:${s.pin_perfil || ""}`;
    let perfil = cuenta.perfiles.find((p) => p.key === clavePerfil);
    if (!perfil) {
      perfil = {
        key: clavePerfil,
        perfilId: null,
        nombre: s.nombre_perfil || "1 Dispositivo",
        pin: s.pin_perfil || "",
        caido: s.estado === "Caida",
        ocupado: true,
        ocupantes: []
      };
      cuenta.perfiles.push(perfil);
    }
    perfil.ocupantes.push(s);
  }

  return [...deMatriz, ...porCorreo.values()].filter((c) => c.perfiles.length > 0);
}

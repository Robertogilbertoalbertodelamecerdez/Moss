import { createClient } from '@supabase/supabase-js';
import { describirEscritura } from "@/utils/sincronizacion";

export const APP_URL = typeof window !== "undefined" 
  ? window.location.origin 
  : "http://localhost:3000";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dgpijysxwshrmaihuckb.supabase.co"; 
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_vvQpxq8RVsURAXlzItrJPQ_fMIWqClX";

// ---------------------------------------------------------------------------
// Vigilante de escrituras: avisa a la interfaz cuando se está guardando algo
// y cuando Supabase rechaza una escritura (antes estos errores eran silenciosos).
// ---------------------------------------------------------------------------
const emitirEventoMoss = (nombre, detalle) => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(nombre, { detail: detalle }));
  }
};

// Escrituras hechas desde la última sincronización (ver utils/sincronizacion.js)
let escriturasPendientes = [];
export const tomarEscrituras = () => {
  const tomadas = escriturasPendientes;
  escriturasPendientes = [];
  return tomadas;
};
const anotarEscritura = async (url, metodo, cuerpo, res) => {
  if (typeof window === "undefined") return;
  const texto = res ? await res.clone().text().catch(() => "") : "";
  escriturasPendientes.push(describirEscritura(url, metodo, typeof cuerpo === "string" ? cuerpo : "", texto));
};

const fetchVigilado = async (input, init = {}) => {
  const metodo = String(init?.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
  const url = typeof input === "string" ? input : input?.url || String(input);
  const esEscrituraDatos = metodo !== "GET" && metodo !== "HEAD" && url.includes("/rest/v1/");

  if (!esEscrituraDatos) return fetch(input, init);

  emitirEventoMoss("moss-guardando", 1);
  try {
    const res = await fetch(input, init);
    if (!res.ok) {
      let mensaje = `Error ${res.status}`;
      try {
        const j = await res.clone().json();
        mensaje = j?.message || j?.hint || j?.details || mensaje;
      } catch {
        /* respuesta sin JSON */
      }
      emitirEventoMoss("moss-error-db", mensaje);
    } else {
      await anotarEscritura(url, metodo, init?.body, res);
    }
    return res;
  } catch (err) {
    // Sin respuesta no se sabe si llegó a guardarse: se anota para volver a leerlo
    await anotarEscritura(url, metodo, init?.body, null);
    emitirEventoMoss("moss-error-db", "Sin conexión a internet: no se guardó el cambio");
    throw err;
  } finally {
    emitirEventoMoss("moss-guardando", -1);
  }
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  global: { fetch: fetchVigilado }
});

export const obtenerFechaBoliviaISO = (dateObj = null) => {
  if (typeof window === "undefined" && !dateObj) return "2026-11-10";
  const target = dateObj || new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/La_Paz",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(target);
};

export const sumarDiasBoliviaISO = (dias = 0, fechaBaseISO = null) => {
  const baseStr = fechaBaseISO || obtenerFechaBoliviaISO();
  const d = new Date(baseStr + "T12:00:00-04:00");
  d.setDate(d.getDate() + Number(dias));
  return obtenerFechaBoliviaISO(d);
};

export const obtenerLunesDeSemanaBolivia = (fechaBaseISO = null) => {
  const baseStr = fechaBaseISO || obtenerFechaBoliviaISO();
  const d = new Date(baseStr + "T12:00:00-04:00");
  const diaSemana = d.getDay();
  const diffALunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  d.setDate(d.getDate() + diffALunes);
  return obtenerFechaBoliviaISO(d);
};

export const obtenerDomingoDeSemanaBolivia = (fechaBaseISO = null) => {
  const lunesISO = obtenerLunesDeSemanaBolivia(fechaBaseISO);
  return sumarDiasBoliviaISO(6, lunesISO);
};

export const extraerFechaLocalISO = (fechaRaw) => {
  if (!fechaRaw) return "";
  const str = String(fechaRaw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (isNaN(d.getTime())) return str.split("T")[0];
  return obtenerFechaBoliviaISO(d);
};

export const formatearFechaDMA = (fechaRaw) => {
  if (!fechaRaw) return "";
  const limpia = /^\d{4}-\d{2}-\d{2}$/.test(String(fechaRaw))
    ? String(fechaRaw)
    : extraerFechaLocalISO(fechaRaw);
  const partes = limpia.split("-");
  if (partes.length !== 3) return String(fechaRaw);
  const [anio, mes, dia] = partes;
  return `${dia}/${mes}/${anio}`;
};


export const PLATAFORMAS = [
  { nombre: "Netflix", perfilesDefault: 6, tieneExtra2020: true, pidePass: true, pidePerfil: true, pidePin: true, precioCliente: 30, precioRevendedor: 28, precioSubAdmin: 28 },
  { nombre: "Disney+ / ESPN", perfilesDefault: 7, tieneExtra2020: false, pidePass: true, pidePerfil: true, pidePin: true, precioCliente: 20, precioRevendedor: 20, precioSubAdmin: 20 },
  { nombre: "Max (HBO)", perfilesDefault: 5, tieneExtra2020: false, pidePass: true, pidePerfil: true, pidePin: true, precioCliente: 9, precioRevendedor: 4, precioSubAdmin: 4 },
  { nombre: "Prime Video", perfilesDefault: 6, tieneExtra2020: false, pidePass: true, pidePerfil: true, pidePin: true, precioCliente: 9, precioRevendedor: 4, precioSubAdmin: 4 },
  { nombre: "Crunchyroll", perfilesDefault: 5, tieneExtra2020: false, pidePass: true, pidePerfil: true, pidePin: false, precioCliente: 12, precioRevendedor: 8, precioSubAdmin: 8 },
  { nombre: "Flujo TV", perfilesDefault: 3, tieneExtra2020: false, pidePass: true, pidePerfil: false, pidePin: false, precioCliente: 15, precioRevendedor: 10, precioSubAdmin: 10 },
  { nombre: "IPTV", perfilesDefault: 3, tieneExtra2020: false, pidePass: true, pidePerfil: false, pidePin: false, precioCliente: 14, precioRevendedor: 10, precioSubAdmin: 10 },
  { nombre: "Spotify (Asignada)", perfilesDefault: 1, tieneExtra2020: false, pidePass: true, pidePerfil: false, pidePin: false, precioCliente: 25, precioRevendedor: 20, precioSubAdmin: 20 },
  { nombre: "Spotify (Invitación)", perfilesDefault: 1, tieneExtra2020: false, pidePass: false, pidePerfil: true, pidePin: false, precioCliente: 30, precioRevendedor: 35, precioSubAdmin: 35 },
  { nombre: "YouTube Premium (Invitación)", perfilesDefault: 1, tieneExtra2020: false, pidePass: false, pidePerfil: false, pidePin: false, precioCliente: 30, precioRevendedor: 28, precioSubAdmin: 28 },
  { nombre: "YouTube Premium (Asignada)", perfilesDefault: 1, tieneExtra2020: false, pidePass: true, pidePerfil: false, pidePin: false, precioCliente: 22, precioRevendedor: 20, precioSubAdmin: 20 },
  { nombre: "ChatGPT Plus", perfilesDefault: 15, tieneExtra2020: false, pidePass: true, pidePerfil: false, pidePin: false, precioCliente: 28, precioRevendedor: 20, precioSubAdmin: 20 },
  { nombre: "Claude Pro", perfilesDefault: 5, tieneExtra2020: false, pidePass: true, pidePerfil: true, pidePin: false, precioCliente: 45, precioRevendedor: 40, precioSubAdmin: 40 },
  { nombre: "Gemini Pro", perfilesDefault: 1, tieneExtra2020: false, pidePass: false, pidePerfil: false, pidePin: false, precioCliente: 23, precioRevendedor: 10, precioSubAdmin: 10 },
  { nombre: "Canva Pro", perfilesDefault: 1, tieneExtra2020: false, pidePass: false, pidePerfil: false, pidePin: false, precioCliente: 12, precioRevendedor: 10, precioSubAdmin: 10 },
  { nombre: "CapCut Pro", perfilesDefault: 3, tieneExtra2020: false, pidePass: true, pidePerfil: false, pidePin: false, precioCliente: 27, precioRevendedor: 20, precioSubAdmin: 20 }
];
// Días que faltan desde hoyISO hasta fechaCorte (negativo = ya venció).
// Devuelve 999 si la fecha no es válida. Usada por todos los módulos.
export const diasHastaFecha = (fechaCorte, hoyISO = obtenerFechaBoliviaISO()) => {
  if (!fechaCorte) return 999;
  const limpia = extraerFechaLocalISO(fechaCorte);
  if (!limpia || !/^\d{4}-\d{2}-\d{2}$/.test(limpia)) return 999;
  const [ah, mh, dh] = String(hoyISO).split("-").map(Number);
  const [ac, mc, dc] = limpia.split("-").map(Number);
  return Math.round((Date.UTC(ac, mc - 1, dc) - Date.UTC(ah, mh - 1, dh)) / (1000 * 60 * 60 * 24));
};

// Matriz que todavía no vence (sin fecha cuenta como vigente)
export const matrizVigente = (m) => Boolean(m) && diasHastaFecha(m.fecha_corte_matriz) >= 0;

// Limpia un monto escrito a mano conservando el signo (+ / -).
export const limpiarMontoConSigno = (val) => {
  let v = String(val).replace(/,/g, ".").replace(/[^0-9.\-+]/g, "");
  const signo = v.startsWith("-") ? "-" : v.startsWith("+") ? "+" : "";
  v = v.replace(/[\-+]/g, "");
  const partes = v.split(".");
  if (partes.length > 2) v = partes[0] + "." + partes.slice(1).join("");
  return signo + v;
};

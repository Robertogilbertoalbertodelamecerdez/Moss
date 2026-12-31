// Fechas en hora de Bolivia. Sin conexión a la base: también las usa la demo pública.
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

import { diasHastaFecha, sumarDiasBoliviaISO } from "@/utils/fechas";

const DIAS_PREVISION = 30;
// Con menos historial se divide al menos entre una semana, para que un solo día bueno no infle la cuenta
const DIAS_MINIMOS = 7;

// Previsión a 30 días según lo ganado en los últimos 30 días de calendario.
// Los días sin ventas también cuentan. filas: [{ fecha: "AAAA-MM-DD", ganancia }]
export function calcularPrevision30Dias(filas, hoyISO) {
  const pasadas = filas.filter((f) => f.fecha && f.fecha <= hoyISO);
  if (pasadas.length === 0) return 0;

  const desde = sumarDiasBoliviaISO(1 - DIAS_PREVISION, hoyISO);
  const total = pasadas.reduce((acc, f) => (f.fecha >= desde ? acc + f.ganancia : acc), 0);
  const primera = pasadas.reduce((min, f) => (f.fecha < min ? f.fecha : min), hoyISO);
  const antiguedad = 1 - diasHastaFecha(primera, hoyISO);
  const dias = Math.min(DIAS_PREVISION, Math.max(DIAS_MINIMOS, antiguedad));
  return (total / dias) * DIAS_PREVISION;
}

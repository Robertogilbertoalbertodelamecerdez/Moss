import "server-only";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/config";
import { baseDeDatos } from "@/lib/server/baseDeDatos";
import { configuracionTelegram, enviarMensajeTelegram, escaparTelegram as escapar, negritaTelegram as negrita } from "@/lib/server/telegramMoss";

const MINUTO = 60_000;
const VENTANA = 15 * MINUTO;
const ENTRE_AVISOS = 60 * MINUTO;
const DIAS_GUARDADOS = 30;
const FALLOS_PARA_AVISAR = 3;

// Respaldo mientras no exista la tabla moss_accesos (se pierde al reiniciar el servidor)
let memoria = [];

const recortar = (texto, largo) => String(texto || "").replace(/\s+/g, " ").trim().slice(0, largo);
const hora = (fecha) => new Intl.DateTimeFormat("es-BO", {
  timeZone: "America/La_Paz", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false
}).format(new Date(fecha));

// Un usuario que no existe se guarda tapado: a veces alguien escribe ahí su clave
export const taparUsuario = (usuario) => `${recortar(usuario, 100).slice(0, 2)}***`;

export function datosDeSolicitud(request) {
  return {
    ip: recortar(request.headers.get("x-forwarded-for")?.split(",")[0], 60) || "local",
    navegador: recortar(request.headers.get("user-agent"), 160)
  };
}

async function guardar(evento) {
  const { error } = await baseDeDatos().from("moss_accesos").insert(evento);
  if (!error) return;
  memoria = [...memoria.slice(-499), { ...evento, creado_en: new Date().toISOString() }];
}

async function leerDesde(ms, ahora = Date.now()) {
  const desde = new Date(ahora - ms).toISOString();
  const { data, error } = await baseDeDatos().from("moss_accesos").select("creado_en,tipo,usuario,cuenta,ip,navegador")
    .gte("creado_en", desde).order("creado_en", { ascending: false }).limit(1000);
  return error ? { filas: memoria.filter((f) => f.creado_en >= desde).reverse(), sinTabla: true } : { filas: data, sinTabla: false };
}

const nombreDe = (evento) => evento.cuenta || `Usuario que no existe (${evento.usuario || "vacío"})`;

function equipo(navegador = "") {
  const sistema = /iPhone|iPad/.test(navegador) ? "iPhone o iPad" : /Android/.test(navegador) ? "Android" :
    /Windows/.test(navegador) ? "Windows" : /Mac OS/.test(navegador) ? "Mac" : /Linux/.test(navegador) ? "Linux" : "";
  return sistema || "equipo desconocido";
}

function motivoDeAviso(evento, recientes) {
  const fallos = recientes.filter((f) => f.tipo === "fallo");
  const deLaCuenta = fallos.filter((f) => nombreDe(f) === nombreDe(evento));
  const deLaIp = fallos.filter((f) => f.ip === evento.ip);
  if (evento.tipo === "entrada" && deLaCuenta.length >= FALLOS_PARA_AVISAR) {
    return { clave: `entrada:${nombreDe(evento)}`, titulo: "Entraron después de varios fallos",
      detalle: `${nombreDe(evento)} entró tras ${deLaCuenta.length} intentos fallidos. Si no fue esa persona, cambia su PIN.` };
  }
  if (evento.tipo === "bloqueo") {
    return { clave: `ip:${evento.ip}`, titulo: "Demasiados intentos: bloqueado unos minutos",
      detalle: `Fallos en 15 minutos desde esa dirección: ${deLaIp.length}` };
  }
  if (evento.tipo === "rechazo" && recientes.filter((f) => f.tipo === "rechazo" && f.ip === evento.ip).length >= 2) {
    return { clave: `rechazo:${evento.ip}`, titulo: "Demasiadas solicitudes rechazadas", detalle: "MOSS no les entregó ningún dato." };
  }
  if (evento.tipo === "fallo" && deLaCuenta.length >= FALLOS_PARA_AVISAR) {
    return { clave: `cuenta:${nombreDe(evento)}`, titulo: "Intentos fallidos de inicio de sesión",
      detalle: `${nombreDe(evento)}: ${deLaCuenta.length} fallos en 15 minutos.` };
  }
  return null;
}

// Guarda el evento y avisa por Telegram si hace falta. Nunca interrumpe el inicio de sesión.
export async function registrarAcceso(evento) {
  try {
    await guardar(evento);
    const { filas } = await leerDesde(ENTRE_AVISOS);
    const limite = Date.now() - VENTANA;
    const motivo = motivoDeAviso(evento, filas.filter((f) => Date.parse(f.creado_en) >= limite));
    if (!motivo || filas.some((f) => f.tipo === "aviso" && f.usuario === motivo.clave)) return;
    const bot = configuracionTelegram();
    if (!bot) return;
    await guardar({ tipo: "aviso", usuario: motivo.clave });
    await enviarMensajeTelegram(bot, [
      negrita(`🔐 ${motivo.titulo}`),
      escapar(motivo.detalle),
      `Dirección: ${escapar(evento.ip)} · ${equipo(evento.navegador)}`,
      "Consulta /seguridad para ver el detalle."
    ].join("\n"));
  } catch {
    console.error("[seguridad] No se pudo registrar un acceso.");
  }
}

// Solicitudes que ni siquiera llegan al login. Se anota la primera y luego una de cada 20.
const rechazos = new Map();
export function debeAnotarRechazo(ip, ahora = Date.now()) {
  if (rechazos.size > 1000) rechazos.clear();
  const previo = rechazos.get(ip);
  const registro = previo && ahora - previo.desde < VENTANA ? previo : { n: 0, desde: ahora };
  registro.n += 1;
  rechazos.set(ip, registro);
  return registro.n === 1 || registro.n % 20 === 0;
}

// Prueba con la llave pública, igual que lo haría un extraño
async function baseAbierta() {
  try {
    const respuesta = await fetch(`${SUPABASE_URL}/rest/v1/suscripciones?select=id&limit=1`, {
      headers: { apikey: SUPABASE_ANON_KEY }, cache: "no-store", signal: AbortSignal.timeout(6000)
    });
    const filas = respuesta.ok ? await respuesta.json() : [];
    return filas.length > 0;
  } catch {
    return null;
  }
}

async function advertencias(sinTabla) {
  const abierta = await baseAbierta();
  return [
    abierta === true && "⚠️ La base de datos está abierta: falta ejecutar seguridad_rls.sql en Supabase.",
    abierta === false && "✅ La base de datos está cerrada para extraños.",
    !process.env.MOSS_ADMIN_PIN && "⚠️ Falta MOSS_ADMIN_PIN en Vercel: tu cuenta usa un PIN que fue público.",
    sinTabla && "⚠️ El registro completo empieza cuando ejecutes ese archivo. Por ahora solo se ven los intentos más recientes."
  ].filter(Boolean);
}

function agrupar(filas, clave) {
  const grupos = new Map();
  for (const fila of filas) grupos.set(clave(fila), [...(grupos.get(clave(fila)) || []), fila]);
  return [...grupos].sort((a, b) => b[1].length - a[1].length);
}

const contar = (filas, tipo) => filas.filter((f) => f.tipo === tipo).length;

export async function informeSeguridad(dias, ahora = new Date()) {
  const { filas, sinTabla } = await leerDesde(dias * 1440 * MINUTO, ahora.getTime());
  const fallos = filas.filter((f) => f.tipo === "fallo");
  const entradas = filas.filter((f) => f.tipo === "entrada");
  const partes = [
    negrita(`Seguridad · ${dias === 1 ? "últimas 24 horas" : `últimos ${dias} días`}`),
    [`Entradas correctas: ${entradas.length}`, `Intentos fallidos: ${fallos.length}`,
      `Bloqueos por demasiados intentos: ${contar(filas, "bloqueo")}`,
      `Avisos de solicitudes rechazadas: ${contar(filas, "rechazo")}`].join("\n")
  ];
  if (fallos.length) {
    partes.push([negrita("Cuentas con fallos"), ...agrupar(fallos, nombreDe).slice(0, 10)
      .map(([cuenta, lista]) => `• ${escapar(cuenta)}: ${lista.length} · último ${hora(lista[0].creado_en)}`)].join("\n"));
    partes.push([negrita("Desde dónde fallaron"), ...agrupar(fallos, (f) => f.ip).slice(0, 5)
      .map(([ip, lista]) => `• ${escapar(ip)}: ${lista.length} · ${equipo(lista[0].navegador)}`)].join("\n"));
  }
  if (entradas.length) {
    partes.push([negrita("Últimas entradas"), ...entradas.slice(0, 8)
      .map((f) => `• ${escapar(nombreDe(f))} · ${hora(f.creado_en)} · ${equipo(f.navegador)}`)].join("\n"));
  }
  return [...partes, (await advertencias(sinTabla)).join("\n")].filter(Boolean).join("\n\n");
}

// Para el reporte de la mañana. También borra lo que ya cumplió 30 días.
export async function resumenSeguridad(ahora = new Date()) {
  const { filas, sinTabla } = await leerDesde(1440 * MINUTO, ahora.getTime());
  if (!sinTabla) {
    await baseDeDatos().from("moss_accesos").delete()
      .lt("creado_en", new Date(ahora.getTime() - DIAS_GUARDADOS * 1440 * MINUTO).toISOString());
  }
  return [negrita("Seguridad · últimas 24 horas"),
    `Intentos fallidos: ${contar(filas, "fallo")} · Bloqueos: ${contar(filas, "bloqueo")}. Consulta /seguridad para verlos.`,
    ...(await advertencias(false)).filter((linea) => linea.startsWith("⚠️"))].join("\n");
}

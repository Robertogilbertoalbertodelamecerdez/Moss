import "server-only";
import { extraerFechaLocalISO, obtenerFechaBoliviaISO } from "@/config";
import { baseDeDatos } from "@/lib/server/baseDeDatos";
import { configuracionTelegram, enviarMensajeTelegram, escaparTelegram as escapar, negritaTelegram as negrita } from "@/lib/server/telegramMoss";
import { generarCodigo2FA, PERIODO_2FA_MS } from "@/utils/codigo2fa";
import { buscaPorCorreo, clave2FADeMatriz, MINUTOS_CODIGO } from "@/utils/enlaceCodigo";

const DURACION_MS = MINUTOS_CODIGO * 60_000;
const ENTRE_PEDIDOS_MS = 10 * 60_000;
const columnas = "id,plataforma,estado,en_papelera,fecha_corte,origen,correo_cuenta,matriz_id,tipo_comprador,nombre_cliente,telefono_cliente,nombre_cliente_final,telefono_cliente_final,codigo_inicio,codigo_pedido_en";

const corto = (id) => String(id).replaceAll("-", "").slice(0, 12);
const comando = (cuenta) => `/codigo_${corto(cuenta.id)}`;

async function leerCuenta(db, token) {
  const { data, error } = await db.from("suscripciones").select(columnas).eq("codigo_token", token).limit(1);
  if (error) throw new Error("No se pudo leer la cuenta del código.");
  const cuenta = data[0];
  if (!cuenta || cuenta.en_papelera || cuenta.estado !== "Activa" ||
      extraerFechaLocalISO(cuenta.fecha_corte) < obtenerFechaBoliviaISO(new Date())) return null;

  // Solo cuentas de matrices propias: las de proveedor no tienen el 2FA en MOSS
  if (!cuenta.matriz_id && !buscaPorCorreo(cuenta)) return null;
  const consulta = db.from("matrices_stock").select("notas,password");
  const { data: matrices, error: errorMatriz } = await (cuenta.matriz_id
    ? consulta.eq("id", cuenta.matriz_id)
    : consulta.eq("correo", cuenta.correo_cuenta).eq("plataforma", cuenta.plataforma).not("en_papelera", "is", true)
  ).limit(1);
  if (errorMatriz) throw new Error("No se pudo leer la matriz del código.");
  const clave = clave2FADeMatriz(matrices[0]);
  return clave ? { cuenta, clave } : null;
}

// Lo único que sale hacia el cliente: el código del momento, nunca la clave 2FA
async function describir({ cuenta, clave }, ahora = Date.now()) {
  const base = { plataforma: cuenta.plataforma };
  if (!cuenta.codigo_inicio) return { ...base, fase: "listo" };
  const quedan = Date.parse(cuenta.codigo_inicio) + DURACION_MS - ahora;
  if (quedan <= 0) return { ...base, fase: "terminado", pedido: Boolean(cuenta.codigo_pedido_en) };
  return {
    ...base,
    fase: "activo",
    codigo: await generarCodigo2FA(clave, ahora),
    cambiaEn: PERIODO_2FA_MS - (ahora % PERIODO_2FA_MS),
    terminaEn: quedan
  };
}

const quien = (cuenta) => cuenta.nombre_cliente_final
  ? `${cuenta.nombre_cliente_final} (${cuenta.telefono_cliente_final || "sin número"}), cliente de ${cuenta.nombre_cliente}`
  : `${cuenta.nombre_cliente || "Sin nombre"} (${cuenta.telefono_cliente || "sin número"})`;

async function avisarPedido(cuenta) {
  const bot = configuracionTelegram();
  if (!bot) return;
  await enviarMensajeTelegram(bot, [
    negrita("🔐 Piden usar otra vez el código 2FA"),
    `Plataforma: ${escapar(cuenta.plataforma)}`,
    `Cliente: ${escapar(quien(cuenta))}`,
    `Toca ${comando(cuenta)} para darle ${MINUTOS_CODIGO} minutos más.`
  ].join("\n"));
}

// Devuelve null si el enlace no sirve: token inventado, plan vencido, revocado o cuenta sin 2FA
export async function atenderCodigo(token, accion) {
  const db = baseDeDatos();
  let datos = await leerCuenta(db, token);
  if (!datos) return null;
  const { cuenta } = datos;

  if (accion === "iniciar" && !cuenta.codigo_inicio) {
    const { error } = await db.from("suscripciones").update({ codigo_inicio: new Date().toISOString() })
      .eq("id", cuenta.id).is("codigo_inicio", null);
    if (error) throw new Error("No se pudo iniciar el código.");
    datos = await leerCuenta(db, token);
    if (!datos) return null;
  }

  if (accion === "pedir" && (await describir(datos)).fase === "terminado") {
    const antes = new Date(Date.now() - ENTRE_PEDIDOS_MS).toISOString();
    const { data, error } = await db.from("suscripciones").update({ codigo_pedido_en: new Date().toISOString() })
      .eq("id", cuenta.id).or(`codigo_pedido_en.is.null,codigo_pedido_en.lt.${antes}`).select("id");
    if (error) throw new Error("No se pudo guardar el pedido.");
    cuenta.codigo_pedido_en = "pedido";
    if (data.length) {
      await avisarPedido(cuenta).catch(() => console.error("[codigo] No se pudo avisar por Telegram."));
    }
  }
  return describir(datos);
}

async function leerPedidos(db) {
  const { data, error } = await db.from("suscripciones").select(columnas).not("codigo_pedido_en", "is", null)
    .eq("estado", "Activa").not("en_papelera", "is", true)
    .gte("fecha_corte", obtenerFechaBoliviaISO(new Date())).order("codigo_pedido_en").limit(20);
  // Antes de ejecutar codigos_2fa.sql todavía no existen las columnas
  return error ? null : data;
}

export async function informeCodigos() {
  const pedidos = await leerPedidos(baseDeDatos());
  if (!pedidos) return "Falta ejecutar codigos_2fa.sql en Supabase.";
  if (!pedidos.length) return `${negrita("Códigos 2FA")}\n\nNadie está esperando permiso.`;
  return [negrita(`Esperan permiso: ${pedidos.length}`), ...pedidos.map((cuenta) =>
    `${negrita(cuenta.plataforma)}\n${escapar(quien(cuenta))}\n${comando(cuenta)}`)].join("\n\n");
}

export async function darMasTiempo(prefijo) {
  const db = baseDeDatos();
  const cuenta = (await leerPedidos(db))?.find((fila) => corto(fila.id) === prefijo);
  if (!cuenta) return "Ese pedido ya no está pendiente. Escribe /codigos para ver los que faltan.";
  const { error } = await db.from("suscripciones").update({ codigo_inicio: null, codigo_pedido_en: null }).eq("id", cuenta.id);
  if (error) throw new Error("No se pudo dar más tiempo.");
  return `✅ Listo: ${escapar(quien(cuenta))} ya puede usar ${MINUTOS_CODIGO} minutos más el código de ${escapar(cuenta.plataforma)}, con el mismo enlace.`;
}

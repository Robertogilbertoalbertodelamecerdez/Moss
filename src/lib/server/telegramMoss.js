import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const webhookMoss = "https://moss-five-ecru.vercel.app/api/telegram";
const comandosMoss = [
  { command: "reporte", description: "Resumen diario de MOSS" },
  { command: "vencimientos", description: "Matrices y clientes vigentes de hoy y mañana" },
  { command: "liberar", description: "Matrices con clientes por vencer y accesos por revocar" },
  { command: "claves", description: "Contraseñas por cambiar y cupos que se liberan" },
  { command: "ventas", description: "Ventas de hoy, ayer, semana o mes" },
  { command: "pagos", description: "Pagos pendientes" },
  { command: "codigos", description: "Pedidos de código 2FA" },
  { command: "seguridad", description: "Intentos fallidos y accesos" },
  { command: "ayuda", description: "Lista de comandos" },
  { command: "help", description: "Lista de comandos" }
];

export function coincideSecreto(recibido, esperado) {
  if (!recibido || !esperado) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function configuracionTelegram() {
  const token = process.env.MOSS_TELEGRAM_TOKEN?.trim();
  const chatId = process.env.MOSS_TELEGRAM_CHAT_ID?.trim();
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token || "") || !/^[1-9]\d{0,15}$/.test(chatId || "")) return null;
  const secretoWebhook = createHmac("sha256", token).update("moss-telegram-webhook-v1").digest("hex");
  return { token, chatId, secretoWebhook };
}

export const escaparTelegram = (valor) => String(valor).replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const negritaTelegram = (valor) => `<b>${escaparTelegram(valor)}</b>`;

async function llamarTelegram(token, metodo, datos = {}) {
  const respuesta = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000)
  });
  const resultado = respuesta.ok ? await respuesta.json() : null;
  if (!resultado?.ok) throw new Error(`Telegram no confirmó ${metodo}.`);
  return resultado.result;
}

export async function asegurarConsultasTelegram({ token, secretoWebhook }) {
  const webhook = await llamarTelegram(token, "getWebhookInfo");
  if (webhook.url && webhook.url !== webhookMoss) {
    console.warn("[telegram] El bot tiene un webhook de otro servicio.");
    return;
  }

  const errorDeAutorizacion = webhook.pending_update_count > 0 && /\b401\b/.test(webhook.last_error_message || "");
  if (!webhook.url || errorDeAutorizacion || !webhook.allowed_updates?.includes("message")) {
    await llamarTelegram(token, "setWebhook", {
      url: webhookMoss,
      secret_token: secretoWebhook,
      allowed_updates: ["message"],
      drop_pending_updates: false
    });
    console.info("[telegram] Webhook de consultas registrado.");
  }

  const comandos = await llamarTelegram(token, "getMyCommands");
  if (comandos.length !== comandosMoss.length || comandosMoss.some(({ command, description }, i) =>
    comandos[i]?.command !== command || comandos[i]?.description !== description)) {
    await llamarTelegram(token, "setMyCommands", { commands: comandosMoss });
    console.info("[telegram] Menú de comandos actualizado.");
  }
}

export async function enviarMensajeTelegram({ token, chatId }, texto) {
  let pendiente = texto;
  while (pendiente) {
    // Los informes cierran las etiquetas de negrita en la misma línea.
    const limite = 3900;
    let fin = pendiente.length;
    if (fin > limite) {
      const bloque = pendiente.lastIndexOf("\n\n", limite);
      fin = bloque > limite / 2 ? bloque : pendiente.lastIndexOf("\n", limite);
      if (fin <= 0) throw new Error("Una línea del informe supera el límite de Telegram.");
    }
    await llamarTelegram(token, "sendMessage", {
      chat_id: chatId,
      text: pendiente.slice(0, fin),
      parse_mode: "HTML",
      protect_content: true,
      link_preview_options: { is_disabled: true }
    });
    pendiente = pendiente.slice(fin).trimStart();
  }
}

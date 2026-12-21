import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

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

export async function enviarMensajeTelegram({ token, chatId }, texto) {
  let pendiente = texto;
  while (pendiente) {
    const limite = 3900;
    const salto = pendiente.lastIndexOf("\n", limite);
    const fin = pendiente.length <= limite ? pendiente.length : salto > 0 ? salto : limite;
    const respuesta = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: pendiente.slice(0, fin),
        protect_content: true,
        link_preview_options: { is_disabled: true }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    if (!respuesta.ok || !(await respuesta.json()).ok) {
      throw new Error("Telegram no confirmó el envío.");
    }
    pendiente = pendiente.slice(fin).trimStart();
  }
}

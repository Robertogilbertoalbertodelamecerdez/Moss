import { responderConsultaTelegram } from "@/lib/server/informesTelegram";
import { coincideSecreto, configuracionTelegram, enviarMensajeTelegram } from "@/lib/server/telegramMoss";

export const maxDuration = 45;

export async function POST(request) {
  const bot = configuracionTelegram();
  if (!bot || !coincideSecreto(request.headers.get("x-telegram-bot-api-secret-token"), bot.secretoWebhook)) {
    return new Response(null, { status: 401 });
  }

  const actualizacion = await request.json().catch(() => null);
  const mensaje = actualizacion?.message;
  if (mensaje?.chat?.type !== "private" || String(mensaje.chat.id) !== bot.chatId ||
      String(mensaje.from?.id) !== bot.chatId || typeof mensaje.text !== "string") {
    return new Response(null, { status: 204 });
  }
  if (mensaje.text.startsWith("/vincular ")) return new Response(null, { status: 204 });

  let respuesta;
  try {
    respuesta = await responderConsultaTelegram(mensaje.text);
  } catch {
    console.error("[telegram] No se pudieron leer los datos del informe.");
    respuesta = "MOSS no pudo leer los datos en este momento. Vuelve a hacer la consulta en unos minutos.";
  }
  try {
    await enviarMensajeTelegram(bot, respuesta);
    return new Response(null, { status: 204 });
  } catch {
    console.error("[telegram] No se pudo confirmar la respuesta.");
    return new Response(null, { status: 502 });
  }
}

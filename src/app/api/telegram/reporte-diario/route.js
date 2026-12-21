import { responderConsultaTelegram } from "@/lib/server/informesTelegram";
import { coincideSecreto, configuracionTelegram, enviarMensajeTelegram } from "@/lib/server/telegramMoss";

export const maxDuration = 45;

export async function GET(request) {
  const secretoCron = process.env.CRON_SECRET;
  if (!secretoCron || !coincideSecreto(request.headers.get("authorization"), `Bearer ${secretoCron}`)) {
    return new Response(null, { status: 401 });
  }
  const bot = configuracionTelegram();
  if (!bot) return new Response(null, { status: 503 });

  try {
    await enviarMensajeTelegram(bot, await responderConsultaTelegram("/reporte"));
    return new Response(null, { status: 204 });
  } catch {
    console.error("[telegram] No se pudo confirmar el reporte diario.");
    return new Response(null, { status: 502 });
  }
}

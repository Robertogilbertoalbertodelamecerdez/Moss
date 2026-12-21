import { responderConsultaTelegram } from "@/lib/server/informesTelegram";
import { asegurarConsultasTelegram, coincideSecreto, configuracionTelegram, enviarMensajeTelegram } from "@/lib/server/telegramMoss";

export const maxDuration = 45;

export async function GET(request) {
  const secretoCron = process.env.CRON_SECRET;
  if (!secretoCron || !coincideSecreto(request.headers.get("authorization"), `Bearer ${secretoCron}`)) {
    return new Response(null, { status: 401 });
  }
  const bot = configuracionTelegram();
  if (!bot) return new Response(null, { status: 503 });

  const mantenerConsultas = async () => {
    if (process.env.VERCEL_ENV === "production") await asegurarConsultasTelegram(bot);
  };
  const enviarReporte = async () => enviarMensajeTelegram(bot, await responderConsultaTelegram("/reporte"));
  const [consultas, reporte] = await Promise.allSettled([mantenerConsultas(), enviarReporte()]);
  if (consultas.status === "rejected") {
    console.error("[telegram] No se pudo verificar la configuración de consultas.");
  }
  if (reporte.status === "rejected") {
    console.error("[telegram] No se pudo confirmar el reporte diario.");
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 204 });
}

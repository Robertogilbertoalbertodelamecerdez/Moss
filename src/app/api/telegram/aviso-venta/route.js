import { prepararAvisoVenta } from "@/lib/server/avisosVenta";
import { configuracionTelegram, enviarMensajeTelegram } from "@/lib/server/telegramMoss";

export const maxDuration = 30;

// El portal lo llama después de guardar una venta o renovación de un revendedor
export async function POST(request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return new Response(null, { status: 401 });
  const cuerpo = await request.json().catch(() => null);
  const suscripcionId = String(cuerpo?.suscripcionId || "");
  if (!/^[\w-]{1,64}$/.test(suscripcionId)) return new Response(null, { status: 400 });
  const bot = configuracionTelegram();
  if (!bot) return new Response(null, { status: 503 });

  let aviso;
  try {
    aviso = await prepararAvisoVenta(token, suscripcionId);
    if (aviso.texto) await enviarMensajeTelegram(bot, aviso.texto);
    return new Response(null, { status: aviso.texto ? 204 : aviso.estado });
  } catch {
    aviso?.olvidar?.();
    console.error("[telegram] No se pudo enviar el aviso de una venta.");
    return new Response(null, { status: 502 });
  }
}

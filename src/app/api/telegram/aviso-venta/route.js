import { after } from "next/server";
import { datosDeSolicitud, debeAnotarRechazo, registrarAcceso } from "@/lib/server/seguridadMoss";
import { prepararAvisoVenta } from "@/lib/server/avisosVenta";
import { configuracionTelegram, enviarMensajeTelegram } from "@/lib/server/telegramMoss";

export const maxDuration = 30;

// El portal lo llama después de guardar una venta o renovación de un revendedor
export async function POST(request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const rechazar = () => {
    const origen = datosDeSolicitud(request);
    if (debeAnotarRechazo(origen.ip)) after(() => registrarAcceso({ tipo: "rechazo", ...origen }));
    return new Response(null, { status: 401 });
  };
  if (!token) return rechazar();
  const cuerpo = await request.json().catch(() => null);
  const suscripcionId = String(cuerpo?.suscripcionId || "");
  if (!/^[\w-]{1,64}$/.test(suscripcionId)) return new Response(null, { status: 400 });
  const bot = configuracionTelegram();
  if (!bot) return new Response(null, { status: 503 });

  let aviso;
  try {
    aviso = await prepararAvisoVenta(token, suscripcionId);
    if (aviso.texto) await enviarMensajeTelegram(bot, aviso.texto);
    if (aviso.estado === 401) return rechazar();
    return new Response(null, { status: aviso.texto ? 204 : aviso.estado });
  } catch {
    aviso?.olvidar?.();
    console.error("[telegram] No se pudo enviar el aviso de una venta.");
    return new Response(null, { status: 502 });
  }
}

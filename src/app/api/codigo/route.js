import { after } from "next/server";
import { atenderCodigo } from "@/lib/server/codigosCliente";
import { datosDeSolicitud, debeAnotarRechazo, registrarAcceso } from "@/lib/server/seguridadMoss";

export const maxDuration = 20;

const MAX_POR_VENTANA = 150;
const VENTANA_MS = 5 * 60_000;
const visitas = new Map(); // por instancia

function demasiadas(ip) {
  const ahora = Date.now();
  if (visitas.size > 1000) {
    for (const [clave, reg] of visitas) if (ahora - reg.desde > VENTANA_MS) visitas.delete(clave);
  }
  const previo = visitas.get(ip);
  const reg = previo && ahora - previo.desde <= VENTANA_MS ? previo : { n: 0, desde: ahora };
  reg.n += 1;
  visitas.set(ip, reg);
  return reg.n > MAX_POR_VENTANA;
}

const responder = (datos, status = 200) => Response.json(datos, { status, headers: { "Cache-Control": "no-store" } });

// La abre el cliente desde su enlace, sin cuenta en MOSS. Solo recibe el código del momento.
export async function POST(request) {
  const origen = datosDeSolicitud(request);
  const rechazar = (status) => {
    if (debeAnotarRechazo(origen.ip)) after(() => registrarAcceso({ tipo: "rechazo", ...origen }));
    return responder({ error: status === 429 ? "Demasiados intentos. Espera unos minutos." : "Este enlace ya no está disponible." }, status);
  };
  if (demasiadas(origen.ip)) return rechazar(429);

  const cuerpo = await request.json().catch(() => null);
  const token = String(cuerpo?.token || "");
  const accion = String(cuerpo?.accion || "ver");
  if (!/^[0-9a-f]{32}$/.test(token) || !["ver", "iniciar", "pedir"].includes(accion)) return rechazar(404);

  try {
    const estado = await atenderCodigo(token, accion);
    // Un plan vencido también llega aquí: no se cuenta como ataque
    return estado ? responder(estado) : responder({ error: "Este enlace ya no está disponible." }, 404);
  } catch (error) {
    console.error("[codigo]", error?.message);
    return responder({ error: "No se pudo cargar. Intenta otra vez en un momento." }, 503);
  }
}

import { formatearFechaDMA } from "@/config";

// 15 formas distintas de avisar que una cuenta está por vencer.
// n = " Nombre" (o vacío), p = plataforma, c = "hoy"/"mañana", f = fecha de corte, d = datos de la cuenta
export const AVISOS_RENOVACION = [
  ({ n, p, c, f, d }) => `¡Hola${n}! 👋 Te aviso que tu cuenta de *${p}* vence ${c} (${f}).\n\n${d}\n\n¿Te la renuevo para que no se corte?`,
  ({ n, p, c, f, d }) => `Buenas${n}, ¿cómo estás? Tu plan de *${p}* termina ${c}, ${f}.\n${d}\n\n¿Deseas continuar un mes más?`,
  ({ n, p, c, f, d }) => `🔔 *Recordatorio de ${p}*\n\nHola${n}, ${c} se cumple tu plan.\n${d}\n📅 Corte: ${f}\n\nConfírmame si vas a renovar 🙌`,
  ({ n, p, c, f, d }) => `Hola${n} 😊 Paso a recordarte que ${c} se vence tu *${p}*.\n\n${d}\n📅 ${f}\n\n¿Seguimos con la misma cuenta?`,
  ({ n, p, c, f, d }) => `¿Qué tal${n}? Espero que estés disfrutando tu *${p}* 🍿\nTu tiempo llega hasta ${c} (${f}).\n\n${d}\n\nAvísame y te lo dejo renovado.`,
  ({ n, p, c, f, d }) => `Hola${n}. Tu suscripción de *${p}* está por terminar: vence ${c}.\n\n${d}\n📅 Fecha: ${f}\n\n¿La mantenemos activa?`,
  ({ n, p, c, f, d }) => `⏳ Hola${n}, a tu cuenta de *${p}* le queda poco: ${c} es el último día (${f}).\n${d}\n\nSi quieres seguir usándola, escríbeme y coordinamos el pago.`,
  ({ n, p, c, f, d }) => `Saludos${n} 🙋 Te escribo por tu *${p}*, que vence ${c}.\n\n📅 Corte: ${f}\n${d}\n\n¿Vas a renovar esta vez?`,
  ({ n, p, c, f, d }) => `Hola${n}, ¿todo bien con tu *${p}*? 😃\n\nTe comento que el plan finaliza ${c}, ${f}.\n${d}\n\nDime si lo renuevo y sigues sin interrupciones.`,
  ({ n, p, c, f, d }) => `📺 *${p}*\n${d}\n📅 Vence ${c}: ${f}\n\nHola${n}, ¿quieres que te guarde el cupo por otro mes?`,
  ({ n, p, c, f, d }) => `¡Buen día${n}! Solo para avisarte que ${c} vence tu cuenta de *${p}* (${f}).\n\n${d}\n\nQuedo a la espera de tu respuesta para renovarla 👍`,
  ({ n, p, c, f, d }) => `Hola${n} ✨ Ya casi se cumple tu plan de *${p}*.\n\nÚltimo día: ${c}, ${f}\n${d}\n\n¿Te anoto para la renovación?`,
  ({ n, p, c, f, d }) => `Hey${n}, te dejo un aviso rápido ⚡\nTu *${p}* se corta ${c} (${f}).\n${d}\n\nSi la vas a continuar, mándame un "sí" y la renuevo.`,
  ({ n, p, c, f, d }) => `Estimado cliente${n ? `:${n}` : ""}\n\nLe informamos que su servicio de *${p}* vence ${c}, ${f}.\n${d}\n\n¿Desea renovarlo? Gracias por su preferencia 🤝`,
  ({ n, p, c, f, d }) => `Hola${n}, gracias por seguir con nosotros 💚\nTu cuenta de *${p}* llega a su fecha de corte ${c}.\n\n${d}\n📅 ${f}\n\n¿La renovamos o la dejas por ahora?`
];

// Para ChatGPT, Prime y las no renovables: el cliente sigue, pero con una cuenta nueva
export const AVISOS_CUENTA_NUEVA = [
  ({ n, p, c, f, d }) => `¡Hola${n}! 👋 Te aviso que tu cuenta de *${p}* vence ${c} (${f}).\n\n${d}\n\n¿Te preparo una cuenta nueva para que sigas sin cortes?`,
  ({ n, p, c, f, d }) => `Buenas${n}, ¿cómo estás? Tu plan de *${p}* termina ${c}, ${f}.\n${d}\n\n¿Deseas continuar un mes más? Te paso una cuenta nueva.`,
  ({ n, p, c, f, d }) => `🔔 *Recordatorio de ${p}*\n\nHola${n}, ${c} se cumple tu plan.\n${d}\n📅 Corte: ${f}\n\nConfírmame si vas a continuar y te doy accesos nuevos 🙌`,
  ({ n, p, c, f, d }) => `Hola${n} 😊 Paso a recordarte que ${c} se vence tu *${p}*.\n\n${d}\n📅 ${f}\n\nPara seguir te entrego otra cuenta, ¿te la alisto?`,
  ({ n, p, c, f, d }) => `¿Qué tal${n}? Espero que te esté sirviendo tu *${p}* 🙂\nTu tiempo llega hasta ${c} (${f}).\n\n${d}\n\nAvísame y te tengo lista la cuenta del próximo mes.`,
  ({ n, p, c, f, d }) => `Hola${n}. Tu suscripción de *${p}* está por terminar: vence ${c}.\n\n${d}\n📅 Fecha: ${f}\n\n¿Seguimos otro mes con una cuenta nueva?`,
  ({ n, p, c, f, d }) => `⏳ Hola${n}, a tu cuenta de *${p}* le queda poco: ${c} es el último día (${f}).\n${d}\n\nSi quieres continuar, escríbeme, coordinamos el pago y te paso la nueva.`,
  ({ n, p, c, f, d }) => `Saludos${n} 🙋 Te escribo por tu *${p}*, que vence ${c}.\n\n📅 Corte: ${f}\n${d}\n\nEsa cuenta se cierra, pero puedo darte otra. ¿La quieres?`,
  ({ n, p, c, f, d }) => `Hola${n}, ¿todo bien con tu *${p}*? 😃\n\nTe comento que el plan finaliza ${c}, ${f}.\n${d}\n\nDime si sigues y te mando los datos de tu cuenta nueva.`,
  ({ n, p, c, f, d }) => `🔹 *${p}*\n${d}\n📅 Vence ${c}: ${f}\n\nHola${n}, ¿quieres que te guarde una cuenta nueva para el próximo mes?`,
  ({ n, p, c, f, d }) => `¡Buen día${n}! Solo para avisarte que ${c} vence tu cuenta de *${p}* (${f}).\n\n${d}\n\nQuedo a la espera de tu respuesta para entregarte la siguiente 👍`,
  ({ n, p, c, f, d }) => `Hola${n} ✨ Ya casi se cumple tu plan de *${p}*.\n\nÚltimo día: ${c}, ${f}\n${d}\n\n¿Te anoto para una cuenta nueva?`,
  ({ n, p, c, f, d }) => `Hey${n}, te dejo un aviso rápido ⚡\nTu *${p}* se corta ${c} (${f}).\n${d}\n\nSi vas a continuar, mándame un "sí" y te paso otra cuenta.`,
  ({ n, p, c, f, d }) => `Estimado cliente${n ? `:${n}` : ""}\n\nLe informamos que su servicio de *${p}* vence ${c}, ${f}.\n${d}\n\n¿Desea continuar? Le entregaremos una cuenta nueva. Gracias por su preferencia 🤝`,
  ({ n, p, c, f, d }) => `Hola${n}, gracias por seguir con nosotros 💚\nTu cuenta de *${p}* llega a su fecha de corte ${c}.\n\n${d}\n📅 ${f}\n\n¿Te doy una nueva o lo dejamos por ahora?`
];

const MAZOS = {
  renovar: { avisos: AVISOS_RENOVACION, clave: "moss_avisos_pendientes", pendientes: null },
  nueva: { avisos: AVISOS_CUENTA_NUEVA, clave: "moss_avisos_nueva_pendientes", pendientes: null }
};

// Baraja los 15 avisos y los va gastando: no se repite ninguno hasta usarlos todos.
function siguienteAviso(mazo) {
  if (!mazo.pendientes) {
    try {
      const guardados = JSON.parse(localStorage.getItem(mazo.clave) || "[]");
      mazo.pendientes = Array.isArray(guardados) ? guardados.filter((i) => mazo.avisos[i]) : [];
    } catch {
      mazo.pendientes = [];
    }
  }
  if (mazo.pendientes.length === 0) {
    const orden = mazo.avisos.map((_, i) => i);
    for (let i = orden.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [orden[i], orden[j]] = [orden[j], orden[i]];
    }
    mazo.pendientes = orden;
  }
  const indice = mazo.pendientes.pop();
  try {
    localStorage.setItem(mazo.clave, JSON.stringify(mazo.pendientes));
  } catch {
    /* sin almacenamiento: se sigue solo en memoria */
  }
  return mazo.avisos[indice];
}

const PERFILES_GENERICOS = ["Cuenta / Invitación", "Por Invitación", "1 Dispositivo", "Cuenta Completa"];

export function generarAvisoRenovacion(s, dias, seRenueva = true) {
  const nombre = String(s.nombre_cliente_final || s.nombre_cliente || "").trim();
  const esChat = /chat|gpt/i.test(s.plataforma || "");
  const perfil =
    !esChat && s.nombre_perfil && !PERFILES_GENERICOS.includes(s.nombre_perfil)
      ? `\n👤 Perfil: ${s.nombre_perfil}`
      : "";
  return siguienteAviso(seRenueva ? MAZOS.renovar : MAZOS.nueva)({
    n: nombre ? ` ${nombre}` : "",
    p: s.plataforma,
    c: dias <= 0 ? "hoy" : "mañana",
    f: formatearFechaDMA(s.fecha_corte),
    d: `📧 Cuenta: ${s.correo_cuenta || "—"}${perfil}`
  });
}

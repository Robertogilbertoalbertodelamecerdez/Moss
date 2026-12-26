import { extraerClaves2FA } from "@/utils/codigo2fa";

const SITIO = "https://moss-five-ecru.vercel.app";

// Cuánto dura el enlace desde que el cliente toca Iniciar
export const MINUTOS_CODIGO = 3;

// Las notas pueden traer solo la clave 2FA o "correo | contraseña | clave".
// Si algo más parece una clave, gana lo que tiene la forma habitual: 32 letras y números en mayúsculas.
export function clave2FADeMatriz(matriz) {
  const notas = String(matriz?.notas || "");
  const password = String(matriz?.password || "").trim();
  const forma = (clave) => (clave.length === 32 ? 2 : 0) + (notas.includes(clave) ? 1 : 0);
  const claves = extraerClaves2FA(notas).filter((clave) => clave !== password.toUpperCase());
  return claves.reduce((mejor, clave) => (!mejor || forma(clave) > forma(mejor) ? clave : mejor), "");
}

// Ventas antiguas pueden no tener guardada su matriz: se reconocen por el correo.
// Las de proveedor no llevan enlace, porque el 2FA lo tiene el proveedor.
export const buscaPorCorreo = (sub) => !sub.matriz_id && sub.origen !== "proveedor" && Boolean(sub.correo_cuenta);

const matrizDeCuenta = (sub, matrices) => sub.matriz_id
  ? matrices.find((m) => m.id === sub.matriz_id)
  : buscaPorCorreo(sub)
  ? matrices.find((m) => !m.en_papelera && m.plataforma === sub.plataforma && m.correo === sub.correo_cuenta)
  : null;

const esInvitacion = (sub) => sub.tipo_cuenta === "Por Invitación" || /invitaci/i.test(sub.plataforma || "");

// Enlace para que el cliente vea su código. Lo secreto va después de "#", que no viaja al abrir la página.
export const enlaceCodigo = (sub, matrices) =>
  sub?.codigo_token && !esInvitacion(sub) && clave2FADeMatriz(matrizDeCuenta(sub, matrices))
    ? `${SITIO}/codigo#${sub.codigo_token}`
    : "";

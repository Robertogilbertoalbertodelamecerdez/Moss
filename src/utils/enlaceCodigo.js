import { extraerClaves2FA } from "@/utils/codigo2fa";

const SITIO = "https://moss-five-ecru.vercel.app";

// La clave 2FA está en las notas de la matriz o, si es de proveedor, en las de la venta
export const clave2FADeCuenta = (sub, matriz) =>
  extraerClaves2FA(matriz?.notas)[0] || extraerClaves2FA(sub?.notas)[0] || "";

const esInvitacion = (sub) => sub.tipo_cuenta === "Por Invitación" || /invitaci/i.test(sub.plataforma || "");

// Enlace para que el cliente vea su código. Lo secreto va después de "#", que no viaja al abrir la página.
export const enlaceCodigo = (sub, matriz) =>
  sub?.codigo_token && !esInvitacion(sub) && clave2FADeCuenta(sub, matriz)
    ? `${SITIO}/codigo#${sub.codigo_token}`
    : "";

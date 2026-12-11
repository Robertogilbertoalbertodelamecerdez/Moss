// SOLO SERVIDOR: este archivo nunca se envía al navegador.
// Configura MOSS_ADMIN_USUARIO y MOSS_ADMIN_PIN en Vercel (y en .env.local)
// para no depender de los valores de respaldo de abajo.
export function credencialesAdmin() {
  return {
    usuario: process.env.MOSS_ADMIN_USUARIO || "Mateus",
    pin: process.env.MOSS_ADMIN_PIN || "2020",
    nombre: process.env.MOSS_ADMIN_NOMBRE || "Mateus"
  };
}

// Códigos de 6 dígitos que cambian cada 30 segundos (TOTP), como los de 2fa.live.
// Todo se calcula en el navegador: la clave 2FA no se envía a ningún sitio.
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const PERIODO_2FA_MS = 30_000;

const limpiar = (texto) => texto.toUpperCase().replace(/[\s=-]/g, "");
const esClave = (clave) => /^[A-Z2-7]{16,128}$/.test(clave) && ![1, 3, 6].includes(clave.length % 8);

// Busca claves 2FA dentro de una nota libre
export function extraerClaves2FA(nota = "") {
  // Sin caracteres invisibles, y con "----" o "____" como separador entre datos
  const texto = String(nota || "").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").replace(/[-_=]{2,}/g, " | ");
  const claves = new Set();
  const agregar = (candidata) => {
    const clave = limpiar(candidata);
    if (esClave(clave)) claves.add(clave);
  };

  // Enlaces otpauth://...?secret=CLAVE
  for (const [, clave] of texto.matchAll(/[?&]secret=([A-Za-z2-7=]+)/gi)) agregar(clave);
  // Clave seguida, sin ser parte de un correo. Sin números solo vale si va toda en mayúsculas.
  for (const [clave] of texto.matchAll(/(?<![\w@.+-])[A-Za-z2-7]{16,128}(?![\w@+-]|\.\w)/g)) {
    if (/[A-Za-z]/.test(clave) && (/[2-7]/.test(clave) || clave === clave.toUpperCase())) agregar(clave);
  }
  // Clave escrita en grupos de 4: "abcd efgh 2345 ..."
  for (const [grupo] of texto.matchAll(/(?<![\w@.+-])[A-Za-z2-7]{4}(?:[ -][A-Za-z2-7]{4}){3,15}(?![\w@+-]|\.\w)/g)) {
    if (/[A-Za-z]/.test(grupo) && /[2-7]/.test(grupo)) agregar(grupo);
  }
  return [...claves].slice(0, 3);
}

function decodificarBase32(clave) {
  const bytes = [];
  let valor = 0;
  let bits = 0;
  for (const letra of clave) {
    valor = ((valor << 5) | ALFABETO.indexOf(letra)) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((valor >> bits) & 255);
    }
  }
  return new Uint8Array(bytes);
}

export async function generarCodigo2FA(clave, ahora = Date.now()) {
  const contador = new DataView(new ArrayBuffer(8));
  contador.setBigUint64(0, BigInt(Math.floor(ahora / PERIODO_2FA_MS)));
  const llave = await crypto.subtle.importKey(
    "raw", decodificarBase32(limpiar(clave)), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]
  );
  const firma = new DataView(await crypto.subtle.sign("HMAC", llave, contador.buffer));
  const inicio = firma.getUint8(19) & 15;
  return String((firma.getUint32(inicio) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

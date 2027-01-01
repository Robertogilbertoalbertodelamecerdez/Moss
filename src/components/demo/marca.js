// Nombre, logo y color del negocio que prueba la demo. No se guardan: cada entrada empieza de cero.
export const MARCA_INICIAL = { nombre: "Tu Marca", logo: "", color: "#0b7568" };
export const COLORES = ["#0b7568", "#2563a8", "#6a3fb5", "#b0306a", "#b3262e", "#b8540f", "#7a6000", "#3d4650"];

const aRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const aHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mezclar = (hex, con, parte) => aHex(aRgb(hex).map((v, i) => v + (aRgb(con)[i] - v) * parte));
const luz = (hex) => {
  const [r, g, b] = aRgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contraste = (a, b) => {
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hastaLeerse = (color, fondo, hacia) => {
  let ajustado = color;
  for (let i = 1; contraste(ajustado, fondo) < 5 && i <= 20; i += 1) ajustado = mezclar(color, hacia, i / 20);
  return ajustado;
};

// Aclara u oscurece el color elegido lo justo para que los textos siempre se lean
export const coloresDeMarca = (color) => ({
  "--marca": color,
  "--marca-dia": hastaLeerse(color, "#e8f0ee", "#000000"),
  "--marca-noche": hastaLeerse(color, "#24302f", "#ffffff")
});

// Achica el logo en el navegador; no se sube a ningún lado
export async function prepararLogo(archivo) {
  if (!archivo?.type.startsWith("image/")) throw new Error("Elige una imagen (PNG, JPG o WebP).");
  if (archivo.size > 8 * 1024 * 1024) throw new Error("La imagen pesa demasiado. Usa una de menos de 8 MB.");
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("No se pudo abrir esa imagen. Prueba con otra.");
    });
    const lado = 256;
    const escala = Math.min(lado / (img.naturalWidth || lado), lado / (img.naturalHeight || lado));
    const [w, h] = [(img.naturalWidth || lado) * escala, (img.naturalHeight || lado) * escala];
    const lienzo = document.createElement("canvas");
    lienzo.width = lado;
    lienzo.height = lado;
    lienzo.getContext("2d").drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h);
    return lienzo.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

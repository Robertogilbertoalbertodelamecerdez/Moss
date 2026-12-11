import { iconoMoss } from "@/lib/iconoMoss";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Ícono al agregar MOSS a la pantalla de inicio del iPhone
export default function AppleIcon() {
  return iconoMoss(180);
}

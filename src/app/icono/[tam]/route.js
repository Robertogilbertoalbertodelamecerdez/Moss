import { iconoMoss } from "@/lib/iconoMoss";

// Íconos de la app instalable (/icono/192 y /icono/512), generados al compilar
export function generateStaticParams() {
  return [{ tam: "192" }, { tam: "512" }];
}

export async function GET(_request, { params }) {
  const { tam } = await params;
  const lado = tam === "512" ? 512 : 192;
  return iconoMoss(lado);
}

import { supabase } from "@/config";

// Avisa al admin por Telegram. Si falla, la venta ya quedó guardada y no se interrumpe.
export async function avisarVentaTelegram(suscripcionId) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch("/api/telegram/aviso-venta", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ suscripcionId }),
      keepalive: true
    });
  } catch {
    /* sin conexión: el aviso sigue visible en el panel */
  }
}

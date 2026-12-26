import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/config";

export function baseDeDatos() {
  const llave = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!llave) throw new Error("Falta la configuración de Supabase para Telegram.");
  return createClient(SUPABASE_URL, llave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (llave.startsWith("sb_secret_") && headers.get("Authorization") === `Bearer ${llave}`) {
          headers.delete("Authorization");
        }
        return fetch(input, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(8500) });
      }
    }
  });
}

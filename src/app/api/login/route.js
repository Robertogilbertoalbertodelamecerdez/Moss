import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import { credencialesAdmin } from "@/lib/server/credencialesAdmin";

/**
 * Login MOSS en el servidor.
 *
 * - El PIN del admin principal ya no viaja al navegador.
 * - Los PIN de sub-admins y revendedores se comparan aquí, no en el cliente.
 * - Si existe SUPABASE_SECRET_KEY, además se crea/actualiza un usuario de
 *   Supabase Auth para quien inicia sesión y se devuelve su sesión. Con eso,
 *   las reglas RLS (ver supabase/seguridad_rls.sql) protegen la base de datos.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

const intentos = new Map(); // límite simple de intentos por IP (por instancia)
const MAX_INTENTOS = 8;
const VENTANA_MS = 5 * 60 * 1000;

function limitarIntentos(ip) {
  const ahora = Date.now();
  const reg = intentos.get(ip) || { n: 0, desde: ahora };
  if (ahora - reg.desde > VENTANA_MS) {
    reg.n = 0;
    reg.desde = ahora;
  }
  reg.n += 1;
  intentos.set(ip, reg);
  return reg.n > MAX_INTENTOS;
}

function iguales(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function coincideUsuario(fila, u) {
  return (
    (fila.usuario || fila.nombre || "").trim().toLowerCase() === u ||
    String(fila.telefono || "").trim() === u
  );
}

async function crearSesionSupabase(sesion) {
  if (!SECRET_KEY) return null;

  const admin = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const idInterno =
    sesion.rol === "admin" ? "admin" : sesion.rol === "subadmin" ? sesion.subAdminId : sesion.revendedorId;
  const email = `${sesion.rol}-${idInterno}@usuarios.moss.app`.toLowerCase();
  const password = crypto.randomBytes(24).toString("base64url");
  const app_metadata = {
    moss_rol: sesion.rol,
    admin_key: sesion.adminKey || null,
    revendedor_id: sesion.revendedorId ? String(sesion.revendedorId) : null
  };

  // Buscar usuario existente por email
  let userId = null;
  for (let page = 1; page <= 20 && !userId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const encontrado = data.users.find((x) => x.email === email);
    if (encontrado) userId = encontrado.id;
    if (data.users.length < 200) break;
  }

  if (userId) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password, app_metadata });
    if (error) throw error;
  } else {
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata
    });
    if (error) throw error;
  }

  const publico = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await publico.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token
  };
}

// Indica al navegador si el modo seguro (Supabase Auth + RLS) está activo
export async function GET() {
  return Response.json({ seguro: Boolean(SECRET_KEY) });
}

export async function POST(request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limitarIntentos(ip)) {
    return Response.json(
      { ok: false, error: "Demasiados intentos. Espera unos minutos." },
      { status: 429 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Solicitud inválida" }, { status: 400 });
  }

  const u = String(body?.usuario || "").trim().toLowerCase();
  const p = String(body?.pin || "").trim();
  if (!u || !p) {
    return Response.json({ ok: false, error: "Usuario o PIN incorrecto" }, { status: 401 });
  }

  let sesion = null;
  const cred = credencialesAdmin();

  if (iguales(u, cred.usuario.toLowerCase()) && iguales(p, cred.pin)) {
    sesion = { rol: "admin", adminKey: "admin", nombre: cred.nombre };
  } else {
    const db = createClient(SUPABASE_URL, SECRET_KEY || ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const { data: subAdmins } = await db
      .from("sub_admins")
      .select("id, nombre, usuario, telefono, pin, activo");
    const sa = (subAdmins || []).find(
      (x) => x.activo !== false && coincideUsuario(x, u) && iguales(String(x.pin || "1234").trim(), p)
    );

    if (sa) {
      sesion = {
        rol: "subadmin",
        subAdminId: sa.id,
        adminKey: sa.id,
        nombre: sa.nombre,
        telefono: sa.telefono
      };
    } else {
      const { data: revendedores } = await db
        .from("revendedores")
        .select("id, nombre, usuario, telefono, pin, activo");
      const rev = (revendedores || []).find(
        (x) => x.activo !== false && coincideUsuario(x, u) && iguales(String(x.pin || "1234").trim(), p)
      );
      if (rev) {
        sesion = { rol: "revendedor", revendedorId: rev.id, nombre: rev.nombre };
      }
    }
  }

  if (!sesion) {
    return Response.json({ ok: false, error: "Usuario o PIN incorrecto" }, { status: 401 });
  }

  intentos.delete(ip);

  let supabaseSession = null;
  let errorSesionSegura = null;
  try {
    supabaseSession = await crearSesionSupabase(sesion);
  } catch (err) {
    errorSesionSegura = String(err?.message || err || "error desconocido");
    console.error("[login] No se pudo crear la sesión de Supabase:", errorSesionSegura);
  }

  return Response.json({
    ok: true,
    sesion: { ...sesion, v: 2 },
    supabaseSession,
    seguro: Boolean(SECRET_KEY),
    errorSesionSegura
  });
}

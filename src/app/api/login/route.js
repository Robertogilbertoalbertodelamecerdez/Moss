import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import { after } from "next/server";
import { credencialesAdmin } from "@/lib/server/credencialesAdmin";
import { datosDeSolicitud, debeAnotarRechazo, registrarAcceso, taparUsuario } from "@/lib/server/seguridadMoss";
import { SUPABASE_URL as URL_CONFIG, SUPABASE_ANON_KEY as ANON_CONFIG } from "@/config";

/**
 * Login MOSS en el servidor.
 *
 * - El PIN del admin principal ya no viaja al navegador.
 * - Los PIN de sub-admins y revendedores se comparan aquí, no en el cliente.
 * - Si existe SUPABASE_SECRET_KEY, además se crea/actualiza un usuario de
 *   Supabase Auth para quien inicia sesión y se devuelve su sesión. Con eso,
 *   las reglas RLS (ver supabase/seguridad_rls.sql) protegen la base de datos.
 */

// Mismos valores que usa la app (con respaldo si Vercel no define las variables)
const SUPABASE_URL = URL_CONFIG;
const ANON_KEY = ANON_CONFIG;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

const intentos = new Map(); // límite simple de intentos por IP (por instancia)
const MAX_INTENTOS = 8;
const VENTANA_MS = 5 * 60 * 1000;

function limitarIntentos(ip) {
  const ahora = Date.now();
  if (intentos.size > 1000) {
    for (const [clave, reg] of intentos) if (ahora - reg.desde > VENTANA_MS) intentos.delete(clave);
  }
  const reg = intentos.get(ip) || { n: 0, desde: ahora };
  if (ahora - reg.desde > VENTANA_MS) {
    reg.n = 0;
    reg.desde = ahora;
  }
  reg.n += 1;
  intentos.set(ip, reg);
  return Math.max(0, reg.n - MAX_INTENTOS); // cuántos intentos van de más
}

// Cada fallo con el mismo usuario hace esperar más, aunque cambie la IP. No bloquea al dueño.
const fallos = new Map();
async function frenarFallo(usuario) {
  const ahora = Date.now();
  if (fallos.size > 1000) {
    for (const [clave, reg] of fallos) if (ahora - reg.desde > VENTANA_MS) fallos.delete(clave);
  }
  const previo = fallos.get(usuario);
  const reg = previo && ahora - previo.desde <= VENTANA_MS ? previo : { n: 0, desde: ahora };
  reg.n += 1;
  fallos.set(usuario, reg);
  await new Promise((listo) => setTimeout(listo, Math.min(3000, reg.n * 300)));
}

// El navegador indica desde qué página se pide; otra web no puede usar este login
function vieneDeOtroSitio(request) {
  const origen = request.headers.get("origin");
  if (!origen) return false;
  try {
    return new URL(origen).host !== request.headers.get("host");
  } catch {
    return true;
  }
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

const mismosDatos = (a = {}, b = {}) => Object.keys(b).every((k) => (a[k] ?? null) === b[k]);

async function crearSesionSupabase(sesion, pin) {
  if (!SECRET_KEY) return null;

  const admin = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const idInterno =
    sesion.rol === "admin" ? "admin" : sesion.rol === "subadmin" ? sesion.subAdminId : sesion.revendedorId;
  const email = `${sesion.rol}-${idInterno}@usuarios.moss.app`.toLowerCase();
  // Siempre la misma mientras no cambie el PIN: así entrar en el celular no cierra la laptop
  const password = crypto.createHmac("sha256", SECRET_KEY).update(`moss-sesion|${email}|${pin}`).digest("base64url");
  const app_metadata = {
    moss_rol: sesion.rol,
    admin_key: sesion.adminKey || null,
    revendedor_id: sesion.revendedorId ? String(sesion.revendedorId) : null
  };

  const publico = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const entrar = () => publico.auth.signInWithPassword({ email, password });
  const directo = await entrar();
  if (!directo.error && mismosDatos(directo.data.user?.app_metadata, app_metadata)) {
    return {
      access_token: directo.data.session.access_token,
      refresh_token: directo.data.session.refresh_token
    };
  }

  // Primera vez, PIN nuevo o rol distinto: buscar el usuario por email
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

  const { data, error } = await entrar();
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
  const { ip, navegador } = datosDeSolicitud(request);
  const anotar = (evento) => after(() => registrarAcceso({ ip, navegador, ...evento }));
  if (vieneDeOtroSitio(request)) {
    if (debeAnotarRechazo(ip)) anotar({ tipo: "rechazo" });
    return Response.json({ ok: false, error: "Solicitud no permitida" }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") || 0) > 2000) {
    return Response.json({ ok: false, error: "Solicitud inválida" }, { status: 413 });
  }
  const deMas = limitarIntentos(ip);
  if (deMas) {
    if (deMas === 1) anotar({ tipo: "bloqueo" });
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
  if (!u || !p || u.length > 100 || p.length > 100) {
    return Response.json({ ok: false, error: "Usuario o PIN incorrecto" }, { status: 401 });
  }

  try {
    return await verificarYResponder(ip, u, p, anotar);
  } catch (err) {
    console.error("[login] Error del servidor:", err?.message || err);
    return Response.json(
      { ok: false, error: "No se pudo verificar tu acceso. Intenta de nuevo en un momento." },
      { status: 500 }
    );
  }
}

// Lee sub-admins o revendedores; si la llave secreta falla, reintenta con la pública
async function leerUsuarios(tabla) {
  const columnas = "id, nombre, usuario, telefono, pin, activo";
  const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
  if (SECRET_KEY) {
    const { data, error } = await createClient(SUPABASE_URL, SECRET_KEY, opciones).from(tabla).select(columnas);
    if (!error) return data || [];
    console.error(`[login] Lectura de ${tabla} con llave secreta falló:`, error.message);
  }
  const { data, error } = await createClient(SUPABASE_URL, ANON_KEY, opciones).from(tabla).select(columnas);
  if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`);
  return data || [];
}

async function verificarYResponder(ip, u, p, anotar) {
  let sesion = null;
  let conocida = null; // de quién es el usuario escrito, aunque el PIN esté mal
  const cred = credencialesAdmin();

  const describir = (fila, rol) => `${fila.nombre} (${rol}${fila.activo === false ? ", desactivado" : ""})`;
  if (iguales(u, cred.usuario.toLowerCase())) conocida = "Tu cuenta de administrador";
  if (conocida && iguales(p, cred.pin)) {
    sesion = { rol: "admin", adminKey: "admin", nombre: cred.nombre };
  } else {
    const subAdmins = await leerUsuarios("sub_admins");
    const saEscrito = subAdmins.find((x) => coincideUsuario(x, u));
    if (saEscrito) conocida ||= describir(saEscrito, "admin asociado");
    const sa = subAdmins.find(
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
      const revendedores = await leerUsuarios("revendedores");
      const revEscrito = revendedores.find((x) => coincideUsuario(x, u));
      if (revEscrito) conocida ||= describir(revEscrito, "revendedor");
      const rev = revendedores.find(
        (x) => x.activo !== false && coincideUsuario(x, u) && iguales(String(x.pin || "1234").trim(), p)
      );
      if (rev) {
        sesion = { rol: "revendedor", revendedorId: rev.id, nombre: rev.nombre };
      }
    }
  }

  if (!sesion) {
    anotar({ tipo: "fallo", usuario: conocida ? u : taparUsuario(u), cuenta: conocida });
    await frenarFallo(u);
    return Response.json({ ok: false, error: "Usuario o PIN incorrecto" }, { status: 401 });
  }

  intentos.delete(ip);
  fallos.delete(u);
  anotar({ tipo: "entrada", usuario: u, cuenta: conocida });

  let supabaseSession = null;
  let errorSesionSegura = null;
  try {
    supabaseSession = await crearSesionSupabase(sesion, p);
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

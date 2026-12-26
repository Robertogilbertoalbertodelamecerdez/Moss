import { MINUTOS_CODIGO } from "@/utils/enlaceCodigo";
import { formatearFechaDMA } from "@/config";

export function enviarWhatsappDirecto(telefono, textoMensaje) {
  if (typeof window === "undefined") return;
  let num = String(telefono || "").replace(/\D/g, "");
  if (num.length === 8 && (num.startsWith("6") || num.startsWith("7"))) {
    num = "591" + num;
  }
  const url = num
    ? `https://wa.me/${num}?text=${encodeURIComponent(textoMensaje || "")}`
    : `https://wa.me/?text=${encodeURIComponent(textoMensaje || "")}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function obtenerTextoPlanDias(item) {
  const dias =
    Number(item.diasTotales) > 0
      ? Number(item.diasTotales)
      : Number(item.meses) === 12
      ? 365
      : Number(item.meses || 1) * 30;
  return `${dias} ${dias === 1 ? "día" : "días"}`;
}

function esPlataformaChatGPT(nombrePlataforma = "") {
  const p = String(nombrePlataforma || "").toLowerCase();
  return p.includes("chat") || p.includes("gpt");
}

function mostrarPinEnMensaje(nombrePlataforma = "") {
  const p = String(nombrePlataforma || "").toLowerCase();
  return p.includes("netflix") || p.includes("disney");
}

function construirBloqueReglasGarantia(listaItems) {
  const haySpotifyInv = listaItems.some(
    (i) =>
      String(i.plataforma || "").toLowerCase().includes("spotify") &&
      (i.tipoCuenta === "Por Invitación" ||
        String(i.plataforma || "").toLowerCase().includes("invitaci"))
  );

  const todasSonChatGPT = listaItems.every((i) => esPlataformaChatGPT(i.plataforma));

  const hayUnDispositivo = listaItems.some(
    (i) =>
      !esPlataformaChatGPT(i.plataforma) &&
      i.tipoCuenta !== "Cuenta Completa" &&
      i.tipoCuenta !== "Por Invitación" &&
      !String(i.plataforma || "").toLowerCase().includes("invitaci")
  );

  const todasSonInvitacion = listaItems.every(
    (i) =>
      i.tipoCuenta === "Por Invitación" ||
      String(i.plataforma || "").toLowerCase().includes("invitaci")
  );

  const hayChatGPT = listaItems.some((i) => esPlataformaChatGPT(i.plataforma));

  const lineas = ["📋 *REGLAS Y GARANTÍA:*"];

  if (hayUnDispositivo) {
    lineas.push("- ❌ Solo 1 dispositivo.");
  }
  if (haySpotifyInv) {
    lineas.push("- ❌ No cambiar el nombre de perfil.");
    lineas.push("- ✅ Renovar 1 día antes del corte.");
  } else if (!todasSonInvitacion) {
    lineas.push("- ❌ No cambiar correo o clave.");
  } else {
    lineas.push("- ✅ Renovar 1 día antes del corte.");
  }

  if (hayChatGPT) {
    lineas.push("- ✅ Guardar tus proyectos en una carpeta y cuidar tu almacenamiento.");
  }

  if (!todasSonChatGPT) {
    lineas.push("- 🛠️ Soporte de caídas en 24 horas.");
    lineas.push("- 💵 Te damos reembolso si la caída supera 24 h.");
  }

  return "\n\n" + lineas.join("\n");
}

// Pasos numerados para entrar. El código solo sirve cuando la app pide el del autenticador,
// no el que llega a la bandeja de entrada: por eso primero hay que entrar con contraseña.
function pasosDeIngreso(plataforma, link) {
  const esChat = esPlataformaChatGPT(plataforma);
  if (!esChat && !link) return "";
  const pasos = esChat
    ? [
        "Abre ChatGPT y toca *Iniciar sesión*.",
        "Coloca el *correo* y toca *Continuar*.",
        "Abajo, toca *Continuar con contraseña*.\n⚠️ Si te pide un código de la *bandeja de entrada*, ese no es: vuelve y toca *Continuar con contraseña*.",
        "Coloca la *contraseña* y toca *Continuar*."
      ]
    : ["Abre la aplicación y coloca el *correo* y la *contraseña*."];
  if (link) {
    pasos.push(
      `Recién cuando te pida el código del *AUTENTICADOR*, abre este enlace y toca *Iniciar*:\n👉 ${link}`,
      `Copia el código de 6 números y colócalo. Cambia cada 30 segundos y tienes *${MINUTOS_CODIGO} minutos* para usarlo.`
    );
  } else {
    pasos.push("Cuando te pida el código del *AUTENTICADOR*, pídelo por WhatsApp y colócalo enseguida.");
  }
  const final = link ? `\n\n⏱️ ¿Se acabaron los ${MINUTOS_CODIGO} minutos? En el mismo enlace toca *Pedir otro código*.` : "";
  return `📲 *CÓMO INGRESAR:*\n${pasos.map((paso, i) => `${i + 1}️⃣ ${paso}`).join("\n")}${final}`;
}

function armarDetalleCuentaTexto(item, esCombo, idx, paraRevendedor = false) {
  const textoPlan = obtenerTextoPlanDias(item);
  const vence = formatearFechaDMA(item.fechaCorte);
  const platLower = String(item.plataforma || "").toLowerCase();
  const esChat = esPlataformaChatGPT(item.plataforma);
  const esInv =
    item.tipoCuenta === "Por Invitación" || platLower.includes("invitaci");
  const esSpotifyInv = platLower.includes("spotify") && esInv;

  const head = esCombo
    ? `🔹 *${paraRevendedor ? `CUENTA #${idx + 1}: ` : `#${idx + 1} `}${item.plataforma.toUpperCase()}*`
    : `📺 *Plataforma:* ${item.plataforma}`;

  if (esSpotifyInv) {
    const nomSpotify =
      item.perfilFinal &&
      !["Por Invitación", "1 Dispositivo", "Cuenta / Invitación"].includes(item.perfilFinal)
        ? `\n👤 *Nombre en Spotify:* ${item.perfilFinal}`
        : "";
    const linkInv =
      item.linkInvitacion ||
      (String(item.passFinal || "").startsWith("http") ? item.passFinal : "");
    const calleDir =
      item.direccion ||
      (item.pinFinal
        ? item.pinFinal
        : !String(item.passFinal || "").startsWith("http")
        ? item.passFinal
        : "");

    const lineaLink = linkInv ? `\n🔗 *Link para unirse:* ${linkInv}` : "";
    const lineaCalle = calleDir ? `\n📍 *Calle / Dirección:* ${calleDir}` : "";

    return `${head}${nomSpotify}${lineaLink}${lineaCalle}\n⏳ *Plan:* ${textoPlan} | 📅 *Vence:* ${vence}`;
  }

  const pass =
    item.passFinal && !esInv
      ? `\n🔑 *${paraRevendedor ? "Contraseña" : "Clave"}:* ${item.passFinal}`
      : "";

  // En ChatGPT no se muestra qué número de perfil es ni PIN; solo correo, clave y pedir código con authenticator
  const pasos = esInv ? "" : pasosDeIngreso(item.plataforma, item.linkCodigo);
  const bloquePasos = pasos ? `\n\n${pasos}` : "";
  if (esChat) {
    return `${head}\n📧 *Correo:* ${item.correoFinal}${pass}\n⏳ *Plan:* ${textoPlan} | 📅 *Vence:* ${vence}${bloquePasos}`;
  }

  const perfil =
    item.tipoCuenta === "Cuenta Completa"
      ? `\n👑 *Modalidad:* Cuenta Completa`
      : esInv
      ? `\n📩 *Modalidad:* Activación por Invitación`
      : item.perfilFinal &&
        !["1 Dispositivo", "Por Invitación", "Cuenta / Invitación", "Cuenta Completa"].includes(
          item.perfilFinal
        )
      ? `\n👤 *Perfil:* ${item.perfilFinal}`
      : "";

  const mostrarPin =
    mostrarPinEnMensaje(item.plataforma) &&
    item.pinFinal &&
    item.tipoCuenta === "1 Dispositivo" &&
    !esInv;

  const pin = mostrarPin
    ? paraRevendedor
      ? `\n📌 *PIN:* ${item.pinFinal}`
      : ` | 📌 *PIN:* ${item.pinFinal}`
    : "";

  return `${head}\n📧 *Correo:* ${item.correoFinal}${pass}${perfil}${pin}\n⏳ *Plan:* ${textoPlan} | 📅 *Vence:* ${vence}${bloquePasos}`;
}

function construirLineaSoporte(telPrincipal, telSecundario = "") {
  const p = String(telPrincipal || "").trim();
  const s = String(telSecundario || "").trim();
  if (p && s && p !== s) {
    return `\n\n🛠️ *Soporte:* ${p} / ${s}`;
  }
  if (p) {
    return `\n\n🛠️ *Soporte:* ${p}`;
  }
  return `\n\n🛠️ *Soporte:* ${s || "78953018"}`;
}

export function generarMensajeEntrega(
  nombre,
  tel,
  listaItems,
  linkWhatsappMoss = "",
  tituloPersonalizado = null,
  esRevendedor = false,
  telSoporteSecundario = ""
) {
  const esCombo = listaItems.length > 1;
  const totalCobrado = listaItems.reduce((acc, i) => acc + Number(i.precioVenta || 0), 0);

  const esReemplazoORenovacion = Boolean(tituloPersonalizado);
  const textoReglas = esReemplazoORenovacion ? "" : construirBloqueReglasGarantia(listaItems);

  if (esRevendedor) {
    const bloquesRev = listaItems
      .map((item, idx) => armarDetalleCuentaTexto(item, esCombo, idx, true))
      .join("\n\n━━━━━━━━━━━━━━━━━━\n\n");

    const encabezadoRev = tituloPersonalizado
      ? `✅ *${tituloPersonalizado.toUpperCase()}*`
      : esCombo
      ? `✅ *DATOS DE ACCESO (${listaItems.length} CUENTAS)*`
      : `✅ *DATOS DE ACCESO*`;

    const lineaSoporte = construirLineaSoporte(tel, telSoporteSecundario);
    const msgRevendedor = `${encabezadoRev}\n\n${bloquesRev}${textoReglas}${lineaSoporte}`;
    return { completo: msgRevendedor, resumido: msgRevendedor, telefono: tel, cliente: nombre };
  }

  const bloqueOfertas =
    !esReemplazoORenovacion && linkWhatsappMoss?.trim()
      ? `\n\n🎁 *Comunidad MOSS:*\n${linkWhatsappMoss.trim()}`
      : "";

  const bloques = listaItems
    .map((item, idx) => armarDetalleCuentaTexto(item, esCombo, idx, false))
    .join("\n\n━━━━━━━━━━━━━━━━━━\n\n");

  const encabezado = tituloPersonalizado
    ? `🌿 *MOSS - ${tituloPersonalizado.toUpperCase()}*`
    : esCombo
    ? `🌿 *MOSS - ENTREGA DE COMBO (${listaItems.length} CUENTAS)*`
    : `🌿 *MOSS - ENTREGA DE CUENTA*`;

  const lineaTotal = esCombo ? `\n\n💰 *Total Combo:* Bs ${totalCobrado.toFixed(2)}` : "";
  const lineaSoporteCliente = construirLineaSoporte(tel || "78953018", telSoporteSecundario);
  const completo = `${encabezado}\n\n¡Hola *${nombre}*!\n\n${bloques}${lineaTotal}${textoReglas}${lineaSoporteCliente}${bloqueOfertas}`;

  return { completo, resumido: completo, telefono: tel, cliente: nombre };
}

export function generarMensajeCambioCredencial(
  tipoCambio,
  plataforma,
  correo,
  password,
  perfil,
  pin,
  telefonoRevendedor = "",
  telefonoAdmin = "",
  linkCodigo = ""
) {
  const esChat = esPlataformaChatGPT(plataforma);
  const lineaPass = password ? `\n🔑 *Contraseña:* ${password}` : "";
  const lineaPerfil = !esChat && perfil ? `\n👤 *Perfil:* ${perfil}` : "";
  const mostrarPin = pin && !esChat &&
    !/crunchy|flujo|iptv|capcut|canva|claude|gemini|youtube|spotify/i.test(plataforma || "");
  const lineaPin = mostrarPin ? ` | 📌 *PIN:* ${pin}` : "";
  const lineaSoporte = construirLineaSoporte(telefonoRevendedor, telefonoAdmin);

  return `🔄 *Se realizó un cambio de ${tipoCambio}*\n📺 *Plataforma:* ${plataforma}\n📧 *Correo:* ${correo}${lineaPass}${lineaPerfil}${lineaPin}${linkCodigo ? `\n\n${pasosDeIngreso(plataforma, linkCodigo)}` : ""}${lineaSoporte}`;
}

// Mensaje corto al confirmar una renovación: sin reglas, soporte ni link de grupo
export function generarMensajeRenovado(s, cambioDeCuenta = false, linkCodigo = "") {
  const dias = Number(s.dias_totales) > 0 ? Number(s.dias_totales) : Number(s.meses_contratados || 1) * 30;
  const titulo = `RENOVADO PLAN ${dias} ${dias === 1 ? "DÍA" : "DÍAS"}`;
  const esRev = s.tipo_comprador === "revendedor" || s.tipo_comprador === "subadmin";
  const platLower = String(s.plataforma || "").toLowerCase();
  const esChat = esPlataformaChatGPT(s.plataforma);
  const esInv = s.tipo_cuenta === "Por Invitación" || platLower.includes("invitaci");

  const lineas = [`📺 *Plataforma:* ${s.plataforma}`];
  if (!esInv && s.correo_cuenta) lineas.push(`📧 *Correo:* ${s.correo_cuenta}`);
  if (cambioDeCuenta && !esInv && s.password_cuenta) lineas.push(`🔑 *Clave:* ${s.password_cuenta}`);
  const perfilValido =
    !esChat &&
    s.nombre_perfil &&
    !["1 Dispositivo", "Por Invitación", "Cuenta / Invitación", "Cuenta Completa"].includes(s.nombre_perfil);
  const pin = mostrarPinEnMensaje(s.plataforma) && s.pin_perfil && !esInv && s.tipo_cuenta !== "Cuenta Completa"
    ? s.pin_perfil : "";
  if (perfilValido) lineas.push(`👤 *Perfil:* ${s.nombre_perfil}${pin ? ` | 📌 *PIN:* ${pin}` : ""}`);
  else if (pin) lineas.push(`📌 *PIN:* ${pin}`);
  lineas.push(`📅 *Vence:* ${formatearFechaDMA(s.fecha_corte)}`);
  if (cambioDeCuenta && linkCodigo) lineas.push(`\n${pasosDeIngreso(s.plataforma, linkCodigo)}`);

  let completo;
  if (esRev) {
    const cliFinal = s.nombre_cliente_final ? `👤 *Cliente:* ${s.nombre_cliente_final}\n` : "";
    completo = `✅ *${titulo}*\n\n${cliFinal}${lineas.join("\n")}`;
  } else {
    completo = `🌿 *MOSS - ${titulo}*\n\n¡Hola *${s.nombre_cliente || ""}*!\n\n${lineas.join("\n")}`;
  }
  return { completo, resumido: completo, telefono: s.telefono_cliente, cliente: s.nombre_cliente, titulo: "Renovación lista" };
}

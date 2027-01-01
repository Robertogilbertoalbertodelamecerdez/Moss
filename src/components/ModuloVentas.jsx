"use client";
import React, { useState, useEffect } from "react";
import { matrizVigente,
  diasHastaFecha,
  supabase,
  PLATAFORMAS,
  formatearFechaDMA,
  obtenerFechaBoliviaISO,
  sumarDiasBoliviaISO
} from "@/config";
import { extraerDatosProveedor } from "@/utils/extractorProveedor";
import { esReventaSinCobro } from "@/utils/ventasRegistradas";
import { telefonoSinPrefijoBolivia } from "@/utils/telefonos";
import { listarCuentasReventa } from "@/utils/reventa";
import { esRenovable } from "@/utils/renovables";
import { invitacionDeCuenta } from "@/utils/spotify";
import { enlaceCodigo } from "@/utils/enlaceCodigo";
import { listarAvisosProveedor } from "@/utils/vencimientoMatriz";
import { generarMensajeEntrega, enviarWhatsappDirecto } from "@/utils/mensajesMoss";
import {
  ShoppingBag,
  Copy,
  CheckCircle2,
  UserCheck,
  UserPlus,
  PlusCircle,
  X,
  Zap,
  Calendar,
  MessageSquare,
  Users,
  Send,
  ShieldCheck,
  FileText
} from "lucide-react";
import LogoPlataforma from "@/components/LogoPlataforma";

const normalizarPlat = (txt = "") =>
  String(txt || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const coincidePlataforma = (platMatriz = "", platElegida = "") => {
  const a = normalizarPlat(platMatriz);
  const b = normalizarPlat(platElegida);
  if (!a || !b) return false;
  if (a === b) return true;

  // Evita que "Spotify (Invitación)" se cruce con "Spotify (Asignada)" o viceversa
  const varA = a.match(/\(([^)]+)\)/)?.[1] || "";
  const varB = b.match(/\(([^)]+)\)/)?.[1] || "";
  if (varA && varB && varA !== varB) return false;
  if ((varA.includes("invit") && !varB.includes("invit")) || (!varA.includes("invit") && varB.includes("invit"))) {
    return false;
  }

  if (a.includes(b) || b.includes(a)) return true;
  if ((a.includes("disney") && b.includes("disney")) || (a.includes("espn") && b.includes("espn"))) return true;
  if ((a.includes("prime") && b.includes("prime")) || (a.includes("amazon") && b.includes("prime"))) return true;
  if ((a.includes("max") || a.includes("hbo")) && (b.includes("max") || b.includes("hbo"))) return true;
  if ((a.includes("chat") || a.includes("gpt")) && (b.includes("chat") || b.includes("gpt"))) return true;
  if (a.includes("crunchy") && b.includes("crunchy")) return true;
  if (a.includes("netflix") && b.includes("netflix")) return true;
  if (a.includes("capcut") && b.includes("capcut")) return true;
  if (a.includes("canva") && b.includes("canva")) return true;
  if (a.includes("claude") && b.includes("claude")) return true;
  if (a.includes("gemini") && b.includes("gemini")) return true;
  if (a.includes("flujo") && b.includes("flujo")) return true;
  if (a.includes("iptv") && b.includes("iptv")) return true;
  if (a.includes("spotify") && b.includes("spotify")) return true;
  if (a.includes("youtube") && b.includes("youtube")) return true;
  return false;
};

const matrizEstaActivaParaVenta = (m) => {
  if (!m || m.en_papelera) return false;
  const est = String(m.estado || "Activa").trim().toLowerCase();
  // Una matriz vencida ya no ofrece cupos aunque tenga perfiles libres
  return (est === "activa" || est === "disponible" || est === "") && matrizVigente(m);
};

export default function ModuloVentas({
  esSuperAdmin = true,
  sesionActual = null,
  adminKeyActual = "admin",
  subAdmins = [],
  matrices = [],
  clientes = [],
  proveedores = [],
  revendedores = [],
  suscripciones = [],
  linkWhatsappMoss = "",
  plataformasList = PLATAFORMAS,
  ventaPreparada = null,
  onVentaAbierta,
  recargarTodo,
  notificar
}) {
  const avisosProveedor = listarAvisosProveedor(matrices.filter((m) => esRenovable(m.plataforma, plataformasList)), proveedores, adminKeyActual, obtenerFechaBoliviaISO());
  const [modalVentaAbierto, setModalVentaAbierto] = useState(false);
  const [modalNuevoProv, setModalNuevoProv] = useState(false);
  const [modalNuevoRev, setModalNuevoRev] = useState(false);

  const [tipoComprador, setTipoComprador] = useState("cliente");
  const [revendedorId, setRevendedorId] = useState("");
  const [subAdminCompradorId, setSubAdminCompradorId] = useState("");
  const [nuevoRevNombre, setNuevoRevNombre] = useState("");
  const [nuevoRevTelefono, setNuevoRevTelefono] = useState("");

  const [telefono, setTelefono] = useState("");
  const [nombreCliente, setNombreCliente] = useState("");

  const [carritoCombo, setCarritoCombo] = useState([]);

  const [plataforma, setPlataforma] = useState("Netflix");
  const [tipoCuenta, setTipoCuenta] = useState("1 Dispositivo");
  const [origen, setOrigen] = useState("stock");
  const [matrizSeleccionadaId, setMatrizSeleccionadaId] = useState("");

  // Origen "revendida": cuenta y perfil elegidos a mano (aunque estén ocupados, pero de matrices vigentes)
  const [cuentaReventaKey, setCuentaReventaKey] = useState("");
  const [perfilReventaKey, setPerfilReventaKey] = useState("");
  const [quitarOcupanteReventa, setQuitarOcupanteReventa] = useState(false);

  const [proveedorSeleccionadoId, setProveedorSeleccionadoId] = useState("");
  const [nuevoProvNombre, setNuevoProvNombre] = useState("");
  const [nuevoProvTelefono, setNuevoProvTelefono] = useState("");

  const [textoProveedorCrudo, setTextoProveedorCrudo] = useState("");
  const [provCorreo, setProvCorreo] = useState("");
  const [provPassword, setProvPassword] = useState("");
  const [provPerfil, setProvPerfil] = useState("");
  const [provPin, setProvPin] = useState("");
  const [spotifyLinkInvitacion, setSpotifyLinkInvitacion] = useState("");
  const [spotifyCalleDireccion, setSpotifyCalleDireccion] = useState("");
  const [notasCuenta, setNotasCuenta] = useState("");

  const [costoProveedor, setCostoProveedor] = useState("");
  const [precioVenta, setPrecioVenta] = useState("");
  const [precioQueTePagaMarcus, setPrecioQueTePagaMarcus] = useState("");
  // Montos escritos a mano: cambiar la duración no debe pisarlos con los del catálogo
  const [montosManuales, setMontosManuales] = useState({});
  const marcarMontoManual = (campo) => setMontosManuales((prev) => ({ ...prev, [campo]: true }));

  const [meses, setMeses] = useState(1);
  const [diasPersonalizados, setDiasPersonalizados] = useState(30);

  const [mesesPagadosProv, setMesesPagadosProv] = useState(1);
  const [cadaCuantosMesesAvisar, setCadaCuantosMesesAvisar] = useState(1);

  const [fechaVenta, setFechaVenta] = useState("");

  const [mensajeGenerado, setMensajeGenerado] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fecha de hoy en Bolivia calculada en el navegador
    setFechaVenta(obtenerFechaBoliviaISO());
  }, []);

  const obtenerTelSoporteSubAdmin = (subId) => {
    const found = subAdmins.find((sa) => sa.id === subId);
    return found?.telefono || sesionActual?.telefono || "";
  };

  const construirMensajeConSoporte = (nombreCli, telCli, items, esRev, subAdmIdObjetivo = null) => {
    const targetSubId = subAdmIdObjetivo || (!esSuperAdmin ? adminKeyActual : null);
    if (targetSubId) {
      const telSub = obtenerTelSoporteSubAdmin(targetSubId);
      return generarMensajeEntrega(
        nombreCli,
        telSub || telCli,
        items,
        linkWhatsappMoss,
        null,
        esRev,
        "78953018"
      );
    }
    return generarMensajeEntrega(nombreCli, telCli, items, linkWhatsappMoss, null, esRev, "");
  };

  const configPlatActual =
    plataformasList.find((p) => coincidePlataforma(p.nombre, plataforma)) || {
      nombre: plataforma,
      pidePass: true,
      pidePerfil: true,
      pidePin: true,
      precioCliente: 20,
      precioRevendedor: 10,
      precioSubAdmin: 10
    };

  const obtenerPrecioFijoMarcus = (nombrePlat, cantMeses = 1) => {
    const cfg = plataformasList.find((p) => coincidePlataforma(p.nombre, nombrePlat));
    const unitario = Number(cfg?.precioSubAdmin ?? cfg?.precioRevendedor ?? 10);
    return unitario * Number(cantMeses || 1);
  };

  const perfilesEnCarritoIds = carritoCombo.map((item) => item.perfilIdUsado).filter(Boolean);
  const matricesCompletasEnCarritoIds = carritoCombo
    .filter((item) => item.tipoCuenta === "Cuenta Completa" && item.matrizIdUsada)
    .map((item) => item.matrizIdUsada);

  const contarCuposLibresPlataforma = (nombrePlat) => {
    return matrices
      .filter(
        (m) =>
          matrizEstaActivaParaVenta(m) &&
          coincidePlataforma(m.plataforma, nombrePlat) &&
          !matricesCompletasEnCarritoIds.includes(m.id)
      )
      .reduce(
        (acc, m) =>
          acc +
          (m.perfiles_matriz || []).filter(
            (pf) => !pf.ocupado && !pf.caido && !perfilesEnCarritoIds.includes(pf.id)
          ).length,
        0
      );
  };

  const aplicarAtajoPrecio = (nombrePlat, rolComprador, cantMeses = 1, forzar = false, respetar = {}) => {
    if (!forzar && modalVentaAbierto && origen === "revendida") return;
    setMontosManuales(respetar);
    const cfg = plataformasList.find((p) => coincidePlataforma(p.nombre, nombrePlat));
    if (!cfg) return;
    const m = Number(cantMeses || 1);
    const pCli = Number(cfg.precioCliente ?? 20) * m;
    const pRev = Number(cfg.precioRevendedor ?? 10) * m;
    const pSub = Number(cfg.precioSubAdmin ?? cfg.precioRevendedor ?? 10) * m;

    if (rolComprador === "subadmin") {
      if (!respetar.fie) setPrecioQueTePagaMarcus(String(pSub));
      if (!respetar.venta) setPrecioVenta(String(pCli));
    } else if (!respetar.venta) {
      setPrecioVenta(String(rolComprador === "revendedor" ? pRev : pCli));
    }

    if (!esSuperAdmin && !respetar.costo) {
      setCostoProveedor(String(pSub));
    }
  };

  const cambiarDuracionMeses = (cantMeses) => {
    const m = Math.max(1, Number(cantMeses || 1));
    const d = m === 12 ? 365 : m * 30;
    setMeses(m);
    setDiasPersonalizados(d);
    if (m > 1) {
      setMesesPagadosProv(1);
      setCadaCuantosMesesAvisar(1);
    }
    aplicarAtajoPrecio(plataforma, tipoComprador, m, false, montosManuales);
  };

  const cambiarDuracionDias = (cantDias) => {
    const d = Math.max(1, Number(cantDias || 30));
    setDiasPersonalizados(d);
    const mAprox = Math.max(1, Math.round(d / 30));
    setMeses(mAprox);
    aplicarAtajoPrecio(plataforma, tipoComprador, mAprox, false, montosManuales);
  };

  const cambiarTipoComprador = (nuevoTipo) => {
    setTipoComprador(nuevoTipo);
    aplicarAtajoPrecio(plataforma, nuevoTipo, meses);
    if (nuevoTipo === "revendedor") {
      const primerRev = revendedores[0];
      if (primerRev) {
        setRevendedorId(primerRev.id);
        setNombreCliente(primerRev.nombre);
        setTelefono(primerRev.telefono);
      } else {
        setRevendedorId("");
        setNombreCliente("");
        setTelefono("");
      }
    } else if (nuevoTipo === "subadmin") {
      const primerSub = subAdmins[0];
      if (primerSub) {
        setSubAdminCompradorId(primerSub.id);
        setNombreCliente(primerSub.nombre);
        setTelefono(primerSub.telefono);
      } else {
        setSubAdminCompradorId("");
        setNombreCliente("");
        setTelefono("");
      }
    } else {
      setRevendedorId("");
      setSubAdminCompradorId("");
      setNombreCliente("");
      setTelefono("");
    }
  };

  const handleSelectRevendedor = (id) => {
    setRevendedorId(id);
    const found = revendedores.find((r) => r.id === id);
    if (found) {
      setNombreCliente(found.nombre);
      setTelefono(found.telefono);
    }
  };

  const handleSelectSubAdminComprador = (id) => {
    setSubAdminCompradorId(id);
    const found = subAdmins.find((sa) => sa.id === id);
    if (found) {
      setNombreCliente(found.nombre);
      setTelefono(found.telefono);
    }
  };

  const guardarNuevoRevendedor = async (e) => {
    e.preventDefault();
    if (!nuevoRevNombre.trim() || !nuevoRevTelefono.trim()) {
      return notificar("Ingresa nombre y teléfono del revendedor", "error");
    }
    const usuarioAuto = nuevoRevNombre.trim().split(" ")[0].toLowerCase();
    const { data, error } = await supabase
      .from("revendedores")
      .insert([
        {
          admin_propietario: adminKeyActual,
          nombre: nuevoRevNombre.trim(),
          telefono: nuevoRevTelefono.trim(),
          usuario: usuarioAuto,
          pin: "1234",
          puede_ver_matrices: true
        }
      ])
      .select()
      .single();

    if (error) return notificar("Error: " + error.message, "error");

    setNuevoRevNombre("");
    setNuevoRevTelefono("");
    setModalNuevoRev(false);
    await recargarTodo();
    if (data) {
      setRevendedorId(data.id);
      setNombreCliente(data.nombre);
      setTelefono(data.telefono);
    }
    notificar("Revendedor registrado en tu cartera");
  };

  const guardarNuevoProveedor = async (e) => {
    e.preventDefault();
    if (!nuevoProvNombre.trim() || !nuevoProvTelefono.trim()) {
      return notificar("Ingresa nombre y teléfono del proveedor", "error");
    }
    const { data, error } = await supabase
      .from("proveedores")
      .insert([{ nombre: nuevoProvNombre.trim(), telefono: nuevoProvTelefono.trim() }])
      .select()
      .single();

    if (error) return notificar("Error: " + error.message, "error");

    setNuevoProvNombre("");
    setNuevoProvTelefono("");
    setModalNuevoProv(false);
    await recargarTodo();
    if (data) setProveedorSeleccionadoId(data.id);
    notificar("Proveedor guardado y compartido");
  };

  const limpiarReventa = () => {
    setCuentaReventaKey("");
    setPerfilReventaKey("");
    setQuitarOcupanteReventa(false);
  };

  const seleccionarPlataforma = (nombrePlat, libresPlat = null) => {
    setPlataforma(nombrePlat);
    const cupos = libresPlat !== null ? libresPlat : contarCuposLibresPlataforma(nombrePlat);
    const candidatas = matrices.filter(
      (m) => matrizEstaActivaParaVenta(m) && coincidePlataforma(m.plataforma, nombrePlat)
    );
    setMatrizSeleccionadaId(candidatas[0]?.id || "");
    aplicarAtajoPrecio(nombrePlat, tipoComprador, meses);

    const cfg = plataformasList.find((p) => coincidePlataforma(p.nombre, nombrePlat));
    if (cfg && cfg.pidePass === false) {
      setTipoCuenta("Por Invitación");
    } else if (tipoCuenta === "Por Invitación") {
      setTipoCuenta("1 Dispositivo");
    }
    limpiarReventa();
    // Si ya estabas revendiendo, cambiar de plataforma no te saca de Revender
    if (modalVentaAbierto && origen === "revendida") {
      if (tipoCuenta === "Cuenta Completa") setTipoCuenta("1 Dispositivo");
      return;
    }
    setOrigen(cupos > 0 ? "stock" : "proveedor");
  };

  // "Vender cuenta nueva" en Renovaciones abre la venta con el cliente y la plataforma puestos
  useEffect(() => {
    if (!ventaPreparada) return;
    /* eslint-disable react-hooks/set-state-in-effect -- se aplica una sola vez al llegar desde Renovaciones */
    setTelefono(ventaPreparada.telefono);
    setNombreCliente(ventaPreparada.nombre);
    seleccionarPlataforma(
      plataformasList.find((p) => coincidePlataforma(p.nombre, ventaPreparada.plataforma))?.nombre || ventaPreparada.plataforma
    );
    setFechaVenta(obtenerFechaBoliviaISO());
    setModalVentaAbierto(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    onVentaAbierta?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo depende de la venta que llega
  }, [ventaPreparada]);

  const procesarTextoProveedor = (texto) => {
    setTextoProveedorCrudo(texto);
    const extraido = extraerDatosProveedor(texto);
    if (extraido.correo) setProvCorreo(extraido.correo);
    if (extraido.password) setProvPassword(extraido.password);
    if (extraido.perfil) setProvPerfil(extraido.perfil);
    if (extraido.pin) setProvPin(extraido.pin);
    if (extraido.linkInvitacion) setSpotifyLinkInvitacion(extraido.linkInvitacion);
    if (extraido.direccion) setSpotifyCalleDireccion(extraido.direccion);
    if (extraido.notas) setNotasCuenta(extraido.notas);
    if (texto.toUpperCase().includes("COMPLETA")) setTipoCuenta("Cuenta Completa");
    notificar(`Datos extraídos limpiamente para ${plataforma}`);
  };

  const handleTelefonoChange = (valor) => {
    setTelefono(valor);
    const limpio = telefonoSinPrefijoBolivia(valor);
    const encontrado = limpio && clientes.find((c) => telefonoSinPrefijoBolivia(c.telefono) === limpio);
    if (encontrado) {
      setNombreCliente(encontrado.nombre);
    }
  };

  const obtenerPerfilesLibresDeMatriz = (matriz) => {
    if (!matriz) return [];
    if (matricesCompletasEnCarritoIds.includes(matriz.id)) return [];
    const arr = Array.isArray(matriz.perfiles_matriz) ? matriz.perfiles_matriz : [];
    const libres = arr.filter(
      (p) => !p.ocupado && !p.caido && !perfilesEnCarritoIds.includes(p.id)
    );
    libres.sort((a, b) =>
      a.es_extra_final !== b.es_extra_final
        ? a.es_extra_final
          ? 1
          : -1
        : Number(a.numero_slot || 0) - Number(b.numero_slot || 0)
    );
    return libres;
  };

  const matricesDisponibles = matrices.filter((m) => {
    if (!matrizEstaActivaParaVenta(m)) return false;
    if (!coincidePlataforma(m.plataforma, plataforma)) return false;
    const libres = obtenerPerfilesLibresDeMatriz(m);
    if (tipoCuenta === "Cuenta Completa") {
      const totalPerfiles = (m.perfiles_matriz || []).length;
      return totalPerfiles > 0 && libres.length === totalPerfiles;
    }
    return libres.length > 0;
  });

  const obtenerSiguientePerfilLibre = (matriz) => obtenerPerfilesLibresDeMatriz(matriz)[0] || null;

  const cuentasReventa =
    modalVentaAbierto && origen === "revendida"
      ? listarCuentasReventa({
          matrices,
          suscripciones,
          esDePlataforma: (nombre) => coincidePlataforma(nombre, plataforma)
        })
      : [];
  const cuentaReventa = cuentasReventa.find((c) => c.key === cuentaReventaKey) || null;
  const perfilReventa = cuentaReventa?.perfiles.find((p) => p.key === perfilReventaKey) || null;

  const elegirPerfilReventa = (key) => {
    setPerfilReventaKey(key);
    const perfil = cuentaReventa?.perfiles.find((p) => p.key === key);
    // Solo se propone dar de baja al cliente anterior si ya se le venció el plan
    setQuitarOcupanteReventa(
      Boolean(perfil?.ocupantes.length) && perfil.ocupantes.every((s) => diasHastaFecha(s.fecha_corte) < 0)
    );
  };

  const esModoInvitacionActual =
    tipoCuenta === "Por Invitación" || configPlatActual.pidePass === false;
  const esSpotifyActual = plataforma.toLowerCase().includes("spotify");
  const esSpotifyInvitacionActual = esSpotifyActual && esModoInvitacionActual;

  const armarItemActualFormulario = () => {
    if (precioVenta === "" || !Number.isFinite(Number(precioVenta)) || Number(precioVenta) < 0) {
      notificar("Ingresa el precio de venta", "error");
      return null;
    }

    let correoFinal = "", passFinal = "", perfilFinal = "", pinFinal = "";
    let perfilIdUsado = null, matrizIdUsada = null, costoFinal = Number(costoProveedor || 0);
    let provIdFinal = null, provNombreFinal = null, provTelFinal = null;
    let propietarioMatrizUsada = adminKeyActual;
    let notasFinales = notasCuenta.trim();
    let linkInvFinal = spotifyLinkInvitacion.trim();
    let dirFinal = spotifyCalleDireccion.trim();
    let subsADarDeBaja = [];

    if (origen === "stock") {
      const matrizObj =
        matricesDisponibles.find((m) => m.id === matrizSeleccionadaId) || matricesDisponibles[0];
      if (!matrizObj) {
        notificar("No tienes stock libre en esta plataforma", "error");
        return null;
      }
      const slotLibre = obtenerSiguientePerfilLibre(matrizObj);
      if (!slotLibre) {
        notificar("Esta matriz no tiene perfiles libres", "error");
        return null;
      }

      const esMatrizSpotify = String(matrizObj.plataforma || "").toLowerCase().includes("spotify");

      if (esMatrizSpotify) {
        if (!provCorreo.trim()) {
          notificar("Ingresa el Correo del Cliente para Spotify", "error");
          return null;
        }
        const linkDeMatriz =
          spotifyLinkInvitacion.trim() ||
          (String(matrizObj.password || "").startsWith("http") ? matrizObj.password.trim() : "") ||
          ((matrizObj.notas || "").match(/https?:\/\/\S+/i)?.[0] || "");
        const dirDeMatriz =
          spotifyCalleDireccion.trim() ||
          slotLibre.pin ||
          ((matrizObj.notas || "").match(/📍\s*Dirección:\s*(.+)/i)?.[1]?.trim() || "");

        correoFinal = provCorreo.trim();
        passFinal = linkDeMatriz;
        perfilFinal = provPerfil.trim() || slotLibre.nombre_perfil || "Perfil Spotify";
        pinFinal = dirDeMatriz;
        linkInvFinal = linkDeMatriz;
        dirFinal = dirDeMatriz;
      } else {
        correoFinal = matrizObj.correo;
        passFinal = matrizObj.password;
        perfilFinal = tipoCuenta === "Cuenta Completa" ? "Cuenta Completa" : slotLibre.nombre_perfil;
        pinFinal = tipoCuenta === "Cuenta Completa" ? "" : slotLibre.pin;
      }

      perfilIdUsado = tipoCuenta === "Cuenta Completa" ? null : slotLibre.id;
      matrizIdUsada = matrizObj.id;
      propietarioMatrizUsada = matrizObj.admin_propietario || "admin";
      provIdFinal = matrizObj.proveedor_id || null;
      provNombreFinal = matrizObj.nombre_proveedor || null;
      provTelFinal = matrizObj.telefono_proveedor || null;
      if (!notasFinales && matrizObj.notas) notasFinales = matrizObj.notas;
    } else if (origen === "revendida") {
      if (!cuentaReventa || !perfilReventa) {
        notificar("Selecciona la cuenta y el perfil que vas a revender", "error");
        return null;
      }
      if (tipoCuenta === "Cuenta Completa") {
        notificar("Revender es por perfil: elige 1 Disp. o Invitación", "error");
        return null;
      }
      correoFinal = cuentaReventa.correo;
      passFinal = cuentaReventa.password;
      perfilFinal = perfilReventa.nombre;
      pinFinal = perfilReventa.pin;
      if (esSpotifyActual) {
        linkInvFinal = String(passFinal).startsWith("http") ? passFinal : "";
        dirFinal = pinFinal;
      }
      perfilIdUsado = perfilReventa.perfilId;
      matrizIdUsada = cuentaReventa.matrizId;
      propietarioMatrizUsada = cuentaReventa.propietario;
      provIdFinal = cuentaReventa.proveedorId;
      provNombreFinal = cuentaReventa.proveedorNombre;
      provTelFinal = cuentaReventa.proveedorTelefono;
      if (!notasFinales) notasFinales = cuentaReventa.notas;
      if (quitarOcupanteReventa) subsADarDeBaja = perfilReventa.ocupantes.map((s) => s.id);
    } else {
      if (!provCorreo.trim() && !spotifyLinkInvitacion.trim()) {
        notificar("Ingresa el Correo del cliente o el Link de invitación", "error");
        return null;
      }
      const provObj = proveedores.find((p) => p.id === proveedorSeleccionadoId) || proveedores[0] || null;

      if (esSpotifyInvitacionActual) {
        correoFinal = provCorreo.trim() || spotifyLinkInvitacion.trim();
        passFinal = spotifyLinkInvitacion.trim();
        perfilFinal = provPerfil.trim() || "Por Invitación";
        pinFinal = spotifyCalleDireccion.trim();
      } else {
        correoFinal = provCorreo.trim();
        passFinal = esModoInvitacionActual ? "" : provPassword.trim();
        perfilFinal =
          tipoCuenta === "Cuenta Completa"
            ? "Cuenta Completa"
            : esModoInvitacionActual
            ? "Por Invitación"
            : provPerfil.trim() || "1 Dispositivo";
        pinFinal = tipoCuenta === "Cuenta Completa" || esModoInvitacionActual ? "" : provPin.trim();
      }

      provIdFinal = provObj ? provObj.id : null;
      provNombreFinal = provObj ? provObj.nombre : "Proveedor Externo";
      provTelFinal = provObj ? provObj.telefono : "";
    }

    const diasTotales = Math.max(1, Number(diasPersonalizados || 30));
    const fechaBaseStr = fechaVenta || obtenerFechaBoliviaISO();
    const fechaCorte = sumarDiasBoliviaISO(diasTotales, fechaBaseStr);

    const mesesPagProv = diasTotales > 30 ? Number(mesesPagadosProv || 1) : Number(meses || 1);
    const cadaCuantosAvisar = diasTotales > 30 ? Number(cadaCuantosMesesAvisar || 1) : 1;
    const fechaRenovProv =
      diasTotales > 30
        ? sumarDiasBoliviaISO(mesesPagProv * 30, fechaBaseStr)
        : fechaCorte;

    const precioFijoMarcusDef = obtenerPrecioFijoMarcus(plataforma, meses);

    return {
      // eslint-disable-next-line react-hooks/purity -- id temporal creado al agregar al carrito (evento), no durante el render
      tempId: Date.now() + Math.random(),
      plataforma,
      tipoCuenta: esModoInvitacionActual ? "Por Invitación" : tipoCuenta,
      origen,
      matrizIdUsada,
      propietarioMatrizUsada,
      perfilIdUsado,
      subsADarDeBaja,
      provIdFinal,
      provNombreFinal,
      provTelFinal,
      correoFinal,
      passFinal,
      perfilFinal,
      pinFinal,
      linkInvitacion: linkInvFinal,
      direccion: dirFinal,
      notas: notasFinales,
      costoFinal,
      precioFijoMarcus:
        precioQueTePagaMarcus !== "" ? Number(precioQueTePagaMarcus) : precioFijoMarcusDef,
      precioVenta: Number(precioVenta),
      meses: Number(meses),
      diasTotales,
      mesesPagadosProv: mesesPagProv,
      cadaCuantosAvisar,
      fechaRenovProv,
      fechaVenta: fechaBaseStr,
      fechaCorte
    };
  };

  const limpiarCamposCuentaActual = () => {
    setTextoProveedorCrudo("");
    setProvCorreo("");
    setProvPassword("");
    setProvPerfil("");
    setProvPin("");
    setSpotifyLinkInvitacion("");
    setSpotifyCalleDireccion("");
    setNotasCuenta("");
    setCostoProveedor("");
    setMontosManuales({});
    setMatrizSeleccionadaId("");
    limpiarReventa();
  };

  const agregarCuentaAlCombo = () => {
    const nuevoItem = armarItemActualFormulario();
    if (!nuevoItem) return;
    setCarritoCombo((prev) => [...prev, nuevoItem]);
    limpiarCamposCuentaActual();
    notificar(`${nuevoItem.plataforma} añadida al Combo`);
  };

  const registrarVenta = async (e) => {
    e.preventDefault();
    if (!telefono.trim() || !nombreCliente.trim()) {
      return notificar("Completa teléfono y nombre del comprador", "error");
    }

    let itemsParaGuardar = [...carritoCombo];
    const hayDatosEnFormularioActual =
      precioVenta !== "" &&
      (origen === "stock" ||
        (origen === "revendida" && cuentaReventaKey !== "") ||
        provCorreo.trim() !== "" || spotifyLinkInvitacion.trim() !== "");

    if (itemsParaGuardar.length === 0 || hayDatosEnFormularioActual) {
      const itemActual = armarItemActualFormulario();
      if (!itemActual) return;
      itemsParaGuardar.push(itemActual);
    }

    setGuardando(true);
    try {
      let clienteId = null;
      let guardarCliente = null;
      if (tipoComprador === "cliente") {
        const conocido = clientes.find((c) => c.telefono === telefono.trim());
        const upsertCliente = () => supabase
          .from("clientes")
          .upsert([{ telefono: telefono.trim(), nombre: nombreCliente.trim() }], { onConflict: "telefono" })
          .select()
          .single();
        if (conocido) {
          clienteId = conocido.id;
          if (conocido.nombre !== nombreCliente.trim()) guardarCliente = upsertCliente;
        } else {
          const { data: cliData } = await upsertCliente();
          if (cliData) clienteId = cliData.id;
        }
      }

      const esVentaMiaAMarcus = esSuperAdmin && tipoComprador === "subadmin";
      const subAdmIdElegido = esVentaMiaAMarcus
        ? subAdminCompradorId || subAdmins[0]?.id || "admin"
        : null;

      const ventas = itemsParaGuardar.map((item) => {
        const precioFijoMarcusDefault = obtenerPrecioFijoMarcus(item.plataforma, item.meses);

        const sacoDeStockDeMateus =
          adminKeyActual !== "admin" &&
          (item.origen === "stock" || item.origen === "revendida") &&
          item.propietarioMatrizUsada === "admin";

        const eligioProveedorMossMateus =
          adminKeyActual !== "admin" &&
          item.origen === "proveedor" &&
          String(item.provNombreFinal || "").toLowerCase().includes("moss");

        const reventaSinCobro = esReventaSinCobro({ origen: item.origen, precio_venta: item.precioVenta });
        const esFieDeMarcusAMateus = !reventaSinCobro && (sacoDeStockDeMateus || eligioProveedorMossMateus);

        const costoDescontarAMarcus = esVentaMiaAMarcus
          ? Number(item.precioFijoMarcus ?? precioFijoMarcusDefault)
          : Number(item.costoFinal) > 0
          ? Number(item.costoFinal)
          : precioFijoMarcusDefault;

        const targetAdminPropietario = esVentaMiaAMarcus ? subAdmIdElegido : adminKeyActual;

        return {
          item,
          reventaSinCobro,
          esFieDeMarcusAMateus,
          targetAdminPropietario,
          fila: {
            admin_propietario: targetAdminPropietario,
            cliente_id: clienteId,
            tipo_comprador: esVentaMiaAMarcus ? "subadmin" : tipoComprador,
            revendedor_id:
              tipoComprador === "revendedor" ? revendedorId || revendedores[0]?.id || null : null,
            telefono_cliente: telefono.trim(),
            nombre_cliente: nombreCliente.trim(),
            plataforma: item.plataforma,
            tipo_cuenta: item.tipoCuenta,
            origen: item.origen,
            matriz_id: item.matrizIdUsada,
            perfil_id: item.perfilIdUsado,
            proveedor_id: item.provIdFinal,
            nombre_proveedor: esVentaMiaAMarcus ? "Moss Mateus" : item.provNombreFinal,
            telefono_proveedor: item.provTelFinal,
            correo_cuenta: item.correoFinal,
            password_cuenta: item.passFinal || "",
            nombre_perfil: item.perfilFinal || item.tipoCuenta,
            pin_perfil: item.pinFinal || "",
            notas: item.notas || "",
            costo_proveedor:
              reventaSinCobro ? 0 : esFieDeMarcusAMateus || esVentaMiaAMarcus
                ? costoDescontarAMarcus
                : Number(item.costoFinal || 0),
            precio_venta: item.precioVenta,
            pagado_al_admin: reventaSinCobro || !(esFieDeMarcusAMateus || esVentaMiaAMarcus),
            meses_contratados: item.meses,
            dias_totales: item.diasTotales,
            meses_pagados_proveedor: item.mesesPagadosProv,
            cada_cuantos_meses_avisar_prov: item.cadaCuantosAvisar,
            fecha_renovacion_proveedor: item.fechaRenovProv,
            fecha_venta: item.fechaVenta,
            fecha_corte: item.fechaCorte,
            estado: "Activa"
          }
        };
      });

      // Todas las cuentas del combo se guardan juntas: o entran todas o ninguna
      const { data: nuevasSubs, error: errSub } = await supabase
        .from("suscripciones")
        .insert(ventas.map((venta) => venta.fila))
        .select();
      if (errSub) throw errSub;

      // Con la venta guardada ya se puede entregar. Lo demás se envía a la vez.
      const pendientes = guardarCliente ? [guardarCliente()] : [];
      const movimientos = [];
      ventas.forEach(({ item, reventaSinCobro, esFieDeMarcusAMateus, targetAdminPropietario }, i) => {
        const referencia_id = nuevasSubs[i].id;
        if (item.origen === "revendida") {
          if (item.subsADarDeBaja.length > 0) {
            pendientes.push(supabase
              .from("suscripciones")
              .update({ estado: "Revendida", perfil_id: null })
              .in("id", item.subsADarDeBaja));
          }
          if (item.perfilIdUsado) {
            pendientes.push(supabase
              .from("perfiles_matriz")
              .update({ ocupado: true, caido: false })
              .eq("id", item.perfilIdUsado));
          }
        }

        if (item.origen === "stock" && item.matrizIdUsada) {
          const ocupar = supabase.from("perfiles_matriz").update({ ocupado: true });
          if (item.tipoCuenta === "Cuenta Completa") pendientes.push(ocupar.eq("matriz_id", item.matrizIdUsada));
          else if (item.perfilIdUsado) pendientes.push(ocupar.eq("id", item.perfilIdUsado));
        }

        if (!reventaSinCobro) {
          movimientos.push({
            admin_propietario: targetAdminPropietario,
            tipo: "Ingreso Venta",
            monto: Math.abs(Number(item.precioVenta)),
            afecta_ganancia_neta: true,
            descripcion: `${item.origen === "revendida" ? "Reventa" : "Venta"} ${item.plataforma} (${item.diasTotales}d) a ${nombreCliente.trim()}`,
            referencia_id
          });
        }

        if (!esFieDeMarcusAMateus && Number(item.costoFinal) > 0) {
          movimientos.push({
            admin_propietario: esVentaMiaAMarcus ? "admin" : adminKeyActual,
            tipo: "Costo Proveedor",
            monto: -Math.abs(Number(item.costoFinal)),
            afecta_ganancia_neta: true,
            descripcion: `Pago a proveedor ${item.provNombreFinal || "Externo"} por ${item.plataforma}` +
              (esVentaMiaAMarcus ? ` (Vendida a ${nombreCliente.trim()})` : ""),
            referencia_id
          });
        }
      });
      if (movimientos.length) pendientes.push(supabase.from("movimientos_yolo").insert(movimientos));
      const guardado = Promise.all(pendientes);

      const msgObj = construirMensajeConSoporte(
        nombreCliente.trim(),
        telefono.trim(),
        itemsParaGuardar.map((item, i) => ({
          ...item,
          linkCodigo: enlaceCodigo(nuevasSubs[i], matrices)
        })),
        tipoComprador === "revendedor" || tipoComprador === "subadmin",
        subAdmIdElegido
      );
      setModalVentaAbierto(false);
      setMensajeGenerado(msgObj);

      setTelefono("");
      setNombreCliente("");
      setCarritoCombo([]);
      limpiarCamposCuentaActual();
      const fallo = (await guardado).some((r) => r.error);
      await recargarTodo();
      if (fallo) {
        return notificar("La venta se guardó, pero falta confirmar el perfil o el banco. Revísalos antes de volver a registrarla.", "error");
      }
      notificar("¡Venta registrada con éxito!");
    } catch (err) {
      notificar("Error: " + err.message, "error");
    } finally {
      setGuardando(false);
    }
  };

  const hoyBolivia = obtenerFechaBoliviaISO();
  const ventasActivas = suscripciones.filter((s) => !s.en_papelera);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>


          <div className="v-grid">
            {plataformasList.map((p) => {
              const libresPlat = contarCuposLibresPlataforma(p.nombre);
              const tieneStock = libresPlat > 0;
              const esInvitacion = p.pidePass === false;

              return (
                <button
                  key={p.nombre}
                  type="button"
                  onClick={() => {
                    seleccionarPlataforma(p.nombre, libresPlat);
                    setFechaVenta(obtenerFechaBoliviaISO());
                    setModalVentaAbierto(true);
                  }}
                  className={`v-plat font-bold transition flex items-center cursor-pointer ${
                    tieneStock
                      ? "bg-panel hover:bg-accent text-white hover:text-black border-accent shadow-glow"
                      : esInvitacion
                      ? "bg-well hover:bg-blue-500 hover:text-black text-blue-200 border-blue-500/40"
                      : "bg-well/70 hover:bg-gray-800 text-gray-500 hover:text-gray-200 border-gray-800 opacity-65 hover:opacity-100"
                  }`}
                >
                  <LogoPlataforma nombre={p.nombre} />
                  <span>{p.nombre}</span>
                  {tieneStock ? (
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-accent text-black">
                      {libresPlat} {libresPlat === 1 ? "libre" : "libres"}
                    </span>
                  ) : esInvitacion ? (
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-blue-950 text-blue-300">
                      Invitación
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-gray-900 text-gray-500">
                      Por proveedor
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFechaVenta(obtenerFechaBoliviaISO());
            aplicarAtajoPrecio(plataforma, tipoComprador, meses);
            setModalVentaAbierto(true);
          }}
          className="w-full md:w-auto px-8 py-4 bg-accent text-black font-bold text-base rounded-2xl shadow-glow flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <PlusCircle className="w-6 h-6" /> + REGISTRAR VENTA / COMBO
        </button>
      </div>

      {avisosProveedor.length > 0 && (
        <section aria-labelledby="matrices-por-renovar" className="bg-panel border border-amber-500/40 rounded-2xl p-5 space-y-3">
          <h3 id="matrices-por-renovar" className="font-semibold text-sm text-amber-300 flex items-center gap-2">
            <Calendar className="w-4 h-4" /> Matrices que vencen hoy ({avisosProveedor.length})
          </h3>
          {avisosProveedor.map(({ id, plataforma, correo, nombre, telefono, mensaje }) => (
            <div key={id} className="rounded-xl bg-well border border-edge p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 text-xs">
                <p className="font-bold text-white break-words">{plataforma} {correo && <span className="font-mono text-gray-300">· {correo}</span>}</p>
                <p className="text-amber-200 mt-1">Proveedor {nombre || "sin asignar"}{telefono ? ` · ${telefono}` : " · Sin teléfono registrado"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(mensaje);
                      notificar("Mensaje para el proveedor copiado", "exito", false, true);
                    } catch {
                      notificar("No se pudo copiar el mensaje", "error");
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl border border-edge bg-raised text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar mensaje
                </button>
                <button
                  type="button"
                  disabled={!telefono}
                  onClick={() => enviarWhatsappDirecto(telefono, mensaje)}
                  className="px-3 py-1.5 rounded-xl bg-accent text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" /> WhatsApp proveedor
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* ÚLTIMAS VENTAS */}
      <div className="bg-panel border border-edge-soft rounded-2xl p-5 space-y-4">
        <h3 className="font-semibold text-sm text-accent uppercase flex items-center gap-2">
          <Calendar className="w-4 h-4" /> Mis Ventas Recientes ({ventasActivas.length})
        </h3>

        {ventasActivas.length === 0 ? (
          <div className="text-center py-6 text-gray-400 text-xs">Aún no hay ventas registradas en tu cuenta.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ventasActivas.slice(0, 6).map((v) => {
              const esSpotInv =
                String(v.plataforma || "").toLowerCase().includes("spotify") &&
                (v.tipo_cuenta === "Por Invitación" || String(v.plataforma || "").toLowerCase().includes("invitaci"));
              const itemMsg = {
                plataforma: v.plataforma,
                tipoCuenta: v.tipo_cuenta || "1 Dispositivo",
                correoFinal: v.correo_cuenta,
                passFinal: v.password_cuenta,
                perfilFinal: v.nombre_perfil,
                pinFinal: v.pin_perfil,
                ...(esSpotInv ? invitacionDeCuenta(v, matrices) : {}),
                meses: v.meses_contratados || 1,
                diasTotales: v.dias_totales || 30,
                fechaCorte: v.fecha_corte,
                precioVenta: v.precio_venta,
                linkCodigo: enlaceCodigo(v, matrices)
              };
              return (
                <div key={v.id} className="bg-well border border-edge-soft rounded-2xl p-3.5 flex justify-between items-center gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-accent/20 text-accent">
                        {v.plataforma}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{v.nombre_cliente}</span>
                    </div>
                    <p className="text-xs text-gray-400 truncate mt-1">{v.correo_cuenta}</p>
                    <p className="text-xs text-gray-500">
                      Bs {v.precio_venta} · Plan: {v.dias_totales || 30} días · Vence: {formatearFechaDMA(v.fecha_corte)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setMensajeGenerado(
                        construirMensajeConSoporte(
                          v.nombre_cliente,
                          v.telefono_cliente,
                          [itemMsg],
                          v.tipo_comprador === "revendedor" || v.tipo_comprador === "subadmin",
                          v.tipo_comprador === "subadmin" ? v.admin_propietario : null
                        )
                      )
                    }
                    className="px-3 py-2 bg-raised hover:bg-accent text-accent hover:text-black border border-accent/40 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Entregar
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL REGISTRAR VENTA */}
      {modalVentaAbierto && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <form
            onSubmit={registrarVenta}
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-5 sm:p-6 max-w-2xl w-full space-y-4 max-h-[94vh] overflow-y-auto animate-modal"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <h2 className="text-lg font-bold text-accent flex items-center gap-2">
                <ShoppingBag className="w-5 h-5" /> Registrar Venta o Armar Combo
              </h2>
              <button type="button" onClick={() => setModalVentaAbierto(false)} className="p-1.5 rounded-xl bg-well text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-well border border-edge-soft rounded-2xl p-3.5 space-y-3">
              <div className={`grid grid-cols-1 ${esSuperAdmin && subAdmins.length > 0 ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-2`}>
                <button
                  type="button"
                  onClick={() => cambiarTipoComprador("cliente")}
                  className={`py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    tipoComprador === "cliente"
                      ? "bg-accent text-black border-accent"
                      : "bg-well text-gray-300 border-edge"
                  }`}
                >
                  <UserCheck className="w-4 h-4" /> Cliente (Bs {configPlatActual.precioCliente ?? 20})
                </button>

                <button
                  type="button"
                  onClick={() => cambiarTipoComprador("revendedor")}
                  className={`py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    tipoComprador === "revendedor"
                      ? "bg-accent text-black border-accent"
                      : "bg-well text-gray-300 border-edge"
                  }`}
                >
                  <Users className="w-4 h-4" /> Revendedor (Bs {configPlatActual.precioRevendedor ?? 10})
                </button>

                {esSuperAdmin && subAdmins.length > 0 && (
                  <button
                    type="button"
                    onClick={() => cambiarTipoComprador("subadmin")}
                    className={`py-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      tipoComprador === "subadmin"
                        ? "bg-amber-400 text-black border-amber-300 shadow-md"
                        : "bg-amber-950/40 text-amber-300 border-amber-500/50"
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" /> 👑 Admin (Marcus) (Fijo Bs {configPlatActual.precioSubAdmin ?? configPlatActual.precioRevendedor ?? 10})
                  </button>
                )}
              </div>

              {tipoComprador === "revendedor" && (
                <div className="bg-panel border border-accent/40 rounded-xl p-3 space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-accent">
                      Seleccionar de Mis Revendedores ({revendedores.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => setModalNuevoRev(true)}
                      className="px-3 py-1 bg-raised text-accent border border-accent/40 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      + Crear Mi Revendedor
                    </button>
                  </div>
                  <select
                    value={revendedorId || revendedores[0]?.id || ""}
                    onChange={(e) => handleSelectRevendedor(e.target.value)}
                    className="w-full bg-well border border-edge rounded-xl p-2.5 text-white text-xs"
                  >
                    {revendedores.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nombre} — 📞 {r.telefono}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {tipoComprador === "subadmin" && esSuperAdmin && (
                <div className="bg-amber-950/30 border border-amber-400 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" /> Venta para Admin Asociado:
                    </label>
                    <select
                      value={subAdminCompradorId || subAdmins[0]?.id || ""}
                      onChange={(e) => handleSelectSubAdminComprador(e.target.value)}
                      className="bg-well border border-amber-400 rounded-xl px-3 py-1.5 text-amber-200 font-bold text-xs"
                    >
                      {subAdmins.map((sa) => (
                        <option key={sa.id} value={sa.id}>
                          👑 {sa.nombre} — 📞 {sa.telefono}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="bg-well border border-amber-400/60 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-200 font-bold">
                      👑 Precio al que tú se la das a Marcus (Su Costo Fíe editable):
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400">Bs</span>
                      <input
                        type="number"
                        step="0.5"
                        value={precioQueTePagaMarcus}
                        onChange={(e) => {
                          setPrecioQueTePagaMarcus(e.target.value);
                          marcarMontoManual("fie");
                        }}
                        className="w-24 bg-panel border border-amber-400 rounded-lg p-1.5 text-center text-amber-300 font-bold"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-400">Teléfono *</label>
                  <input
                    type="text"
                    placeholder="Ej: 77012345"
                    value={telefono}
                    onChange={(e) => handleTelefonoChange(e.target.value)}
                    className="w-full mt-1 bg-well border border-edge rounded-xl p-2.5 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400">Nombre *</label>
                  <input
                    type="text"
                    placeholder="Nombre"
                    value={nombreCliente}
                    onChange={(e) => setNombreCliente(e.target.value)}
                    className="w-full mt-1 bg-well border border-edge rounded-xl p-2.5 text-white text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-edge-soft">
              <div className="sm:col-span-4">
                <label className="text-xs text-gray-400">Plataforma</label>
                <select
                  value={plataforma}
                  onChange={(e) => seleccionarPlataforma(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2.5 text-white text-xs font-bold"
                >
                  {plataformasList.map((p) => {
                    const cLibres = contarCuposLibresPlataforma(p.nombre);
                    return (
                      <option key={p.nombre} value={p.nombre}>
                        {p.nombre} ({cLibres > 0 ? `🟢 ${cLibres} libres` : "Prov."})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="sm:col-span-5">
                <label className="text-xs text-accent font-bold">Modalidad</label>
                <div className="grid grid-cols-3 gap-1 mt-1">
                  {["1 Dispositivo", "Cuenta Completa", "Por Invitación"].map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => setTipoCuenta(mod)}
                      className={`py-2.5 px-1 rounded-xl font-bold text-[11px] border cursor-pointer ${
                        tipoCuenta === mod ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
                      }`}
                    >
                      {mod === "1 Dispositivo" ? "1 Disp." : mod === "Cuenta Completa" ? "Completa" : "Invitación"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="text-xs text-gray-400">Origen</label>
                <div className="grid grid-cols-3 sm:grid-cols-1 gap-1 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (origen === "revendida") aplicarAtajoPrecio(plataforma, tipoComprador, meses, true);
                      setOrigen("stock");
                    }}
                    className={`py-2.5 px-1 rounded-xl font-bold text-xs border cursor-pointer ${
                      origen === "stock" ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    Stock ({contarCuposLibresPlataforma(plataforma)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (origen === "revendida") aplicarAtajoPrecio(plataforma, tipoComprador, meses, true);
                      setOrigen("proveedor");
                    }}
                    className={`py-2.5 px-1 rounded-xl font-bold text-xs border cursor-pointer ${
                      origen === "proveedor" ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    Proveedor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (origen !== "revendida") {
                        setPrecioVenta("0");
                        setCostoProveedor("");
                      }
                      setOrigen("revendida");
                      if (tipoCuenta === "Cuenta Completa") setTipoCuenta("1 Dispositivo");
                    }}
                    className={`py-2.5 px-1 rounded-xl font-bold text-xs border cursor-pointer ${
                      origen === "revendida" ? "bg-purple-500 text-white border-purple-400" : "bg-well text-purple-300 border-purple-500/40"
                    }`}
                  >
                    ♻️ Revender
                  </button>
                </div>
              </div>
            </div>

            {origen === "revendida" ? (
              <div className="bg-well border border-purple-500/40 rounded-xl p-3.5 space-y-3">
                {cuentasReventa.length === 0 ? (
                  <p className="text-xs text-orange-400">No tienes cuentas vigentes de {plataforma} para revender. Si una matriz venció, renuévala primero en Stock.</p>
                ) : (
                  <>
                    <div>
                      <label className="text-xs text-purple-300 font-semibold">
                        1. Selecciona la cuenta ({cuentasReventa.length}):
                      </label>
                      <select
                        value={cuentaReventaKey}
                        onChange={(e) => {
                          limpiarReventa();
                          setCuentaReventaKey(e.target.value);
                        }}
                        className="w-full mt-1 bg-well border border-purple-500/40 outline-none rounded-xl p-2.5 text-white text-xs font-bold"
                      >
                        <option value="">-- Elige una cuenta --</option>
                        {[
                          { tipo: "matriz", titulo: "📦 Matrices" },
                          { tipo: "proveedor", titulo: "🚚 Cuentas de proveedor" }
                        ].map((g) => {
                          const lista = cuentasReventa.filter((c) => c.tipo === g.tipo);
                          if (lista.length === 0) return null;
                          return (
                            <optgroup key={g.tipo} label={g.titulo}>
                              {lista.map((c) => (
                                <option key={c.key} value={c.key}>
                                  {c.correo}
                                  {c.proveedorNombre ? ` · ${c.proveedorNombre}` : ""}
                                  {c.fechaCorte
                                    ? ` | ${diasHastaFecha(c.fechaCorte) < 0 ? "⚠️ Venció" : "Vence"}: ${formatearFechaDMA(c.fechaCorte)}`
                                    : ""}
                                  {c.caida ? " | ⚠️ Caída" : ""}
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                    </div>

                    {cuentaReventa && (
                      <div>
                        <label className="text-xs text-purple-300 font-semibold">2. Selecciona el perfil:</label>
                        <select
                          value={perfilReventaKey}
                          onChange={(e) => elegirPerfilReventa(e.target.value)}
                          className="w-full mt-1 bg-well border border-purple-500/40 outline-none rounded-xl p-2.5 text-white text-xs font-bold"
                        >
                          <option value="">-- Elige un perfil --</option>
                          {cuentaReventa.perfiles.map((p) => {
                            const enCarrito = carritoCombo.some(
                              (i) =>
                                i.origen === "revendida" &&
                                i.correoFinal === cuentaReventa.correo &&
                                i.perfilFinal === p.nombre &&
                                i.pinFinal === p.pin
                            );
                            return (
                              <option
                                key={p.key}
                                value={p.key}
                                disabled={enCarrito || (p.perfilId && perfilesEnCarritoIds.includes(p.perfilId))}
                              >
                                {p.nombre}
                                {p.ocupantes.length > 0
                                  ? ` · ${p.ocupantes
                                      .map((s) => `${s.nombre_cliente_final || s.nombre_cliente} (${formatearFechaDMA(s.fecha_corte)})`)
                                      .join(", ")}`
                                  : p.ocupado
                                  ? " · Ocupado"
                                  : " · Libre"}
                                {p.caido ? " ⚠️ Caído" : ""}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    {perfilReventa?.ocupantes.length > 0 && (
                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-purple-950/30 border border-purple-500/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quitarOcupanteReventa}
                          onChange={(e) => setQuitarOcupanteReventa(e.target.checked)}
                          className="mt-0.5 accent-accent"
                        />
                        <span className="text-xs text-gray-200 leading-relaxed">
                          {perfilReventa.ocupantes.map((s) => s.nombre_cliente_final || s.nombre_cliente).join(", ")} ya no
                          usa este perfil
                          <span className="block text-[11px] text-gray-400">
                            {quitarOcupanteReventa
                              ? "Su cuenta pasará a Revendida y dejará de estar activa."
                              : "Su cuenta sigue activa: los dos compartirán el perfil."}
                          </span>
                        </span>
                      </label>
                    )}
                  </>
                )}
              </div>
            ) : origen === "stock" ? (
              <div className="bg-well border border-edge-soft rounded-xl p-3.5 space-y-3">
                <label className="text-xs text-accent font-semibold">
                  Selecciona Matriz Disponible ({matricesDisponibles.length}):
                </label>
                {matricesDisponibles.length === 0 ? (
                  <p className="text-xs text-orange-400 mt-1">
                    No hay matrices libres en Stock para {plataforma}. Cambia al botón &quot;Proveedor&quot; arriba.
                  </p>
                ) : (
                  <select
                    value={matrizSeleccionadaId || matricesDisponibles[0]?.id || ""}
                    onChange={(e) => setMatrizSeleccionadaId(e.target.value)}
                    className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-white text-xs font-bold"
                  >
                    {matricesDisponibles.map((m) => {
                      const sig = obtenerSiguientePerfilLibre(m);
                      const esDeMateus = (m.admin_propietario || "admin") === "admin";
                      const tagOwner =
                        adminKeyActual !== "admin" && esDeMateus
                          ? ` [Stock Mateus - Fíe Bs ${obtenerPrecioFijoMarcus(plataforma, meses)}]`
                          : " [Mi Stock]";
                      return (
                        <option key={m.id} value={m.id}>
                          {m.correo}
                          {tagOwner} 👉{" "}
                          {tipoCuenta === "Cuenta Completa"
                            ? "👑 Ocupará TODA la matriz"
                            : `${sig?.nombre_perfil}`}
                        </option>
                      );
                    })}
                  </select>
                )}

                {/* SI ES SPOTIFY DESDE STOCK: PIDE CORREO DEL CLIENTE Y NOMBRE DE PERFIL DE SPOTIFY */}
                {esSpotifyActual && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-edge-soft">
                    <div>
                      <label className="text-xs text-accent font-bold">📧 Correo del Cliente *</label>
                      <input
                        type="text"
                        placeholder="cliente@gmail.com"
                        value={provCorreo}
                        onChange={(e) => setProvCorreo(e.target.value)}
                        className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-accent font-bold">👤 Nombre del Perfil en Spotify *</label>
                      <input
                        type="text"
                        placeholder="Ej: Perfil 1 o Nombre del cliente"
                        value={provPerfil}
                        onChange={(e) => setProvPerfil(e.target.value)}
                        className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-well border border-accent/40 rounded-xl p-3.5 space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-accent">
                    Proveedor Compartido
                  </label>
                  <button
                    type="button"
                    onClick={() => setModalNuevoProv(true)}
                    className="px-2.5 py-1 bg-raised text-accent border border-accent/40 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    + Nuevo Proveedor
                  </button>
                </div>

                <select
                  value={proveedorSeleccionadoId || proveedores[0]?.id || ""}
                  onChange={(e) => setProveedorSeleccionadoId(e.target.value)}
                  className="w-full bg-well border border-edge rounded-xl p-2 text-white text-xs"
                >
                  {proveedores.map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre} — 📞 {p.telefono}</option>
                  ))}
                </select>

                <textarea
                  rows={2}
                  placeholder="Pega aquí el mensaje del proveedor..."
                  value={textoProveedorCrudo}
                  onChange={(e) => procesarTextoProveedor(e.target.value)}
                  className="w-full bg-well border border-edge-soft rounded-lg p-2 text-xs text-white"
                />

                {esSpotifyInvitacionActual ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs text-accent font-bold">📧 Correo del Cliente *</label>
                      <input
                        type="text"
                        placeholder="cliente@gmail.com"
                        value={provCorreo}
                        onChange={(e) => setProvCorreo(e.target.value)}
                        className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-accent font-bold">👤 Nombre del Perfil en Spotify *</label>
                      <input
                        type="text"
                        placeholder="Ej: Mateus Spotify"
                        value={provPerfil}
                        onChange={(e) => setProvPerfil(e.target.value)}
                        className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-amber-300 font-bold">🔗 Link de Invitación de Spotify</label>
                      <input
                        type="text"
                        placeholder="https://www.spotify.com/bo/family/join/invite/..."
                        value={spotifyLinkInvitacion}
                        onChange={(e) => setSpotifyLinkInvitacion(e.target.value)}
                        className="w-full mt-1 bg-well border border-amber-400 rounded-lg p-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-amber-300 font-bold">📍 Calle / Dirección de Invitación</label>
                      <input
                        type="text"
                        placeholder="Ej: Av. Noel Kempff Mercado, Santa Cruz..."
                        value={spotifyCalleDireccion}
                        onChange={(e) => setSpotifyCalleDireccion(e.target.value)}
                        className="w-full mt-1 bg-well border border-amber-400 rounded-lg p-2 text-xs text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      placeholder="Correo *"
                      value={provCorreo}
                      onChange={(e) => setProvCorreo(e.target.value)}
                      className="bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                    />
                    {!esModoInvitacionActual && (
                      <>
                        <input
                          type="text"
                          placeholder="Contraseña"
                          value={provPassword}
                          onChange={(e) => setProvPassword(e.target.value)}
                          className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                        />
                        {tipoCuenta !== "Cuenta Completa" && (
                          <>
                            <input
                              type="text"
                              placeholder="Perfil"
                              value={provPerfil}
                              onChange={(e) => setProvPerfil(e.target.value)}
                              className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                            />
                            <input
                              type="text"
                              placeholder="PIN"
                              value={provPin}
                              onChange={(e) => setProvPin(e.target.value)}
                              className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                            />
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="bg-well border border-cyan-500/40 rounded-xl p-3 space-y-1.5">
              <label className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                <FileText className="w-4 h-4" /> 📝 Notas / Código 2FA:
              </label>
              <textarea
                rows={2}
                placeholder="Ej: Código 2FA: OCYUC3VR... | Link: https://2fa.live o cualquier nota"
                value={notasCuenta}
                onChange={(e) => setNotasCuenta(e.target.value)}
                className="w-full bg-well border border-cyan-500/40 rounded-lg p-2 text-xs text-white font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-edge-soft">
              <div>
                <label className="text-xs text-accent font-bold">
                  {origen === "revendida" ? "Monto cobrado ahora (Bs)" : tipoComprador === "subadmin" ? "A cuánto la vendió Marcus (Bs) *" : "Precio Cobrado (Bs) *"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={precioVenta}
                  onChange={(e) => {
                    setPrecioVenta(e.target.value);
                    marcarMontoManual("venta");
                  }}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-white font-bold text-xs"
                />
                {montosManuales.venta && origen !== "revendida" && (
                  <button
                    type="button"
                    onClick={() => aplicarAtajoPrecio(plataforma, tipoComprador, meses, false, { ...montosManuales, venta: false })}
                    className="mt-1 text-[11px] text-gray-400 underline cursor-pointer"
                  >
                    Precio puesto por ti. Usar el del catálogo
                  </button>
                )}
              </div>

              <div>
                <label className="text-xs text-orange-300 font-bold">
                  {tipoComprador === "subadmin" ? "Tu Costo de Proveedor (Bs)" : "Costo Proveedor / Fíe (Bs)"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder={`Fijo: Bs ${obtenerPrecioFijoMarcus(plataforma, meses)}`}
                  value={costoProveedor}
                  onChange={(e) => {
                    setCostoProveedor(e.target.value);
                    marcarMontoManual("costo");
                  }}
                  className="w-full mt-1 bg-well border border-orange-500/60 rounded-xl p-2 text-white font-bold text-xs"
                />
              </div>

              <div>
                <label className="text-xs text-accent font-bold">
                  Plan: {diasPersonalizados}d ({meses}M)
                </label>
                <div className="flex gap-1 mt-1">
                  {[1, 2, 3, 6, 12].map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => cambiarDuracionMeses(op)}
                      className={`flex-1 py-2 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                        Number(meses) === op ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
                      }`}
                    >
                      {op === 12 ? "1A" : `${op}M`}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                  <input
                    type="number"
                    min="1"
                    value={meses}
                    onChange={(e) => cambiarDuracionMeses(e.target.value)}
                    placeholder="Meses"
                    className="bg-well border border-edge rounded-lg px-2 py-1 text-xs text-white text-center"
                  />
                  <input
                    type="number"
                    min="1"
                    value={diasPersonalizados}
                    onChange={(e) => cambiarDuracionDias(e.target.value)}
                    placeholder="Días"
                    className="bg-well border border-edge focus:border-accent/60 outline-none rounded-lg px-2 py-1 text-xs text-white font-bold text-center"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-accent font-bold">Fecha ({formatearFechaDMA(fechaVenta)})</label>
                <input
                  type="date"
                  value={fechaVenta}
                  onChange={(e) => setFechaVenta(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
            </div>

            {Number(diasPersonalizados) > 30 && (
              <div className="bg-amber-950/35 border border-amber-400 rounded-2xl p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-amber-300">
                  📦 Recordatorio de Pago al Proveedor (Plan de {diasPersonalizados} días):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center justify-between bg-well p-2.5 rounded-xl border border-amber-500/40">
                    <span className="text-gray-200 font-semibold">Meses pagados HOY al proveedor:</span>
                    <input
                      type="number"
                      min="1"
                      value={mesesPagadosProv}
                      onChange={(e) => setMesesPagadosProv(e.target.value)}
                      className="w-16 bg-panel border border-amber-400 rounded-lg p-1 text-center text-white font-bold"
                    />
                  </div>
                  <div className="flex items-center justify-between bg-well p-2.5 rounded-xl border border-amber-500/40">
                    <span className="text-gray-200 font-semibold">Avisarme cada (meses):</span>
                    <input
                      type="number"
                      min="1"
                      value={cadaCuantosMesesAvisar}
                      onChange={(e) => setCadaCuantosMesesAvisar(e.target.value)}
                      className="w-16 bg-panel border border-amber-400 rounded-lg p-1 text-center text-white font-bold"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={agregarCuentaAlCombo}
              className="w-full py-2 bg-raised text-accent border border-dashed border-accent/60 rounded-xl text-xs font-semibold cursor-pointer"
            >
              + Añadir al Combo y elegir otra cuenta
            </button>

            <div className="flex gap-3 pt-2 border-t border-edge-soft">
              <button
                type="button"
                onClick={() => {
                  setModalVentaAbierto(false);
                  setCarritoCombo([]);
                }}
                className="px-5 py-2.5 bg-gray-800 rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 py-2.5 bg-accent text-black font-bold rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                {guardando ? "Registrando..." : "Confirmar Venta y Entregar Pedido"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL NUEVO REVENDEDOR */}
      {modalNuevoRev && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-[60]">
          <form onSubmit={guardarNuevoRevendedor} className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-sm w-full space-y-4">
            <h3 className="font-bold text-accent flex items-center gap-2">
              <Users className="w-5 h-5" /> Registrar Mi Revendedor
            </h3>
            <input
              type="text"
              placeholder="Nombre del Revendedor"
              value={nuevoRevNombre}
              onChange={(e) => setNuevoRevNombre(e.target.value)}
              className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Teléfono / WhatsApp"
              value={nuevoRevTelefono}
              onChange={(e) => setNuevoRevTelefono(e.target.value)}
              className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-xs text-white"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setModalNuevoRev(false)} className="flex-1 py-2 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="flex-1 py-2 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer">
                Guardar Revendedor
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL NUEVO PROVEEDOR */}
      {modalNuevoProv && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-[60]">
          <form onSubmit={guardarNuevoProveedor} className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-sm w-full space-y-4">
            <h3 className="font-bold text-accent flex items-center gap-2">
              <UserPlus className="w-5 h-5" /> Registrar Proveedor
            </h3>
            <input
              type="text"
              placeholder="Nombre del Proveedor"
              value={nuevoProvNombre}
              onChange={(e) => setNuevoProvNombre(e.target.value)}
              className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Teléfono / WhatsApp"
              value={nuevoProvTelefono}
              onChange={(e) => setNuevoProvTelefono(e.target.value)}
              className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-xs text-white"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setModalNuevoProv(false)} className="flex-1 py-2 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="flex-1 py-2 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer">
                Guardar Proveedor
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL MENSAJE DE ENTREGA */}
      {mensajeGenerado && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-accent font-bold text-base flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> ¡Pedido Listo para {mensajeGenerado.cliente}!
              </h3>
              <button onClick={() => setMensajeGenerado(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              readOnly
              rows={11}
              value={mensajeGenerado.completo}
              className="w-full bg-well border border-edge rounded-2xl p-3 text-xs text-gray-200 font-mono"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(mensajeGenerado.completo);
                  notificar("¡Mensaje copiado!");
                }}
                className="py-3 bg-raised text-accent border border-accent/50 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Mensaje
              </button>
              <button
                onClick={() => enviarWhatsappDirecto(mensajeGenerado.telefono, mensajeGenerado.completo)}
                className="py-3 bg-accent text-black rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-glow"
              >
                <Send className="w-4 h-4" /> 📲 Enviar Pedido a WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

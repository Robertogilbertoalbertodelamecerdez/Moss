"use client";
import React, { useDeferredValue, useState, useMemo } from "react";
import { matrizVigente, diasHastaFecha,
  supabase,
  PLATAFORMAS,
  formatearFechaDMA,
  obtenerFechaBoliviaISO,
  sumarDiasBoliviaISO,
  extraerFechaLocalISO
} from "@/config";
import { coincideBusqueda } from "@/utils/telefonos";
import { requiereSoporteMatriz } from "@/utils/vencimientoMatriz";
import { guardarRenovacion } from "@/utils/renovarSuscripcion";
import {
  datosDelPerfil,
  esMismaPlataforma,
  matricesParaRenovar,
  necesitaPerfilNuevo,
  perfilesLibresPara,
  perfilesParaRevender,
  soltoSuPerfil
} from "@/utils/perfilRenovacion";
import SelectorPerfilRevender from "@/components/SelectorPerfilRevender";
import Codigos2FA from "@/components/Codigos2FA";
import { extraerDatosProveedor } from "@/utils/extractorProveedor";
import { esRenovable } from "@/utils/renovables";
import { conservarDatosSpotify, esSpotify, invitacionDeCuenta } from "@/utils/spotify";
import { enlaceCodigo, MINUTOS_CODIGO } from "@/utils/enlaceCodigo";
import { liberarPerfil, liberarPerfilesDeMatriz, ocupantesDePerfil } from "@/utils/perfiles";
import { generarMensajeEntrega, generarMensajeRenovado, enviarWhatsappDirecto } from "@/utils/mensajesMoss";
import {
  Search,
  AlertTriangle,
  RefreshCcw,
  DollarSign,
  Trash2,
  RotateCcw,
  Edit3,
  Truck,
  Layers,
  X,
  MessageSquare,
  Copy,
  CheckCircle2,
  Send,
  ShieldCheck,
  FileText,
  ExternalLink,
  Check,
  MoreVertical,
  Eye,
  History,
  RefreshCw,
  KeyRound
} from "lucide-react";

const diferenciaDiasEntreFechasISO = (fechaA, fechaB) => {
  const a = extraerFechaLocalISO(fechaA);
  const b = extraerFechaLocalISO(fechaB);
  if (!a || !b || !/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) {
    return 0;
  }
  const [aa, ma, da] = a.split("-").map(Number);
  const [ab, mb, db] = b.split("-").map(Number);
  return Math.round((Date.UTC(aa, ma - 1, da) - Date.UTC(ab, mb - 1, db)) / (1000 * 60 * 60 * 24));
};

export default function ModuloDirectorio({
  busquedaInicial = "",
  esSuperAdmin = true,
  adminKeyActual = "admin",
  subAdmins = [],
  suscripciones = [],
  matrices = [],
  clientes = [],
  proveedores = [],
  revendedores = [],
  linkWhatsappMoss = "",
  plataformasList = PLATAFORMAS,
  recargarTodo,
  onVerMatriz,
  notificar
}) {
  const [vistaAdminDir, setVistaAdminDir] = useState(adminKeyActual);
  const [busqueda, setBusqueda] = useState(busquedaInicial || "");
  const [filtroPlataforma, setFiltroPlataforma] = useState("Todas");
  const [filtroProveedorId, setFiltroProveedorId] = useState("todos");
  const [filtroEstado, setFiltroEstado] = useState("todos");

  const [menuTresPuntosId, setMenuTresPuntosId] = useState(null);
  const [subDetallesModal, setSubDetallesModal] = useState(null);
  const [subHistorialRenovModal, setSubHistorialRenovModal] = useState(null);
  const [historialRenovPorSub, setHistorialRenovPorSub] = useState({});

  const [mensajeActivo, setMensajeActivo] = useState(null);
  const [confirmarEliminarDefinitivoId, setConfirmarEliminarDefinitivoId] = useState(null);

  const [subNotasModal, setSubNotasModal] = useState(null);
  const [textoNotasDirEdit, setTextoNotasDirEdit] = useState("");

  // Modal Renovar / Ampliar plan desde cualquier cuenta
  const [subRenovarDir, setSubRenovarDir] = useState(null);
  const [guardandoRenovacion, setGuardandoRenovacion] = useState(false);
  const [mesesRenovarDir, setMesesRenovarDir] = useState(1);
  const [diasRenovarDir, setDiasRenovarDir] = useState(30);
  const [precioRenovarDir, setPrecioRenovarDir] = useState("");
  const [origenRenovarDir, setOrigenRenovarDir] = useState("misma");
  const [matrizRenovarDirId, setMatrizRenovarDirId] = useState("");
  const [perfilRenovarDirId, setPerfilRenovarDirId] = useState("");
  const [perfilRevenderDirId, setPerfilRevenderDirId] = useState("");
  const [provRenovarDirId, setProvRenovarDirId] = useState("");
  const [correoRenovarProv, setCorreoRenovarProv] = useState("");
  const [passRenovarProv, setPassRenovarProv] = useState("");
  const [perfilRenovarProv, setPerfilRenovarProv] = useState("");
  const [costoRenovarProv, setCostoRenovarProv] = useState("0");

  // Modal Reemplazo (soporta 'stock', 'revendida' y 'proveedor')
  const [subReemplazo, setSubReemplazo] = useState(null);
  const [guardandoReemplazo, setGuardandoReemplazo] = useState(false);
  const [origenReemp, setOrigenReemp] = useState("stock");
  const [matrizReempId, setMatrizReempId] = useState("");
  const [perfilReempId, setPerfilReempId] = useState("");
  const [provReempId, setProvReempId] = useState("");
  const [textoCrudoReemp, setTextoCrudoReemp] = useState("");
  const [correoReemp, setCorreoReemp] = useState("");
  const [passReemp, setPassReemp] = useState("");
  const [perfilReemp, setPerfilReemp] = useState("");
  const [pinReemp, setPinReemp] = useState("");
  const [costoReemp, setCostoReemp] = useState(0);

  const [subReembolso, setSubReembolso] = useState(null);
  const [montoReembolsoCalc, setMontoReembolsoCalc] = useState(0);

  const [subEditar, setSubEditar] = useState(null);
  const [matrizNuevaEdicionId, setMatrizNuevaEdicionId] = useState("");

  const hoyISO = obtenerFechaBoliviaISO();

  const calcularDiasRestantes = (fechaCorte) => diasHastaFecha(fechaCorte, hoyISO);

  const esRenovablePlat = (nombrePlat) => esRenovable(nombrePlat, plataformasList);

  const esVentaFieDeSubAdminParaMateus = (s) => {
    const owner = s.admin_propietario || "admin";
    if (owner === "admin") return false;
    const provMoss = String(s.nombre_proveedor || "").toLowerCase().includes("moss");
    const matDeMateus =
      s.matriz_id &&
      (matrices.find((m) => m.id === s.matriz_id)?.admin_propietario || "admin") === "admin";
    return provMoss || Boolean(matDeMateus) || s.tipo_comprador === "subadmin";
  };

  const toggleCheckAvisadoEnCuenta = async (s) => {
    const nuevo = !s.avisado_renovacion;
    await supabase
      .from("suscripciones")
      .update({ avisado_renovacion: nuevo })
      .eq("id", s.id);
    await recargarTodo();
    notificar(nuevo ? "✓ Marcado como avisado" : "Check de avisado quitado");
  };

  const guardarNotasRapidasSuscripcion = async () => {
    if (!subNotasModal) return;
    await supabase
      .from("suscripciones")
      .update({ notas: textoNotasDirEdit })
      .eq("id", subNotasModal.id);

    if (subNotasModal.matriz_id) {
      await supabase
        .from("matrices_stock")
        .update({ notas: textoNotasDirEdit })
        .eq("id", subNotasModal.matriz_id);
    }

    setSubNotasModal({ ...subNotasModal, notas: textoNotasDirEdit });
    await recargarTodo();
    notificar("📝 Notas / Código 2FA guardados");
  };


  // Cuenta conseguida de un proveedor (no de una matriz propia) y no es un Fíe
  const esCuentaDeProveedor = (s) =>
    Boolean(s) && !s.matriz_id && s.origen !== "stock" && s.origen !== "revendida" && s.pagado_al_admin !== false;

  const matricesRenovar = subRenovarDir ? matricesParaRenovar(subRenovarDir, matrices, matrizVigente) : [];
  const matrizRenovarActiva = matricesRenovar.find((m) => m.id === matrizRenovarDirId);
  const perfilesRenovar = matrizRenovarActiva ? perfilesLibresPara(subRenovarDir, matrizRenovarActiva) : [];
  const opcionesRevender = subRenovarDir
    ? perfilesParaRevender(subRenovarDir, matrices, suscripciones, matrizVigente)
    : [];
  const renovarExigePerfil = Boolean(subRenovarDir) && necesitaPerfilNuevo(subRenovarDir);

  const abrirModalRenovarCuenta = (s) => {
    const sugerida = matricesParaRenovar(s, matrices, matrizVigente).find((m) => esMismaPlataforma(s, m));
    setSubRenovarDir(s);
    setMesesRenovarDir(1);
    setDiasRenovarDir(30);
    setPrecioRenovarDir(String(s.precio_venta || ""));
    const hayParaRevender = perfilesParaRevender(s, matrices, suscripciones, matrizVigente).length > 0;
    setOrigenRenovarDir(
      !necesitaPerfilNuevo(s) ? "misma" : sugerida ? "otra_matriz" : hayParaRevender ? "revender" : "proveedor"
    );
    setPerfilRevenderDirId("");
    setMatrizRenovarDirId(sugerida?.id || "");
    setPerfilRenovarDirId("");
    setProvRenovarDirId(s.proveedor_id || proveedores[0]?.id || "");
    setCorreoRenovarProv("");
    setPassRenovarProv("");
    setPerfilRenovarProv(s.nombre_perfil || "1 Dispositivo");
    setCostoRenovarProv(esCuentaDeProveedor(s) ? String(s.costo_proveedor ?? "0") : "0");
  };

  const confirmarRenovarCuentaDirectorio = async (e) => {
    e.preventDefault();
    if (!subRenovarDir || guardandoRenovacion) return;

    const diasSumar = Math.max(1, Number(diasRenovarDir || 30));
    const mesesSumar = Math.max(1, Number(mesesRenovarDir || Math.round(diasSumar / 30)));
    const fCorteLimpia = extraerFechaLocalISO(subRenovarDir.fecha_corte);
    const baseFecha = fCorteLimpia > hoyISO ? fCorteLimpia : hoyISO;
    const nuevaFechaCorte = sumarDiasBoliviaISO(diasSumar, baseFecha);
    const montoCobrado = Number(precioRenovarDir || subRenovarDir.precio_venta || 0);

    let datosUpdate = {
      precio_venta: montoCobrado,
      meses_contratados: mesesSumar,
      dias_totales: diasSumar,
      fecha_venta: hoyISO,
      fecha_corte: nuevaFechaCorte,
      creado_en: new Date().toISOString(),
      avisado_renovacion: false,
      estado: "Activa"
    };

    if (origenRenovarDir === "otra_matriz") {
      const mat = matrizRenovarActiva;
      if (!mat) return notificar("Selecciona una matriz con cupos libres", "error");
      const slot = perfilesRenovar.find((p) => p.id === perfilRenovarDirId) || perfilesRenovar[0];
      if (!slot) return notificar("Esa matriz no tiene perfiles libres", "error");

      datosUpdate = { ...datosUpdate, ...datosDelPerfil(subRenovarDir, mat, slot, "stock") };
    } else if (origenRenovarDir === "revender") {
      const elegida = opcionesRevender.find((o) => o.perfil.id === perfilRevenderDirId) || opcionesRevender[0];
      if (!elegida) return notificar("No hay perfiles para revender de esta plataforma", "error");
      datosUpdate = { ...datosUpdate, ...datosDelPerfil(subRenovarDir, elegida.matriz, elegida.perfil, "revendida") };
    } else if (origenRenovarDir === "misma" && esCuentaDeProveedor(subRenovarDir)) {
      datosUpdate = { ...datosUpdate, costo_proveedor: Number(costoRenovarProv || 0) };
    } else if (origenRenovarDir === "proveedor") {
      if (!correoRenovarProv.trim()) return notificar("Ingresa el correo del proveedor", "error");
      const provObj = proveedores.find((p) => p.id === (provRenovarDirId || proveedores[0]?.id));
      datosUpdate = {
        ...datosUpdate,
        origen: "proveedor",
        matriz_id: null,
        perfil_id: null,
        proveedor_id: provObj ? provObj.id : null,
        nombre_proveedor: provObj ? provObj.nombre : "Proveedor Externo",
        telefono_proveedor: provObj ? provObj.telefono : "",
        correo_cuenta: correoRenovarProv.trim(),
        password_cuenta: passRenovarProv.trim(),
        nombre_perfil: perfilRenovarProv.trim() || "1 Dispositivo",
        costo_proveedor: Number(costoRenovarProv || 0)
      };
    }

    setGuardandoRenovacion(true);
    try {
      const { renovada, errorBanco } = await guardarRenovacion(subRenovarDir, datosUpdate, {
        compartirPerfil: origenRenovarDir === "revender"
      });

      const registroHist = {
        fecha: new Date().toLocaleDateString("es-BO"),
        dias: diasSumar,
        nuevaCorte: formatearFechaDMA(nuevaFechaCorte),
        monto: montoCobrado
      };

      setHistorialRenovPorSub((prev) => ({
        ...prev,
        [subRenovarDir.id]: [registroHist, ...(prev[subRenovarDir.id] || [])]
      }));

      setSubRenovarDir(null);
      if (!errorBanco) setMensajeActivo(generarMensajeRenovado(
        renovada, origenRenovarDir !== "misma", enlaceCodigo(renovada, matrices)
      ));
      await recargarTodo();
      if (errorBanco) {
        return notificar("La cuenta se renovó, pero falta confirmar el registro en el banco. Revisa sus movimientos antes de volver a registrar el cobro.", "error");
      }
      notificar(`¡Renovación guardada hasta ${formatearFechaDMA(nuevaFechaCorte)}!`, "exito", false, true);
    } catch (error) {
      notificar(error.message, "error");
    } finally {
      setGuardandoRenovacion(false);
    }
  };

  const abrirMensajeDeSuscripcion = (s, tituloForzado = null) => {
    const tituloUsar =
      tituloForzado !== null
        ? tituloForzado
        : s.fue_reemplazada
        ? "REEMPLAZO DE CUENTA"
        : null;

    const esSpotifyInv =
      String(s.plataforma || "").toLowerCase().includes("spotify") &&
      (s.tipo_cuenta === "Por Invitación" ||
        String(s.plataforma || "").toLowerCase().includes("invitaci"));

    const msg = generarMensajeEntrega(
      s.nombre_cliente,
      s.telefono_cliente,
      [
        {
          plataforma: s.plataforma,
          tipoCuenta: s.tipo_cuenta || "1 Dispositivo",
          correoFinal: s.correo_cuenta,
          passFinal: s.password_cuenta,
          perfilFinal: s.nombre_perfil,
          pinFinal: s.pin_perfil,
          ...(esSpotifyInv ? invitacionDeCuenta(s, matrices) : {}),
          meses: s.meses_contratados || 1,
          diasTotales: s.dias_totales || Number(s.meses_contratados || 1) * 30,
          fechaCorte: s.fecha_corte,
          precioVenta: s.precio_venta,
          linkCodigo: enlaceCodigo(s, matrices)
        }
      ],
      linkWhatsappMoss,
      tituloUsar,
      s.tipo_comprador === "revendedor" || s.tipo_comprador === "subadmin"
    );
    setMensajeActivo(msg);
  };

  const listarMatricesReemplazo = (suscripcion, origen) => {
    if (!suscripcion || origen === "proveedor") return [];
    const fechaReferencia = extraerFechaLocalISO(suscripcion.fecha_corte) || hoyISO;
    const plataforma = String(suscripcion.plataforma || "").trim().toLowerCase();
    return matrices
      .filter((matriz) => {
        if (matriz.en_papelera || !matrizVigente(matriz) || matriz.id === suscripcion.matriz_id) return false;
        if (String(matriz.plataforma || "").trim().toLowerCase() !== plataforma) return false;
        const estado = String(matriz.estado || "Activa").trim().toLowerCase();
        if (estado !== "activa" && estado !== "disponible") return false;
        const perfiles = matriz.perfiles_matriz || [];
        if (suscripcion.perfil_id && perfiles.some((perfil) => perfil.id === suscripcion.perfil_id)) return false;
        return perfiles.some((perfil) => !perfil.caido && (origen === "revendida" || !perfil.ocupado));
      })
      .sort((a, b) =>
        Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaReferencia)) -
        Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaReferencia))
      );
  };
  const matricesOrdenadasParaReemplazo = listarMatricesReemplazo(subReemplazo, origenReemp);
  const matrizReempActiva = matricesOrdenadasParaReemplazo.find((matriz) => matriz.id === matrizReempId);

  const seleccionarMatrizReemplazo = (matriz) => {
    setMatrizReempId(matriz?.id || "");
    setPerfilReempId(matriz?.perfiles_matriz?.find((perfil) => !perfil.caido)?.id || "");
  };

  const cambiarOrigenReemplazo = (origen) => {
    setOrigenReemp(origen);
    seleccionarMatrizReemplazo(listarMatricesReemplazo(subReemplazo, origen)[0]);
  };

  const abrirModalReemplazo = (s) => {
    const primera = listarMatricesReemplazo(s, "stock")[0];
    setSubReemplazo(s);
    setOrigenReemp(primera ? "stock" : "proveedor");
    seleccionarMatrizReemplazo(primera);
    setProvReempId(s.proveedor_id || proveedores[0]?.id || "");
    setTextoCrudoReemp("");
    setCorreoReemp("");
    setPassReemp("");
    setPerfilReemp(s.nombre_perfil || "1 Dispositivo");
    setPinReemp("");
    setCostoReemp(0);
  };

  const procesarTextoProveedorReemplazo = (texto) => {
    setTextoCrudoReemp(texto);
    const ext = extraerDatosProveedor(texto);
    if (ext.correo) setCorreoReemp(ext.correo);
    if (ext.password) setPassReemp(ext.password);
    if (ext.perfil) setPerfilReemp(ext.perfil);
    if (ext.pin) setPinReemp(ext.pin);
    notificar("Datos extraídos para el reemplazo");
  };

  const ejecutarReemplazo = async (e) => {
    e.preventDefault();
    if (!subReemplazo || guardandoReemplazo) return;

    const estabaCaida = subReemplazo.estado === "Caida";
    let nuevosDatos = {
      estado: "Activa",
      fue_reemplazada: true,
      fecha_corte: subReemplazo.fecha_corte,
      fecha_venta: subReemplazo.fecha_venta,
      dias_totales: subReemplazo.dias_totales,
      meses_contratados: subReemplazo.meses_contratados,
      precio_venta: subReemplazo.precio_venta,
      nombre_cliente: subReemplazo.nombre_cliente,
      telefono_cliente: subReemplazo.telefono_cliente,
      nombre_cliente_final: subReemplazo.nombre_cliente_final,
      telefono_cliente_final: subReemplazo.telefono_cliente_final
    };

    if (origenReemp === "stock" || origenReemp === "revendida") {
      const mat = matrizReempActiva;
      if (!mat) return notificar("Selecciona una matriz vigente para el reemplazo", "error");

      const todosPerfiles = (mat.perfiles_matriz || []).filter((perfil) => !perfil.caido).sort(
        (a, b) =>
          a.es_extra_final !== b.es_extra_final
            ? a.es_extra_final
              ? 1
              : -1
            : a.numero_slot - b.numero_slot
      );
      const libres = todosPerfiles.filter((p) => !p.ocupado && !p.caido);

      const slot =
        origenReemp === "revendida"
          ? todosPerfiles.find((p) => p.id === perfilReempId)
          : libres[0];

      if (!slot) return notificar("Selecciona un perfil válido en esa matriz", "error");

      nuevosDatos = {
        ...nuevosDatos,
        origen: origenReemp === "revendida" ? "revendida" : "stock",
        matriz_id: mat.id,
        perfil_id: slot.id,
        proveedor_id: mat.proveedor_id || null,
        nombre_proveedor: mat.nombre_proveedor || null,
        telefono_proveedor: mat.telefono_proveedor || null,
        ...conservarDatosSpotify(subReemplazo, mat, {
          correo_cuenta: mat.correo,
          password_cuenta: mat.password,
          nombre_perfil: slot.nombre_perfil,
          pin_perfil: slot.pin
        })
      };
    } else {
      if (!correoReemp.trim()) return notificar("Ingresa el nuevo correo de reemplazo", "error");

      const provObj = proveedores.find((p) => p.id === (provReempId || proveedores[0]?.id));
      nuevosDatos = {
        ...nuevosDatos,
        origen: "proveedor",
        matriz_id: null,
        perfil_id: null,
        proveedor_id: provObj ? provObj.id : subReemplazo.proveedor_id,
        nombre_proveedor: provObj ? provObj.nombre : subReemplazo.nombre_proveedor,
        telefono_proveedor: provObj ? provObj.telefono : subReemplazo.telefono_proveedor,
        correo_cuenta: correoReemp.trim(),
        password_cuenta: passReemp.trim(),
        nombre_perfil: perfilReemp.trim() || subReemplazo.nombre_perfil || "1 Dispositivo",
        pin_perfil: pinReemp.trim()
      };
    }

    setGuardandoReemplazo(true);
    try {
      const { data: actualizada, error } = await supabase
        .from("suscripciones")
        .update(nuevosDatos)
        .eq("id", subReemplazo.id)
        .select()
        .single();

      if (error) return notificar("Error al reemplazar: " + error.message, "error");

      setSubReemplazo(null);
      abrirMensajeDeSuscripcion(actualizada, "REEMPLAZO DE CUENTA");

      const [ocupado] = await Promise.all([
        nuevosDatos.perfil_id
          ? supabase.from("perfiles_matriz").update({ ocupado: true, caido: false }).eq("id", nuevosDatos.perfil_id)
          : null,
        subReemplazo.perfil_id && subReemplazo.perfil_id !== nuevosDatos.perfil_id
          ? liberarPerfil(subReemplazo.perfil_id, subReemplazo.id, estabaCaida ? { caido: true } : {})
          : null
      ]);
      await recargarTodo();
      if (ocupado?.error) {
        return notificar("El reemplazo se guardó. Revisa la ocupación de los perfiles en Stock.", "error");
      }
      notificar("¡Reemplazo guardado conservando su vencimiento!");
    } catch {
      notificar("No se pudo confirmar el reemplazo. Revisa la cuenta en Directorio.", "error");
    } finally {
      setGuardandoReemplazo(false);
    }
  };

  const abrirModalReembolso = (s) => {
    const diasRest = Math.max(0, calcularDiasRestantes(s.fecha_corte));
    const diasContratados = Number(s.dias_totales || 30);
    setSubReembolso(s);
    setMontoReembolsoCalc(((Number(s.precio_venta) / diasContratados) * diasRest).toFixed(2));
  };

  const ejecutarReembolsoConfirmado = async () => {
    if (!subReembolso) return;
    if (subReembolso.perfil_id) {
      await liberarPerfil(subReembolso.perfil_id, subReembolso.id);
    }
    await supabase.from("suscripciones").update({ estado: "Reembolsada", perfil_id: null }).eq("id", subReembolso.id);
    await supabase.from("movimientos_yolo").insert([
      {
        admin_propietario: subReembolso.admin_propietario || adminKeyActual,
        tipo: "Reembolso",
        monto: -Math.abs(Number(montoReembolsoCalc)),
        afecta_ganancia_neta: true,
        descripcion: `Reembolso a ${subReembolso.nombre_cliente}`,
        referencia_id: subReembolso.id
      }
    ]);
    setSubReembolso(null);
    await recargarTodo();
    notificar(`Reembolso de Bs ${montoReembolsoCalc} aplicado`);
  };

  const cancelarReembolso = async (s) => {
    await supabase.from("movimientos_yolo").delete().eq("referencia_id", s.id).eq("tipo", "Reembolso");
    await supabase.from("suscripciones").update({ estado: "Activa" }).eq("id", s.id);
    await recargarTodo();
    notificar("Reembolso cancelado");
  };

  const cambiarPlataformaEnEdicion = (plataforma) => {
    setSubEditar({ ...subEditar, plataforma });
    const matrizElegida = matrices.find((m) => m.id === matrizNuevaEdicionId);
    if (matrizElegida && matrizElegida.plataforma !== plataforma) setMatrizNuevaEdicionId("");
  };

  const elegirMatrizEnEdicion = (matrizId) => {
    setMatrizNuevaEdicionId(matrizId);
    const matrizElegida = matrices.find((m) => m.id === matrizId);
    if (matrizElegida) setSubEditar({ ...subEditar, plataforma: matrizElegida.plataforma });
  };

  const matrizActualEdicion = subEditar?.matriz_id
    ? matrices.find((m) => m.id === subEditar.matriz_id)
    : null;

  const actualizarMesesEnEdicion = (cantMeses) => {
    const m = Math.max(1, Number(cantMeses || 1));
    const d = m === 12 ? 365 : m * 30;
    const baseVenta = subEditar.fecha_venta || new Date().toISOString().split("T")[0];
    const nuevaCorte = sumarDiasBoliviaISO(d, baseVenta);
    const mesesProv = m > 1 ? Number(subEditar.meses_pagados_proveedor || 1) : 1;
    const nuevaRenovProv = sumarDiasBoliviaISO(mesesProv * 30, baseVenta);

    setSubEditar({
      ...subEditar,
      meses_contratados: m,
      dias_totales: d,
      fecha_corte: nuevaCorte,
      meses_pagados_proveedor: mesesProv,
      fecha_renovacion_proveedor: nuevaRenovProv
    });
  };

  const actualizarDiasEnEdicion = (cantDias) => {
    const d = Math.max(1, Number(cantDias || 30));
    const mAprox = Math.max(1, Math.round(d / 30));
    const baseVenta = subEditar.fecha_venta || new Date().toISOString().split("T")[0];
    const nuevaCorte = sumarDiasBoliviaISO(d, baseVenta);

    setSubEditar({
      ...subEditar,
      dias_totales: d,
      meses_contratados: mAprox,
      fecha_corte: nuevaCorte
    });
  };

  const matricesPorId = new Map(matrices.map((matriz) => [matriz.id, matriz]));
  const matricesPorPerfil = new Map(
    matrices.flatMap((matriz) => (matriz.perfiles_matriz || []).map((perfil) => [perfil.id, matriz]))
  );
  const buscarMatriz = (suscripcion) =>
    (suscripcion.matriz_id ? matricesPorId.get(suscripcion.matriz_id) : matricesPorPerfil.get(suscripcion.perfil_id)) || null;
  const necesitaSoporte = (suscripcion) => requiereSoporteMatriz(suscripcion, buscarMatriz(suscripcion), hoyISO);

  // El campo de texto responde al instante y la lista se actualiza detrás
  const busquedaLista = useDeferredValue(busqueda).trim();
  const esDeEstaVista = (s) => {
      const owner = s.admin_propietario || "admin";
      const vinculadaAMateus = esVentaFieDeSubAdminParaMateus(s);

      if (esSuperAdmin) {
        if (vistaAdminDir === "admin") {
          if (owner !== "admin" && !(vinculadaAMateus && subAdmins.some((sa) => sa.id === owner))) return false;
        } else {
          if (owner !== vistaAdminDir) return false;
        }
      } else {
        if (owner !== adminKeyActual) return false;
      }
      return true;
  };
  const coincideConTexto = (s) => {
    const matriz = buscarMatriz(s);
    return coincideBusqueda(busquedaLista, [
      s.nombre_cliente, s.nombre_cliente_final, s.correo_cuenta, s.nombre_perfil, s.pin_perfil, s.plataforma,
      s.notas, matriz?.notas, s.nombre_proveedor, matriz?.nombre_proveedor
    ], [s.telefono_cliente, s.telefono_cliente_final]);
  };
  const encontradas = suscripciones.filter((s) => esDeEstaVista(s) && (!busquedaLista || coincideConTexto(s)));

  const suscripcionesFiltradas = encontradas
    .filter((s) => {
      const vinculadaAMateus = esVentaFieDeSubAdminParaMateus(s);

      if (filtroEstado === "papelera") {
        if (!s.en_papelera) return false;
      } else {
        if (s.en_papelera) return false;
      }

      if (filtroPlataforma !== "Todas" && s.plataforma !== filtroPlataforma) return false;

      if (filtroProveedorId !== "todos") {
        const provObj = proveedores.find((pr) => pr.id === filtroProveedorId);
        const matAsociada = s.matriz_id ? matrices.find((m) => m.id === s.matriz_id) : null;
        const provIdReal = s.proveedor_id || matAsociada?.proveedor_id || "";
        const provNombreReal = (s.nombre_proveedor || matAsociada?.nombre_proveedor || "").toLowerCase();
        const coincideProv =
          provIdReal === filtroProveedorId ||
          (provObj && provNombreReal === provObj.nombre.toLowerCase());
        if (!coincideProv) return false;
      }

      const dias = calcularDiasRestantes(s.fecha_corte);
      if (filtroEstado === "vence_hoy" && dias !== 0) return false;
      if (filtroEstado === "vence_1d" && dias !== 1) return false;
      if (filtroEstado === "vence_3" && (dias > 3 || dias < 0)) return false;
      if (filtroEstado === "vencidos" && dias >= 0) return false;
      if (filtroEstado === "soporte_matriz" && !necesitaSoporte(s)) return false;
      if (filtroEstado === "caidos" && s.estado !== "Caida") return false;
      if (filtroEstado === "revendedores" && s.tipo_comprador !== "revendedor" && !vinculadaAMateus) return false;
      if (filtroEstado === "reembolsados" && s.estado !== "Reembolsada") return false;
      return true;
    })
    .sort((a, b) => {
      const soportePrimero = Number(necesitaSoporte(b)) - Number(necesitaSoporte(a));
      if (soportePrimero) return soportePrimero;
      const aVencida = calcularDiasRestantes(a.fecha_corte) < 0 ? 1 : 0;
      const bVencida = calcularDiasRestantes(b.fecha_corte) < 0 ? 1 : 0;
      if (aVencida !== bVencida) return aVencida - bVencida;
      return String(b.creado_en || "").localeCompare(String(a.creado_en || ""));
    });

  // Lo que sí coincide con el texto pero queda tapado por un filtro puesto o está en la papelera
  const enPapelera = busquedaLista ? encontradas.filter((s) => s.en_papelera).length : 0;
  const ocultasPapelera = filtroEstado === "papelera" ? 0 : enPapelera;
  const ocultasFiltros = busquedaLista
    ? encontradas.length - enPapelera - (filtroEstado === "papelera" ? 0 : suscripcionesFiltradas.length)
    : 0;
  const quitarFiltros = (estado) => {
    setFiltroPlataforma("Todas");
    setFiltroProveedorId("todos");
    setFiltroEstado(estado);
  };

  const toggleCaido = async (s) => {
    const nuevo = s.estado === "Caida" ? "Activa" : "Caida";
    await supabase.from("suscripciones").update({ estado: nuevo }).eq("id", s.id);
    if (s.perfil_id) {
      await supabase.from("perfiles_matriz").update({ caido: nuevo === "Caida" }).eq("id", s.perfil_id);
    }
    await recargarTodo();
    notificar(nuevo === "Caida" ? "Cuenta marcada como Caída" : "Cuenta reactivada");
  };

  const guardarEdicionManual = async (e) => {
    e.preventDefault();
    const estabaCaida = subEditar.estado === "Caida";
    const diasFinal = Number(subEditar.dias_totales || 30);
    const mesesFinal = Number(subEditar.meses_contratados || Math.max(1, Math.round(diasFinal / 30)));
    const mesesPagProv = diasFinal > 30 ? Number(subEditar.meses_pagados_proveedor || 1) : mesesFinal;
    const cadaCuantosAvisar = diasFinal > 30 ? Number(subEditar.cada_cuantos_meses_avisar_prov || 1) : 1;
    const fechaRenovProv =
      diasFinal > 30
        ? subEditar.fecha_renovacion_proveedor ||
          sumarDiasBoliviaISO(mesesPagProv * 30, subEditar.fecha_venta)
        : subEditar.fecha_corte;

    const nuevoPrecioCobrado = Number(subEditar.precio_venta ?? 0);
    const nuevoCostoProvOFie = Number(subEditar.costo_proveedor ?? 0);

    let payload = {
      plataforma: subEditar.plataforma,
      tipo_cuenta: subEditar.tipo_cuenta || "1 Dispositivo",
      nombre_cliente: subEditar.nombre_cliente,
      telefono_cliente: subEditar.telefono_cliente,
      correo_cuenta: subEditar.correo_cuenta,
      password_cuenta: subEditar.password_cuenta,
      nombre_perfil: subEditar.nombre_perfil,
      pin_perfil: subEditar.pin_perfil,
      notas: subEditar.notas || "",
      precio_venta: nuevoPrecioCobrado,
      costo_proveedor: nuevoCostoProvOFie,
      meses_contratados: mesesFinal,
      dias_totales: diasFinal,
      meses_pagados_proveedor: mesesPagProv,
      cada_cuantos_meses_avisar_prov: cadaCuantosAvisar,
      fecha_renovacion_proveedor: fechaRenovProv,
      fecha_venta: subEditar.fecha_venta,
      fecha_corte: subEditar.fecha_corte,
      origen: subEditar.origen,
      proveedor_id: subEditar.proveedor_id || null,
      nombre_proveedor: subEditar.nombre_proveedor || null,
      telefono_proveedor: subEditar.telefono_proveedor || null
    };

    if (subEditar.origen === "stock" && matrizNuevaEdicionId) {
      const mat = matrices.find((m) => m.id === matrizNuevaEdicionId);
      if (!mat) return notificar("Selecciona una matriz válida", "error");
      const libres = (mat.perfiles_matriz || []).filter((p) => !p.ocupado && !p.caido);
      const slot = libres[0];
      if (!slot) return notificar("Esa matriz no tiene cupos libres", "error");

      if (subEditar.perfil_id) {
        // Si estaba caída queda marcada; si no, se respeta la marca que ya tenía el perfil
        await liberarPerfil(subEditar.perfil_id, subEditar.id, estabaCaida ? { caido: true } : {});
      }
      await supabase.from("perfiles_matriz").update({ ocupado: true, caido: false }).eq("id", slot.id);

      payload = {
        ...payload,
        plataforma: mat.plataforma,
        matriz_id: mat.id,
        perfil_id: slot.id,
        ...conservarDatosSpotify(subEditar, mat, {
          correo_cuenta: mat.correo,
          password_cuenta: mat.password,
          nombre_perfil: slot.nombre_perfil,
          pin_perfil: slot.pin
        })
      };
    } else if (subEditar.perfil_id) {
      await supabase
        .from("perfiles_matriz")
        .update({
          // En Spotify el nombre es del cliente: el cupo conserva el suyo
          ...(esSpotify(subEditar.plataforma) ? {} : { nombre_perfil: subEditar.nombre_perfil || "Perfil 1" }),
          pin: subEditar.pin_perfil || ""
        })
        .eq("id", subEditar.perfil_id);
    }

    const { data: editada } = await supabase
      .from("suscripciones")
      .update(payload)
      .eq("id", subEditar.id)
      .select()
      .single();

    await supabase
      .from("movimientos_yolo")
      .update({ monto: Math.abs(nuevoPrecioCobrado) })
      .eq("referencia_id", subEditar.id)
      .eq("tipo", "Ingreso Venta");

    // Si se corrigió la plataforma, el banco y los cobros pendientes muestran el nombre nuevo
    const plataformaAnterior = subEditar.plataformaOriginal;
    if (editada && plataformaAnterior && plataformaAnterior !== editada.plataforma) {
      const [movs, avisos] = await Promise.all([
        supabase.from("movimientos_yolo").select("id, descripcion").eq("referencia_id", subEditar.id),
        supabase.from("notificaciones_sistema").select("id, titulo").eq("suscripcion_id", subEditar.id).eq("pagado", false)
      ]);
      const corregir = (tabla, campo, filas) =>
        (filas || [])
          .filter((fila) => String(fila[campo] || "").includes(plataformaAnterior))
          .map((fila) =>
            supabase
              .from(tabla)
              .update({ [campo]: fila[campo].replace(plataformaAnterior, () => editada.plataforma) })
              .eq("id", fila.id)
          );
      await Promise.all([
        ...corregir("movimientos_yolo", "descripcion", movs.data),
        ...corregir("notificaciones_sistema", "titulo", avisos.data)
      ]);
    }

    setSubEditar(null);
    setMatrizNuevaEdicionId("");
    await recargarTodo();
    notificar("¡Datos actualizados!");
    if (editada) abrirMensajeDeSuscripcion(editada);
  };

  const enviarAPapelera = async (s) => {
    const { error } = await supabase.from("suscripciones")
      .update({ en_papelera: true, perfil_id: null }).eq("id", s.id).select("id").single();
    if (error) return notificar("No se pudo enviar la cuenta a la papelera.", "error");

    if (s.tipo_cuenta === "Cuenta Completa" && s.matriz_id) {
      await liberarPerfilesDeMatriz(s.matriz_id, s.id);
    } else if (s.perfil_id) {
      await liberarPerfil(s.perfil_id, s.id);
    }
    await supabase.from("movimientos_yolo").delete().eq("referencia_id", s.id);
    await recargarTodo();
    notificar("Cuenta enviada a la papelera");
  };

  const recuperarCuentaDePapelera = async (s) => {
    await supabase
      .from("suscripciones")
      .update({
        en_papelera: false,
        estado: "Activa",
        creado_en: new Date().toISOString()
      })
      .eq("id", s.id);

    if (Number(s.precio_venta) > 0 && !(s.tipo_comprador === "revendedor" && s.pagado_al_admin === false)) {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: s.admin_propietario || adminKeyActual,
          tipo: "Ingreso Venta",
          monto: Math.abs(Number(s.precio_venta)),
          afecta_ganancia_neta: true,
          descripcion: `Cuenta recuperada de papelera: ${s.plataforma} (${s.nombre_cliente})`,
          referencia_id: s.id
        }
      ]);
    }

    await recargarTodo();
    notificar("♻️ ¡Cuenta recuperada de la papelera!");
  };

  const eliminarParaSiempreConfirmado = async (s) => {
    await supabase.from("movimientos_yolo").delete().eq("referencia_id", s.id);
    await supabase.from("notificaciones_sistema").delete().eq("suscripcion_id", s.id);
    const { error } = await supabase.from("suscripciones").delete().eq("id", s.id).select("id").single();
    if (error) {
      await recargarTodo();
      return notificar("No se pudo eliminar la cuenta definitivamente.", "error");
    }
    setConfirmarEliminarDefinitivoId(null);
    await recargarTodo();
    notificar("🗑️ Cuenta eliminada para siempre.");
  };

  return (
    <div className="space-y-5">
      {esSuperAdmin && subAdmins.length > 0 && (
        <div className="bg-panel border border-edge-soft rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-accent" /> Apartado de Directorio:
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setVistaAdminDir("admin")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                vistaAdminDir === "admin"
                  ? "bg-accent text-black border-accent"
                  : "bg-well text-gray-300 border-edge"
              }`}
            >
              📦 Mi Directorio + Ventas al Fíe de Marcus
            </button>
            {subAdmins.map((sa) => (
              <button
                key={sa.id}
                type="button"
                onClick={() => setVistaAdminDir(sa.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  vistaAdminDir === sa.id
                    ? "bg-amber-400 text-black border-amber-400"
                    : "bg-well text-amber-300 border-amber-500/40"
                }`}
              >
                🤝 Todo el Directorio de {sa.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-panel border border-edge-soft rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-accent absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar por teléfono, cliente, correo, PIN, código 2FA o proveedor..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full bg-well border border-edge rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white"
            />
          </div>

          <select
            value={filtroPlataforma}
            onChange={(e) => setFiltroPlataforma(e.target.value)}
            className="bg-well border border-edge rounded-xl px-3 py-2 text-xs text-white font-bold"
          >
            <option value="Todas">📺 Todas las Plataformas</option>
            {plataformasList.map((p) => (
              <option key={p.nombre} value={p.nombre}>{p.nombre}</option>
            ))}
          </select>

          <select
            value={filtroProveedorId}
            onChange={(e) => setFiltroProveedorId(e.target.value)}
            className="bg-well border border-accent/60 rounded-xl px-3 py-2 text-xs text-accent font-bold"
          >
            <option value="todos">🚚 Todos los Proveedores</option>
            {proveedores.map((pr) => (
              <option key={pr.id} value={pr.id}>
                🚚 {pr.nombre} ({pr.telefono})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "todos", label: `Todos (${suscripcionesFiltradas.length})` },
            { id: "vence_hoy", label: "• Hoy" },
            { id: "vence_1d", label: "• 1 día" },
            { id: "vence_3", label: "• Por vencer (≤ 3d)" },
            { id: "vencidos", label: "• Vencidos" },
            { id: "caidos", label: "• Caídos" },
            { id: "soporte_matriz", label: "Soporte por matriz vencida" },
            { id: "revendedores", label: "🤝 Revendedores y Fíe" },
            { id: "reembolsados", label: "Reembolsados" },
            { id: "papelera", label: "🗑️ Papelera" }
          ].map((b) => (
            <button
              key={b.id}
              onClick={() => setFiltroEstado(b.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                filtroEstado === b.id
                  ? "bg-accent text-black border-accent"
                  : "bg-well text-gray-300 border-edge"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {busquedaLista && (ocultasFiltros > 0 || ocultasPapelera > 0 || suscripcionesFiltradas.length === 0) && (
        <div role="status" className="bg-panel border border-edge-soft rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs text-gray-300">
          <span>
            {suscripcionesFiltradas.length === 0
              ? `Nada con “${busquedaLista}” en esta vista.`
              : "Hay más resultados que no se ven."}
          </span>
          {ocultasFiltros > 0 && (
            <button type="button" onClick={() => quitarFiltros("todos")} className="px-3 py-1.5 rounded-xl bg-accent text-black font-bold cursor-pointer">
              Ver {ocultasFiltros} fuera de tus filtros
            </button>
          )}
          {ocultasPapelera > 0 && (
            <button type="button" onClick={() => quitarFiltros("papelera")} className="px-3 py-1.5 rounded-xl border border-edge font-bold cursor-pointer">
              Ver {ocultasPapelera} en la Papelera
            </button>
          )}
        </div>
      )}

      <div className="space-y-3">
        {suscripcionesFiltradas.map((s) => {
          const dias = calcularDiasRestantes(s.fecha_corte);
          const estaVencida = dias < 0 && s.estado === "Activa";
          const diasPlan = s.dias_totales || Number(s.meses_contratados || 1) * 30;
          const matrizAlbergadora = buscarMatriz(s);
          const soporteMatriz = necesitaSoporte(s);
          const nombreProveedorReal =
            s.nombre_proveedor ||
            matrizAlbergadora?.nombre_proveedor ||
            (s.proveedor_id ? proveedores.find((pr) => pr.id === s.proveedor_id)?.nombre : null) ||
            "Sin asignar";

          const notasEfectivas = s.notas || matrizAlbergadora?.notas || "";
          const esFieDeSubAdmin = esVentaFieDeSubAdminParaMateus(s);
          const subAdminObj = esFieDeSubAdmin
            ? subAdmins.find((sa) => sa.id === s.admin_propietario)
            : null;

          const gananciaNetaDeMarcusEnEsta =
            Number(s.precio_venta || 0) - Number(s.costo_proveedor || 0);

          const menuAbierto = menuTresPuntosId === s.id;
          // Reemplazo solo para cuentas caídas que aún no cumplen su tiempo
          const puedeDarReemplazo = soporteMatriz || (s.estado === "Caida" && dias > 0);
          const puedeRenovarEsta = !soporteMatriz && esRenovablePlat(s.plataforma) &&
            (s.estado === "Activa" || soltoSuPerfil(s));

          return (
            <div
              key={s.id}
              className={`relative border rounded-2xl p-4 space-y-3 ${
                soporteMatriz
                  ? "bg-sky-950/35 border-sky-400/70"
                  : estaVencida
                  ? "bg-gray-900/75 border-gray-700 opacity-75"
                  : s.estado === "Caida"
                  ? "bg-panel border border-red-500 bg-red-950/15"
                  : esFieDeSubAdmin
                  ? "bg-panel border border-amber-400/70"
                  : "bg-panel border-edge-soft"
              }`}
            >
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-accent/20 text-accent">
                      {s.plataforma}
                    </span>
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-800 text-gray-300">
                      ⏳ Plan: {diasPlan} días
                    </span>
                    {soporteMatriz && (
                      <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-sky-500/20 text-sky-200">
                        Matriz vencida {formatearFechaDMA(matrizAlbergadora.fecha_corte_matriz)} · Plan vigente
                      </span>
                    )}
                    {estaVencida && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-700 text-gray-200">
                        Vencida
                      </span>
                    )}

                    {esFieDeSubAdmin ? (
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-amber-400 text-black">
                        👑 Fíe {subAdminObj?.nombre || "Marcus"}: Costo Bs {Number(s.costo_proveedor || 0).toFixed(1)} · Cobró Bs {s.precio_venta} (Ganancia: Bs {gananciaNetaDeMarcusEnEsta.toFixed(1)})
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-raised text-accent border border-accent/40">
                        💰 Cobrado: Bs {s.precio_venta}
                      </span>
                    )}

                    {s.origen === "stock" || s.origen === "revendida" || matrizAlbergadora ? (
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-raised border border-accent/40 text-gray-200 flex items-center gap-1">
                        <Layers className="w-3 h-3 text-accent" />
                        {s.origen === "revendida" ? "Revendida:" : "Matriz:"}{" "}
                        <b className="text-white font-mono">{matrizAlbergadora?.correo || s.correo_cuenta}</b>
                        <span className="text-accent ml-1">(Prov: {nombreProveedorReal})</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-raised border border-edge text-gray-200 flex items-center gap-1">
                        <Truck className="w-3 h-3 text-accent" />
                        Proveedor: <b className="text-accent">{nombreProveedorReal}</b>
                      </span>
                    )}

                    {soltoSuPerfil(s) && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-700 text-gray-200">
                        {s.estado === "No Renovo" ? "No renovó" : s.estado} · Sin perfil
                      </span>
                    )}
                    {s.fue_reemplazada && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-400 text-black">
                        🔄 Reemplazada
                      </span>
                    )}
                    {s.estado === "Caida" && (
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-red-600 text-white">
                        ⚠️ CAÍDA
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-base pt-0.5">
                    {s.nombre_cliente} · <span className="text-accent font-mono">{s.telefono_cliente}</span>
                    {s.tipo_comprador === "revendedor" && s.nombre_cliente_final && (
                      <span className="text-xs text-purple-300 ml-2">
                        👉 Cliente Final: <b>{s.nombre_cliente_final}</b> ({s.telefono_cliente_final || "S/N"})
                      </span>
                    )}
                  </h3>

                  <p className="text-xs text-gray-300">
                    Correo: <span className="font-mono text-white">{s.correo_cuenta}</span>
                    {s.password_cuenta && !String(s.password_cuenta).startsWith("http") ? (
                      <> | Clave: <span className="font-mono text-accent">{s.password_cuenta}</span></>
                    ) : null}
                    {s.nombre_perfil ? (
                      <> | 👤 <b className="text-white">{s.nombre_perfil}</b></>
                    ) : null}
                    {s.pin_perfil && !String(s.plataforma || "").toLowerCase().includes("spotify") ? (
                      <> | 📌 PIN: <b className="text-accent font-mono">{s.pin_perfil}</b></>
                    ) : null}
                  </p>
                </div>

                <div className="text-right space-y-0.5">
                  <p className={`text-xs font-bold ${dias < 0 ? "text-gray-400" : dias <= 1 ? "text-orange-400" : "text-gray-300"}`}>
                    {dias < 0 ? `Venció hace ${Math.abs(dias)}d` : dias === 0 ? "• Hoy" : dias === 1 ? "• 1 día" : `Quedan ${dias}d`}
                  </p>
                  <p className="text-xs text-gray-400">
                    Corte: <b className="text-gray-200">{formatearFechaDMA(s.fecha_corte)}</b>
                  </p>
                </div>
              </div>

              {s.en_papelera ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-edge-soft">
                  <button
                    type="button"
                    onClick={() => recuperarCuentaDePapelera(s)}
                    className="px-4 py-2 bg-accent hover:bg-accent-strong text-black rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> ♻️ Recuperar Cuenta
                  </button>

                  {confirmarEliminarDefinitivoId === s.id ? (
                    <div className="flex items-center gap-2 bg-red-950/90 border border-red-500 px-3 py-1.5 rounded-xl">
                      <span className="text-xs font-bold text-red-200">
                        ¿Estás seguro de eliminarla para siempre?
                      </span>
                      <button
                        type="button"
                        onClick={() => eliminarParaSiempreConfirmado(s)}
                        className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Sí, eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmarEliminarDefinitivoId(null)}
                        className="px-3 py-1 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmarEliminarDefinitivoId(s.id)}
                      className="px-4 py-2 bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-600/60 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" /> 🗑️ Eliminar para Siempre
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-edge-soft">
                  <button
                    onClick={() => abrirMensajeDeSuscripcion(s)}
                    className="px-3 py-1.5 bg-accent text-black rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />{" "}
                    {s.fue_reemplazada ? "Ver Reemplazo / WhatsApp" : "Entregar / WhatsApp"}
                  </button>

                  {s.estado === "Activa" && enlaceCodigo(s, matrices) && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(enlaceCodigo(s, matrices));
                          notificar("Enlace del código 2FA copiado");
                        } catch {
                          notificar("No se pudo copiar el enlace.", "error");
                        }
                      }}
                      className="px-3 py-1.5 bg-raised text-cyan-300 border border-cyan-500/50 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Enlace 2FA
                    </button>
                  )}
                  {s.estado === "Activa" && s.codigo_inicio && (
                    <button
                      type="button"
                      onClick={async () => {
                        const { error } = await supabase.from("suscripciones")
                          .update({ codigo_inicio: null, codigo_pedido_en: null }).eq("id", s.id);
                        if (error) return notificar("No se pudo dar más tiempo.", "error");
                        await recargarTodo(["suscripciones"]);
                        notificar(`Listo: ya puede usar el mismo enlace ${MINUTOS_CODIGO} minutos más.`);
                      }}
                      className="px-3 py-1.5 bg-raised text-cyan-300 border border-cyan-500/50 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Dar {MINUTOS_CODIGO} min de código
                    </button>
                  )}

                  {onVerMatriz && matrizAlbergadora &&
                    (esSuperAdmin || (matrizAlbergadora.admin_propietario || "admin") === adminKeyActual) && (
                    <button
                      type="button"
                      onClick={() => onVerMatriz(matrizAlbergadora)}
                      className="px-3 py-1.5 bg-raised text-accent border border-accent/50 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" /> Ver matriz
                    </button>
                  )}

                  {soporteMatriz && (
                    <button
                      type="button"
                      onClick={() => abrirModalReemplazo(s)}
                      className="px-3 py-1.5 bg-sky-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCcw className="w-3.5 h-3.5" /> Dar soporte
                    </button>
                  )}

                  {puedeRenovarEsta && (
                    <button
                      type="button"
                      onClick={() => abrirModalRenovarCuenta(s)}
                      className="px-3 py-1.5 bg-raised hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-400/60 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Renovar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleCheckAvisadoEnCuenta(s)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer border transition ${
                      s.avisado_renovacion
                        ? "bg-emerald-500 text-black border-emerald-300 shadow-md"
                        : "bg-well text-gray-300 border-edge hover:border-emerald-400"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {s.avisado_renovacion ? "Avisado ✓" : "Marcar Avisado"}
                  </button>

                  {s.estado !== "Reembolsada" ? (
                    <button
                      onClick={() => abrirModalReembolso(s)}
                      className="px-2.5 py-1.5 bg-purple-950/80 text-purple-300 border border-purple-700/50 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <DollarSign className="w-3.5 h-3.5" /> Reembolsar
                    </button>
                  ) : (
                    <button
                      onClick={() => cancelarReembolso(s)}
                      className="px-2.5 py-1.5 bg-yellow-500 text-black rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Cancelar Reembolso
                    </button>
                  )}

                  <div className="relative ml-auto">
                    <button
                      type="button"
                      onClick={() => setMenuTresPuntosId(menuAbierto ? null : s.id)}
                      className="p-1.5 rounded-xl bg-well hover:bg-raised border border-edge text-gray-200 cursor-pointer"
                      title="Más opciones de la cuenta"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {menuAbierto && (
                      <div className="absolute right-0 bottom-10 w-60 bg-panel border border-edge rounded-xl shadow-2xl shadow-black/50 p-2 z-30 space-y-1 text-xs animate-modal">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            setSubDetallesModal(s);
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-raised text-left font-bold text-white flex items-center gap-2 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-accent" /> Ver más detalles
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            toggleCaido(s);
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-red-950/60 text-left font-bold text-red-300 flex items-center gap-2 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />{" "}
                          {s.estado === "Caida" ? "Quitar caída" : "Marcar caída"}
                        </button>

                        {puedeRenovarEsta && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuTresPuntosId(null);
                              abrirModalRenovarCuenta(s);
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-raised text-left font-bold text-amber-300 flex items-center gap-2 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Renovar / ampliar plan
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            setSubNotasModal(s);
                            setTextoNotasDirEdit(notasEfectivas);
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-raised text-left font-bold text-cyan-300 flex items-center gap-2 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" /> Agregar nota / 2FA
                        </button>

                        {puedeDarReemplazo && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuTresPuntosId(null);
                              abrirModalReemplazo(s);
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-amber-950/70 text-left font-bold text-amber-400 flex items-center gap-2 cursor-pointer"
                          >
                            <RefreshCcw className="w-3.5 h-3.5" /> {soporteMatriz ? "Dar soporte" : "Dar reemplazo"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            setSubHistorialRenovModal(s);
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-raised text-left font-bold text-purple-300 flex items-center gap-2 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" /> Historial de renovaciones ({(historialRenovPorSub[s.id] || []).length})
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            setSubEditar({
                              ...s,
                              plataformaOriginal: s.plataforma,
                              notas: notasEfectivas,
                              meses_contratados: s.meses_contratados || 1,
                              dias_totales: s.dias_totales || Number(s.meses_contratados || 1) * 30
                            });
                            setMatrizNuevaEdicionId("");
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-raised text-left font-bold text-accent flex items-center gap-2 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edición total
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            enviarAPapelera(s);
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-red-950/80 text-left font-bold text-red-400 flex items-center gap-2 cursor-pointer border-t border-edge-soft"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Eliminar (A Papelera)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* MODAL DAR REEMPLAZO */}
      {subReemplazo && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form
            onSubmit={ejecutarReemplazo}
            className="bg-panel border border-amber-400 rounded-2xl p-6 max-w-lg w-full space-y-4"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-amber-400 text-base">
                  🔄 Dar Reemplazo de {subReemplazo.plataforma}
                </h3>
                <p className="text-xs text-gray-400">
                  Vencimiento del cliente (no se modifica):{" "}
                  <b className="text-white">{formatearFechaDMA(subReemplazo.fecha_corte)}</b>
                </p>
              </div>
              <button type="button" disabled={guardandoReemplazo} onClick={() => setSubReemplazo(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => cambiarOrigenReemplazo("stock")}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  origenReemp === "stock"
                    ? "bg-accent text-black border-accent"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Otra Matriz (Stock)
              </button>

              <button
                type="button"
                onClick={() => cambiarOrigenReemplazo("revendida")}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  origenReemp === "revendida"
                    ? "bg-purple-500 text-white border-purple-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Revendida (reemplazo)
              </button>

              <button
                type="button"
                onClick={() => cambiarOrigenReemplazo("proveedor")}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  origenReemp === "proveedor"
                    ? "bg-amber-400 text-black border-amber-400"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                De Proveedor
              </button>
            </div>

            {origenReemp === "stock" || origenReemp === "revendida" ? (
              <div className="space-y-2.5">
                <div>
                  <label className="text-xs text-accent font-bold">
                    {origenReemp === "revendida"
                      ? `1. Matrices vigentes de ${subReemplazo.plataforma} (Más cercana a ${formatearFechaDMA(subReemplazo.fecha_corte)} primero):`
                      : "1. Selecciona Matriz con cupos libres:"}
                  </label>
                  <select
                    value={matrizReempId}
                    onChange={(e) => seleccionarMatrizReemplazo(matricesOrdenadasParaReemplazo.find((m) => m.id === e.target.value))}
                    className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-xs text-white font-bold"
                  >
                    <option value="">-- Selecciona Matriz de {subReemplazo.plataforma} --</option>
                    {matricesOrdenadasParaReemplazo.map((m) => {
                      const fechaRefCli = extraerFechaLocalISO(subReemplazo.fecha_corte) || hoyISO;
                      const delta = diferenciaDiasEntreFechasISO(m.fecha_corte_matriz, fechaRefCli);
                      const textoDelta =
                        delta > 0
                          ? `+${delta}d más`
                          : delta < 0
                          ? `${delta}d menos`
                          : "Misma fecha";
                      return (
                        <option key={m.id} value={m.id}>
                          {m.plataforma} — {m.correo} | Vence: {formatearFechaDMA(m.fecha_corte_matriz)} ({textoDelta})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {origenReemp === "revendida" && matrizReempActiva && (
                  <div>
                    <label className="text-xs text-purple-300 font-bold">
                      2. Selecciona Perfil de esa Matriz:
                    </label>
                    <select
                      value={perfilReempId}
                      onChange={(e) => setPerfilReempId(e.target.value)}
                      className="w-full mt-1 bg-well border border-purple-400 rounded-xl p-2.5 text-xs text-white font-bold"
                    >
                      {(matrizReempActiva.perfiles_matriz || [])
                        .filter((perfil) => !perfil.caido)
                        .sort((a, b) => a.numero_slot - b.numero_slot)
                        .map((pf) => {
                          const subsP = ocupantesDePerfil(suscripciones, pf.id);
                          return (
                            <option key={pf.id} value={pf.id}>
                              {pf.nombre_perfil}{" "}
                              {subsP.length > 0
                                ? `· ${subsP.map((x) => `${x.nombre_cliente} (Vence: ${formatearFechaDMA(x.fecha_corte)})`).join(" + ")}`
                                : "· Libre"}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <textarea
                  rows={2}
                  placeholder="Pega aquí correo y clave del reemplazo..."
                  value={textoCrudoReemp}
                  onChange={(e) => procesarTextoProveedorReemplazo(e.target.value)}
                  className="w-full bg-well border border-edge-soft rounded-xl p-2 text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nuevo Correo *"
                    value={correoReemp}
                    onChange={(e) => setCorreoReemp(e.target.value)}
                    className="bg-well border border-amber-400 rounded-lg p-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Nueva Contraseña"
                    value={passReemp}
                    onChange={(e) => setPassReemp(e.target.value)}
                    className="bg-well border border-amber-400 rounded-lg p-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Perfil"
                    value={perfilReemp}
                    onChange={(e) => setPerfilReemp(e.target.value)}
                    className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="PIN"
                    value={pinReemp}
                    onChange={(e) => setPinReemp(e.target.value)}
                    className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button type="button" disabled={guardandoReemplazo} onClick={() => setSubReemplazo(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoReemplazo} className="flex-1 py-2.5 bg-amber-400 text-black rounded-xl text-xs font-bold cursor-pointer">
                {guardandoReemplazo ? "Guardando..." : "Confirmar Reemplazo"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL VER MÁS DETALLES */}
      {subDetallesModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-accent text-base">Detalles Completos — {subDetallesModal.plataforma}</h3>
              <button onClick={() => setSubDetallesModal(null)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <p><b>Comprador:</b> {subDetallesModal.nombre_cliente} ({subDetallesModal.telefono_cliente})</p>
            {subDetallesModal.nombre_cliente_final && (
              <p><b>Cliente Final:</b> {subDetallesModal.nombre_cliente_final} ({subDetallesModal.telefono_cliente_final || "S/N"})</p>
            )}
            <p><b>Correo:</b> <span className="font-mono text-white">{subDetallesModal.correo_cuenta}</span></p>
            {subDetallesModal.password_cuenta && (
              <p><b>Clave / Link:</b> <span className="font-mono text-accent">{subDetallesModal.password_cuenta}</span></p>
            )}
            <p><b>Perfil / Dato:</b> {subDetallesModal.nombre_perfil || "-"} {subDetallesModal.pin_perfil ? `· ${subDetallesModal.pin_perfil}` : ""}</p>
            <p><b>Proveedor:</b> {subDetallesModal.nombre_proveedor || "Sin asignar"}</p>
            <p><b>Precio Cobrado:</b> Bs {Number(subDetallesModal.precio_venta || 0).toFixed(2)} · <b>Costo / Fíe:</b> Bs {Number(subDetallesModal.costo_proveedor || 0).toFixed(2)}</p>
            <p><b>Fecha Venta:</b> {formatearFechaDMA(subDetallesModal.fecha_venta)} · <b>Corte:</b> {formatearFechaDMA(subDetallesModal.fecha_corte)}</p>
            {subDetallesModal.notas && (
              <div className="bg-well border border-cyan-500/40 rounded-xl p-2.5 font-mono text-cyan-200 whitespace-pre-line">
                {subDetallesModal.notas}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL HISTORIAL DE RENOVACIONES */}
      {subHistorialRenovModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-purple-500 rounded-2xl p-6 max-w-md w-full space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-purple-300 text-base">Historial de Renovaciones</h3>
              <button onClick={() => setSubHistorialRenovModal(null)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            {(historialRenovPorSub[subHistorialRenovModal.id] || []).length === 0 ? (
              <p className="text-gray-400 py-4 text-center">
                Corte actual: <b>{formatearFechaDMA(subHistorialRenovModal.fecha_corte)}</b> ({subHistorialRenovModal.dias_totales || 30} días).
              </p>
            ) : (
              (historialRenovPorSub[subHistorialRenovModal.id] || []).map((h, i) => (
                <div key={i} className="bg-well border border-edge-soft rounded-xl p-2.5 flex justify-between items-center">
                  <span>{h.fecha} · +{h.dias}d (Corte {h.nuevaCorte})</span>
                  <b className="text-accent">Bs {Number(h.monto).toFixed(2)}</b>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL RENOVAR / AMPLIAR PLAN */}
      {subRenovarDir && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form onSubmit={confirmarRenovarCuentaDirectorio} className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-accent">Renovar / Ampliar — {subRenovarDir.nombre_cliente}</h3>
              <button type="button" disabled={guardandoRenovacion} onClick={() => setSubRenovarDir(null)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>

            {renovarExigePerfil && (
              <p className="bg-well border border-amber-400/50 rounded-xl p-3 text-xs text-gray-200">
                Su perfil anterior ya se liberó.{" "}
                {matricesRenovar.some((m) => esMismaPlataforma(subRenovarDir, m))
                  ? "Elige el perfil libre que tendrá ahora."
                  : `No tienes perfiles libres de ${subRenovarDir.plataforma}: revende uno que esté por vencer o usa una cuenta de proveedor.`}
              </p>
            )}

            <div className={`grid gap-1.5 ${renovarExigePerfil ? "grid-cols-3" : "grid-cols-2"}`}>
              {[
                ...(renovarExigePerfil ? [] : [{ id: "misma", label: "Misma Cuenta" }]),
                { id: "otra_matriz", label: renovarExigePerfil ? "📦 Stock" : "📦 Stock (Otra)" },
                { id: "revender", label: "🔁 Revender perfil" },
                { id: "proveedor", label: "🚚 Proveedor" }
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setOrigenRenovarDir(op.id)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    origenRenovarDir === op.id ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>

            {origenRenovarDir === "otra_matriz" && (
              <div className="space-y-2">
                <select
                  aria-label="Matriz"
                  value={matrizRenovarActiva?.id || ""}
                  onChange={(e) => {
                    setMatrizRenovarDirId(e.target.value);
                    setPerfilRenovarDirId("");
                  }}
                  className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                >
                  <option value="">-- Selecciona Matriz con cupos libres --</option>
                  {matricesRenovar.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === subRenovarDir.matriz_id ? "Su misma matriz · " : ""}
                      {m.plataforma} — {m.correo} ({perfilesLibresPara(subRenovarDir, m).length} libres)
                    </option>
                  ))}
                </select>
                {matrizRenovarActiva && (
                  <select
                    aria-label="Perfil"
                    value={(perfilesRenovar.find((p) => p.id === perfilRenovarDirId) || perfilesRenovar[0])?.id || ""}
                    onChange={(e) => setPerfilRenovarDirId(e.target.value)}
                    className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                  >
                    {perfilesRenovar.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre_perfil}{p.pin ? ` · PIN ${p.pin}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {origenRenovarDir === "revender" && (
              <SelectorPerfilRevender
                opciones={opcionesRevender}
                valor={perfilRevenderDirId}
                onCambiar={setPerfilRevenderDirId}
                hoyISO={hoyISO}
              />
            )}

            {origenRenovarDir === "proveedor" && (
              <div className="bg-well border border-amber-400/60 rounded-xl p-3 space-y-2">
                <select
                  value={provRenovarDirId || proveedores[0]?.id || ""}
                  onChange={(e) => setProvRenovarDirId(e.target.value)}
                  className="w-full bg-panel border border-edge rounded-xl p-2 text-xs text-white"
                >
                  {proveedores.map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre} ({p.telefono})</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="Nuevo Correo *" value={correoRenovarProv} onChange={(e) => setCorreoRenovarProv(e.target.value)} className="bg-panel border border-amber-400 rounded-lg p-2 text-xs text-white" />
                  <input type="text" placeholder="Nueva Clave" value={passRenovarProv} onChange={(e) => setPassRenovarProv(e.target.value)} className="bg-panel border border-amber-400 rounded-lg p-2 text-xs text-white" />
                  <input type="text" placeholder="Perfil" value={perfilRenovarProv} onChange={(e) => setPerfilRenovarProv(e.target.value)} className="bg-panel border border-edge rounded-lg p-2 text-xs text-white" />
                </div>
              </div>
            )}

            {(origenRenovarDir === "proveedor" ||
              (origenRenovarDir === "misma" && esCuentaDeProveedor(subRenovarDir))) && (
              <div>
                <label className="text-xs text-orange-300 font-bold">
                  Costo de la renovación al proveedor (Bs)
                  {subRenovarDir.nombre_proveedor && origenRenovarDir === "misma"
                    ? ` · ${subRenovarDir.nombre_proveedor}`
                    : ""}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={costoRenovarProv}
                  onChange={(e) => setCostoRenovarProv(e.target.value)}
                  className="w-full mt-1 bg-well border border-orange-500/60 focus:border-orange-400 outline-none rounded-xl p-2 text-white font-bold text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-accent font-bold">Precio Cobrado (Bs)</label>
                <input
                  type="number"
                  step="0.01"
                  value={precioRenovarDir}
                  onChange={(e) => setPrecioRenovarDir(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-white font-bold text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Meses</label>
                <input
                  type="number"
                  min="1"
                  value={mesesRenovarDir}
                  onChange={(e) => {
                    const m = Math.max(1, Number(e.target.value || 1));
                    setMesesRenovarDir(m);
                    setDiasRenovarDir(m === 12 ? 365 : m * 30);
                  }}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-accent font-bold">Días</label>
                <input
                  type="number"
                  min="1"
                  value={diasRenovarDir}
                  onChange={(e) => {
                    const d = Math.max(1, Number(e.target.value || 30));
                    setDiasRenovarDir(d);
                    setMesesRenovarDir(Math.max(1, Math.round(d / 30)));
                  }}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-white font-bold text-xs"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button type="button" disabled={guardandoRenovacion} onClick={() => setSubRenovarDir(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">Cancelar</button>
              <button type="submit" disabled={guardandoRenovacion} className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer">{guardandoRenovacion ? "Guardando..." : "Confirmar Renovación"}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL NOTAS / CÓDIGO 2FA */}
      {subNotasModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-cyan-400 rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <div>
                <h3 className="font-bold text-cyan-300 text-base flex items-center gap-2">
                  <FileText className="w-5 h-5" /> Notas & Código 2FA ({subNotasModal.plataforma})
                </h3>
                <p className="text-xs text-gray-400 font-mono">{subNotasModal.correo_cuenta}</p>
              </div>
              <button onClick={() => setSubNotasModal(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <Codigos2FA nota={textoNotasDirEdit} notificar={notificar} />

            <textarea
              rows={4}
              value={textoNotasDirEdit}
              onChange={(e) => setTextoNotasDirEdit(e.target.value)}
              className="w-full bg-well border border-cyan-500/60 rounded-2xl p-3 text-xs text-white font-mono"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(textoNotasDirEdit || "");
                  notificar("¡Notas / Código 2FA copiado!");
                }}
                className="py-2.5 bg-cyan-400 hover:bg-cyan-300 text-black font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Nota / 2FA
              </button>

              <button
                type="button"
                onClick={() => window.open("https://2fa.live", "_blank", "noopener,noreferrer")}
                className="py-2.5 bg-raised text-accent border border-accent/60 font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" /> Abrir 2fa.live
              </button>
            </div>

            <button
              type="button"
              onClick={guardarNotasRapidasSuscripcion}
              className="w-full py-2.5 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              Guardar Nota
            </button>
          </div>
        </div>
      )}

      {/* MODAL REEMBOLSO */}
      {subReembolso && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-purple-500 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-purple-300">Reembolsar a {subReembolso.nombre_cliente}</h3>
              <button onClick={() => setSubReembolso(null)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="text-xs text-gray-400">Monto a Reembolsar (Bs)</label>
              <input
                type="number"
                step="0.01"
                value={montoReembolsoCalc}
                onChange={(e) => setMontoReembolsoCalc(e.target.value)}
                className="w-full mt-1 bg-well border border-purple-400 rounded-xl p-2.5 text-sm text-white font-bold"
              />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setSubReembolso(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">Cancelar</button>
              <button onClick={ejecutarReembolsoConfirmado} className="flex-1 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-bold cursor-pointer">Confirmar Reembolso</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDICIÓN TOTAL */}
      {subEditar && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form
            onSubmit={guardarEdicionManual}
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-xl w-full space-y-4 max-h-[94vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <h3 className="font-bold text-accent text-base">Edición Total de Suscripción</h3>
              <button type="button" onClick={() => setSubEditar(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="plataforma-edicion" className="text-xs text-accent font-bold">Plataforma</label>
              <select
                id="plataforma-edicion"
                value={subEditar.plataforma || ""}
                onChange={(e) => cambiarPlataformaEnEdicion(e.target.value)}
                className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
              >
                {!plataformasList.some((p) => p.nombre === subEditar.plataforma) && (
                  <option value={subEditar.plataforma || ""}>{subEditar.plataforma || "Sin plataforma"}</option>
                )}
                {plataformasList.map((p) => (
                  <option key={p.nombre} value={p.nombre}>{p.nombre}</option>
                ))}
              </select>
              {subEditar.origen === "stock" &&
                !matrizNuevaEdicionId &&
                subEditar.plataforma !== subEditar.plataformaOriginal &&
                matrizActualEdicion &&
                matrizActualEdicion.plataforma !== subEditar.plataforma && (
                  <p className="mt-1.5 text-xs text-amber-300">
                    Esta venta sigue en una matriz de {matrizActualEdicion.plataforma}. Elige abajo una de {subEditar.plataforma}, o
                    corrige la plataforma de la matriz en Stock.
                  </p>
                )}
            </div>

            <div className="bg-well border border-accent/60 rounded-2xl p-3.5 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-accent">Origen y Proveedor:</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSubEditar({ ...subEditar, origen: "stock" })}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                      subEditar.origen === "stock"
                        ? "bg-accent text-black border-accent"
                        : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    📦 Matriz Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubEditar({ ...subEditar, origen: "proveedor" })}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                      subEditar.origen === "proveedor"
                        ? "bg-accent text-black border-accent"
                        : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    🚚 Proveedor
                  </button>
                </div>
              </div>

              {subEditar.origen === "stock" && (
                <select
                  value={matrizNuevaEdicionId}
                  onChange={(e) => elegirMatrizEnEdicion(e.target.value)}
                  className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white"
                >
                  <option value="">-- Mantener matriz actual ({subEditar.correo_cuenta}) --</option>
                  {matrices
                    .filter((m) => !m.en_papelera && m.estado === "Activa")
                    .sort((a, b) => (b.plataforma === subEditar.plataforma) - (a.plataforma === subEditar.plataforma))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.plataforma} — {m.correo}
                      </option>
                    ))}
                </select>
              )}

              <select
                value={subEditar.proveedor_id || ""}
                onChange={(e) => {
                  const prov = proveedores.find((p) => p.id === e.target.value);
                  if (prov) {
                    setSubEditar({
                      ...subEditar,
                      proveedor_id: prov.id,
                      nombre_proveedor: prov.nombre,
                      telefono_proveedor: prov.telefono
                    });
                  }
                }}
                className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
              >
                <option value="">{subEditar.nombre_proveedor || "-- Seleccionar Proveedor --"}</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre} ({p.telefono})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-accent font-bold">💰 Precio Cobrado al Cliente (Bs):</label>
                <input
                  type="number"
                  step="0.01"
                  value={subEditar.precio_venta ?? 0}
                  onChange={(e) => setSubEditar({ ...subEditar, precio_venta: e.target.value })}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white font-bold"
                />
              </div>

              <div>
                <label className="text-xs text-amber-300 font-bold">
                  {subAdmins.length > 0 ? "👑 Costo Proveedor / Precio al Fíe (Bs):" : "Costo Proveedor (Bs):"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={subEditar.costo_proveedor ?? 0}
                  onChange={(e) => setSubEditar({ ...subEditar, costo_proveedor: e.target.value })}
                  className="w-full mt-1 bg-well border border-amber-400 rounded-lg p-2 text-xs text-white font-bold"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400">Cantidad de Meses</label>
                <input
                  type="number"
                  min="1"
                  value={subEditar.meses_contratados || 1}
                  onChange={(e) => actualizarMesesEnEdicion(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-xs text-accent font-bold">Cantidad de Días</label>
                <input
                  type="number"
                  min="1"
                  value={subEditar.dias_totales || 30}
                  onChange={(e) => actualizarDiasEnEdicion(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white font-bold"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400">Correo</label>
                <input
                  type="text"
                  value={subEditar.correo_cuenta}
                  onChange={(e) => setSubEditar({ ...subEditar, correo_cuenta: e.target.value })}
                  className="w-full mt-1 bg-well border border-edge rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400">Contraseña / Link</label>
                <input
                  type="text"
                  value={subEditar.password_cuenta || ""}
                  onChange={(e) => setSubEditar({ ...subEditar, password_cuenta: e.target.value })}
                  className="w-full mt-1 bg-well border border-edge rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400">Perfil</label>
                <input
                  type="text"
                  value={subEditar.nombre_perfil || ""}
                  onChange={(e) => setSubEditar({ ...subEditar, nombre_perfil: e.target.value })}
                  className="w-full mt-1 bg-well border border-edge rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-xs text-accent font-bold">PIN / Calle</label>
                <input
                  type="text"
                  value={subEditar.pin_perfil || ""}
                  onChange={(e) => setSubEditar({ ...subEditar, pin_perfil: e.target.value })}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-cyan-300 font-bold">📝 Notas / Código 2FA de la Cuenta</label>
              <textarea
                rows={2}
                value={subEditar.notas || ""}
                onChange={(e) => setSubEditar({ ...subEditar, notas: e.target.value })}
                className="w-full mt-1 bg-well border border-cyan-500/60 rounded-xl p-2 text-xs text-white font-mono"
              />
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setSubEditar(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer">
                Guardar Cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL DE MENSAJE */}
      {mensajeActivo && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-accent font-bold text-base flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> {mensajeActivo.titulo || "Pedido para"}{mensajeActivo.titulo ? " · " : " "}{mensajeActivo.cliente}
              </h3>
              <button onClick={() => setMensajeActivo(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea readOnly rows={11} value={mensajeActivo.completo} className="w-full bg-well border border-edge rounded-2xl p-3 text-xs text-gray-200 font-mono" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(mensajeActivo.completo);
                  notificar("¡Mensaje copiado!");
                }}
                className="py-3 bg-raised text-accent border border-accent/50 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Mensaje
              </button>
              <button
                onClick={() => enviarWhatsappDirecto(mensajeActivo.telefono, mensajeActivo.completo)}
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

"use client";
import React, { useState, useMemo } from "react";
import { matrizVigente, diasHastaFecha,
  supabase,
  PLATAFORMAS,
  formatearFechaDMA,
  obtenerFechaBoliviaISO,
  sumarDiasBoliviaISO,
  extraerFechaLocalISO
} from "@/config";
import { extraerDatosProveedor } from "@/utils/extractorProveedor";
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
  Share2
} from "lucide-react";

const esPlataformaNoRenovableDefecto = (nombrePlat = "") => {
  const p = String(nombrePlat || "").toLowerCase();
  return p.includes("chat") || p.includes("gpt") || p.includes("prime") || p.includes("amazon");
};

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
  const [mesesRenovarDir, setMesesRenovarDir] = useState(1);
  const [diasRenovarDir, setDiasRenovarDir] = useState(30);
  const [precioRenovarDir, setPrecioRenovarDir] = useState("");
  const [origenRenovarDir, setOrigenRenovarDir] = useState("misma");
  const [matrizRenovarDirId, setMatrizRenovarDirId] = useState("");
  const [provRenovarDirId, setProvRenovarDirId] = useState("");
  const [correoRenovarProv, setCorreoRenovarProv] = useState("");
  const [passRenovarProv, setPassRenovarProv] = useState("");
  const [perfilRenovarProv, setPerfilRenovarProv] = useState("");
  const [costoRenovarProv, setCostoRenovarProv] = useState("0");

  // Modal Reemplazo (soporta 'stock', 'revendida' y 'proveedor')
  const [subReemplazo, setSubReemplazo] = useState(null);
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

  // Modal Revender desde el Directorio (conserva fecha de vencimiento sin modificarla)
  const [subRevenderDir, setSubRevenderDir] = useState(null);
  const [matrizRevenderDirId, setMatrizRevenderDirId] = useState("");
  const [perfilRevenderDirId, setPerfilRevenderDirId] = useState("");
  const [clienteNuevoRevDir, setClienteNuevoRevDir] = useState("");
  const [telNuevoRevDir, setTelNuevoRevDir] = useState("");
  const [precioRevDir, setPrecioRevDir] = useState("");
  // Mantener el mismo comprador (cliente o revendedor) de la cuenta anterior
  const [mantenerCompradorRevDir, setMantenerCompradorRevDir] = useState(true);
  const [guardandoRevDir, setGuardandoRevDir] = useState(false);

  const [subReembolso, setSubReembolso] = useState(null);
  const [montoReembolsoCalc, setMontoReembolsoCalc] = useState(0);

  const [subEditar, setSubEditar] = useState(null);
  const [matrizNuevaEdicionId, setMatrizNuevaEdicionId] = useState("");

  const hoyISO = obtenerFechaBoliviaISO();

  const calcularDiasRestantes = (fechaCorte) => diasHastaFecha(fechaCorte, hoyISO);

  const esRenovablePlat = (nombrePlat) => {
    const cfg = plataformasList.find(
      (p) => String(p.nombre || "").toLowerCase() === String(nombrePlat || "").toLowerCase()
    );
    if (cfg && typeof cfg.renovable === "boolean") return cfg.renovable;
    return !esPlataformaNoRenovableDefecto(nombrePlat);
  };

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

  const abrirModalRenovarCuenta = (s) => {
    const matricesLibres = matrices.filter(
      (m) =>
        !m.en_papelera &&
        m.estado === "Activa" &&
        m.plataforma === s.plataforma &&
        matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
    );
    setSubRenovarDir(s);
    setMesesRenovarDir(1);
    setDiasRenovarDir(30);
    setPrecioRenovarDir(String(s.precio_venta || ""));
    setOrigenRenovarDir("misma");
    setMatrizRenovarDirId(matricesLibres[0]?.id || "");
    setProvRenovarDirId(s.proveedor_id || proveedores[0]?.id || "");
    setCorreoRenovarProv("");
    setPassRenovarProv("");
    setPerfilRenovarProv(s.nombre_perfil || "1 Dispositivo");
    setCostoRenovarProv(esCuentaDeProveedor(s) ? String(s.costo_proveedor ?? "0") : "0");
  };

  const confirmarRenovarCuentaDirectorio = async (e) => {
    e.preventDefault();
    if (!subRenovarDir) return;

    const diasSumar = Math.max(1, Number(diasRenovarDir || 30));
    const mesesSumar = Math.max(1, Number(mesesRenovarDir || Math.round(diasSumar / 30)));
    const fCorteLimpia = extraerFechaLocalISO(subRenovarDir.fecha_corte);
    const baseFecha = fCorteLimpia > hoyISO ? fCorteLimpia : hoyISO;
    const nuevaFechaCorte = sumarDiasBoliviaISO(diasSumar, baseFecha);
    const montoCobrado = Number(precioRenovarDir || subRenovarDir.precio_venta || 0);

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
      const mat = matrices.find((m) => m.id === matrizRenovarDirId);
      if (!mat) return notificar("Selecciona una matriz con cupos libres", "error");
      const libres = (mat.perfiles_matriz || [])
        .filter((p) => !p.ocupado && !p.caido)
        .sort((a, b) => a.numero_slot - b.numero_slot);
      const slot = libres[0];
      if (!slot) return notificar("Esa matriz no tiene perfiles libres", "error");

      if (subRenovarDir.perfil_id) {
        await supabase.from("perfiles_matriz").update({ ocupado: false }).eq("id", subRenovarDir.perfil_id);
      }
      await supabase.from("perfiles_matriz").update({ ocupado: true }).eq("id", slot.id);

      datosUpdate = {
        ...datosUpdate,
        origen: "stock",
        matriz_id: mat.id,
        perfil_id: slot.id,
        proveedor_id: mat.proveedor_id || null,
        nombre_proveedor: mat.nombre_proveedor || null,
        telefono_proveedor: mat.telefono_proveedor || null,
        correo_cuenta: mat.correo,
        password_cuenta: mat.password,
        nombre_perfil: slot.nombre_perfil,
        pin_perfil: slot.pin
      };
    } else if (origenRenovarDir === "misma" && esCuentaDeProveedor(subRenovarDir)) {
      datosUpdate = { ...datosUpdate, costo_proveedor: Number(costoRenovarProv || 0) };
    } else if (origenRenovarDir === "proveedor") {
      if (!correoRenovarProv.trim()) return notificar("Ingresa el correo del proveedor", "error");
      if (subRenovarDir.perfil_id) {
        await supabase.from("perfiles_matriz").update({ ocupado: false }).eq("id", subRenovarDir.perfil_id);
      }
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

    const { data: renovadaDir } = await supabase
      .from("suscripciones")
      .update(datosUpdate)
      .eq("id", subRenovarDir.id)
      .select()
      .single();
    await supabase.from("movimientos_yolo").insert([
      {
        admin_propietario: subRenovarDir.admin_propietario || "admin",
        tipo: "Renovacion",
        monto: Math.abs(montoCobrado),
        afecta_ganancia_neta: true,
        descripcion: `Renovación ${subRenovarDir.plataforma} - ${subRenovarDir.nombre_cliente}`,
        referencia_id: subRenovarDir.id
      }
    ]);

    // Lo que pagaste al proveedor por esta renovación sale del banco
    const costoPagado = Number(datosUpdate.costo_proveedor || 0);
    if (costoPagado > 0) {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: subRenovarDir.admin_propietario || "admin",
          tipo: "Costo Proveedor",
          monto: -Math.abs(costoPagado),
          afecta_ganancia_neta: true,
          descripcion: `Pago a proveedor ${datosUpdate.nombre_proveedor || subRenovarDir.nombre_proveedor || "Externo"} por renovación ${subRenovarDir.plataforma} - ${subRenovarDir.nombre_cliente}`,
          referencia_id: subRenovarDir.id
        }
      ]);
    }

    setSubRenovarDir(null);
    setMensajeActivo(
      generarMensajeRenovado(
        { ...subRenovarDir, ...datosUpdate, ...(renovadaDir || {}) },
        origenRenovarDir !== "misma"
      )
    );
    await recargarTodo();
    notificar(`¡Renovada hasta ${formatearFechaDMA(nuevaFechaCorte)}! Ya subió al primer lugar.`);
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
          linkInvitacion: esSpotifyInv ? s.password_cuenta : "",
          direccion: esSpotifyInv ? s.pin_perfil : "",
          meses: s.meses_contratados || 1,
          diasTotales: s.dias_totales || Number(s.meses_contratados || 1) * 30,
          fechaCorte: s.fecha_corte,
          precioVenta: s.precio_venta
        }
      ],
      linkWhatsappMoss,
      tituloUsar,
      s.tipo_comprador === "revendedor" || s.tipo_comprador === "subadmin"
    );
    setMensajeActivo(msg);
  };

  // Matrices ordenadas por cercanía a la fecha de vencimiento del cliente en Reemplazo.
  // En "stock" exige cupos libres; en "revendida" lista TODAS las matrices de esa misma plataforma.
  const matricesOrdenadasParaReemplazo = useMemo(() => {
    if (!subReemplazo) return [];
    const fechaRefCli = extraerFechaLocalISO(subReemplazo.fecha_corte) || hoyISO;
    const candidatas = matrices.filter((m) => {
      if (m.en_papelera) return false;
      if (
        String(m.plataforma || "").toLowerCase() !==
        String(subReemplazo.plataforma || "").toLowerCase()
      ) {
        return false;
      }
      if (origenReemp === "stock") {
        return (
          m.estado === "Activa" &&
          m.id !== subReemplazo.matriz_id &&
          matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
        );
      }
      return true;
    });

    return [...candidatas].sort(
      (a, b) =>
        Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCli)) -
        Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCli))
    );
  }, [matrices, subReemplazo, origenReemp, hoyISO]);

  const matrizReempActiva = useMemo(
    () => matrices.find((m) => m.id === matrizReempId) || null,
    [matrices, matrizReempId]
  );

  const abrirModalReemplazo = (s) => {
    const fechaRefCli = extraerFechaLocalISO(s.fecha_corte) || hoyISO;
    const matricesMismaPlatLibres = matrices
      .filter(
        (m) =>
          !m.en_papelera &&
          m.estado === "Activa" &&
          m.id !== s.matriz_id &&
          String(m.plataforma || "").toLowerCase() === String(s.plataforma || "").toLowerCase() &&
          matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
      )
      .sort(
        (a, b) =>
          Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCli)) -
          Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCli))
      );

    const tieneStock = matricesMismaPlatLibres.length > 0;
    const primeraMat = matricesMismaPlatLibres[0];

    setSubReemplazo(s);
    setOrigenReemp(tieneStock ? "stock" : "proveedor");
    setMatrizReempId(primeraMat?.id || "");
    setPerfilReempId(primeraMat?.perfiles_matriz?.[0]?.id || "");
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
    if (!subReemplazo) return;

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
      const mat = matrices.find((m) => m.id === matrizReempId);
      if (!mat) return notificar("Selecciona una matriz", "error");

      const todosPerfiles = (mat.perfiles_matriz || []).sort(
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
          ? todosPerfiles.find((p) => p.id === perfilReempId) || todosPerfiles[0]
          : libres[0];

      if (!slot) return notificar("Selecciona un perfil válido en esa matriz", "error");

      if (subReemplazo.perfil_id) {
        await supabase
          .from("perfiles_matriz")
          // Si estaba caída queda marcada; si no, se respeta la marca que ya tenía el perfil
          .update(estabaCaida ? { ocupado: false, caido: true } : { ocupado: false })
          .eq("id", subReemplazo.perfil_id);
      }
      await supabase
        .from("perfiles_matriz")
        .update({ ocupado: true, caido: false })
        .eq("id", slot.id);

      nuevosDatos = {
        ...nuevosDatos,
        origen: origenReemp === "revendida" ? "revendida" : "stock",
        matriz_id: mat.id,
        perfil_id: slot.id,
        proveedor_id: mat.proveedor_id || null,
        nombre_proveedor: mat.nombre_proveedor || null,
        telefono_proveedor: mat.telefono_proveedor || null,
        correo_cuenta: mat.correo,
        password_cuenta: mat.password,
        nombre_perfil: slot.nombre_perfil,
        pin_perfil: slot.pin
      };
    } else {
      if (!correoReemp.trim()) return notificar("Ingresa el nuevo correo de reemplazo", "error");

      if (subReemplazo.perfil_id) {
        await supabase
          .from("perfiles_matriz")
          // Si estaba caída queda marcada; si no, se respeta la marca que ya tenía el perfil
          .update(estabaCaida ? { ocupado: false, caido: true } : { ocupado: false })
          .eq("id", subReemplazo.perfil_id);
      }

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

    const { data: actualizada, error } = await supabase
      .from("suscripciones")
      .update(nuevosDatos)
      .eq("id", subReemplazo.id)
      .select()
      .single();

    if (error) return notificar("Error al reemplazar: " + error.message, "error");

    setSubReemplazo(null);
    await recargarTodo();
    notificar("¡Reemplazo guardado conservando su vencimiento!");
    if (actualizada) abrirMensajeDeSuscripcion(actualizada, "REEMPLAZO DE CUENTA");
  };

  // Abrir modal Revender desde una cuenta del Directorio (lista todas las matrices de esa plataforma)
  const abrirModalRevenderDesdeDirectorio = (s) => {
    const fechaRefCli = extraerFechaLocalISO(s.fecha_corte) || hoyISO;
    const candidatas = matrices
      .filter(
        (m) =>
          !m.en_papelera &&
          String(m.plataforma || "").toLowerCase() === String(s.plataforma || "").toLowerCase()
      )
      .sort(
        (a, b) =>
          Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCli)) -
          Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCli))
      );

    const matDefault =
      (s.matriz_id ? matrices.find((m) => m.id === s.matriz_id) : null) || candidatas[0] || null;
    const perfilDefault =
      (s.perfil_id && matDefault
        ? (matDefault.perfiles_matriz || []).find((p) => p.id === s.perfil_id)
        : null) ||
      matDefault?.perfiles_matriz?.[0] ||
      null;

    setSubRevenderDir(s);
    setMatrizRevenderDirId(matDefault?.id || "");
    setPerfilRevenderDirId(perfilDefault?.id || "");
    // Autorrellenar con el cliente anterior (si era de un revendedor, su cliente final)
    const esDeRevendedor = s.tipo_comprador === "revendedor";
    setMantenerCompradorRevDir(true);
    setClienteNuevoRevDir(
      (esDeRevendedor ? s.nombre_cliente_final : s.nombre_cliente) || ""
    );
    setTelNuevoRevDir(
      (esDeRevendedor ? s.telefono_cliente_final : s.telefono_cliente) || ""
    );
    setPrecioRevDir(String(s.precio_venta ?? "20"));
  };

  const matricesOrdenadasParaRevenderDir = useMemo(() => {
    if (!subRevenderDir) return [];
    const fechaRefCli = extraerFechaLocalISO(subRevenderDir.fecha_corte) || hoyISO;
    const candidatas = matrices.filter(
      (m) =>
        !m.en_papelera &&
        String(m.plataforma || "").toLowerCase() ===
          String(subRevenderDir.plataforma || "").toLowerCase()
    );
    return [...candidatas].sort(
      (a, b) =>
        Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCli)) -
        Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCli))
    );
  }, [matrices, subRevenderDir, hoyISO]);

  const matrizRevenderDirActiva = useMemo(
    () => matrices.find((m) => m.id === matrizRevenderDirId) || null,
    [matrices, matrizRevenderDirId]
  );

  const confirmarRevenderDesdeDirectorio = async (e) => {
    e.preventDefault();
    if (!subRevenderDir) return;
    const mantieneRevendedor =
      mantenerCompradorRevDir && subRevenderDir.tipo_comprador === "revendedor";
    // Con el mismo revendedor basta con él; si es un cliente directo se piden sus datos
    if (!mantieneRevendedor && (!clienteNuevoRevDir.trim() || !telNuevoRevDir.trim())) {
      return notificar("Completa nombre y teléfono del nuevo cliente", "error");
    }

    setGuardandoRevDir(true);
    try {
      const montoCob = Number(precioRevDir || 0);
      const fechaCorteConservada =
        extraerFechaLocalISO(subRevenderDir.fecha_corte) || sumarDiasBoliviaISO(30, hoyISO);
      const diasConservados = Math.max(
        1,
        Number(subRevenderDir.dias_totales || Math.max(1, calcularDiasRestantes(fechaCorteConservada)))
      );
      const mesesConservados = Math.max(
        1,
        Number(subRevenderDir.meses_contratados || Math.round(diasConservados / 30))
      );

      const matSel = matrizRevenderDirActiva;
      const slotSel = matSel
        ? (matSel.perfiles_matriz || []).find((p) => p.id === perfilRevenderDirId) ||
          (matSel.perfiles_matriz || [])[0]
        : null;

      await supabase
        .from("suscripciones")
        .update({ estado: "Revendida", perfil_id: null })
        .eq("id", subRevenderDir.id);

      if (subRevenderDir.perfil_id && (!slotSel || slotSel.id !== subRevenderDir.perfil_id)) {
        await supabase
          .from("perfiles_matriz")
          .update({ ocupado: false })
          .eq("id", subRevenderDir.perfil_id);
      }

      if (slotSel) {
        await supabase
          .from("perfiles_matriz")
          .update({ ocupado: true, caido: false })
          .eq("id", slotSel.id);
      }

      if (telNuevoRevDir.trim() && !mantieneRevendedor) {
        await supabase.from("clientes").upsert(
          [{ telefono: telNuevoRevDir.trim(), nombre: clienteNuevoRevDir.trim() }],
          { onConflict: "telefono" }
        );
      }

      // Datos del comprador: el mismo revendedor/cliente de antes, o uno nuevo
      const datosComprador = mantieneRevendedor
        ? {
            tipo_comprador: "revendedor",
            revendedor_id: subRevenderDir.revendedor_id,
            nombre_cliente: subRevenderDir.nombre_cliente,
            telefono_cliente: subRevenderDir.telefono_cliente,
            nombre_cliente_final: clienteNuevoRevDir.trim() || subRevenderDir.nombre_cliente_final || null,
            telefono_cliente_final: telNuevoRevDir.trim() || subRevenderDir.telefono_cliente_final || null
          }
        : {
            tipo_comprador:
              mantenerCompradorRevDir && subRevenderDir.tipo_comprador === "subadmin" ? "subadmin" : "cliente",
            telefono_cliente: telNuevoRevDir.trim(),
            nombre_cliente: clienteNuevoRevDir.trim()
          };
      const nombreCompradorMostrado = mantieneRevendedor
        ? `${subRevenderDir.nombre_cliente}${clienteNuevoRevDir.trim() ? ` (${clienteNuevoRevDir.trim()})` : ""}`
        : clienteNuevoRevDir.trim();

      const correoFinal = matSel ? matSel.correo : subRevenderDir.correo_cuenta;
      const passFinal = matSel ? matSel.password || "" : subRevenderDir.password_cuenta || "";
      const perfilFinal = slotSel ? slotSel.nombre_perfil : subRevenderDir.nombre_perfil || "1 Dispositivo";
      const pinFinal = slotSel ? slotSel.pin || "" : subRevenderDir.pin_perfil || "";

      const { data: nuevaSub, error: errSub } = await supabase
        .from("suscripciones")
        .insert([
          {
            admin_propietario: subRevenderDir.admin_propietario || adminKeyActual,
            ...datosComprador,
            plataforma: subRevenderDir.plataforma,
            tipo_cuenta: subRevenderDir.tipo_cuenta || "1 Dispositivo",
            origen: matSel ? "revendida" : subRevenderDir.origen || "proveedor",
            matriz_id: matSel ? matSel.id : subRevenderDir.matriz_id,
            perfil_id: slotSel ? slotSel.id : null,
            proveedor_id: matSel ? matSel.proveedor_id : subRevenderDir.proveedor_id,
            nombre_proveedor: matSel ? matSel.nombre_proveedor : subRevenderDir.nombre_proveedor,
            telefono_proveedor: matSel ? matSel.telefono_proveedor : subRevenderDir.telefono_proveedor,
            correo_cuenta: correoFinal,
            password_cuenta: passFinal,
            nombre_perfil: perfilFinal,
            pin_perfil: pinFinal,
            costo_proveedor: 0,
            precio_venta: montoCob,
            pagado_al_admin: true,
            meses_contratados: mesesConservados,
            dias_totales: diasConservados,
            fecha_venta: hoyISO,
            fecha_corte: fechaCorteConservada,
            estado: "Activa"
          }
        ])
        .select()
        .single();

      if (errSub) throw errSub;

      // Si es un reemplazo sin cobro (Bs 0) no se registra ingreso en el banco
      if (montoCob !== 0) {
        await supabase.from("movimientos_yolo").insert([
          {
            admin_propietario: subRevenderDir.admin_propietario || adminKeyActual,
            tipo: "Ingreso Venta",
            monto: Math.abs(montoCob),
            afecta_ganancia_neta: true,
            descripcion: `Reventa ${subRevenderDir.plataforma} (${perfilFinal}) a ${nombreCompradorMostrado}`,
            referencia_id: nuevaSub.id
          }
        ]);
      }

      setSubRevenderDir(null);
      await recargarTodo();
      notificar(`¡Revendida a ${nombreCompradorMostrado} conservando corte ${formatearFechaDMA(fechaCorteConservada)}!`);
      if (nuevaSub) abrirMensajeDeSuscripcion(nuevaSub);
    } catch (err) {
      notificar("Error al revender: " + err.message, "error");
    } finally {
      setGuardandoRevDir(false);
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
      await supabase.from("perfiles_matriz").update({ ocupado: false }).eq("id", subReembolso.perfil_id);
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

  const suscripcionesFiltradas = suscripciones
    .filter((s) => {
      const owner = s.admin_propietario || "admin";
      const vinculadaAMateus = esVentaFieDeSubAdminParaMateus(s);

      if (esSuperAdmin) {
        if (vistaAdminDir === "admin") {
          if (owner !== "admin" && !vinculadaAMateus) return false;
        } else {
          if (owner !== vistaAdminDir) return false;
        }
      } else {
        if (owner !== adminKeyActual) return false;
      }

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
      if (filtroEstado === "caidos" && s.estado !== "Caida") return false;
      if (filtroEstado === "revendedores" && s.tipo_comprador !== "revendedor" && !vinculadaAMateus) return false;
      if (filtroEstado === "reembolsados" && s.estado !== "Reembolsada") return false;

      if (busqueda.trim() !== "") {
        const q = busqueda.toLowerCase();
        const matAsociada = s.matriz_id ? matrices.find((m) => m.id === s.matriz_id) : null;
        const coincide =
          (s.nombre_cliente || "").toLowerCase().includes(q) ||
          (s.telefono_cliente || "").toLowerCase().includes(q) ||
          (s.nombre_cliente_final || "").toLowerCase().includes(q) ||
          (s.telefono_cliente_final || "").toLowerCase().includes(q) ||
          (s.correo_cuenta || "").toLowerCase().includes(q) ||
          (s.nombre_perfil || "").toLowerCase().includes(q) ||
          (s.pin_perfil || "").toLowerCase().includes(q) ||
          (s.notas || "").toLowerCase().includes(q) ||
          (matAsociada?.notas || "").toLowerCase().includes(q) ||
          (s.nombre_proveedor || "").toLowerCase().includes(q);
        if (!coincide) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aVencida = calcularDiasRestantes(a.fecha_corte) < 0 ? 1 : 0;
      const bVencida = calcularDiasRestantes(b.fecha_corte) < 0 ? 1 : 0;
      if (aVencida !== bVencida) return aVencida - bVencida;
      return String(b.creado_en || "").localeCompare(String(a.creado_en || ""));
    });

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
        await supabase
          .from("perfiles_matriz")
          // Si estaba caída queda marcada; si no, se respeta la marca que ya tenía el perfil
          .update(estabaCaida ? { ocupado: false, caido: true } : { ocupado: false })
          .eq("id", subEditar.perfil_id);
      }
      await supabase.from("perfiles_matriz").update({ ocupado: true, caido: false }).eq("id", slot.id);

      payload = {
        ...payload,
        plataforma: mat.plataforma,
        matriz_id: mat.id,
        perfil_id: slot.id,
        correo_cuenta: mat.correo,
        password_cuenta: mat.password,
        nombre_perfil: slot.nombre_perfil,
        pin_perfil: slot.pin
      };
    } else if (subEditar.perfil_id) {
      await supabase
        .from("perfiles_matriz")
        .update({
          nombre_perfil: subEditar.nombre_perfil || "Perfil 1",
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

    setSubEditar(null);
    setMatrizNuevaEdicionId("");
    await recargarTodo();
    notificar("¡Datos actualizados!");
    if (editada) abrirMensajeDeSuscripcion(editada);
  };

  const enviarAPapelera = async (s) => {
    if (s.tipo_cuenta === "Cuenta Completa" && s.matriz_id) {
      await supabase.from("perfiles_matriz").update({ ocupado: false }).eq("matriz_id", s.matriz_id);
    } else if (s.perfil_id) {
      await supabase.from("perfiles_matriz").update({ ocupado: false }).eq("id", s.perfil_id);
    }
    await supabase.from("suscripciones").update({ en_papelera: true, perfil_id: null }).eq("id", s.id);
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

    if (Number(s.precio_venta) > 0) {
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
    await supabase.from("suscripciones").delete().eq("id", s.id);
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

      <div className="space-y-3">
        {suscripcionesFiltradas.map((s) => {
          const dias = calcularDiasRestantes(s.fecha_corte);
          const estaVencida = dias < 0 && s.estado === "Activa";
          const diasPlan = s.dias_totales || Number(s.meses_contratados || 1) * 30;
          const matrizAlbergadora = s.matriz_id ? matrices.find((m) => m.id === s.matriz_id) : null;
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
          const puedeDarReemplazo = s.estado === "Caida" && dias > 0;
          const puedeRenovarEsta = esRenovablePlat(s.plataforma) && s.estado === "Activa";

          return (
            <div
              key={s.id}
              className={`relative border rounded-2xl p-4 space-y-3 ${
                estaVencida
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

                        <button
                          type="button"
                          onClick={() => {
                            setMenuTresPuntosId(null);
                            abrirModalRevenderDesdeDirectorio(s);
                          }}
                          className="w-full px-3 py-2 rounded-xl hover:bg-purple-950/70 text-left font-bold text-purple-300 flex items-center gap-2 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" /> REVENDER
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
                            <RefreshCcw className="w-3.5 h-3.5" /> 🔄 Dar reemplazo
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

      {/* MODAL REVENDER DESDE EL DIRECTORIO (LISTA TODAS LAS MATRICES DE ESA PLATAFORMA Y PERFILES ORDENADOS POR CERCANÍA) */}
      {subRevenderDir && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form
            onSubmit={confirmarRevenderDesdeDirectorio}
            className="bg-panel border border-purple-500 rounded-2xl p-6 max-w-md w-full space-y-3.5"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-purple-300 text-base flex items-center gap-2">
                <Share2 className="w-5 h-5" /> Revender {subRevenderDir.plataforma}
              </h3>
              <button type="button" onClick={() => setSubRevenderDir(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-amber-300 font-bold">
              📅 Fecha de vencimiento del cliente (se conserva sin modificar):{" "}
              <b>{formatearFechaDMA(subRevenderDir.fecha_corte)}</b>
            </p>

            {matricesOrdenadasParaRevenderDir.length > 0 && (
              <>
                <div>
                  <label className="text-xs text-accent font-bold">
                    1. Selecciona Matriz de {subRevenderDir.plataforma} (Más cercana a {formatearFechaDMA(subRevenderDir.fecha_corte)} primero):
                  </label>
                  <select
                    value={matrizRevenderDirId}
                    onChange={(e) => {
                      const mId = e.target.value;
                      setMatrizRevenderDirId(mId);
                      const matObj = matrices.find((x) => x.id === mId);
                      setPerfilRevenderDirId(matObj?.perfiles_matriz?.[0]?.id || "");
                    }}
                    className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                  >
                    {matricesOrdenadasParaRevenderDir.map((m) => {
                      const fechaRefCli = extraerFechaLocalISO(subRevenderDir.fecha_corte) || hoyISO;
                      const delta = diferenciaDiasEntreFechasISO(m.fecha_corte_matriz, fechaRefCli);
                      const textoDelta =
                        delta > 0
                          ? `+${delta}d más`
                          : delta < 0
                          ? `${delta}d menos`
                          : "Misma fecha";
                      return (
                        <option key={m.id} value={m.id}>
                          {m.correo} | Vence: {formatearFechaDMA(m.fecha_corte_matriz)} ({textoDelta})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {matrizRevenderDirActiva && (
                  <div>
                    <label className="text-xs text-amber-300 font-bold">
                      2. Selecciona Perfil de esa Matriz:
                    </label>
                    <select
                      value={perfilRevenderDirId}
                      onChange={(e) => setPerfilRevenderDirId(e.target.value)}
                      className="w-full mt-1 bg-well border border-amber-400 rounded-xl p-2 text-xs text-white font-bold"
                    >
                      {(matrizRevenderDirActiva.perfiles_matriz || [])
                        .sort((a, b) => a.numero_slot - b.numero_slot)
                        .map((pf) => {
                          const subP = suscripciones.find(
                            (x) => x.perfil_id === pf.id && !x.en_papelera && x.estado !== "Reembolsada"
                          );
                          return (
                            <option key={pf.id} value={pf.id}>
                              {pf.nombre_perfil}{" "}
                              {subP
                                ? `· ${subP.nombre_cliente} (Vence: ${formatearFechaDMA(subP.fecha_corte)})`
                                : "· Libre"}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                )}
              </>
            )}

            {(subRevenderDir.tipo_comprador === "revendedor" || subRevenderDir.nombre_cliente) && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-purple-950/30 border border-purple-500/30 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mantenerCompradorRevDir}
                  onChange={(e) => {
                    const mantener = e.target.checked;
                    setMantenerCompradorRevDir(mantener);
                    const esRev = subRevenderDir.tipo_comprador === "revendedor";
                    setClienteNuevoRevDir(
                      mantener ? (esRev ? subRevenderDir.nombre_cliente_final : subRevenderDir.nombre_cliente) || "" : ""
                    );
                    setTelNuevoRevDir(
                      mantener ? (esRev ? subRevenderDir.telefono_cliente_final : subRevenderDir.telefono_cliente) || "" : ""
                    );
                  }}
                  className="mt-0.5 accent-[#66FF00]"
                />
                <span className="text-xs text-gray-200 leading-relaxed">
                  Mantener el mismo comprador
                  <span className="block text-[11px] text-gray-400">
                    {subRevenderDir.tipo_comprador === "revendedor"
                      ? `🤝 Revendedor: ${subRevenderDir.nombre_cliente || "—"} · ${subRevenderDir.telefono_cliente || ""}`
                      : `👤 Cliente: ${subRevenderDir.nombre_cliente || "—"} · ${subRevenderDir.telefono_cliente || ""}`}
                  </span>
                </span>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-gray-400">
                  {mantenerCompradorRevDir && subRevenderDir.tipo_comprador === "revendedor"
                    ? "Cliente final del revendedor"
                    : "Nombre Nuevo Cliente *"}
                </label>
                <input
                  type="text"
                  value={clienteNuevoRevDir}
                  onChange={(e) => setClienteNuevoRevDir(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">
                  {mantenerCompradorRevDir && subRevenderDir.tipo_comprador === "revendedor"
                    ? "Teléfono del cliente final"
                    : "Teléfono Nuevo Cliente *"}
                </label>
                <input
                  type="text"
                  value={telNuevoRevDir}
                  onChange={(e) => setTelNuevoRevDir(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-accent font-bold">Precio Cobrado (Bs)</label>
                <input
                  type="number"
                  step="0.01"
                  value={precioRevDir}
                  onChange={(e) => setPrecioRevDir(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setSubRevenderDir(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoRevDir} className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer">
                {guardandoRevDir ? "Revendiendo..." : "Confirmar Reventa"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL DAR REEMPLAZO POR CAÍDA (EN REVENDIDA MUESTRA TODAS LAS MATRICES DE ESA PLATAFORMA Y PERFIL) */}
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
              <button type="button" onClick={() => setSubReemplazo(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOrigenReemp("stock");
                  const fechaRefCli = extraerFechaLocalISO(subReemplazo.fecha_corte) || hoyISO;
                  const libresMismaPlat = matrices
                    .filter(
                      (m) =>
                        !m.en_papelera &&
                        m.estado === "Activa" &&
                        m.id !== subReemplazo.matriz_id &&
                        String(m.plataforma || "").toLowerCase() ===
                          String(subReemplazo.plataforma || "").toLowerCase() &&
                        matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
                    )
                    .sort(
                      (a, b) =>
                        Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCli)) -
                        Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCli))
                    );
                  const primera = libresMismaPlat[0];
                  setMatrizReempId(primera?.id || "");
                  setPerfilReempId(primera?.perfiles_matriz?.[0]?.id || "");
                }}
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
                onClick={() => {
                  setOrigenReemp("revendida");
                  const fechaRefCli = extraerFechaLocalISO(subReemplazo.fecha_corte) || hoyISO;
                  const todasMismaPlat = matrices
                    .filter(
                      (m) =>
                        !m.en_papelera &&
                        String(m.plataforma || "").toLowerCase() ===
                          String(subReemplazo.plataforma || "").toLowerCase()
                    )
                    .sort(
                      (a, b) =>
                        Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCli)) -
                        Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCli))
                    );
                  const primera = todasMismaPlat[0];
                  setMatrizReempId(primera?.id || "");
                  setPerfilReempId(primera?.perfiles_matriz?.[0]?.id || "");
                }}
                className={`py-2.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  origenReemp === "revendida"
                    ? "bg-purple-500 text-white border-purple-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Revendida
              </button>

              <button
                type="button"
                onClick={() => setOrigenReemp("proveedor")}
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
                      ? `1. Todas las matrices de ${subReemplazo.plataforma} (Más cercana a ${formatearFechaDMA(subReemplazo.fecha_corte)} primero):`
                      : "1. Selecciona Matriz con cupos libres:"}
                  </label>
                  <select
                    value={matrizReempId}
                    onChange={(e) => {
                      const mId = e.target.value;
                      setMatrizReempId(mId);
                      const matObj = matrices.find((x) => x.id === mId);
                      setPerfilReempId(matObj?.perfiles_matriz?.[0]?.id || "");
                    }}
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
                        .sort((a, b) => a.numero_slot - b.numero_slot)
                        .map((pf) => {
                          const subP = suscripciones.find(
                            (x) =>
                              x.perfil_id === pf.id &&
                              !x.en_papelera &&
                              x.estado !== "Reembolsada"
                          );
                          return (
                            <option key={pf.id} value={pf.id}>
                              {pf.nombre_perfil}{" "}
                              {subP
                                ? `· ${subP.nombre_cliente} (Vence: ${formatearFechaDMA(subP.fecha_corte)})`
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
              <button type="button" onClick={() => setSubReemplazo(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="flex-1 py-2.5 bg-amber-400 text-black rounded-xl text-xs font-bold cursor-pointer">
                Confirmar Reemplazo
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
              <button type="button" onClick={() => setSubRenovarDir(null)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "misma", label: "Misma Cuenta" },
                { id: "otra_matriz", label: "📦 Stock (Otra)" },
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
              <select
                value={matrizRenovarDirId}
                onChange={(e) => setMatrizRenovarDirId(e.target.value)}
                className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
              >
                <option value="">-- Selecciona Matriz con cupos libres --</option>
                {matrices
                  .filter(
                    (m) =>
                      !m.en_papelera &&
                      m.estado === "Activa" &&
                      matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
                  )
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.plataforma} — {m.correo}
                    </option>
                  ))}
              </select>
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
              <button type="button" onClick={() => setSubRenovarDir(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">Cancelar</button>
              <button type="submit" className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer">Confirmar Renovación</button>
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

            <textarea
              rows={5}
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
                  onChange={(e) => setMatrizNuevaEdicionId(e.target.value)}
                  className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white"
                >
                  <option value="">-- Mantener matriz actual ({subEditar.correo_cuenta}) --</option>
                  {matrices
                    .filter((m) => !m.en_papelera && m.estado === "Activa")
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
                  👑 Costo Proveedor / Precio al Fíe a Marcus (Bs):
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
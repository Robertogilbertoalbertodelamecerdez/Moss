"use client";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { matrizVigente, diasHastaFecha, supabase, PLATAFORMAS, formatearFechaDMA, extraerFechaLocalISO } from "@/config";
import { calcularCicloMatriz, describirRenovacionMatriz, leerHistorialAnteriorStock, limiteHistorialInicial } from "@/utils/ciclosMatriz";
import { coincideBusqueda } from "@/utils/telefonos";
import { esRenovable } from "@/utils/renovables";
import {
  calleDeMatriz,
  conservarDatosSpotify,
  esMatrizSpotifyInvitacion,
  esSpotify,
  invitacionDeCuenta,
  limpiarLinkSpotify,
  linkEnNotas,
  nombreEnSpotify,
  notasConInvitacion,
  notasSinInvitacion
} from "@/utils/spotify";
import { enlaceCodigo } from "@/utils/enlaceCodigo";
import { liberarPerfil, liberarPerfilesDeMatriz, ocupantesDePerfil } from "@/utils/perfiles";
import BotonCopiar from "@/components/BotonCopiar";
import Codigos2FA from "@/components/Codigos2FA";
import { extraerDatosProveedor } from "@/utils/extractorProveedor";
import {
  generarMensajeCambioCredencial,
  generarMensajeEntrega,
  enviarWhatsappDirecto
} from "@/utils/mensajesMoss";
import {
  KeyRound,
  AlertTriangle,
  Edit3,
  X,
  Copy,
  Layers,
  Search,
  User,
  UserCheck,
  UserX,
  Send,
  RefreshCcw,
  CheckCircle2,
  ShieldCheck,
  FileText,
  ExternalLink,
  Trash2,
  RotateCcw,
  PlusCircle,
  MoreVertical,
  History,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Share2,
  Calendar
} from "lucide-react";

function pinNuevoPerfil(plataforma, numeroPerfil, config) {
  const nombre = String(plataforma || "").toLowerCase();
  const prime = /\bprime\b|amazon/.test(nombre);
  if (prime || /netflix|disney|hbo|\bmax\b|crunchy/.test(nombre)) {
    const largo = prime ? 5 : 4;
    return numeroPerfil === 1
      ? (prime ? "20202" : "2020")
      : String(numeroPerfil - 1).repeat(largo).slice(0, largo);
  }
  if (/chat|spotify/.test(nombre) || config?.pidePin === false) return "";
  return String(Math.floor(1000 + Math.random() * 9000));
}

const agruparPor = (filas, campo) => {
  const grupos = new Map();
  for (const fila of filas) {
    const id = fila[campo];
    if (id == null) continue;
    if (!grupos.has(id)) grupos.set(id, []);
    grupos.get(id).push(fila);
  }
  return grupos;
};

const unirHistorial = (actuales, anteriores) => {
  if (!anteriores?.length) return actuales;
  const porId = new Map(anteriores.map((fila) => [fila.id, fila]));
  for (const fila of actuales) porId.set(fila.id, fila);
  return [...porId.values()];
};

const claseAccionMatriz = "inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-well px-2.5 py-1.5 text-xs font-semibold text-gray-200 hover:bg-raised cursor-pointer";

const perfilesLibresMatriz = (matriz) => {
  const estado = String(matriz.estado || "Activa").trim().toLowerCase();
  if (matriz.en_papelera || !["activa", "disponible", ""].includes(estado)) return [];
  return (matriz.perfiles_matriz || []).filter((perfil) => !perfil.ocupado && !perfil.caido);
};

const cuentasPendientesDeRevocar = (cuentas) => cuentas.filter((sub) =>
  !sub.en_papelera && !sub.perfil_id && ["Por Revocar", "Vencida"].includes(sub.estado)
);

const recortarLinkVisual = (texto = "") => {
  const s = String(texto || "").trim();
  if (!s) return "";
  if (s.startsWith("http://") || s.startsWith("https://")) {
    return s.length > 34 ? s.slice(0, 22) + "..." + s.slice(-9) : s;
  }
  return s.length > 36 ? s.slice(0, 33) + "..." : s;
};

const obtenerHoyBoliviaISO = () => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/La_Paz",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
};

const sumarDiasISO = (baseISO, dias) => {
  const d = new Date(`${baseISO}T12:00:00`);
  d.setDate(d.getDate() + Number(dias || 0));
  return d.toISOString().split("T")[0];
};

// La renovación sigue desde el corte anterior aunque se registre tarde: los días de atraso no se regalan
const corteTrasRenovar = (matriz, dias) =>
  sumarDiasISO(extraerFechaLocalISO(matriz.fecha_corte_matriz) || obtenerHoyBoliviaISO(), dias);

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

const STORAGE_HISTORIAL_RENOV = "moss_historial_renovaciones_matrices_v1";

export default function ModuloStock({
  busquedaInicial = "",
  matrizInicialId = null,
  esSuperAdmin = true,
  adminKeyActual = "admin",
  subAdmins = [],
  matrices = [],
  suscripciones = [],
  movimientosYolo = [],
  perfilesCreadosPorMatriz = {},
  proveedores = [],
  revendedores = [],
  plataformasList = PLATAFORMAS,
  recargarTodo,
  notificar
}) {
  const [modalNuevaMatriz, setModalNuevaMatriz] = useState(false);
  const [perfilesCreadosNueva, setPerfilesCreadosNueva] = useState(false);
  const [guardandoEstadoPerfiles, setGuardandoEstadoPerfiles] = useState(false);
  const [modalNuevoProv, setModalNuevoProv] = useState(false);
  const [matrizEditar, setMatrizEditar] = useState(null);
  const [guardandoMatrizEditar, setGuardandoMatrizEditar] = useState(false);
  const guardandoMatrizEditarRef = useRef(false);

  const [modalCalendarioAbierto, setModalCalendarioAbierto] = useState(false);

  // Matriz abierta desde "Ver matriz" en Directorio
  const matrizInicial = matrizInicialId ? matrices.find((m) => m.id === matrizInicialId) : null;
  const [matricesExpandidas, setMatricesExpandidas] = useState(matrizInicial ? { [matrizInicial.id]: true } : {});
  useEffect(() => {
    if (!matrizInicialId) return;
    const espera = setTimeout(() => {
      document.getElementById(`matriz-${matrizInicialId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => clearTimeout(espera);
  }, [matrizInicialId]);
  const [matricesHabilitadasRev, setMatricesHabilitadasRev] = useState({});
  const [filtroFechaCalendario, setFiltroFechaCalendario] = useState("");

  const [matrizMenuModal, setMatrizMenuModal] = useState(null);
  const [matrizHistorialModal, setMatrizHistorialModal] = useState(null);

  const [matrizRenovarModal, setMatrizRenovarModal] = useState(null);
  const renovandoMatrizRef = useRef(false);
  const [diasRenovarMatriz, setDiasRenovarMatriz] = useState(30);
  const [costoRenovarMatriz, setCostoRenovarMatriz] = useState("");
  const [guardandoRenovacionMatriz, setGuardandoRenovacionMatriz] = useState(false);

  const [ultimaRenovacionDeshacer, setUltimaRenovacionDeshacer] = useState(null);

  const [historialRenovacionesMatrices, setHistorialRenovacionesMatrices] = useState([]);
  const [modalHistorialRenovGeneral, setModalHistorialRenovGeneral] = useState(false);
  const [filtroSoloHoyHistRenov, setFiltroSoloHoyHistRenov] = useState(true);

  const [matrizNotasModal, setMatrizNotasModal] = useState(null);
  const [textoNotasEditModal, setTextoNotasEditModal] = useState("");

  const [vistaPropietarioStock, setVistaPropietarioStock] = useState(
    matrizInicial ? matrizInicial.admin_propietario || "admin" : adminKeyActual
  );
  const [estadoVistaMatriz, setEstadoVistaMatriz] = useState(matrizInicial?.en_papelera ? "papelera" : "activas");
  const [confirmarEliminarMatrizId, setConfirmarEliminarMatrizId] = useState(null);
  const [confirmarBorrarPerfilId, setConfirmarBorrarPerfilId] = useState(null);
  const [confirmarSacarSubId, setConfirmarSacarSubId] = useState(null);
  const [sacandoCliente, setSacandoCliente] = useState(false);

  const [busquedaStock, setBusquedaStock] = useState(busquedaInicial || "");
  const [filtroPlatStock, setFiltroPlatStock] = useState("Todas");

  // Modal Revender perfil de una matriz
  const [modalRevenderAbierto, setModalRevenderAbierto] = useState(false);
  const [matrizRevenderSelId, setMatrizRevenderSelId] = useState("");
  const [perfilRevenderSelId, setPerfilRevenderSelId] = useState("");
  const [clienteNuevoRevender, setClienteNuevoRevender] = useState("");
  const [telNuevoRevender, setTelNuevoRevender] = useState("");
  const [precioRevenderInput, setPrecioRevenderInput] = useState("");
  const [guardandoRevender, setGuardandoRevender] = useState(false);

  // Modal vender cupo / Spotify Invitación desde Stock
  const [ventaMatrizModal, setVentaMatrizModal] = useState(null);
  const [clienteVentaMat, setClienteVentaMat] = useState("");
  const [telVentaMat, setTelVentaMat] = useState("");
  const [correoCliSpotifyMat, setCorreoCliSpotifyMat] = useState("");
  const [perfilSpotifyMat, setPerfilSpotifyMat] = useState("");
  const [precioVentaMat, setPrecioVentaMat] = useState("");
  const [diasVentaMat, setDiasVentaMat] = useState(30);
  const [guardandoVentaMat, setGuardandoVentaMat] = useState(false);

  const [plataforma, setPlataforma] = useState("Netflix");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [spotifyLinkMatriz, setSpotifyLinkMatriz] = useState("");
  const [spotifyDireccionMatriz, setSpotifyDireccionMatriz] = useState("");
  const [costoTotal, setCostoTotal] = useState("");
  const [capacidad, setCapacidad] = useState(6);
  const [diasDuracion, setDiasDuracion] = useState(30);
  const [fechaCompra, setFechaCompra] = useState("");
  const [notasNuevaMatriz, setNotasNuevaMatriz] = useState("");
  const [textoProveedorMatriz, setTextoProveedorMatriz] = useState("");
  const [cargando, setCargando] = useState(false);

  const [proveedorId, setProveedorId] = useState("");
  const [nuevoProvNombre, setNuevoProvNombre] = useState("");
  const [nuevoProvTelefono, setNuevoProvTelefono] = useState("");

  const [matrizCambioPass, setMatrizCambioPass] = useState(null);
  const [nuevaPass, setNuevaPass] = useState("");
  const [guardandoPass, setGuardandoPass] = useState(false);
  const [clavesAnteriores, setClavesAnteriores] = useState([]);

  // Reemplazo por caída de matriz (incluye opción 'revendida')
  const [matrizReemplazarCompleta, setMatrizReemplazarCompleta] = useState(null);
  const [tipoReempMatriz, setTipoReempMatriz] = useState("nueva"); // 'nueva' | 'revendida'
  const [matrizRevendidaOrigenId, setMatrizRevendidaOrigenId] = useState("");
  const [nuevoCorreoMatrizReemp, setNuevoCorreoMatrizReemp] = useState("");
  const [nuevaPassMatrizReemp, setNuevaPassMatrizReemp] = useState("");
  const [textoCrudoMatrizReemp, setTextoCrudoMatrizReemp] = useState("");

  const [perfilModal, setPerfilModal] = useState(null);
  const [nombrePerfilEdit, setNombrePerfilEdit] = useState("");
  const [pinPerfilEdit, setPinPerfilEdit] = useState("");
  const [passMatrizEnPerfilEdit, setPassMatrizEnPerfilEdit] = useState("");

  // Reemplazo por caída desde la personita (incluye 'stock', 'revendida' y 'proveedor')
  const [modoReemplazoEnPersonita, setModoReemplazoEnPersonita] = useState(false);
  const [origenReempPersonita, setOrigenReempPersonita] = useState("stock"); // 'stock' | 'revendida' | 'proveedor'
  const [matrizDestinoReempId, setMatrizDestinoReempId] = useState("");
  const [correoProvReempPersonita, setCorreoProvReempPersonita] = useState("");
  const [passProvReempPersonita, setPassProvReempPersonita] = useState("");
  const [perfilProvReempPersonita, setPerfilProvReempPersonita] = useState("");
  const [pinProvReempPersonita, setPinProvReempPersonita] = useState("");

  const [mensajeReemplazoListo, setMensajeReemplazoListo] = useState(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fecha de hoy y preferencias de localStorage, solo en el navegador
    setFechaCompra(obtenerHoyBoliviaISO());
    try {
      const saved = JSON.parse(localStorage.getItem("moss_mat_rev_habilitadas") || "{}");
      if (saved && typeof saved === "object") setMatricesHabilitadasRev(saved);
    } catch {}
    try {
      const histSaved = JSON.parse(localStorage.getItem(STORAGE_HISTORIAL_RENOV) || "[]");
      if (Array.isArray(histSaved)) setHistorialRenovacionesMatrices(histSaved);
    } catch {}
  }, []);

  const guardarHistorialRenovacionesStorage = (nuevaLista) => {
    setHistorialRenovacionesMatrices(nuevaLista);
    try {
      localStorage.setItem(STORAGE_HISTORIAL_RENOV, JSON.stringify(nuevaLista.slice(0, 120)));
    } catch {}
  };

  const alternarExpandirMatriz = (id) => {
    setMatricesExpandidas((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const abrirNotasMatriz = (matriz) => {
    setMatrizNotasModal(matriz);
    setTextoNotasEditModal(matriz.notas || "");
  };

  const abrirSoporteMatriz = (matriz) => {
    const candidata = matrices.find((otra) => otra.id !== matriz.id && !otra.en_papelera &&
      otra.estado !== "Caida" && matrizVigente(otra) &&
      String(otra.plataforma || "").toLowerCase() === String(matriz.plataforma || "").toLowerCase());
    setTipoReempMatriz("nueva");
    setMatrizRevendidaOrigenId(candidata?.id || "");
    setMatrizReemplazarCompleta(matriz);
    setNuevoCorreoMatrizReemp(matriz.correo);
    setNuevaPassMatrizReemp(matriz.password);
    setTextoCrudoMatrizReemp("");
  };

  const toggleHabilitarMatrizParaRevendedores = (matriz) => {
    const actual =
      matricesHabilitadasRev[matriz.id] !== undefined
        ? Boolean(matricesHabilitadasRev[matriz.id])
        : (matriz.admin_propietario || "admin") === "admin";
    const siguiente = !actual;
    const actualizado = { ...matricesHabilitadasRev, [matriz.id]: siguiente };
    setMatricesHabilitadasRev(actualizado);
    try {
      localStorage.setItem("moss_mat_rev_habilitadas", JSON.stringify(actualizado));
    } catch {}
    notificar(
      siguiente
        ? `✓ Matriz ${matriz.correo} habilitada para revendedores`
        : `🔒 Matriz ${matriz.correo} ocultada para revendedores`
    );
  };

  const hoyISO = obtenerHoyBoliviaISO();
  const calcularDiasRestantes = (fechaCorte) => diasHastaFecha(fechaCorte, hoyISO);

  const esRenovablePlat = (nombrePlat) => esRenovable(nombrePlat, plataformasList);

  const marcarNoRenuevaYLiberarCupo = async (perfil, matriz, subOcup) => {
    if (!perfil || !subOcup) return;
    const { error } = await supabase.from("suscripciones")
      .update({ estado: "Por Revocar", perfil_id: null, nombre_perfil: subOcup.nombre_perfil || perfil.nombre_perfil })
      .eq("id", subOcup.id).eq("perfil_id", perfil.id).select("id").single();
    if (error) return notificar("No se pudo liberar la suscripción.", "error");

    const libre = await liberarPerfil(perfil.id, subOcup.id, { caido: false });
    if (perfilModal?.perfil?.id === perfil.id) setPerfilModal(null);
    await recargarTodo();
    notificar(libre ? `Cupo liberado. Falta revocar el acceso en ${matriz.correo}.` : "El cliente quedó por revocar. Revisa la ocupación del perfil.");
  };

  // Saca a un solo cliente y lo pasa al historial de la matriz. Su venta y sus datos no se borran.
  const sacarClienteAlHistorial = async (sub, matriz) => {
    if (sacandoCliente) return;
    setSacandoCliente(true);
    try {
      const { data, error } = await supabase.from("suscripciones")
        .update({ estado: "Revocada", perfil_id: null })
        .eq("id", sub.id).eq("estado", sub.estado).select("id");
      if (error) return notificar("No se pudo sacar al cliente: " + error.message, "error");
      if (!data?.length) {
        await recargarTodo();
        return notificar("Esa cuenta acaba de cambiar. Revísala e intenta otra vez.", "error");
      }
      let libre = true;
      if (sub.tipo_cuenta === "Cuenta Completa") await liberarPerfilesDeMatriz(matriz.id, sub.id);
      else if (sub.perfil_id) libre = await liberarPerfil(sub.perfil_id, sub.id);
      await recargarTodo();
      notificar(`${sub.nombre_cliente} pasó al historial de la matriz.${libre ? "" : " El perfil sigue ocupado: revisa si lo usa otro cliente."}`);
    } finally {
      setConfirmarSacarSubId(null);
      setSacandoCliente(false);
    }
  };

  const botonSacarCliente = (sub) => (
    <button
      type="button"
      onClick={() => setConfirmarSacarSubId(sub.id)}
      className="p-1.5 rounded-lg bg-rose-950/60 border border-rose-500/60 text-rose-400 hover:bg-rose-600 hover:text-white cursor-pointer"
      title={`Sacar a ${sub.nombre_cliente} y pasarlo al historial`}
      aria-label={`Sacar a ${sub.nombre_cliente} y pasarlo al historial`}
    >
      <UserX className="w-3.5 h-3.5" />
    </button>
  );

  const confirmarSacarCliente = (sub, matriz) => {
    const dias = calcularDiasRestantes(sub.fecha_corte);
    return (
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-red-300">
          ¿Sacar a {sub.nombre_cliente} y pasarlo al historial?
          {dias > 0 ? ` Todavía le ${dias === 1 ? "queda 1 día" : `quedan ${dias} días`}.` : ""}
        </span>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={sacandoCliente}
            onClick={() => sacarClienteAlHistorial(sub, matriz)}
            className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {sacandoCliente ? "Sacando…" : "Sí, sacar"}
          </button>
          <button
            type="button"
            disabled={sacandoCliente}
            onClick={() => setConfirmarSacarSubId(null)}
            className="px-2.5 py-1 bg-gray-800 text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            No
          </button>
        </div>
      </div>
    );
  };

  const estadosLiberables = ["Activa", "Caida", "Vencida"];
  // Los no renovables (ChatGPT, Prime) solo salen al cambiar la clave, para que un vencido no reciba la nueva
  const clientesPorLiberar = (matriz, soloVencidos = false, porCambioDeClave = false) => {
    if (!porCambioDeClave && !esRenovablePlat(matriz.plataforma)) return [];
    const cuentas = (matriz.perfiles_matriz || []).flatMap((perfil) => cuentasPorPerfil.get(perfil.id) || []);
    return cuentas.filter((sub) => !sub.en_papelera &&
      estadosLiberables.includes(sub.estado) &&
      calcularDiasRestantes(sub.fecha_corte) <= (soloVencidos ? -1 : 1));
  };

  // Saca a los clientes de sus perfiles y deja libres los cupos que nadie más usa
  const soltarClientesMatriz = async (matriz, { soloVencidos, estado, cambiosPerfil, porCambioDeClave = false }) => {
    const porPerfil = new Map();
    for (const sub of clientesPorLiberar(matriz, soloVencidos, porCambioDeClave)) {
      const ids = porPerfil.get(sub.perfil_id) || [];
      ids.push(sub.id);
      porPerfil.set(sub.perfil_id, ids);
    }
    const hoy = obtenerHoyBoliviaISO();
    const corte = sumarDiasISO(hoy, soloVencidos ? -1 : 1);
    let clientes = 0;
    let cupos = 0;
    let huboError = false;
    for (const [perfilId, ids] of porPerfil) {
      const { data, error } = await supabase.from("suscripciones")
        .update({ estado, perfil_id: null })
        .in("id", ids).lte("fecha_corte", corte).eq("perfil_id", perfilId)
        .in("estado", estadosLiberables).not("en_papelera", "is", true).select("id");
      if (error) {
        huboError = true;
        continue;
      }
      if (data?.length) {
        clientes += data.length;
        if (await liberarPerfil(perfilId, data.map((sub) => sub.id), cambiosPerfil)) cupos += 1;
      }
    }
    return { clientes, cupos, huboError };
  };

  // Con la clave cambiada, los vencidos y los que estaban por revocar ya no tienen acceso
  const revocarPorCambioDeClave = async (matriz) => {
    const vencidos = await soltarClientesMatriz(matriz, { soloVencidos: true, estado: "Revocada", cambiosPerfil: {}, porCambioDeClave: true });
    const { data, error } = await supabase.from("suscripciones")
      .update({ estado: "Revocada" }).eq("matriz_id", matriz.id)
      .in("estado", ["Por Revocar", "Vencida"]).is("perfil_id", null).not("en_papelera", "is", true).select("id");
    return {
      revocados: vencidos.clientes + (data?.length || 0),
      cupos: vencidos.cupos,
      fallo: vencidos.huboError || Boolean(error)
    };
  };

  const liberarClientesMatriz = async (matriz, soloVencidos = false) => {
    const { clientes, cupos, huboError } = await soltarClientesMatriz(matriz, {
      soloVencidos,
      estado: "Por Revocar",
      cambiosPerfil: { caido: false }
    });
    await recargarTodo();
    const mensaje = clientes ? `Clientes por revocar: ${clientes}. Cupos liberados: ${cupos}.` : "No hay clientes para liberar.";
    notificar(huboError ? mensaje + " Algunos cambios fallaron." : mensaje, huboError ? "error" : "exito");
  };

  const cuentasRevocadas = (matriz) => suscripciones.filter((sub) =>
    sub.matriz_id === matriz.id && !sub.en_papelera && sub.estado === "Revocada"
  );

  const cuentasPorMatriz = useMemo(() => agruparPor(suscripciones, "matriz_id"), [suscripciones]);
  const cuentasPorPerfil = agruparPor(suscripciones, "perfil_id");
  const corteBanco = movimientosYolo.length >= limiteHistorialInicial ? movimientosYolo.at(-1)?.fecha : null;
  const corteCuentas = suscripciones.length >= limiteHistorialInicial ? suscripciones.at(-1)?.creado_en : null;
  const [historialAnteriorStock, setHistorialAnteriorStock] = useState(null);
  useEffect(() => {
    if (!corteBanco && !corteCuentas) return;
    let activo = true;
    leerHistorialAnteriorStock(corteBanco, corteCuentas).then(([movimientos, cuentas]) => {
      if (activo) setHistorialAnteriorStock({ corteBanco, corteCuentas, movimientos, cuentas });
    }, () => {
      if (activo) setHistorialAnteriorStock({ corteBanco, corteCuentas, error: true });
    });
    return () => { activo = false; };
  }, [corteBanco, corteCuentas]);
  const historialCoincide = historialAnteriorStock?.corteBanco === corteBanco &&
    historialAnteriorStock?.corteCuentas === corteCuentas;
  const historialPendiente = Boolean(corteBanco || corteCuentas) && !historialCoincide;
  const historialError = historialCoincide && historialAnteriorStock.error;
  const cuentasAnteriores = historialAnteriorStock?.cuentas;
  const movimientosAnteriores = historialAnteriorStock?.movimientos;
  const cuentasParaBalances = useMemo(() => (
    cuentasAnteriores ? agruparPor(unirHistorial(suscripciones, cuentasAnteriores), "matriz_id") : cuentasPorMatriz
  ), [suscripciones, cuentasAnteriores, cuentasPorMatriz]);
  const movimientosPorReferencia = useMemo(() => (
    agruparPor(unirHistorial(movimientosYolo, movimientosAnteriores), "referencia_id")
  ), [movimientosYolo, movimientosAnteriores]);
  const balancesPorMatriz = useMemo(() => new Map(matrices.map((matriz) => [
    matriz.id, calcularCicloMatriz(matriz, cuentasParaBalances.get(matriz.id) || [], movimientosPorReferencia)
  ])), [matrices, cuentasParaBalances, movimientosPorReferencia]);
  const calcularBalanceMatriz = (matriz) => balancesPorMatriz.get(matriz.id)
    ?? calcularCicloMatriz(matriz, [], movimientosPorReferencia);

  const abrirModalRevenderGeneral = (perfilInicial = null, matrizInicial = null) => {
    const disponibles = matrices.filter((m) => !m.en_papelera && calcularDiasRestantes(m.fecha_corte_matriz) >= 0);
    const primeraMat = matrizInicial || disponibles[0];
    const primerPerfil = perfilInicial || primeraMat?.perfiles_matriz?.[0];
    setMatrizRevenderSelId(primeraMat?.id || "");
    setPerfilRevenderSelId(primerPerfil?.id || "");
    setClienteNuevoRevender("");
    setTelNuevoRevender("");
    setPrecioRevenderInput("0");
    setModalRevenderAbierto(true);
  };

  const matrizRevenderActiva = useMemo(
    () => matrices.find((m) => m.id === matrizRevenderSelId) || null,
    [matrices, matrizRevenderSelId]
  );

  const subAnteriorEnPerfilRevender = useMemo(() => {
    if (!perfilRevenderSelId) return null;
    return (
      suscripciones.find(
        (s) => s.perfil_id === perfilRevenderSelId && !s.en_papelera && s.estado !== "Reembolsada"
      ) || null
    );
  }, [suscripciones, perfilRevenderSelId]);

  // Matrices de la misma plataforma ordenadas por cercanía a la fecha de vencimiento del cliente
  const matricesOrdenadasPorCercaniaCliente = useMemo(() => {
    const hoy = obtenerHoyBoliviaISO();
    const basePlat = matrizRevenderActiva?.plataforma || "";
    const fechaRefCliente =
      extraerFechaLocalISO(subAnteriorEnPerfilRevender?.fecha_corte) || hoy;

    const candidatas = matrices.filter(
      (m) =>
        !m.en_papelera &&
        diasHastaFecha(m.fecha_corte_matriz, hoy) >= 0 &&
        (!basePlat || String(m.plataforma || "").toLowerCase() === String(basePlat).toLowerCase())
    );

    return [...candidatas].sort((a, b) => {
      const diffA = Math.abs(
        diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, fechaRefCliente)
      );
      const diffB = Math.abs(
        diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, fechaRefCliente)
      );
      return diffA - diffB;
    });
  }, [matrices, matrizRevenderActiva, subAnteriorEnPerfilRevender]);

  const confirmarRevenderPerfilSeleccionado = async (e) => {
    e.preventDefault();
    if (guardandoRevender) return;
    if (!matrizRevenderActiva || !perfilRevenderSelId) {
      return notificar("Selecciona una matriz y un perfil", "error");
    }
    if (!clienteNuevoRevender.trim() || !telNuevoRevender.trim()) {
      return notificar("Completa nombre y teléfono del nuevo cliente", "error");
    }

    const slot = (matrizRevenderActiva.perfiles_matriz || []).find(
      (p) => p.id === perfilRevenderSelId
    );
    if (!slot) return notificar("Perfil no encontrado", "error");

    const montoCob = Number(precioRevenderInput || 0);
    if (!Number.isFinite(montoCob) || montoCob < 0) return notificar("Ingresa un importe cobrado válido.", "error");
    setGuardandoRevender(true);
    try {
      const hoyStr = obtenerHoyBoliviaISO();

      // Conserva la fecha de vencimiento existente del cliente sin modificarla
      const fechaCorteConservada =
        extraerFechaLocalISO(subAnteriorEnPerfilRevender?.fecha_corte) ||
        extraerFechaLocalISO(matrizRevenderActiva.fecha_corte_matriz) ||
        sumarDiasISO(hoyStr, 30);

      const diasConservados = Math.max(
        1,
        subAnteriorEnPerfilRevender?.dias_totales ||
          Math.max(1, calcularDiasRestantes(fechaCorteConservada))
      );
      const mesesConservados = Math.max(
        1,
        subAnteriorEnPerfilRevender?.meses_contratados || Math.round(diasConservados / 30)
      );

      const { data: nuevaSub, error: errSub } = await supabase
        .from("suscripciones")
        .insert([
          {
            admin_propietario: matrizRevenderActiva.admin_propietario || adminKeyActual,
            tipo_comprador: "cliente",
            telefono_cliente: telNuevoRevender.trim(),
            nombre_cliente: clienteNuevoRevender.trim(),
            plataforma: matrizRevenderActiva.plataforma,
            tipo_cuenta: "1 Dispositivo",
            origen: "revendida",
            matriz_id: matrizRevenderActiva.id,
            perfil_id: slot.id,
            proveedor_id: matrizRevenderActiva.proveedor_id || null,
            nombre_proveedor: matrizRevenderActiva.nombre_proveedor || null,
            telefono_proveedor: matrizRevenderActiva.telefono_proveedor || null,
            correo_cuenta: matrizRevenderActiva.correo,
            password_cuenta: matrizRevenderActiva.password || "",
            nombre_perfil: slot.nombre_perfil,
            pin_perfil: slot.pin || "",
            costo_proveedor: 0,
            precio_venta: montoCob,
            pagado_al_admin: true,
            meses_contratados: mesesConservados,
            dias_totales: diasConservados,
            fecha_venta: hoyStr,
            fecha_corte: fechaCorteConservada,
            estado: "Activa"
          }
        ])
        .select()
        .single();

      if (errSub) throw errSub;

      // Con la venta guardada ya se puede entregar. Lo demás se envía a la vez.
      const guardado = Promise.all([
        supabase.from("perfiles_matriz").update({ ocupado: true, caido: false }).eq("id", slot.id),
        supabase.from("clientes").upsert(
          [{ telefono: telNuevoRevender.trim(), nombre: clienteNuevoRevender.trim() }],
          { onConflict: "telefono" }
        ),
        subAnteriorEnPerfilRevender
          ? supabase.from("suscripciones").update({ estado: "Revendida", perfil_id: null }).eq("id", subAnteriorEnPerfilRevender.id)
          : null,
        montoCob > 0
          ? supabase.from("movimientos_yolo").insert([
              {
                admin_propietario: matrizRevenderActiva.admin_propietario || adminKeyActual,
                tipo: "Ingreso Venta",
                monto: Math.abs(montoCob),
                afecta_ganancia_neta: true,
                descripcion: `Reventa ${matrizRevenderActiva.plataforma} (${slot.nombre_perfil}) a ${clienteNuevoRevender.trim()}`,
                referencia_id: nuevaSub.id
              }
            ])
          : null
      ]);

      const msg = generarMensajeEntrega(
        clienteNuevoRevender.trim(),
        telNuevoRevender.trim(),
        [
          {
            plataforma: matrizRevenderActiva.plataforma,
            tipoCuenta: "1 Dispositivo",
            correoFinal: matrizRevenderActiva.correo,
            passFinal: matrizRevenderActiva.password,
            perfilFinal: slot.nombre_perfil,
            pinFinal: slot.pin,
            meses: mesesConservados,
            diasTotales: diasConservados,
            fechaCorte: fechaCorteConservada,
            precioVenta: montoCob,
            linkCodigo: enlaceCodigo(nuevaSub, matrices)
          }
        ],
        "",
        null,
        false,
        ""
      );

      setModalRevenderAbierto(false);
      setMensajeReemplazoListo(msg);
      const fallo = (await guardado).some((r) => r?.error);
      await recargarTodo();
      if (fallo) {
        return notificar("La venta se guardó, pero falta confirmar el perfil o el banco. Revísalos antes de volver a registrarla.", "error");
      }
      notificar(`¡${slot.nombre_perfil} revendido manteniendo corte ${formatearFechaDMA(fechaCorteConservada)}!`);
    } catch (err) {
      notificar("Error al revender: " + err.message, "error");
    } finally {
      setGuardandoRevender(false);
    }
  };

  const abrirModalVenderDesdeMatriz = (matriz) => {
    const cfg = plataformasList.find(
      (p) => String(p.nombre || "").toLowerCase() === String(matriz.plataforma || "").toLowerCase()
    );
    setVentaMatrizModal(matriz);
    setClienteVentaMat("");
    setTelVentaMat("");
    setCorreoCliSpotifyMat("");
    setPerfilSpotifyMat("");
    setPrecioVentaMat(String(cfg?.precioCliente ?? 20));
    setDiasVentaMat(30);
  };

  const confirmarVentaDesdeMatriz = async (e) => {
    e.preventDefault();
    if (!ventaMatrizModal) return;
    if (!clienteVentaMat.trim() || !telVentaMat.trim()) {
      return notificar("Completa nombre y teléfono del cliente", "error");
    }

    const libres = (ventaMatrizModal.perfiles_matriz || [])
      .filter((p) => !p.ocupado && !p.caido)
      .sort((a, b) => (a.es_extra_final !== b.es_extra_final ? (a.es_extra_final ? 1 : -1) : a.numero_slot - b.numero_slot));
    const slot = libres[0];
    if (!slot) return notificar("No hay cupos libres en esta matriz", "error");

    const esSpotInv = String(ventaMatrizModal.plataforma || "").toLowerCase().includes("spotify");
    if (esSpotInv && !correoCliSpotifyMat.trim()) {
      return notificar("Ingresa el correo del cliente para Spotify", "error");
    }

    setGuardandoVentaMat(true);
    try {
      const diasTot = Math.max(1, Number(diasVentaMat || 30));
      const mesesTot = Math.max(1, Math.round(diasTot / 30));
      const montoCob = Number(precioVentaMat || 0);
      const fechaVentaStr = obtenerHoyBoliviaISO();
      const fechaCorteStr = sumarDiasISO(fechaVentaStr, diasTot);

      const linkMat =
        (String(ventaMatrizModal.password || "").startsWith("http")
          ? ventaMatrizModal.password.trim()
          : "") || ((ventaMatrizModal.notas || "").match(/https?:\/\/\S+/i)?.[0] || "");
      const dirMat =
        slot.pin ||
        ((ventaMatrizModal.notas || "").match(/📍\s*Dirección:\s*(.+)/i)?.[1]?.trim() || "");

      const correoFinal = esSpotInv ? correoCliSpotifyMat.trim() : ventaMatrizModal.correo;
      const passFinal = esSpotInv ? linkMat : ventaMatrizModal.password || "";
      const perfilFinal = esSpotInv
        ? perfilSpotifyMat.trim() || slot.nombre_perfil || "Perfil Spotify"
        : slot.nombre_perfil;
      const pinFinal = esSpotInv ? dirMat : slot.pin || "";

      const { data: nuevaSub, error: errSub } = await supabase
        .from("suscripciones")
        .insert([
          {
            admin_propietario: ventaMatrizModal.admin_propietario || adminKeyActual,
            tipo_comprador: "cliente",
            telefono_cliente: telVentaMat.trim(),
            nombre_cliente: clienteVentaMat.trim(),
            plataforma: ventaMatrizModal.plataforma,
            tipo_cuenta: esSpotInv ? "Por Invitación" : "1 Dispositivo",
            origen: "stock",
            matriz_id: ventaMatrizModal.id,
            perfil_id: slot.id,
            proveedor_id: ventaMatrizModal.proveedor_id || null,
            nombre_proveedor: ventaMatrizModal.nombre_proveedor || null,
            telefono_proveedor: ventaMatrizModal.telefono_proveedor || null,
            correo_cuenta: correoFinal,
            password_cuenta: passFinal,
            nombre_perfil: perfilFinal,
            pin_perfil: pinFinal,
            costo_proveedor: 0,
            precio_venta: montoCob,
            pagado_al_admin: true,
            meses_contratados: mesesTot,
            dias_totales: diasTot,
            fecha_venta: fechaVentaStr,
            fecha_corte: fechaCorteStr,
            estado: "Activa"
          }
        ])
        .select()
        .single();

      if (errSub) throw errSub;

      const guardado = Promise.all([
        supabase.from("perfiles_matriz").update({ ocupado: true }).eq("id", slot.id),
        supabase.from("clientes").upsert(
          [{ telefono: telVentaMat.trim(), nombre: clienteVentaMat.trim() }],
          { onConflict: "telefono" }
        ),
        supabase.from("movimientos_yolo").insert([
          {
            admin_propietario: ventaMatrizModal.admin_propietario || adminKeyActual,
            tipo: "Ingreso Venta",
            monto: Math.abs(montoCob),
            afecta_ganancia_neta: true,
            descripcion: `Venta ${ventaMatrizModal.plataforma} (${diasTot}d) a ${clienteVentaMat.trim()}`,
            referencia_id: nuevaSub.id
          }
        ])
      ]);

      const msg = generarMensajeEntrega(
        clienteVentaMat.trim(),
        telVentaMat.trim(),
        [
          {
            plataforma: ventaMatrizModal.plataforma,
            tipoCuenta: esSpotInv ? "Por Invitación" : "1 Dispositivo",
            correoFinal,
            passFinal,
            perfilFinal,
            pinFinal,
            linkInvitacion: esSpotInv ? linkMat : "",
            direccion: esSpotInv ? dirMat : "",
            meses: mesesTot,
            diasTotales: diasTot,
            fechaCorte: fechaCorteStr,
            precioVenta: montoCob,
            linkCodigo: enlaceCodigo(nuevaSub, matrices)
          }
        ],
        "",
        null,
        false,
        ""
      );

      setVentaMatrizModal(null);
      setMensajeReemplazoListo(msg);
      const fallo = (await guardado).some((r) => r.error);
      await recargarTodo();
      if (fallo) {
        return notificar("La venta se guardó, pero falta confirmar el perfil o el banco. Revísalos antes de volver a registrarla.", "error");
      }
      notificar("¡Venta registrada desde la matriz!");
    } catch (err) {
      notificar("Error: " + err.message, "error");
    } finally {
      setGuardandoVentaMat(false);
    }
  };

  const agregarPerfilExtraAMatriz = async (matriz) => {
    const perfilesActuales = matriz.perfiles_matriz || [];
    const maxSlot = perfilesActuales.reduce(
      (max, p) => Math.max(max, Number(p.numero_slot || 0)),
      0
    );
    const nuevoNumeroSlot = maxSlot + 1;
    const nuevaCapacidad = perfilesActuales.length + 1;

    const cfgPlat = plataformasList.find((p) => p.nombre === matriz.plataforma);
    const { error } = await supabase.from("perfiles_matriz").insert([
      {
        matriz_id: matriz.id,
        numero_slot: nuevoNumeroSlot,
        nombre_perfil: `Perfil ${nuevoNumeroSlot}`,
        pin: pinNuevoPerfil(matriz.plataforma, nuevoNumeroSlot, cfgPlat),
        es_extra_final: false,
        ocupado: false,
        caido: false
      }
    ]);

    if (error) return notificar("Error al agregar perfil: " + error.message, "error");

    await supabase
      .from("matrices_stock")
      .update({ capacidad_total: nuevaCapacidad })
      .eq("id", matriz.id);

    await recargarTodo();
    notificar(`➕ Perfil ${nuevoNumeroSlot} agregado a ${matriz.plataforma}`);
  };

  const eliminarPerfilIndividualConfirmado = async (perfil, matriz) => {
    await supabase.from("suscripciones").update({ perfil_id: null }).eq("perfil_id", perfil.id);
    const { error } = await supabase.from("perfiles_matriz").delete().eq("id", perfil.id);
    if (error) return notificar("Error al eliminar perfil: " + error.message, "error");

    const nuevaCapacidad = Math.max(1, (matriz.perfiles_matriz || []).length - 1);
    await supabase.from("matrices_stock").update({ capacidad_total: nuevaCapacidad }).eq("id", matriz.id);

    setConfirmarBorrarPerfilId(null);
    if (perfilModal?.perfil?.id === perfil.id) setPerfilModal(null);
    await recargarTodo();
    notificar(`🗑️ ${perfil.nombre_perfil} eliminado de la matriz`);
  };

  const abrirModalPersonita = (perfil, matriz, subOcupante) => {
    const candidatasReemp = matrices.filter(
      (m) =>
        !m.en_papelera &&
        m.id !== matriz.id &&
        String(m.plataforma || "").toLowerCase() === String(matriz.plataforma || "").toLowerCase() &&
        matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
    );
    const refFecha = extraerFechaLocalISO(subOcupante?.fecha_corte) || obtenerHoyBoliviaISO();
    const ordenadaReemp = [...candidatasReemp].sort(
      (a, b) =>
        Math.abs(diferenciaDiasEntreFechasISO(a.fecha_corte_matriz, refFecha)) -
        Math.abs(diferenciaDiasEntreFechasISO(b.fecha_corte_matriz, refFecha))
    );

    setPerfilModal({ perfil, matriz, subOcupante });
    const deSpotify = subOcupante && esSpotify(matriz.plataforma);
    setNombrePerfilEdit((deSpotify && nombreEnSpotify(subOcupante)) || (deSpotify ? "" : perfil.nombre_perfil) || "");
    setPinPerfilEdit((deSpotify && subOcupante.pin_perfil) || perfil.pin || "");
    setPassMatrizEnPerfilEdit(matriz.password || "");
    setModoReemplazoEnPersonita(false);
    setOrigenReempPersonita("stock");
    setMatrizDestinoReempId(ordenadaReemp[0]?.id || "");
    setCorreoProvReempPersonita("");
    setPassProvReempPersonita("");
    setPerfilProvReempPersonita(perfil.nombre_perfil || "1 Dispositivo");
    setPinProvReempPersonita("");
  };

  const enviarMatrizAPapelera = async (matriz) => {
    await supabase.from("matrices_stock").update({ en_papelera: true }).eq("id", matriz.id);
    await supabase.from("movimientos_yolo").delete().eq("referencia_id", matriz.id).eq("tipo", "Costo Matriz");
    await recargarTodo();
    notificar("🗑️ Matriz enviada a la Papelera y saldo restaurado");
  };

  const recuperarMatrizDePapelera = async (matriz) => {
    await supabase.from("matrices_stock").update({ en_papelera: false, estado: "Activa" }).eq("id", matriz.id);
    if (Number(matriz.costo_total) > 0) {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: matriz.admin_propietario || adminKeyActual,
          tipo: "Costo Matriz",
          monto: -Math.abs(Number(matriz.costo_total)),
          afecta_ganancia_neta: true,
          descripcion: `Compra matriz ${matriz.plataforma} (${matriz.correo})`,
          referencia_id: matriz.id
        }
      ]);
    }
    await recargarTodo();
    notificar("♻️ Matriz recuperada a tu Stock activo");
  };

  const eliminarMatrizDefinitivamente = async (matriz) => {
    const { data: vigentes, error: errorConsulta } = await supabase.from("suscripciones")
      .select("id").eq("matriz_id", matriz.id).not("en_papelera", "is", true)
      .in("estado", ["Activa", "Caida"]).gte("fecha_corte", obtenerHoyBoliviaISO()).limit(1);
    if (errorConsulta) return notificar("No se pudo verificar el estado de los clientes.", "error");
    if (vigentes?.length) return notificar("La matriz todavía tiene clientes vigentes. Dale soporte antes de eliminarla.", "error");

    const { error: desvincular } = await supabase.from("suscripciones")
      .update({ matriz_id: null, perfil_id: null, origen: "proveedor" }).eq("matriz_id", matriz.id);
    if (desvincular) return notificar(desvincular.message, "error");
    const { error: perfiles } = await supabase.from("perfiles_matriz").delete().eq("matriz_id", matriz.id);
    if (perfiles) {
      await recargarTodo();
      return notificar("Se desvincularon las cuentas, pero quedaron perfiles pendientes de eliminar.", "error");
    }
    const { error: borrar } = await supabase.from("matrices_stock").delete().eq("id", matriz.id).select("id").single();
    if (borrar) {
      await recargarTodo();
      return notificar("Se eliminaron los perfiles, pero la matriz sigue en Stock.", "error");
    }
    setConfirmarEliminarMatrizId(null);
    await recargarTodo();
    notificar("🗑️ Matriz eliminada para siempre");
  };

  const guardarNotasRapidasMatriz = async () => {
    if (!matrizNotasModal) return;
    await supabase.from("matrices_stock").update({ notas: textoNotasEditModal }).eq("id", matrizNotasModal.id);
    setMatrizNotasModal({ ...matrizNotasModal, notas: textoNotasEditModal });
    await recargarTodo();
    notificar("📝 Notas / Código 2FA guardados");
  };

  // Reemplazo por caída desde la personita (soporta Otra Matriz Stock, Revendida y Proveedor sin cambiar fecha del cliente)
  const ejecutarReemplazoDesdePersonita = async () => {
    if (!perfilModal?.subOcupante) return;
    const sub = perfilModal.subOcupante;

    let nuevosDatos = {
      estado: "Activa",
      fue_reemplazada: true,
      fecha_corte: sub.fecha_corte,
      fecha_venta: sub.fecha_venta,
      dias_totales: sub.dias_totales,
      meses_contratados: sub.meses_contratados,
      precio_venta: sub.precio_venta
    };

    if (origenReempPersonita === "stock" || origenReempPersonita === "revendida") {
      const mat = matrices.find((m) => m.id === matrizDestinoReempId);
      if (!mat) return notificar("Selecciona la matriz de destino", "error");
      const libres = (mat.perfiles_matriz || [])
        .filter((p) => !p.ocupado && !p.caido)
        .sort((a, b) => a.numero_slot - b.numero_slot);
      const slot = libres[0];
      if (!slot) return notificar("Esa matriz no tiene perfiles libres", "error");

      nuevosDatos = {
        ...nuevosDatos,
        origen: origenReempPersonita === "revendida" ? "revendida" : "stock",
        matriz_id: mat.id,
        perfil_id: slot.id,
        ...conservarDatosSpotify(sub, mat, {
          correo_cuenta: mat.correo,
          password_cuenta: mat.password,
          nombre_perfil: slot.nombre_perfil,
          pin_perfil: slot.pin
        })
      };
    } else {
      if (!correoProvReempPersonita.trim()) return notificar("Escribe el correo de reemplazo", "error");
      nuevosDatos = {
        ...nuevosDatos,
        origen: "proveedor",
        matriz_id: null,
        perfil_id: null,
        correo_cuenta: correoProvReempPersonita.trim(),
        password_cuenta: passProvReempPersonita.trim(),
        nombre_perfil: perfilProvReempPersonita.trim() || "1 Dispositivo",
        pin_perfil: pinProvReempPersonita.trim()
      };
    }

    const { data: actualizada, error } = await supabase
      .from("suscripciones")
      .update(nuevosDatos)
      .eq("id", sub.id)
      .select()
      .single();

    if (error) return notificar("Error: " + error.message, "error");

    const msg = generarMensajeEntrega(
      actualizada.nombre_cliente,
      actualizada.telefono_cliente,
      [
        {
          plataforma: actualizada.plataforma,
          tipoCuenta: actualizada.tipo_cuenta || "1 Dispositivo",
          correoFinal: actualizada.correo_cuenta,
          passFinal: actualizada.password_cuenta,
          perfilFinal: actualizada.nombre_perfil,
          pinFinal: actualizada.pin_perfil,
          meses: actualizada.meses_contratados || 1,
          diasTotales: actualizada.dias_totales || 30,
          fechaCorte: actualizada.fecha_corte,
          precioVenta: actualizada.precio_venta,
          linkCodigo: enlaceCodigo(actualizada, matrices)
        }
      ],
      "",
      "REEMPLAZO DE CUENTA",
      actualizada.tipo_comprador === "revendedor" || actualizada.tipo_comprador === "subadmin"
    );

    setPerfilModal(null);
    setMensajeReemplazoListo(msg);
    await Promise.all([
      liberarPerfil(perfilModal.perfil.id, sub.id, { caido: true }),
      nuevosDatos.perfil_id
        ? supabase.from("perfiles_matriz").update({ ocupado: true, caido: false }).eq("id", nuevosDatos.perfil_id)
        : null
    ]);
    await recargarTodo();
    notificar("¡Cliente reemplazado conservando su fecha de vencimiento!");
  };

  // Reemplazo de matriz completa por caída (soporta nueva cuenta o matriz revendida sin modificar fecha de clientes)
  const ejecutarReemplazoMatrizCompleta = async (e) => {
    e.preventDefault();
    if (!matrizReemplazarCompleta) return;

    if (tipoReempMatriz === "revendida") {
      const matRev = matrices.find((m) => m.id === matrizRevendidaOrigenId);
      if (!matRev) return notificar("Selecciona la matriz revendida de reemplazo", "error");

      await supabase
        .from("matrices_stock")
        .update({
          correo: matRev.correo,
          password: matRev.password || "",
          estado: "Activa"
        })
        .eq("id", matrizReemplazarCompleta.id);

      await supabase
        .from("perfiles_matriz")
        .update({ caido: false })
        .eq("matriz_id", matrizReemplazarCompleta.id);

      await supabase
        .from("suscripciones")
        .update({
          correo_cuenta: matRev.correo,
          password_cuenta: matRev.password || "",
          origen: "revendida",
          fue_reemplazada: true,
          estado: "Activa"
        })
        .eq("matriz_id", matrizReemplazarCompleta.id)
        .in("estado", ["Activa", "Caida"]);

      setMatrizReemplazarCompleta(null);
      await recargarTodo();
      notificar("¡Matriz reemplazada con cuenta revendida sin alterar vencimientos!");
      return;
    }

    if (!nuevoCorreoMatrizReemp.trim()) {
      return notificar("Ingresa el nuevo correo para la matriz", "error");
    }

    await supabase
      .from("matrices_stock")
      .update({
        correo: nuevoCorreoMatrizReemp.trim(),
        password: nuevaPassMatrizReemp.trim(),
        estado: "Activa"
      })
      .eq("id", matrizReemplazarCompleta.id);

    await supabase.from("perfiles_matriz").update({ caido: false }).eq("matriz_id", matrizReemplazarCompleta.id);

    await supabase
      .from("suscripciones")
      .update({
        correo_cuenta: nuevoCorreoMatrizReemp.trim(),
        password_cuenta: nuevaPassMatrizReemp.trim(),
        fue_reemplazada: true,
        estado: "Activa"
      })
      .eq("matriz_id", matrizReemplazarCompleta.id)
      .in("estado", ["Activa", "Caida"]);

    setMatrizReemplazarCompleta(null);
    await recargarTodo();
    notificar("¡Matriz reemplazada sin alterar vencimientos!");
  };

  const guardarEdicionPerfilModal = async (e) => {
    e.preventDefault();
    if (!perfilModal) return;

    // En Spotify el nombre es del cliente: se guarda en su venta y el cupo conserva el suyo
    const clienteSpotify = esSpotify(perfilModal.matriz.plataforma) ? perfilModal.subOcupante : null;
    const nombre = nombrePerfilEdit.trim();
    const pin = pinPerfilEdit.trim();
    await supabase
      .from("perfiles_matriz")
      .update(clienteSpotify ? { pin } : { pin, nombre_perfil: nombre })
      .eq("id", perfilModal.perfil.id);

    const guardarEnVenta = supabase
      .from("suscripciones")
      .update({ pin_perfil: pin, nombre_perfil: nombre || perfilModal.perfil.nombre_perfil });
    await (clienteSpotify
      ? guardarEnVenta.eq("id", clienteSpotify.id)
      : guardarEnVenta.eq("perfil_id", perfilModal.perfil.id).eq("estado", "Activa"));

    let salida = null;
    if (passMatrizEnPerfilEdit.trim() !== (perfilModal.matriz.password || "")) {
      const { error } = await supabase
        .from("matrices_stock")
        .update({ password: passMatrizEnPerfilEdit.trim() })
        .eq("id", perfilModal.matriz.id);
      if (error) return notificar("No se pudo guardar la contraseña de la matriz.", "error");
      if (passMatrizEnPerfilEdit.trim()) salida = await revocarPorCambioDeClave(perfilModal.matriz);

      await supabase
        .from("suscripciones")
        .update({ password_cuenta: passMatrizEnPerfilEdit.trim() })
        .eq("matriz_id", perfilModal.matriz.id)
        .eq("estado", "Activa");
    }

    if (salida?.revocados) setPerfilModal(null);
    await recargarTodo();
    if (salida?.fallo) return notificar("Datos guardados, pero algunos perfiles no se liberaron. Revísalos en Stock.", "error");
    notificar(salida?.revocados
      ? `Datos guardados. Accesos revocados: ${salida.revocados}. Cupos liberados ahora: ${salida.cupos}.`
      : "Datos guardados");
  };

  const guardarNuevoProveedor = async (e) => {
    e.preventDefault();
    if (!nuevoProvNombre.trim() || !nuevoProvTelefono.trim()) {
      return notificar("Completa nombre y teléfono", "error");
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
    if (data) setProveedorId(data.id);
    notificar("Proveedor registrado y compartido");
  };

  const cuposPorDefecto = (nombrePlat, respaldo = 5) => {
    const found = plataformasList.find((p) => p.nombre === nombrePlat);
    return nombrePlat.toLowerCase().includes("chatgpt") ? 15 : found?.perfilesDefault || respaldo;
  };

  const handleSelectPlataforma = (nombrePlat) => {
    setPlataforma(nombrePlat);
    setCapacidad(cuposPorDefecto(nombrePlat, capacidad));
  };

  const procesarTextoMatriz = (texto) => {
    setTextoProveedorMatriz(texto);
    const extraido = extraerDatosProveedor(texto);
    if (extraido.correo) setCorreo(extraido.correo);
    if (extraido.password) setPassword(extraido.password);
    if (extraido.linkInvitacion) setSpotifyLinkMatriz(extraido.linkInvitacion);
    if (extraido.direccion) setSpotifyDireccionMatriz(extraido.direccion);
    if (extraido.notas) setNotasNuevaMatriz(extraido.notas);
    notificar("Datos extraídos limpiamente");
  };

  const esSpotifyMatriz = plataforma.toLowerCase().includes("spotify");

  const usaPerfiles = (nombre) => {
    const nombreNormalizado = String(nombre || "").toLowerCase();
    const config = plataformasList.find((p) => p.nombre.toLowerCase() === nombreNormalizado);
    return /netflix|disney|hbo|\bmax\b|prime|amazon|crunchy|paramount/.test(nombreNormalizado) || config?.pidePerfil === true;
  };

  const guardarEstadoPerfiles = (matrizId, creados) => supabase.from("ajustes_sistema").upsert(
    { clave: "perfiles_creados_matriz:" + matrizId, valor: String(creados) },
    { onConflict: "clave" }
  );

  const cambiarEstadoPerfiles = async (matriz, creados) => {
    if (guardandoEstadoPerfiles) return;
    setGuardandoEstadoPerfiles(true);
    try {
      const { error } = await guardarEstadoPerfiles(matriz.id, creados);
      if (error) return notificar("No se pudo guardar el estado de los perfiles.", "error");
      await recargarTodo(["ajustes_sistema"]);
    } finally {
      setGuardandoEstadoPerfiles(false);
    }
  };

  const crearMatriz = async (e) => {
    e.preventDefault();
    if (!correo || costoTotal === "") return notificar("Completa correo y costo", "error");
    setCargando(true);
    try {
      const fechaBaseStr = fechaCompra || obtenerHoyBoliviaISO();
      const fechaCorte = sumarDiasISO(fechaBaseStr, Number(diasDuracion));
      const provObj = proveedores.find((p) => p.id === (proveedorId || proveedores[0]?.id));

      const notasFinalesMatriz = esSpotifyMatriz
        ? [
            notasNuevaMatriz.trim(),
            spotifyLinkMatriz.trim() ? `🔗 Link Invitación: ${spotifyLinkMatriz.trim()}` : "",
            spotifyDireccionMatriz.trim() ? `📍 Dirección: ${spotifyDireccionMatriz.trim()}` : ""
          ]
            .filter(Boolean)
            .join("\n")
        : notasNuevaMatriz.trim();

      const { data: nuevaMatriz, error: errMatriz } = await supabase
        .from("matrices_stock")
        .insert([{
          admin_propietario: adminKeyActual,
          plataforma,
          correo: correo.trim(),
          password: esSpotifyMatriz ? spotifyLinkMatriz.trim() : password.trim(),
          notas: notasFinalesMatriz,
          costo_total: Number(costoTotal),
          capacidad_total: Number(capacidad),
          fecha_compra: fechaBaseStr,
          fecha_corte_matriz: fechaCorte,
          proveedor_id: provObj ? provObj.id : null,
          nombre_proveedor: provObj ? provObj.nombre : null,
          telefono_proveedor: provObj ? provObj.telefono : null,
          estado: "Activa"
        }])
        .select()
        .single();

      if (errMatriz) throw errMatriz;

      const cfgPlat = plataformasList.find((p) => p.nombre === plataforma);
      const esNetflix = plataforma.toLowerCase().includes("netflix") && Number(capacidad) === 6;

      const perfilesInsertar = [];
      for (let i = 1; i <= Number(capacidad); i++) {
        const esExtraNetflix = esNetflix && i === 6;
        perfilesInsertar.push({
          matriz_id: nuevaMatriz.id,
          numero_slot: i,
          nombre_perfil: esExtraNetflix ? "Perfil 1 (Extra)" : `Perfil ${i}`,
          pin: esSpotifyMatriz
            ? spotifyDireccionMatriz.trim()
            : pinNuevoPerfil(plataforma, esExtraNetflix ? 1 : i, cfgPlat),
          es_extra_final: esExtraNetflix,
          ocupado: false,
          caido: false
        });
      }
      await supabase.from("perfiles_matriz").insert(perfilesInsertar);

      if (Number(costoTotal) > 0) {
        await supabase.from("movimientos_yolo").insert([{
          admin_propietario: adminKeyActual,
          tipo: "Costo Matriz",
          monto: -Math.abs(Number(costoTotal)),
          afecta_ganancia_neta: true,
          descripcion: `Compra matriz ${plataforma} (${correo.trim()})`,
          referencia_id: nuevaMatriz.id
        }]);
      }

      const resultadoEstado = usaPerfiles(plataforma) && perfilesCreadosNueva
        ? await guardarEstadoPerfiles(nuevaMatriz.id, true)
        : null;
      setCorreo("");
      setPassword("");
      setSpotifyLinkMatriz("");
      setSpotifyDireccionMatriz("");
      setCostoTotal("");
      setNotasNuevaMatriz("");
      setTextoProveedorMatriz("");
      setModalNuevaMatriz(false);
      await recargarTodo();
      if (resultadoEstado?.error) {
        notificar("Matriz creada. Quedó pendiente marcar sus perfiles como creados.", "error");
      } else {
        notificar("Matriz creada en tu Stock");
      }
    } catch (err) {
      notificar("Error: " + err.message, "error");
    } finally {
      setCargando(false);
    }
  };

  const guardarEdicionMatriz = async (e) => {
    e.preventDefault();
    if (guardandoMatrizEditarRef.current) return;
    const cupos = Number(matrizEditar.cupos);
    if (!Number.isSafeInteger(cupos) || cupos < 1) return notificar("Ingresa una cantidad válida de cupos.", "error");
    const provObj = proveedores.find((p) => String(p.id) === String(matrizEditar.proveedor_id));
    const plataformaNueva = matrizEditar.plataforma;
    const conInvitacion = esMatrizSpotifyInvitacion(plataformaNueva);
    const calle = String(matrizEditar.calleSpotify || "").trim();
    const linkEscrito = String(matrizEditar.linkSpotify || "").trim();
    // Uno ya guardado se respeta aunque tenga otro formato
    const link = linkEscrito === matrizEditar.password ? linkEscrito : limpiarLinkSpotify(linkEscrito);
    if (conInvitacion && linkEscrito && !link) {
      return notificar("Ese no es un link de Spotify. Copia el link de invitación completo.", "error");
    }
    const clave = String(matrizEditar.claveNueva || "").trim();
    const cambiaClave = !conInvitacion && (clave !== (matrizEditar.password || "") || matrizEditar.cambioPendiente);
    if (cambiaClave && !clave) return notificar("Escribe la contraseña de la matriz.", "error");
    const cambios = {
      correo: matrizEditar.correo,
      notas: conInvitacion || matrizEditar.linkSpotify !== undefined
        ? notasConInvitacion(matrizEditar.notas, link || linkEscrito, calle)
        : matrizEditar.notas || "",
      costo_total: Number(matrizEditar.costo_total),
      fecha_corte_matriz: matrizEditar.fecha_corte_matriz || null,
      proveedor_id: provObj ? provObj.id : null,
      nombre_proveedor: provObj ? provObj.nombre : null,
      telefono_proveedor: provObj ? provObj.telefono : null
    };
    const cambioPlataforma = plataformaNueva !== matrizEditar.plataformaOriginal;
    const ajustarPerfiles = cambioPlataforma || cupos !== Number(matrizEditar.capacidad_total) ||
      cupos !== (matrizEditar.perfiles_matriz || []).length;
    guardandoMatrizEditarRef.current = true;
    setGuardandoMatrizEditar(true);
    try {
      let salidaClave = null;
      if (cambiaClave) {
        salidaClave = await aplicarNuevaClave(matrizEditar, clave, (guardado) =>
          setMatrizEditar((actual) => actual && { ...actual, ...guardado }));
        if (salidaClave.error) return notificar(salidaClave.error, "error");
        setMatrizEditar((actual) => actual && { ...actual, cambioPendiente: false });
      }
      const config = plataformasList.find((p) => p.nombre === plataformaNueva);
      const { data, error } = ajustarPerfiles
        ? await supabase.rpc("moss_editar_matriz_stock", {
          p_id: String(matrizEditar.id),
          p_plataforma_original: matrizEditar.plataformaOriginal,
          p_cambios: { ...cambios, plataforma: plataformaNueva },
          p_cupos: cupos,
          p_pide_pin: config?.pidePin !== false
        })
        : await supabase.from("matrices_stock").update(cambios).eq("id", matrizEditar.id).select("id").single();
      if (error) {
        if (cambiaClave) await recargarTodo();
        const sinPermiso = error.code === "42501" || error.code === "PGRST301";
        const modoSeguro = sinPermiso
          ? await fetch("/api/login").then((r) => r.json()).then((r) => r.seguro).catch(() => true)
          : true;
        const mensaje = !modoSeguro
          ? "Aquí falta SUPABASE_SECRET_KEY, por eso no se puede cambiar la plataforma ni los cupos. Hazlo desde la página publicada."
          : sinPermiso
          ? "Cierra sesión y vuelve a entrar como administrador para cambiar la plataforma o los cupos."
          : error.message;
        return notificar((cambiaClave ? "La contraseña sí se guardó; lo demás no. " : "") + (mensaje || "No se pudo guardar la matriz."), "error");
      }
      if (conInvitacion && (matrizEditar.linkSpotify !== undefined || calle)) {
        // Las próximas ventas toman el link de la matriz y la calle de cada cupo
        const guardados = await Promise.all([
          supabase.from("matrices_stock").update(matrizEditar.linkSpotify === undefined ? { notas: cambios.notas } : { password: link }).eq("id", matrizEditar.id).select("id").single(),
          supabase.from("perfiles_matriz").update({ pin: calle }).eq("matriz_id", matrizEditar.id)
        ]);
        if (guardados.some((r) => r.error)) {
          return notificar("No se pudo guardar el link o la calle. Pulsa Guardar otra vez.", "error");
        }
      }
      if (cambioPlataforma && filtroPlatStock === matrizEditar.plataformaOriginal) setFiltroPlatStock(plataformaNueva);
      setMatrizEditar(null);
      await recargarTodo();
      const textoClave = salidaClave ? `${mensajeClaveGuardada(salidaClave)} ` : "";
      notificar(textoClave + (ajustarPerfiles
        ? data.capacidad > cupos
          ? `Matriz actualizada con ${data.capacidad} cupos. Se conservaron los perfiles en uso o vinculados a ventas.`
          : `Matriz actualizada con ${data.capacidad} cupos.`
        : "Matriz, proveedor y notas actualizados."));
    } finally {
      guardandoMatrizEditarRef.current = false;
      setGuardandoMatrizEditar(false);
    }
  };

  const claveHistorial = (matriz) => `moss_claves_matriz_${adminKeyActual}_${matriz.id}`;

  const leerClavesAnteriores = (matriz) => {
    try {
      const historial = JSON.parse(localStorage.getItem(claveHistorial(matriz)) || "[]");
      return Array.isArray(historial) ? historial : [];
    } catch {
      return [];
    }
  };

  const abrirCambioPass = (matriz) => {
    setMatrizCambioPass(matriz);
    setNuevaPass("");
    setClavesAnteriores(leerClavesAnteriores(matriz));
  };

  const avisoQuienesSalen = (matriz) => {
    const porRevocar = cuentasPendientesDeRevocar(cuentasPorMatriz.get(matriz.id) || []).length;
    const vencidos = clientesPorLiberar(matriz, true, true).length;
    return porRevocar + vencidos > 0 ? `Al guardar salen ${porRevocar} por revocar y ${vencidos} con plan vencido.` : "";
  };
  const avisoCambioPass = matrizCambioPass ? avisoQuienesSalen(matrizCambioPass) : "";

  const mensajeClaveGuardada = (salida) => salida.revocados
    ? `Contraseña guardada. Accesos revocados: ${salida.revocados}. Cupos liberados ahora: ${salida.cupos}.`
    : "Contraseña guardada.";

  // Guarda la clave, saca a los vencidos y la reparte a los clientes vigentes.
  // alGuardar avisa que la clave ya quedó en la matriz, para poder reintentar el resto.
  const aplicarNuevaClave = async (matriz, clave, alGuardar) => {
    try {
      if (clave !== matriz.password) {
        const cambio = supabase.from("matrices_stock").update({ password: clave }).eq("id", matriz.id);
        const { error } = await (matriz.password == null ? cambio.is("password", null) : cambio.eq("password", matriz.password))
          .select("id").single();
        if (error) return { error: "No se pudo guardar la contraseña. Revisa si la matriz cambió." };
        alGuardar({ password: clave, cambioPendiente: true });
        if (matriz.password) {
          const historial = [{ clave: matriz.password, fecha: new Date().toISOString() }, ...leerClavesAnteriores(matriz)].slice(0, 10);
          try {
            localStorage.setItem(claveHistorial(matriz), JSON.stringify(historial));
          } catch {
            // Sin espacio en el navegador: la clave se cambia igual, solo no queda en el historial
          }
          setClavesAnteriores(historial);
        }
      }

      // Va antes de repartir la clave nueva, para que los vencidos no la reciban
      const salida = await revocarPorCambioDeClave(matriz);
      if (salida.fallo) return { error: "La contraseña quedó guardada. Pulsa Guardar otra vez para terminar de liberar los perfiles." };

      const { error: errorPerfiles } = await supabase.from("suscripciones")
        .update({ password_cuenta: clave }).eq("matriz_id", matriz.id)
        .in("estado", ["Activa", "Caida"]).not("en_papelera", "is", true);
      if (errorPerfiles) return { error: "La contraseña quedó guardada. Pulsa Guardar otra vez para sincronizar los perfiles." };
      return salida;
    } catch {
      return { error: "No se pudo completar el cambio de contraseña. Revisa la matriz antes de reintentar." };
    }
  };

  const guardarNuevaPassMatriz = async (e) => {
    e.preventDefault();
    const matriz = matrizCambioPass;
    const clave = nuevaPass.trim();
    if (!clave || !matriz || guardandoPass) return;
    if (clave === matriz.password && !matriz.cambioPendiente && !avisoCambioPass) {
      return notificar("Esa ya es la contraseña guardada y no hay perfiles por revocar.", "error");
    }
    setGuardandoPass(true);
    try {
      const salida = await aplicarNuevaClave(matriz, clave, (guardado) => setMatrizCambioPass({ ...matriz, ...guardado }));
      if (salida.error) return notificar(salida.error, "error");
      setMatrizCambioPass(null);
      await recargarTodo();
      notificar(mensajeClaveGuardada(salida));
    } finally {
      setGuardandoPass(false);
    }
  };

  const confirmarRenovarMatrizModal = async (e) => {
    e.preventDefault();
    if (!matrizRenovarModal || renovandoMatrizRef.current || historialPendiente) return;
    const diasSumar = Number(diasRenovarMatriz);
    const costoVal =
      costoRenovarMatriz !== "" ? Number(costoRenovarMatriz) : Number(matrizRenovarModal.costo_total || 0);
    if (!Number.isSafeInteger(diasSumar) || diasSumar < 1 || !Number.isFinite(costoVal) || costoVal < 0) {
      return notificar("Ingresa una cantidad válida de días y un costo igual o mayor a cero.", "error");
    }

    renovandoMatrizRef.current = true;
    setGuardandoRenovacionMatriz(true);
    try {
      const hoyRenov = obtenerHoyBoliviaISO();
      const nuevaCorteStr = corteTrasRenovar(matrizRenovarModal, diasSumar);
      const balanceAnterior = calcularBalanceMatriz(matrizRenovarModal);
      const datosAnteriores = {
        fecha_corte_matriz: matrizRenovarModal.fecha_corte_matriz ?? null,
        costo_total: matrizRenovarModal.costo_total ?? null,
        estado: matrizRenovarModal.estado ?? null
      };
      let actualizarMatriz = supabase
        .from("matrices_stock")
        .update({ fecha_corte_matriz: nuevaCorteStr, costo_total: costoVal, estado: "Activa" })
        .eq("id", matrizRenovarModal.id).not("en_papelera", "is", true);
      for (const [campo, valor] of Object.entries(datosAnteriores)) {
        actualizarMatriz = valor == null ? actualizarMatriz.is(campo, null) : actualizarMatriz.eq(campo, valor);
      }
      const { data: matrizRenovada, error: errorMatriz, status: estadoEscritura } = await actualizarMatriz.select("id").maybeSingle();

      if (errorMatriz) {
        if (estadoEscritura < 400 || estadoEscritura >= 500) {
          setMatrizRenovarModal(null);
          await recargarTodo();
          return notificar("No se pudo confirmar la renovación. Revisa el corte y el costo de la matriz antes de volver a renovar.", "error");
        }
        return notificar(`No se pudo renovar la matriz. ${errorMatriz.message}`, "error");
      }
      if (!matrizRenovada) {
        setMatrizRenovarModal(null);
        await recargarTodo();
        return notificar("No se pudo renovar la matriz porque el registro cambió o ya no está disponible.", "error");
      }

      const { data: movData, error: errorBanco, status: estadoBanco } = await supabase
          .from("movimientos_yolo")
          .insert([
            {
              admin_propietario: matrizRenovarModal.admin_propietario || adminKeyActual,
              tipo: "Costo Matriz",
              monto: -costoVal,
              afecta_ganancia_neta: true,
              descripcion: describirRenovacionMatriz(
                `Renovación matriz ${matrizRenovarModal.plataforma} (${matrizRenovarModal.correo}) +${diasSumar}d`,
                {
                  fecha: hoyRenov,
                  marca: new Date().toISOString(),
                  corteAnterior: extraerFechaLocalISO(datosAnteriores.fecha_corte_matriz) || null,
                  anterior: { costo: balanceAnterior.costoMatriz, recuperado: balanceAnterior.recuperado, ganancia: balanceAnterior.balance }
                }
              ),
              referencia_id: matrizRenovarModal.id
            }
          ])
          .select("id")
          .single();
      if (errorBanco && estadoBanco >= 400 && estadoBanco < 500) {
        const { data: restaurada } = await supabase.from("matrices_stock")
          .update(datosAnteriores).eq("id", matrizRenovarModal.id).eq("fecha_corte_matriz", nuevaCorteStr)
          .eq("costo_total", costoVal).eq("estado", "Activa").select("id").maybeSingle();
        if (restaurada) {
          await recargarTodo();
          return notificar("El banco rechazó el gasto. La matriz conserva su corte y costo anteriores.", "error");
        }
      }
      if (!movData) {
        setMatrizRenovarModal(null);
        await recargarTodo();
        return notificar("No se pudo confirmar el gasto de renovación. Revisa el banco y la matriz antes de reintentar.", "error");
      }

      const nuevoItemHistorial = {
        id: `ren_${Date.now()}_${matrizRenovarModal.id}`,
        fechaRenovacion: hoyRenov,
        hora: new Date().toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" }),
        matrizId: matrizRenovarModal.id,
        plataforma: matrizRenovarModal.plataforma,
        correo: matrizRenovarModal.correo,
        fechaAnterior: datosAnteriores.fecha_corte_matriz,
        nuevaCorte: nuevaCorteStr,
        estadoAnterior: datosAnteriores.estado,
        costoAnterior: datosAnteriores.costo_total,
        costo: costoVal,
        movimientoId: movData.id,
        anulada: false
      };

      guardarHistorialRenovacionesStorage([nuevoItemHistorial, ...historialRenovacionesMatrices]);
      setUltimaRenovacionDeshacer({
        etiqueta: `${matrizRenovarModal.plataforma} (${matrizRenovarModal.correo})`,
        registros: [nuevoItemHistorial]
      });

      setMatrizRenovarModal(null);
      await recargarTodo();
      notificar(`Matriz renovada hasta el ${formatearFechaDMA(nuevaCorteStr)}.`);
    } finally {
      renovandoMatrizRef.current = false;
      setGuardandoRenovacionMatriz(false);
    }
  };

  const renovarUnaMatrizDesdeCalendario = (matriz) => {
    setMatrizRenovarModal(matriz);
    setDiasRenovarMatriz(30);
    setCostoRenovarMatriz(String(calcularBalanceMatriz(matriz).costoMatriz));
  };

  const anularRenovacionDesdeHistorial = async (item) => {
    const restauraCosto = Object.hasOwn(item, "costoAnterior");
    const datosAnteriores = {
      fecha_corte_matriz: item.fechaAnterior,
      estado: restauraCosto ? item.estadoAnterior : item.estadoAnterior || "Activa"
    };
    if (restauraCosto) datosAnteriores.costo_total = item.costoAnterior;
    let restaurar = supabase.from("matrices_stock")
      .update(datosAnteriores)
      .eq("id", item.matrizId)
      .eq("fecha_corte_matriz", item.nuevaCorte);
    if (restauraCosto) restaurar = restaurar.eq("costo_total", item.costo);
    const { error } = await restaurar.select("id").single();
    if (error) return notificar("No se pudo anular. Revisa si la matriz tiene una renovación posterior.", "error");

    if (item.movimientoId) {
      const { error: errorMovimiento } = await supabase.from("movimientos_yolo").delete().eq("id", item.movimientoId);
      if (errorMovimiento) {
        await recargarTodo();
        return notificar("Se restauró la fecha. Quedó pendiente retirar el movimiento del banco.", "error");
      }
    }

    guardarHistorialRenovacionesStorage(historialRenovacionesMatrices.map((h) =>
      h.id === item.id ? { ...h, anulada: true } : h
    ));
    await recargarTodo();
    notificar("Renovación anulada.");
  };

  const ejecutarDeshacerUltimaRenovacion = async () => {
    const registro = ultimaRenovacionDeshacer?.registros[0];
    if (!registro) return;
    setUltimaRenovacionDeshacer(null);
    await anularRenovacionDesdeHistorial(registro);
  };

  const marcarMatrizCaida = async (matriz) => {
    const nuevoEstado = matriz.estado === "Caida" ? "Activa" : "Caida";
    await supabase.from("matrices_stock").update({ estado: nuevoEstado }).eq("id", matriz.id);
    if (nuevoEstado === "Caida") {
      await supabase.from("suscripciones").update({ estado: "Caida" }).eq("matriz_id", matriz.id).eq("estado", "Activa");
    } else {
      await supabase.from("perfiles_matriz").update({ caido: false }).eq("matriz_id", matriz.id);
    }
    await recargarTodo();
    notificar(nuevoEstado === "Caida" ? "Matriz marcada como Caída" : "Matriz resuelta");
  };

  const matricesDelPropietario = matrices.filter(
    (m) => (m.admin_propietario || "admin") === vistaPropietarioStock
  );

  const sinPapelera = matricesDelPropietario.filter((m) => !m.en_papelera);

  const matricesVencidasLista = sinPapelera.filter((m) => calcularDiasRestantes(m.fecha_corte_matriz) < 0);
  const matricesNoVencidasLista = sinPapelera.filter((m) => calcularDiasRestantes(m.fecha_corte_matriz) >= 0);

  const calendario30Dias = (() => {
    const porFecha = new Map();
    for (const matriz of matrices) {
      if (matriz.en_papelera || (matriz.admin_propietario || "admin") !== vistaPropietarioStock) continue;
      const fecha = extraerFechaLocalISO(matriz.fecha_corte_matriz);
      if (!porFecha.has(fecha)) porFecha.set(fecha, []);
      porFecha.get(fecha).push(matriz);
    }
    const diasArr = [];
    for (let i = 0; i < 30; i++) {
      const fISO = sumarDiasISO(hoyISO, i);
      const matsDia = porFecha.get(fISO) || [];
      const totalRenovar = matsDia.reduce((acc, m) => acc + Number(m.costo_total || 0), 0);
      diasArr.push({
        diaNum: i + 1,
        diasRestantes: i,
        fecha: fISO,
        matrices: matsDia,
        totalRenovar
      });
    }
    return diasArr;
  })();

  const diaSeleccionadoCalendarioObj = calendario30Dias.find((d) => d.fecha === filtroFechaCalendario) || null;

  const matricesPorVencerLista = matricesNoVencidasLista
    .filter((m) => calcularDiasRestantes(m.fecha_corte_matriz) <= 3)
    .sort((a, b) => calcularDiasRestantes(a.fecha_corte_matriz) - calcularDiasRestantes(b.fecha_corte_matriz));

  // Matrices vigentes con clientes por sacar. Las no renovables (ChatGPT, Prime) se liberan solo al cambiar la clave.
  const porLiberarPorMatriz = new Map(matricesNoVencidasLista.filter((m) => esRenovablePlat(m.plataforma)).map((m) => {
    const dias = clientesPorLiberar(m).map((sub) => calcularDiasRestantes(sub.fecha_corte));
    return [m.id, {
      vencidos: dias.filter((d) => d < 0).length,
      hoy: dias.filter((d) => d === 0).length,
      manana: dias.filter((d) => d === 1).length,
      total: dias.length,
      porRevocar: cuentasPendientesDeRevocar(cuentasPorMatriz.get(m.id) || []).length
    }];
  }).filter(([, c]) => c.total + c.porRevocar > 0));
  const matricesPorLiberarLista = matricesNoVencidasLista.filter((m) => porLiberarPorMatriz.has(m.id));

  const cantidadEnPapelera = matricesDelPropietario.filter((m) => m.en_papelera).length;

  const textoBusquedaStock = busquedaStock.trim();
  const matricesActivas =
    estadoVistaMatriz === "papelera"
      ? matricesDelPropietario.filter((m) => m.en_papelera)
      : estadoVistaMatriz === "historial_vencidas"
      ? matricesVencidasLista
      : estadoVistaMatriz === "por_vencer"
      ? matricesPorVencerLista
      : estadoVistaMatriz === "por_liberar"
      ? matricesPorLiberarLista
      : sinPapelera;

  const resumenGlobalMatrices = (() => {
    let inversionTotal = 0;
    let recuperadoTotal = 0;
    matricesNoVencidasLista.forEach((m) => {
      const b = balancesPorMatriz.get(m.id);
      inversionTotal += b.costoMatriz;
      recuperadoTotal += b.recuperado;
    });
    return {
      inversionTotal,
      recuperadoTotal,
      gananciaNetaMatrices: recuperadoTotal - inversionTotal
    };
  })();

  const matricesFiltradas = (() => {
    const soloMatrizInicial = matrizInicialId && busquedaStock === busquedaInicial;
    const lista = matricesActivas.filter((m) => {
      if (soloMatrizInicial && m.id !== matrizInicialId) return false;
      const corteMatriz = extraerFechaLocalISO(m.fecha_corte_matriz);
      const esVencidaEncontrada = textoBusquedaStock && corteMatriz && corteMatriz < hoyISO;
      if (filtroFechaCalendario && !esVencidaEncontrada && estadoVistaMatriz !== "historial_vencidas" && estadoVistaMatriz !== "papelera") {
        const fMat = extraerFechaLocalISO(m.fecha_corte_matriz);
        if (fMat !== filtroFechaCalendario) return false;
      }
      if (filtroPlatStock !== "Todas" && m.plataforma !== filtroPlatStock) return false;
      if (textoBusquedaStock) {
        const coincideM = coincideBusqueda(textoBusquedaStock, [m.correo, m.plataforma, m.notas, m.nombre_proveedor]);
        const coincideC = () => (cuentasPorMatriz.get(m.id) || []).some((s) => !s.en_papelera &&
          coincideBusqueda(textoBusquedaStock, [s.nombre_cliente, s.nombre_cliente_final, s.nombre_perfil, m.plataforma], [s.telefono_cliente, s.telefono_cliente_final]));
        if (!coincideM && !coincideC()) return false;
      }
      return true;
    });

    return lista.map((matriz) => {
      const dias = calcularDiasRestantes(matriz.fecha_corte_matriz);
      let prioridad = 3;
      if (dias < 0) prioridad = 4;
      else if (perfilesLibresMatriz(matriz).length) prioridad = 0;
      else if (esRenovablePlat(matriz.plataforma) &&
        (clientesPorLiberar(matriz).length || cuentasPendientesDeRevocar(cuentasPorMatriz.get(matriz.id) || []).length)) prioridad = 1;
      else if (dias <= 3) prioridad = 2;
      // En "Por liberar" van primero las que tienen más vencidos
      if (estadoVistaMatriz === "por_liberar") prioridad = -(porLiberarPorMatriz.get(matriz.id)?.vencidos || 0);
      return { matriz, dias, prioridad };
    }).sort((a, b) => a.prioridad - b.prioridad || (a.prioridad === 4 ? b.dias - a.dias : a.dias - b.dias))
      .map(({ matriz }) => matriz);
  })();

  const gruposPorCategoria = (() => {
    const mapa = new Map();
    matricesFiltradas.forEach((m) => {
      const cat = m.plataforma || "Sin Categoría";
      if (!mapa.has(cat)) mapa.set(cat, []);
      mapa.get(cat).push(m);
    });
    return [...mapa];
  })();

  const renovacionesHoyCount = historialRenovacionesMatrices.filter(
    (h) => h.fechaRenovacion === hoyISO && !h.anulada
  ).length;

  const historialRenovFiltrado = historialRenovacionesMatrices.filter((h) =>
    filtroSoloHoyHistRenov ? h.fechaRenovacion === hoyISO : true
  );

  const vencidosEnMenu = matrizMenuModal ? clientesPorLiberar(matrizMenuModal, true).length : 0;

  return (
    <div className="space-y-5">
      <div className="bg-panel border border-edge-soft rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-accent" /> Apartado de Matrices:
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setVistaPropietarioStock("admin");
              setEstadoVistaMatriz("activas");
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              vistaPropietarioStock === "admin" && estadoVistaMatriz !== "papelera" && estadoVistaMatriz !== "historial_vencidas"
                ? "bg-accent text-black border-accent"
                : "bg-well text-gray-300 border-edge"
            }`}
          >
            📦 Matrices de Mateus ({matrices.filter((m) => !m.en_papelera && calcularDiasRestantes(m.fecha_corte_matriz) >= 0 && (m.admin_propietario || "admin") === "admin").length})
          </button>

          {subAdmins.map((sa) => (
            <button
              key={sa.id}
              type="button"
              onClick={() => {
                setVistaPropietarioStock(sa.id);
                setEstadoVistaMatriz("activas");
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                vistaPropietarioStock === sa.id && estadoVistaMatriz !== "papelera" && estadoVistaMatriz !== "historial_vencidas"
                  ? "bg-amber-400 text-black border-amber-400"
                  : "bg-well text-amber-300 border-amber-500/40"
              }`}
            >
              🤝 Matrices de {sa.nombre} ({matrices.filter((m) => !m.en_papelera && calcularDiasRestantes(m.fecha_corte_matriz) >= 0 && m.admin_propietario === sa.id).length})
            </button>
          ))}

          <button
            type="button"
            onClick={() => setModalCalendarioAbierto(true)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border bg-raised hover:bg-accent text-accent hover:text-black border-accent/60 flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" /> Calendario
          </button>

          <button
            type="button"
            onClick={() => setEstadoVistaMatriz(estadoVistaMatriz === "por_vencer" ? "activas" : "por_vencer")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
              estadoVistaMatriz === "por_vencer"
                ? "bg-orange-400 text-black border-orange-300"
                : "bg-well text-orange-300 border-orange-500/40"
            }`}
          >
            ⏳ Por vencer ≤ 3d ({matricesPorVencerLista.length})
          </button>

          <button
            type="button"
            aria-pressed={estadoVistaMatriz === "por_liberar"}
            title="Matrices con clientes vencidos, que vencen hoy o mañana, o por revocar"
            onClick={() => setEstadoVistaMatriz(estadoVistaMatriz === "por_liberar" ? "activas" : "por_liberar")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
              estadoVistaMatriz === "por_liberar"
                ? "bg-accent text-black border-accent"
                : "bg-well text-purple-300 border-purple-500/40"
            }`}
          >
            <UserX className="w-3.5 h-3.5" /> Por liberar ({matricesPorLiberarLista.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltroSoloHoyHistRenov(true);
              setModalHistorialRenovGeneral(true);
            }}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border bg-cyan-950/60 text-cyan-300 border-cyan-500/60 hover:bg-cyan-400 hover:text-black flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 📜 Historial Renovaciones (Hoy: {renovacionesHoyCount})
          </button>

          <button
            type="button"
            onClick={() =>
              setEstadoVistaMatriz(
                estadoVistaMatriz === "historial_vencidas" ? "activas" : "historial_vencidas"
              )
            }
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
              estadoVistaMatriz === "historial_vencidas"
                ? "bg-amber-400 text-black border-amber-300"
                : "bg-well text-gray-300 border-edge"
            }`}
          >
            <History className="w-3.5 h-3.5" /> 📜 Historial Vencidas ({matricesVencidasLista.length})
          </button>

          <button
            type="button"
            onClick={() => setEstadoVistaMatriz(estadoVistaMatriz === "papelera" ? "activas" : "papelera")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
              estadoVistaMatriz === "papelera"
                ? "bg-red-600 text-white border-red-400"
                : "bg-well text-gray-300 border-edge"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" /> 🗑️ Papelera ({cantidadEnPapelera})
          </button>
        </div>
      </div>

      {ultimaRenovacionDeshacer && (
        <div className="bg-amber-950/70 border border-amber-400 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-bold text-amber-300">↩️ Última renovación registrada:</span>{" "}
            <span className="text-white font-bold">{ultimaRenovacionDeshacer.etiqueta}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={ejecutarDeshacerUltimaRenovacion}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              ↩️ Deshacer Renovación
            </button>
            <button
              type="button"
              onClick={() => setUltimaRenovacionDeshacer(null)}
              className="p-1.5 text-gray-400 hover:text-white cursor-pointer"
              title="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {filtroFechaCalendario && (
        <div className="bg-raised border border-accent/60 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="text-gray-200">
            Filtrando matrices que vencen el <b className="text-accent">{formatearFechaDMA(filtroFechaCalendario)}</b>
          </span>
          <button
            type="button"
            onClick={() => setFiltroFechaCalendario("")}
            className="px-2.5 py-1 bg-well text-accent rounded-lg font-bold cursor-pointer"
          >
            Quitar filtro ✕
          </button>
        </div>
      )}

      {(historialPendiente || historialError) && (
        <p role="status" className="text-xs text-amber-300">
          {historialPendiente ? "Cargando movimientos anteriores para completar los ciclos…"
            : "Algunos movimientos anteriores no se pudieron cargar. Los cálculos históricos pueden estar incompletos."}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-panel border border-edge-soft rounded-2xl p-3.5">
          <p className="text-[11px] text-gray-400 uppercase font-bold">Inversión Total en Matrices</p>
          <p className="text-xl font-bold text-orange-300 mt-0.5">
            Bs {resumenGlobalMatrices.inversionTotal.toFixed(2)}
          </p>
        </div>
        <div className="bg-panel border border-edge-soft rounded-2xl p-3.5">
          <p className="text-[11px] text-gray-400 uppercase font-bold">Recuperado / Vendido en Matrices</p>
          <p className="text-xl font-bold text-white mt-0.5">
            Bs {resumenGlobalMatrices.recuperadoTotal.toFixed(2)}
          </p>
        </div>
        <div className="bg-panel border border-edge rounded-2xl p-3.5">
          <p className="text-[11px] text-accent uppercase font-bold">
            {resumenGlobalMatrices.gananciaNetaMatrices >= 0
              ? "Ganancia Libre de Matrices"
              : "Falta por Recuperar Inversión"}
          </p>
          <p
            className={`text-xl font-bold mt-0.5 ${
              resumenGlobalMatrices.gananciaNetaMatrices >= 0 ? "text-accent" : "text-amber-300"
            }`}
          >
            {resumenGlobalMatrices.gananciaNetaMatrices >= 0
              ? `+Bs ${resumenGlobalMatrices.gananciaNetaMatrices.toFixed(2)}`
              : `-Bs ${Math.abs(resumenGlobalMatrices.gananciaNetaMatrices).toFixed(2)}`}
          </p>
        </div>
      </div>

      <div className="bg-raised border border-accent/40 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-accent" />{" "}
            {estadoVistaMatriz === "papelera"
              ? `Papelera de Matrices (${matricesActivas.length})`
              : estadoVistaMatriz === "historial_vencidas"
              ? `Historial de Matrices Vencidas (${matricesActivas.length})`
              : estadoVistaMatriz === "por_vencer"
              ? `Matrices por Vencer ≤ 3d (${matricesActivas.length})`
              : estadoVistaMatriz === "por_liberar"
              ? `Matrices por Liberar (${matricesActivas.length})`
              : `Matrices por Categoría (${matricesActivas.length})`}
          </h2>
          <p className="text-xs text-gray-300">
            Organizadas por categoría; las que vencen en 3 días o menos alumbran en naranja y van arriba.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => abrirModalRevenderGeneral()}
            className="px-4 py-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-2xl flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4" /> Revender Perfil
          </button>
          <button
            onClick={() => setModalNuevoProv(true)}
            className="px-4 py-3 bg-raised text-accent border border-accent/40 font-semibold text-xs rounded-2xl cursor-pointer"
          >
            + Nuevo Proveedor
          </button>
          <button
            onClick={() => { setPerfilesCreadosNueva(false); setModalNuevaMatriz(true); }}
            className="px-5 py-3 bg-accent text-black font-bold text-xs sm:text-sm rounded-2xl cursor-pointer"
          >
            + NUEVA MATRIZ
          </button>
        </div>
      </div>

      <div className="bg-panel border border-edge-soft rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-accent absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar matriz por teléfono, cliente, correo, código 2FA o proveedor..."
            value={busquedaStock}
            onChange={(e) => setBusquedaStock(e.target.value)}
            className="w-full bg-well border border-edge rounded-xl pl-10 pr-4 py-2 text-sm text-white"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFiltroPlatStock("Todas")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              filtroPlatStock === "Todas" ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
            }`}
          >
            Todas ({matricesActivas.length})
          </button>
          {plataformasList.map((p) => {
            const count = matricesActivas.filter((m) => m.plataforma === p.nombre).length;
            if (count === 0) return null;
            return (
              <button
                key={p.nombre}
                onClick={() => setFiltroPlatStock(p.nombre)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  filtroPlatStock === p.nombre ? "bg-accent text-black border-accent" : "bg-well text-gray-300 border-edge"
                }`}
              >
                {p.nombre} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {textoBusquedaStock && matricesFiltradas.length === 0 && (
        <div role="status" className="bg-panel border border-edge-soft rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs text-gray-300">
          <span>Ninguna matriz con “{textoBusquedaStock}” en esta vista.</span>
          {(filtroPlatStock !== "Todas" || filtroFechaCalendario || estadoVistaMatriz !== "activas") && (
            <button type="button" className="px-3 py-1.5 rounded-xl bg-accent text-black font-bold cursor-pointer" onClick={() => {
              setFiltroPlatStock("Todas");
              setFiltroFechaCalendario("");
              setEstadoVistaMatriz("activas");
            }}>
              Quitar filtros y buscar en todas
            </button>
          )}
        </div>
      )}

      {estadoVistaMatriz === "por_liberar" && matricesPorLiberarLista.length === 0 && (
        <p role="status" className="bg-panel border border-edge-soft rounded-2xl p-8 text-center text-sm text-gray-400">
          No tienes matrices por liberar.
        </p>
      )}

      <div className="space-y-6">
        {gruposPorCategoria.map(([nombreCategoria, listaCat]) => (
          <div key={nombreCategoria} className="space-y-3">
            <div className="flex items-center justify-between border-b border-edge-soft pb-2">
              <h3 className="text-sm font-bold uppercase tracking-wider text-accent">
                📺 {nombreCategoria} ({listaCat.length})
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {listaCat.map((matriz) => {
                const perfiles = [...(matriz.perfiles_matriz || [])].sort((a, b) => a.numero_slot - b.numero_slot);
                const diasVida = calcularDiasRestantes(matriz.fecha_corte_matriz);
                const matrizYaVencio = diasVida < 0;
                const libres = matrizYaVencio ? 0 : perfilesLibresMatriz(matriz).length;
                const porVencerMatriz = !matrizYaVencio && diasVida <= 3;
                const bal = calcularBalanceMatriz(matriz);
                const cuentas = cuentasPorMatriz.get(matriz.id) || [];
                const clientesVigentes = cuentas.filter((sub) => !sub.en_papelera &&
                  (sub.estado === "Activa" || sub.estado === "Caida") && calcularDiasRestantes(sub.fecha_corte) >= 0).length;
                const expandida = Boolean(matricesExpandidas[matriz.id]);
                const esSpotInv = String(matriz.plataforma || "").toLowerCase().includes("spotify");

                const pendientesPorRevocarEstaMatriz = cuentasPendientesDeRevocar(cuentas);
                const porLiberar01d = clientesPorLiberar(matriz).length;
                const detalleLiberar = estadoVistaMatriz === "por_liberar" ? porLiberarPorMatriz.get(matriz.id) : null;

                const habilitadaRev =
                  matricesHabilitadasRev[matriz.id] !== undefined
                    ? Boolean(matricesHabilitadasRev[matriz.id])
                    : (matriz.admin_propietario || "admin") === "admin";

                return (
                  <div
                    key={matriz.id}
                    id={`matriz-${matriz.id}`}
                    className={`bg-panel border rounded-2xl p-4 space-y-3 overflow-hidden transition ${
                      matriz.estado === "Caida"
                        ? "border border-red-500 bg-red-950/15"
                        : porVencerMatriz
                        ? "border border-orange-400 bg-orange-950/20 shadow-md"
                        : "border-edge-soft"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-accent/20 text-accent">
                            {matriz.plataforma}
                          </span>
                          {matrizYaVencio && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-700 text-white">
                              Matriz vencida
                            </span>
                          )}
                          {porVencerMatriz && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-orange-400 text-black">
                              ⏳ Por vencer ({diasVida}d)
                            </span>
                          )}
                          {pendientesPorRevocarEstaMatriz.length > 0 && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-rose-600 text-white">
                              🚫 Por revocar ({pendientesPorRevocarEstaMatriz.length})
                            </span>
                          )}
                          <span className="px-2 py-0.5 text-[11px] rounded bg-gray-800 text-gray-300 font-bold">
                            🚚 {matriz.nombre_proveedor || "Sin asignar"}
                          </span>
                        </div>

                        <h3 className="font-bold text-sm sm:text-base mt-1 break-all">
                          {recortarLinkVisual(matriz.correo)}{" "}
                          <BotonCopiar texto={matriz.correo} que="el correo" notificar={notificar} />
                        </h3>

                        <p className="text-xs text-gray-400 break-all">
                          {esSpotInv ? (
                            <>Link: <span className="text-cyan-300 font-mono">{recortarLinkVisual(matriz.password) || "Sin link"}</span></>
                          ) : (
                            <>Clave: <span className="text-white font-mono">{matriz.password || "N/A"}</span></>
                          )}{" "}
                          <BotonCopiar texto={matriz.password} que={esSpotInv ? "el link" : "la contraseña"} notificar={notificar} />
                        </p>
                        <p className="text-xs text-gray-400">
                          Costo del ciclo: <b className="text-orange-300">Bs {bal.costoMatriz.toFixed(2)}</b>
                        </p>
                        {!matriz.en_papelera && <Codigos2FA nota={matriz.notas} notificar={notificar} compacto />}

                        <p className="text-xs mt-0.5">
                          Recuperado este ciclo: <b className="text-white">Bs {bal.recuperado.toFixed(2)}</b> ({bal.cantVendidos} ingresos) ·{" "}
                          {bal.balance >= 0 ? (
                            <span className="text-accent font-bold">✓ Ganancia: +Bs {bal.balance.toFixed(2)}</span>
                          ) : (
                            <span className="text-amber-300 font-bold">⏳ Falta: Bs {Math.abs(bal.balance).toFixed(2)}</span>
                          )}
                        </p>
                        {bal.pendientes.length > 0 && (
                          <p className="text-xs text-amber-300 mt-0.5">
                            Por cobrar a revendedores:{" "}
                            <b>Bs {bal.pendientes.reduce((t, s) => t + Number(s.precio_venta), 0).toFixed(2)}</b>{" "}
                            ({[...new Set(bal.pendientes.map((s) => s.nombre_cliente))].join(", ")}). Se suma cuando lo marques pagado.
                          </p>
                        )}
                        {bal.anterior && (
                          <div className="text-xs text-gray-400 mt-1">
                            <p>
                              Ciclo anterior · Recuperado <b className="text-white">Bs {bal.anterior.recuperado.toFixed(2)}</b>
                              {bal.anterior.costo != null && (
                                <> · Costo Bs {bal.anterior.costo.toFixed(2)} · Resultado Bs {bal.anterior.ganancia.toFixed(2)}</>
                              )}
                            </p>
                            {bal.anterior.reconstruido && (
                              <p className="mt-0.5">
                                Según movimientos vinculados
                                {bal.anterior.desde && ` · Desde el ${formatearFechaDMA(bal.anterior.desde)}`}
                                {` hasta el ${formatearFechaDMA(bal.anterior.hasta)}`}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-gray-400 mt-1">Clientes con plan vigente: {clientesVigentes}</p>
                      </div>

                      <div className="flex items-start gap-1.5 shrink-0">
                        <div className="text-right space-y-1">
                          <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-accent/15 text-accent inline-block">
                            {libres} / {perfiles.length} Libres
                          </span>
                          <p className={`text-xs font-bold ${matrizYaVencio ? "text-red-400" : porVencerMatriz ? "text-orange-300" : "text-gray-400"}`}>
                            {matrizYaVencio
                              ? `Venció hace ${Math.abs(diasVida)}d`
                              : `Vence: ${formatearFechaDMA(matriz.fecha_corte_matriz)} (${diasVida}d)`}
                          </p>
                        </div>

                        {!matriz.en_papelera && (
                          <button
                            type="button"
                            onClick={() => setMatrizMenuModal(matriz)}
                            className="p-2 rounded-xl bg-well hover:bg-raised border border-edge text-gray-200 cursor-pointer"
                            title="Opciones de la Matriz"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {!matriz.en_papelera && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-edge-soft">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {libres > 0 && !matrizYaVencio && (
                            <button
                              type="button"
                              onClick={() => abrirModalVenderDesdeMatriz(matriz)}
                              className="px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-strong text-black font-bold text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" /> Vender ({libres})
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleHabilitarMatrizParaRevendedores(matriz)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                              habilitadaRev
                                ? "bg-raised text-accent border-accent/50"
                                : "bg-gray-900 text-gray-400 border-gray-700"
                            }`}
                          >
                            {habilitadaRev ? "✓ Visible Revendedores" : "🔒 Oculta Revendedores"}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => alternarExpandirMatriz(matriz.id)}
                          aria-expanded={expandida}
                          className={claseAccionMatriz}
                        >
                          {expandida ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          Perfiles ({perfiles.length})
                        </button>
                      </div>
                    )}

                    {detalleLiberar && (
                      <div className="rounded-xl border border-purple-500/40 bg-well p-3 text-xs space-y-2">
                        <p className="font-semibold text-white">
                          {[
                            [detalleLiberar.vencidos, detalleLiberar.vencidos === 1 ? "vencido" : "vencidos"],
                            [detalleLiberar.hoy, detalleLiberar.hoy === 1 ? "vence hoy" : "vencen hoy"],
                            [detalleLiberar.manana, detalleLiberar.manana === 1 ? "vence mañana" : "vencen mañana"],
                            [detalleLiberar.porRevocar, "por revocar"]
                          ].filter(([n]) => n > 0).map(([n, texto]) => `${n} ${texto}`).join(" · ")}
                        </p>
                        {detalleLiberar.porRevocar > 0 && (
                          <p className="text-gray-300">Cambia la contraseña para quitarles el acceso a los que están por revocar.</p>
                        )}
                        {detalleLiberar.vencidos > 0 && detalleLiberar.vencidos < detalleLiberar.total && (
                          <button type="button" className={claseAccionMatriz} onClick={() => liberarClientesMatriz(matriz, true)}>
                            <UserX size={14} className="text-purple-300" /> Liberar solo vencidos ({detalleLiberar.vencidos})
                          </button>
                        )}
                      </div>
                    )}

                    {!matriz.en_papelera && (
                      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Acciones de la matriz">
                        <button type="button" className={claseAccionMatriz} onClick={() => renovarUnaMatrizDesdeCalendario(matriz)}>
                          <RefreshCw size={14} className="text-accent" /> Renovar
                        </button>
                        {porLiberar01d > 0 && (
                          <button type="button" className={claseAccionMatriz} onClick={() => liberarClientesMatriz(matriz)}
                            title="Liberar clientes vencidos y los que vencen hoy o mañana">
                            <UserX size={14} className="text-purple-300" /> Liberar ({porLiberar01d})
                          </button>
                        )}
                        <button type="button" className={claseAccionMatriz} onClick={() => abrirCambioPass(matriz)}>
                          <KeyRound size={14} className="text-purple-300" /> Contraseña
                        </button>
                        <button type="button" className={claseAccionMatriz} onClick={() => abrirNotasMatriz(matriz)}>
                          <FileText size={14} className="text-cyan-300" /> Notas / 2FA
                        </button>
                        <button type="button" className={claseAccionMatriz} onClick={() => setMatrizHistorialModal(matriz)}>
                          <History size={14} className="text-cyan-300" /> Historial
                        </button>
                        {(matrizYaVencio || matriz.estado === "Caida") && (
                          <button type="button" className={claseAccionMatriz} onClick={() => abrirSoporteMatriz(matriz)}>
                            <ShieldCheck size={14} className="text-amber-300" /> Dar soporte
                          </button>
                        )}
                        {usaPerfiles(matriz.plataforma) && (
                          <label className="inline-flex items-center gap-1.5 px-2 py-1 text-xs text-gray-300">
                            <input type="checkbox" role="switch" className="accent-accent"
                              checked={Boolean(perfilesCreadosPorMatriz[matriz.id])}
                              disabled={guardandoEstadoPerfiles}
                              onChange={(e) => cambiarEstadoPerfiles(matriz, e.target.checked)} />
                            Perfiles creados
                          </label>
                        )}
                      </div>
                    )}

                    {!matriz.en_papelera && expandida && pendientesPorRevocarEstaMatriz.length > 0 && (
                      <div className="bg-rose-950/45 border border-rose-500/70 rounded-2xl p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-rose-300">
                            🚫 Por revocar hasta cambiar contraseña ({pendientesPorRevocarEstaMatriz.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              abrirCambioPass(matriz);
                            }}
                            className="px-2.5 py-1 bg-purple-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Cambiar Clave Ahora
                          </button>
                        </div>
                        {pendientesPorRevocarEstaMatriz.map((item) => (
                          <div key={item.id} className="flex justify-between items-center gap-2 text-xs text-rose-100">
                            {confirmarSacarSubId === item.id ? confirmarSacarCliente(item, matriz) : (
                              <>
                                <span>
                                  {item.nombre_perfil} · {item.nombre_cliente} ({item.telefono_cliente})
                                </span>
                                {botonSacarCliente(item)}
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {!matriz.en_papelera && expandida && (
                      <div className="space-y-2 pt-2 border-t border-edge-soft animate-modal">
                        {perfiles.flatMap((p) => {
                          // Una tarjeta por cliente: un perfil compartido sale una vez por cada uno
                          const ocupantes = ocupantesDePerfil(suscripciones, p.id);
                          return (ocupantes.length > 0 ? ocupantes : [null]).map((subOcup, idx) => ({
                            p,
                            subOcup,
                            idx,
                            totalOcupantes: ocupantes.length
                          }));
                        }).map(({ p, subOcup, idx, totalOcupantes }) => {
                          const pidiendoBorrar = idx === 0 && confirmarBorrarPerfilId === p.id;
                          const diasPerfil = subOcup ? calcularDiasRestantes(subOcup.fecha_corte) : 999;

                          const seRenueva = esRenovablePlat(matriz.plataforma);
                          const esLiberableHoyO1dOVencido = seRenueva && subOcup && diasPerfil <= 1;
                          const esPorVencer2a3d = seRenueva && subOcup && diasPerfil >= 2 && diasPerfil <= 3;

                          const puedeRenovarPerfil =
                            subOcup && seRenueva && subOcup.estado === "Activa";

                          const msgPerfil = subOcup
                            ? generarMensajeEntrega(
                                subOcup.nombre_cliente,
                                subOcup.telefono_cliente,
                                [
                                  {
                                    plataforma: subOcup.plataforma,
                                    tipoCuenta: subOcup.tipo_cuenta || "1 Dispositivo",
                                    correoFinal: subOcup.correo_cuenta,
                                    passFinal: subOcup.password_cuenta,
                                    perfilFinal: subOcup.nombre_perfil,
                                    pinFinal: subOcup.pin_perfil,
                                    ...(esSpotInv ? invitacionDeCuenta(subOcup, matrices) : {}),
                                    meses: subOcup.meses_contratados || 1,
                                    diasTotales: subOcup.dias_totales || 30,
                                    fechaCorte: subOcup.fecha_corte,
                                    precioVenta: subOcup.precio_venta,
                                    linkCodigo: enlaceCodigo(subOcup, matrices)
                                  }
                                ],
                                "",
                                null,
                                subOcup.tipo_comprador === "revendedor" || subOcup.tipo_comprador === "subadmin"
                              ).completo
                            : "";

                          return (
                            <div
                              key={`${p.id}-${subOcup?.id || "libre"}`}
                              className={`p-3 rounded-2xl border flex flex-wrap justify-between items-center gap-2 text-xs ${
                                p.caido || esLiberableHoyO1dOVencido
                                  ? "bg-rose-950/55 border border-rose-500"
                                  : esPorVencer2a3d
                                  ? "bg-amber-950/50 border border-amber-400"
                                  : p.ocupado && subOcup
                                  ? "bg-well border-edge"
                                  : "bg-raised border-accent/40"
                              }`}
                            >
                              {pidiendoBorrar ? (
                                <div className="w-full flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-red-300">
                                    ¿Eliminar {p.nombre_perfil}?
                                    {totalOcupantes > 1 ? ` Lo usan ${totalOcupantes} clientes.` : ""}
                                  </span>
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => eliminarPerfilIndividualConfirmado(p, matriz)}
                                      className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                                    >
                                      Sí
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmarBorrarPerfilId(null)}
                                      className="px-2.5 py-1 bg-gray-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                </div>
                              ) : subOcup && confirmarSacarSubId === subOcup.id ? (
                                confirmarSacarCliente(subOcup, matriz)
                              ) : (
                                <>
                                  <div
                                    onClick={() => abrirModalPersonita(p, matriz, subOcup)}
                                    className="min-w-0 flex-1 cursor-pointer"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-bold text-white break-words min-w-0">{nombreEnSpotify(subOcup) || p.nombre_perfil}</span>
                                      {nombreEnSpotify(subOcup) ? (
                                        <span className="text-[11px] text-gray-400">{p.nombre_perfil}</span>
                                      ) : esSpotInv && subOcup ? (
                                        <span className="text-[11px] text-gray-400">Sin nombre de Spotify: toca para ponerlo</span>
                                      ) : null}
                                      {p.pin && !esSpotInv && !matriz.plataforma.toLowerCase().includes("chat") ? (
                                        <span className="text-accent font-mono text-xs">(PIN {p.pin})</span>
                                      ) : null}

                                      {esLiberableHoyO1dOVencido && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white font-bold text-[11px]">
                                          {diasPerfil < 0 ? "Vencido (Liberar)" : diasPerfil === 0 ? "Vence Hoy (Liberar)" : "Falta 1d (Liberar)"}
                                        </span>
                                      )}

                                      {!seRenueva && subOcup && diasPerfil < 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-gray-700 text-gray-200 font-bold text-[11px]">
                                          Vencido
                                        </span>
                                      )}

                                      {esPorVencer2a3d && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black font-bold text-[11px]">
                                          Por vencer ({diasPerfil}d)
                                        </span>
                                      )}

                                      {totalOcupantes > 1 && (
                                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 font-bold text-[11px]">
                                          👥 Compartido {idx + 1}/{totalOcupantes}
                                        </span>
                                      )}

                                      {subOcup?.origen === "revendida" && (
                                        <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold text-[11px]">
                                          ♻️ Revendido
                                        </span>
                                      )}

                                      {subOcup ? (
                                        <span className="text-xs text-orange-300 font-bold">
                                          · {subOcup.nombre_cliente} ({subOcup.telefono_cliente})
                                        </span>
                                      ) : (
                                        <span className="text-xs text-accent font-bold">● Libre</span>
                                      )}
                                    </div>
                                    {subOcup && (
                                      <p className="text-xs text-gray-400 mt-0.5">
                                        Vence: <b className="text-gray-200">{formatearFechaDMA(subOcup.fecha_corte)}</b>
                                        {bal.pagos.has(subOcup.id) && (
                                          <> · Pagó <b className="text-accent">Bs {bal.pagos.get(subOcup.id).toFixed(2)}</b></>
                                        )}
                                        {bal.pendientes.some((s) => s.id === subOcup.id) && (
                                          <> · <b className="text-amber-300">Debe Bs {Number(subOcup.precio_venta).toFixed(2)}</b></>
                                        )}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {subOcup && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            navigator.clipboard.writeText(msgPerfil);
                                            notificar(`Mensaje copiado para ${subOcup.nombre_cliente}`);
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-raised text-accent border border-accent/40 font-bold text-xs flex items-center gap-1 cursor-pointer"
                                        >
                                          <Copy className="w-3 h-3" /> Mensaje
                                        </button>

                                        {esLiberableHoyO1dOVencido && (
                                          <button
                                            type="button"
                                            onClick={() => marcarNoRenuevaYLiberarCupo(p, matriz, subOcup)}
                                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
                                          >
                                            No renueva / Liberar cupo
                                          </button>
                                        )}

                                        {puedeRenovarPerfil && (
                                          <button
                                            type="button"
                                            onClick={() => abrirModalPersonita(p, matriz, subOcup)}
                                            className="px-2.5 py-1 rounded-lg bg-amber-400 text-black font-bold text-xs cursor-pointer"
                                          >
                                            Renovar
                                          </button>
                                        )}

                                        {/* Reemplazo solo si se cayó y aún le queda tiempo de suscripción */}
                                        {subOcup && diasPerfil > 0 && (p.caido || matriz.estado === "Caida" || subOcup.estado === "Caida") && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              abrirModalPersonita(p, matriz, subOcup);
                                              setModoReemplazoEnPersonita(true);
                                            }}
                                            className="px-2.5 py-1 rounded-lg bg-orange-400 text-black font-bold text-xs cursor-pointer"
                                          >
                                            Reemplazo
                                          </button>
                                        )}

                                        {botonSacarCliente(subOcup)}
                                      </>
                                    )}

                                    {idx === 0 && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmarBorrarPerfilId(p.id)}
                                        className="p-1 text-gray-500 hover:text-red-400 cursor-pointer"
                                        title="Eliminar perfil"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}

                        {(() => {
                          // Perfiles de esta matriz que fueron revendidos (ya no ocupan un perfil)
                          const revendidos = suscripciones
                            .filter((s) => s.matriz_id === matriz.id && !s.en_papelera && s.estado === "Revendida")
                            .sort((a, b) => String(b.fecha_corte || "").localeCompare(String(a.fecha_corte || "")));
                          if (revendidos.length === 0) return null;
                          return (
                            <div className="p-3 rounded-2xl border border-purple-500/30 bg-purple-950/20 space-y-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wide text-purple-300">
                                ♻️ Perfiles revendidos ({revendidos.length})
                              </p>
                              {revendidos.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs border-t border-purple-500/15 pt-1.5 first:border-0 first:pt-0"
                                >
                                  <span className="text-gray-200">
                                    <b className="text-white">{s.nombre_perfil || "Perfil"}</b>
                                    {s.pin_perfil ? <span className="text-accent font-mono"> (PIN {s.pin_perfil})</span> : null}
                                    <span className="text-gray-400">
                                      {" "}· {s.nombre_cliente_final || s.nombre_cliente || "Sin nombre"}
                                      {s.telefono_cliente_final || s.telefono_cliente
                                        ? ` (${s.telefono_cliente_final || s.telefono_cliente})`
                                        : ""}
                                    </span>
                                  </span>
                                  <span className="text-[11px] text-gray-500">
                                    Corte: {formatearFechaDMA(s.fecha_corte)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {matriz.en_papelera && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-edge-soft">
                        <button
                          type="button"
                          onClick={() => recuperarMatrizDePapelera(matriz)}
                          className="px-3.5 py-2 bg-accent text-black font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" /> ♻️ Recuperar Matriz
                        </button>

                        {confirmarEliminarMatrizId === matriz.id ? (
                          <div className="flex items-center gap-1.5 bg-red-950/90 border border-red-500 px-3 py-1.5 rounded-xl">
                            <span className="text-xs font-bold text-red-200">¿Eliminar para siempre?</span>
                            <button
                              type="button"
                              onClick={() => eliminarMatrizDefinitivamente(matriz)}
                              className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Sí, eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmarEliminarMatrizId(null)}
                              className="px-2.5 py-1 bg-gray-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmarEliminarMatrizId(matriz.id)}
                            className="px-3.5 py-2 bg-red-950/80 text-red-200 border border-red-600/60 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" /> 🗑️ Eliminar para Siempre
                          </button>
                        )}
                      </div>
                    )}

                    {confirmarEliminarMatrizId === matriz.id && !matriz.en_papelera && (
                      <div className="flex items-center justify-between gap-2 bg-red-950 border border-red-500 p-2.5 rounded-xl text-xs">
                        <span className="font-bold text-red-200">¿Qué deseas hacer con esta matriz?</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmarEliminarMatrizId(null);
                              enviarMatrizAPapelera(matriz);
                            }}
                            className="px-2.5 py-1 bg-red-600 text-white rounded text-xs font-bold cursor-pointer"
                          >
                            Papelera
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminarMatrizDefinitivamente(matriz)}
                            className="px-2.5 py-1 bg-amber-400 text-black rounded text-xs font-bold cursor-pointer"
                          >
                            Definitivo
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmarEliminarMatrizId(null)}
                            className="px-2.5 py-1 bg-gray-800 text-white rounded text-xs font-bold cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* MODAL CALENDARIO DE 30 DÍAS */}
      {modalCalendarioAbierto && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-2xl w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-accent text-base flex items-center gap-2">
                  <Calendar className="w-5 h-5" /> Calendario de 30 Días de Matrices
                </h3>
                <p className="text-xs text-gray-400">
                  Toca un día para ver qué matrices vencen y renovar una por una.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalCalendarioAbierto(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-56 overflow-y-auto pr-1">
              {calendario30Dias.map((diaItem) => {
                const cant = diaItem.matrices.length;
                const seleccionado = filtroFechaCalendario === diaItem.fecha;
                const urgente = cant > 0 && diaItem.diasRestantes <= 3;

                return (
                  <button
                    key={diaItem.fecha}
                    type="button"
                    onClick={() =>
                      setFiltroFechaCalendario(seleccionado ? "" : diaItem.fecha)
                    }
                    className={`rounded-xl border p-2 text-left text-xs transition cursor-pointer ${
                      seleccionado
                        ? "bg-accent/10 border border-accent/50"
                        : urgente
                        ? "bg-orange-950/35 border-orange-400/80"
                        : cant > 0
                        ? "bg-well border-edge"
                        : "bg-well border-raised opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-gray-400">D{diaItem.diaNum}</span>
                      <span className="font-mono font-bold text-white text-[11px]">
                        {formatearFechaDMA(diaItem.fecha).slice(0, 5)}
                      </span>
                    </div>
                    <p className={`text-[11px] font-bold mt-0.5 ${cant > 0 ? "text-amber-300" : "text-gray-600"}`}>
                      {cant > 0 ? `${cant} mat.` : "0 mat."}
                    </p>
                    <p className={`text-xs font-bold ${cant > 0 ? "text-accent" : "text-gray-600"}`}>
                      Bs {diaItem.totalRenovar.toFixed(0)}
                    </p>
                  </button>
                );
              })}
            </div>

            {diaSeleccionadoCalendarioObj && (
              <div className="bg-well border border-accent/50 rounded-2xl p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white">
                    Matrices del {formatearFechaDMA(diaSeleccionadoCalendarioObj.fecha)} (Total día: Bs {diaSeleccionadoCalendarioObj.totalRenovar.toFixed(2)})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setFiltroFechaCalendario("")}
                    className="text-xs text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cerrar día
                  </button>
                </div>

                {diaSeleccionadoCalendarioObj.matrices.length === 0 ? (
                  <p className="text-gray-500 text-center py-3">
                    No hay matrices que venzan este día.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {diaSeleccionadoCalendarioObj.matrices.map((m) => (
                      <div
                        key={m.id}
                        className="bg-panel border border-edge-soft rounded-xl p-2.5 flex flex-wrap justify-between items-center gap-2"
                      >
                        <div className="min-w-0">
                          <span className="px-2 py-0.5 rounded bg-accent/20 text-accent font-bold text-[11px]">
                            {m.plataforma}
                          </span>
                          <p className="font-mono font-bold text-white mt-0.5 truncate">{m.correo}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-bold text-orange-300">
                            Bs {Number(m.costo_total || 0).toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => renovarUnaMatrizDesdeCalendario(m)}
                            className="px-3 py-1.5 bg-accent hover:bg-accent-strong text-black font-bold rounded-xl text-xs cursor-pointer"
                          >
                            Renovar esta
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL HISTORIAL DE RENOVACIONES */}
      {modalHistorialRenovGeneral && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-cyan-400 rounded-2xl p-6 max-w-2xl w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-cyan-300 text-base flex items-center gap-2">
                  <RefreshCw className="w-5 h-5" /> Historial de Renovaciones de Matrices
                </h3>
                <p className="text-xs text-gray-400">
                  Consulta qué correos renovaste, cuál era su fecha de vencimiento anterior y anula cualquier renovación hecha por error.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalHistorialRenovGeneral(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFiltroSoloHoyHistRenov(true)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  filtroSoloHoyHistRenov
                    ? "bg-cyan-400 text-black border-cyan-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Renovadas Hoy ({renovacionesHoyCount})
              </button>
              <button
                type="button"
                onClick={() => setFiltroSoloHoyHistRenov(false)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  !filtroSoloHoyHistRenov
                    ? "bg-cyan-400 text-black border-cyan-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Todas ({historialRenovacionesMatrices.length})
              </button>
            </div>

            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1 text-xs">
              {historialRenovFiltrado.length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  No hay renovaciones registradas en este filtro.
                </p>
              ) : (
                historialRenovFiltrado.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap justify-between items-center gap-3 ${
                      item.anulada
                        ? "bg-gray-900/60 border-gray-700 opacity-60"
                        : "bg-well border-cyan-500/40"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-accent/20 text-accent font-bold text-[11px]">
                          {item.plataforma}
                        </span>
                        <span className="text-gray-400 font-mono text-xs">
                          Renovado: {formatearFechaDMA(item.fechaRenovacion)} {item.hora ? `(${item.hora})` : ""}
                        </span>
                        {item.anulada && (
                          <span className="px-2 py-0.5 rounded bg-red-950 text-red-300 font-bold text-[11px]">
                            Anulada
                          </span>
                        )}
                      </div>

                      <p className="font-mono font-bold text-white text-sm break-all">
                        {item.correo}
                      </p>

                      <p className="text-xs text-gray-300">
                        Vencía antes: <b className="text-amber-300">{formatearFechaDMA(item.fechaAnterior)}</b> 👉{" "}
                        Nueva fecha: <b className="text-accent">{formatearFechaDMA(item.nuevaCorte)}</b> ·{" "}
                        Costo: <b className="text-orange-300">Bs {Number(item.costo || 0).toFixed(2)}</b>
                      </p>
                    </div>

                    {!item.anulada && (
                      <button
                        type="button"
                        onClick={() => anularRenovacionDesdeHistorial(item)}
                        className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-xl text-xs shrink-0 cursor-pointer"
                      >
                        ↩️ Anular Renovación
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL REVENDER (ORDENADO POR CERCANÍA A FECHA DEL CLIENTE E INDICA SI DA MÁS O MENOS DÍAS SIN MODIFICAR VENCIMIENTO) */}
      {modalRevenderAbierto && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form
            onSubmit={confirmarRevenderPerfilSeleccionado}
            className="bg-panel border border-purple-500 rounded-2xl p-6 max-w-md w-full space-y-3.5"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-purple-300 text-base flex items-center gap-2">
                <Share2 className="w-5 h-5" /> Revender Perfil
              </h3>
              <button type="button" onClick={() => setModalRevenderAbierto(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs text-accent font-bold">
                1. Selecciona Matriz (Más cercana al vencimiento del cliente primero)
              </label>
              <select
                value={matrizRevenderSelId}
                onChange={(e) => {
                  const mId = e.target.value;
                  setMatrizRevenderSelId(mId);
                  const matObj = matrices.find((x) => x.id === mId);
                  setPerfilRevenderSelId(matObj?.perfiles_matriz?.[0]?.id || "");
                }}
                className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
              >
                {matricesOrdenadasPorCercaniaCliente.map((m) => {
                  const fechaRefCli =
                    extraerFechaLocalISO(subAnteriorEnPerfilRevender?.fecha_corte) ||
                    obtenerHoyBoliviaISO();
                  const deltaDias = diferenciaDiasEntreFechasISO(
                    m.fecha_corte_matriz,
                    fechaRefCli
                  );
                  const etiquetaDelta =
                    deltaDias > 0
                      ? `+${deltaDias}d más respecto al cliente`
                      : deltaDias < 0
                      ? `${deltaDias}d menos respecto al cliente`
                      : "Misma fecha del cliente";

                  return (
                    <option key={m.id} value={m.id}>
                      {m.plataforma} — {m.correo} | Vence: {formatearFechaDMA(m.fecha_corte_matriz)} ({etiquetaDelta})
                    </option>
                  );
                })}
              </select>

              {matrizRevenderActiva && (
                <p className="text-xs text-cyan-300 font-bold mt-1">
                  {(() => {
                    const fechaRefCli =
                      extraerFechaLocalISO(subAnteriorEnPerfilRevender?.fecha_corte) ||
                      obtenerHoyBoliviaISO();
                    const deltaDias = diferenciaDiasEntreFechasISO(
                      matrizRevenderActiva.fecha_corte_matriz,
                      fechaRefCli
                    );
                    if (deltaDias > 0) {
                      return `Matriz vence ${formatearFechaDMA(matrizRevenderActiva.fecha_corte_matriz)}: da +${deltaDias} días más que el corte del cliente.`;
                    }
                    if (deltaDias < 0) {
                      return `Matriz vence ${formatearFechaDMA(matrizRevenderActiva.fecha_corte_matriz)}: da ${deltaDias} días menos que el corte del cliente.`;
                    }
                    return `Matriz vence ${formatearFechaDMA(matrizRevenderActiva.fecha_corte_matriz)}: misma fecha que el cliente.`;
                  })()}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs text-amber-300 font-bold">
                2. Selecciona Perfil a Revender
              </label>
              <select
                value={perfilRevenderSelId}
                onChange={(e) => setPerfilRevenderSelId(e.target.value)}
                className="w-full mt-1 bg-well border border-amber-400 rounded-xl p-2 text-xs text-white font-bold"
              >
                {(matrizRevenderActiva?.perfiles_matriz || [])
                  .sort((a, b) => a.numero_slot - b.numero_slot)
                  .map((pf) => {
                    const subsP = ocupantesDePerfil(suscripciones, pf.id);
                    return (
                      <option key={pf.id} value={pf.id}>
                        {pf.nombre_perfil}{" "}
                        {subsP.length > 0
                          ? `· ${subsP.map((s) => `${s.nombre_cliente} (Vence: ${formatearFechaDMA(s.fecha_corte)})`).join(" + ")}`
                          : "· Libre"}
                      </option>
                    );
                  })}
              </select>
              {subAnteriorEnPerfilRevender && (
                <p className="text-xs text-amber-300 font-bold mt-1">
                  📅 Fecha del cliente (se conserva sin modificar):{" "}
                  <b>{formatearFechaDMA(subAnteriorEnPerfilRevender.fecha_corte)}</b>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-gray-400">Nombre Nuevo Cliente *</label>
                <input
                  type="text"
                  value={clienteNuevoRevender}
                  onChange={(e) => setClienteNuevoRevender(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Teléfono Nuevo Cliente *</label>
                <input
                  type="text"
                  value={telNuevoRevender}
                  onChange={(e) => setTelNuevoRevender(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-accent font-bold">Monto cobrado ahora (Bs)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={precioRevenderInput}
                  onChange={(e) => setPrecioRevenderInput(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setModalRevenderAbierto(false)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoRevender} className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer">
                {guardandoRevender ? "Revendiendo..." : "Confirmar Reventa"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL VENDER DESDE LA MATRIZ */}
      {ventaMatrizModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form
            onSubmit={confirmarVentaDesdeMatriz}
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-3.5"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-accent text-base">
                Vender {ventaMatrizModal.plataforma}
              </h3>
              <button type="button" onClick={() => setVentaMatrizModal(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-gray-400">Nombre Cliente *</label>
                <input
                  type="text"
                  value={clienteVentaMat}
                  onChange={(e) => setClienteVentaMat(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Teléfono Cliente *</label>
                <input
                  type="text"
                  value={telVentaMat}
                  onChange={(e) => setTelVentaMat(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
            </div>

            {String(ventaMatrizModal.plataforma || "").toLowerCase().includes("spotify") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-well p-3 rounded-2xl border border-cyan-500/40">
                <div>
                  <label className="text-xs text-cyan-300 font-bold">Correo del Cliente Spotify *</label>
                  <input
                    type="text"
                    placeholder="cliente@gmail.com"
                    value={correoCliSpotifyMat}
                    onChange={(e) => setCorreoCliSpotifyMat(e.target.value)}
                    className="w-full mt-1 bg-panel border border-cyan-500/60 rounded-lg p-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-accent font-bold">Nombre Perfil Spotify</label>
                  <input
                    type="text"
                    placeholder="Ej: Perfil 1 o Nombre"
                    value={perfilSpotifyMat}
                    onChange={(e) => setPerfilSpotifyMat(e.target.value)}
                    className="w-full mt-1 bg-panel border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-accent font-bold">Precio Venta (Bs) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={precioVentaMat}
                  onChange={(e) => setPrecioVentaMat(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Días de Plan</label>
                <input
                  type="number"
                  min="1"
                  value={diasVentaMat}
                  onChange={(e) => setDiasVentaMat(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setVentaMatrizModal(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoVentaMat} className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer">
                {guardandoVentaMat ? "Vendiendo..." : "Confirmar y Generar Mensaje"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL EMERGENTE DE OPCIONES AL TOCAR LOS 3 PUNTITOS (⋮) */}
      {matrizMenuModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-5 max-w-sm w-full max-h-[85dvh] overflow-y-auto space-y-2 text-xs">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2.5 mb-1">
              <div className="min-w-0">
                <h3 className="font-bold text-accent text-sm truncate">
                  {matrizMenuModal.plataforma}
                </h3>
                <p className="text-xs text-gray-400 font-mono truncate">
                  {recortarLinkVisual(matrizMenuModal.correo)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMatrizMenuModal(null)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {vencidosEnMenu > 0 && (
              <button
                type="button"
                onClick={() => {
                  const target = matrizMenuModal;
                  setMatrizMenuModal(null);
                  liberarClientesMatriz(target, true);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-well hover:bg-red-950/60 text-left font-bold text-red-300 flex items-center gap-2 cursor-pointer"
              >
                <UserX className="w-4 h-4" /> 🚫 Liberar solo vencidos ({vencidosEnMenu})
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const target = matrizMenuModal;
                setMatrizMenuModal(null);
                agregarPerfilExtraAMatriz(target);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-well hover:bg-raised text-left font-bold text-accent flex items-center gap-2 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" /> + Agregar Perfil
            </button>

            <button
              type="button"
              onClick={() => {
                const target = matrizMenuModal;
                setMatrizMenuModal(null);
                setMatrizEditar({
                  ...target,
                  plataformaOriginal: target.plataforma,
                  claveNueva: target.password || "",
                  cupos: Number(target.capacidad_total) || target.perfiles_matriz?.length || 1,
                  ...(esMatrizSpotifyInvitacion(target.plataforma) && {
                    notas: notasSinInvitacion(target.notas),
                    linkSpotify: target.password || linkEnNotas(target.notas),
                    calleSpotify: calleDeMatriz(target),
                    linkDeNotas: linkEnNotas(target.notas)
                  })
                });
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-well hover:bg-raised text-left font-bold text-gray-200 flex items-center gap-2 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" /> ✏️ Editar Matriz / Proveedor
            </button>

            <button
              type="button"
              onClick={() => {
                const target = matrizMenuModal;
                setMatrizMenuModal(null);
                marcarMatrizCaida(target);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-well hover:bg-red-950/60 text-left font-bold text-red-300 flex items-center gap-2 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />{" "}
              {matrizMenuModal.estado === "Caida" ? "Quitar Caída" : "Marcar Caída"}
            </button>

            <button
              type="button"
              onClick={() => {
                const target = matrizMenuModal;
                setMatrizMenuModal(null);
                setConfirmarEliminarMatrizId(target.id);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-well hover:bg-red-950/80 text-left font-bold text-red-400 flex items-center gap-2 cursor-pointer border-t border-edge-soft"
            >
              <Trash2 className="w-4 h-4" /> 🗑️ Eliminar Matriz
            </button>
          </div>
        </div>
      )}

      {matrizRenovarModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={confirmarRenovarMatrizModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-renovar-matriz"
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-sm w-full space-y-4"
          >
            <div className="min-w-0">
              <h3 id="titulo-renovar-matriz" className="font-bold text-accent">
                Renovar matriz de {matrizRenovarModal.plataforma}
              </h3>
              <p className="text-xs text-gray-400 font-mono truncate">{matrizRenovarModal.correo}</p>
            </div>
            <div className="rounded-xl border border-edge bg-well p-3 text-xs text-gray-300">
              Recuperado antes de renovar{" "}
              <strong className="text-white">Bs {calcularBalanceMatriz(matrizRenovarModal).recuperado.toFixed(2)}</strong>
              <p className="mt-1">El costo que ingreses será el del nuevo ciclo.</p>
              {calcularDiasRestantes(matrizRenovarModal.fecha_corte_matriz) <= 0 && (
                <p className="mt-1">
                  Lo que te pagaron desde el corte ({formatearFechaDMA(matrizRenovarModal.fecha_corte_matriz)}) contará para el nuevo ciclo.
                </p>
              )}
            </div>
            <fieldset disabled={guardandoRenovacionMatriz} className="grid grid-cols-2 gap-3">
              <label className="text-xs text-gray-400">
                Días a sumar
                <input
                  type="number"
                  min="1"
                  required
                  value={diasRenovarMatriz}
                  onChange={(e) => setDiasRenovarMatriz(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-gray-400">
                Costo de renovación (Bs)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={costoRenovarMatriz}
                  onChange={(e) => setCostoRenovarMatriz(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </label>
            </fieldset>
            {Number(diasRenovarMatriz) >= 1 && Number(diasRenovarMatriz) <= 3650 && (
              <div aria-live="polite" className="text-xs text-gray-300">
                <p>
                  {matrizRenovarModal.fecha_corte_matriz
                    ? `Corte anterior: ${formatearFechaDMA(matrizRenovarModal.fecha_corte_matriz)} · `
                    : "Sin corte anterior, se cuenta desde hoy · "}
                  Nuevo corte: <strong className="text-white">{formatearFechaDMA(corteTrasRenovar(matrizRenovarModal, diasRenovarMatriz))}</strong>
                </p>
                {corteTrasRenovar(matrizRenovarModal, diasRenovarMatriz) < obtenerHoyBoliviaISO() && (
                  <p className="mt-1 text-amber-300">Con esos días la matriz sigue vencida. Aumenta los días si ya pagaste más tiempo.</p>
                )}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={guardandoRenovacionMatriz}
                onClick={() => setMatrizRenovarModal(null)}
                className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoRenovacionMatriz || historialPendiente}
                className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {guardandoRenovacionMatriz ? "Renovando..." : historialPendiente ? "Cargando historial..." : "Confirmar renovación"}
              </button>
            </div>
          </form>
        </div>
      )}

      {matrizCambioPass && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <form onSubmit={guardarNuevaPassMatriz} role="dialog" aria-modal="true" aria-labelledby="titulo-clave-matriz"
            className="bg-panel border border-edge rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3 id="titulo-clave-matriz" className="font-bold text-accent">Cambiar contraseña</h3>
            <p className="text-xs text-gray-300 break-all">{matrizCambioPass.correo}</p>
            {matrizCambioPass.password && (
              <p className="text-xs text-gray-300 break-all">Actual: <span className="font-mono text-accent select-all">{matrizCambioPass.password}</span></p>
            )}
            <label className="block text-sm">Nueva contraseña
              <input required autoFocus type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={nuevaPass}
                onChange={(e) => setNuevaPass(e.target.value)}
                className="block w-full rounded-xl p-2 bg-well border border-edge font-mono" />
            </label>
            {avisoCambioPass && (
              <p className="text-xs text-gray-300">
                {avisoCambioPass}{" "}
                Si ya cambiaste la contraseña antes, escribe la misma.
              </p>
            )}
            <details className="text-xs max-h-48 overflow-y-auto">
              <summary className="cursor-pointer">Historial de contraseñas en este navegador</summary>
              {clavesAnteriores.length === 0 && <p className="mt-2 text-gray-400">Todavía no hay contraseñas anteriores.</p>}
              {clavesAnteriores.map((item, i) => (
                <div key={i} className="my-2 flex justify-between items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-white break-all">{item.clave}</span>
                    {new Date(item.fecha).toLocaleString("es-BO")}
                  </span>
                  <button type="button" disabled={guardandoPass} className="text-accent" onClick={() => setNuevaPass(item.clave)}>
                    Usar esta
                  </button>
                  <button type="button" className="text-accent" onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(item.clave);
                      notificar("Contraseña anterior copiada.");
                    } catch {
                      notificar("No se pudo copiar la contraseña.", "error");
                    }
                  }}>Copiar</button>
                </div>
              ))}
            </details>
            <div className="flex justify-end gap-3">
              <button type="button" disabled={guardandoPass} onClick={() => setMatrizCambioPass(null)}>Cancelar</button>
              <button type="submit" disabled={guardandoPass} className="bg-accent text-black rounded-xl px-4 py-2 font-bold">
                {guardandoPass ? "Guardando..." : "Guardar contraseña"}
              </button>
            </div>
          </form>
        </div>
      )}

      {matrizHistorialModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-cyan-500/50 rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4 animate-modal">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-cyan-300 text-base">
                📜 Historial de la Matriz ({matrizHistorialModal.correo})
              </h3>
              <button type="button" onClick={() => setMatrizHistorialModal(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {cuentasRevocadas(matrizHistorialModal).length === 0 ? (
                <p className="text-gray-500 text-center py-6">
                  Aún no hay clientes en el historial de esta matriz.
                </p>
              ) : (
                cuentasRevocadas(matrizHistorialModal).map((item) => (
                  <div key={item.id} className="bg-well border border-edge-soft rounded-xl p-3 flex justify-between items-center">
                    <div>
                      <p className="font-bold text-white">
                        {item.nombre_cliente} ({item.telefono_cliente}) · {item.nombre_perfil}
                      </p>
                      <p className="text-[11px] text-gray-400 font-mono">{item.correo_cuenta}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-red-950 text-red-300 font-bold text-[11px]">
                      Revocado
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL NOTAS / 2FA DE LA MATRIZ */}
      {matrizNotasModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-cyan-500/50 rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-4 animate-modal">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <div>
                <h3 className="font-bold text-cyan-300 text-base flex items-center gap-2">
                  <FileText className="w-5 h-5" /> Notas & Código 2FA ({matrizNotasModal.plataforma})
                </h3>
                <p className="text-[11px] text-gray-400 font-mono">{matrizNotasModal.correo}</p>
              </div>
              <button type="button" onClick={() => setMatrizNotasModal(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <Codigos2FA nota={textoNotasEditModal} notificar={notificar} />

            <textarea
              rows={4}
              placeholder="Escribe o pega aquí el Código 2FA, link https://2fa.live o cualquier nota de la matriz..."
              value={textoNotasEditModal}
              onChange={(e) => setTextoNotasEditModal(e.target.value)}
              className="w-full bg-well border border-cyan-500/50 focus:border-cyan-400 outline-none rounded-2xl p-3 text-xs text-white font-mono"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(textoNotasEditModal || "");
                  notificar("¡Notas / Código 2FA copiado al portapapeles!");
                }}
                className="py-2.5 bg-cyan-400 hover:bg-cyan-300 text-black font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Nota / 2FA
              </button>

              <button
                type="button"
                onClick={() => window.open("https://2fa.live", "_blank", "noopener,noreferrer")}
                className="py-2.5 bg-raised text-accent border border-accent/50 font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" /> Abrir 2fa.live
              </button>
            </div>

            <button
              type="button"
              onClick={guardarNotasRapidasMatriz}
              className="w-full py-2.5 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              Guardar Cambios en la Nota
            </button>
          </div>
        </div>
      )}

      {/* MODAL REEMPLAZAR MATRIZ COMPLETA (INCLUYE OPCIÓN REVENDIDA) */}
      {matrizReemplazarCompleta && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={ejecutarReemplazoMatrizCompleta}
            className="bg-panel border border-amber-400 rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-amber-400 text-base">
                🔄 Reemplazar Matriz {matrizReemplazarCompleta.plataforma}
              </h3>
              <button type="button" onClick={() => setMatrizReemplazarCompleta(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipoReempMatriz("nueva")}
                className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  tipoReempMatriz === "nueva"
                    ? "bg-amber-400 text-black border-amber-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Cuenta Nueva
              </button>
              <button
                type="button"
                onClick={() => setTipoReempMatriz("revendida")}
                className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  tipoReempMatriz === "revendida"
                    ? "bg-purple-500 text-white border-purple-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Revendida
              </button>
            </div>

            {tipoReempMatriz === "revendida" ? (
              <div className="space-y-2">
                <label className="text-xs text-purple-300 font-bold">
                  Selecciona Matriz Revendida (mantiene vencimiento de clientes):
                </label>
                <select
                  value={matrizRevendidaOrigenId}
                  onChange={(e) => setMatrizRevendidaOrigenId(e.target.value)}
                  className="w-full bg-well border border-purple-400 rounded-xl p-2.5 text-xs text-white font-bold"
                >
                  <option value="">-- Seleccionar Matriz Revendida --</option>
                  {matrices
                    .filter(
                      (m) =>
                        !m.en_papelera &&
                        matrizVigente(m) &&
                        m.id !== matrizReemplazarCompleta.id &&
                        String(m.plataforma || "").toLowerCase() ===
                          String(matrizReemplazarCompleta.plataforma || "").toLowerCase()
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.correo} · Vence: {formatearFechaDMA(m.fecha_corte_matriz)}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <>
                <textarea
                  rows={2}
                  placeholder="Pegar mensaje del proveedor para autocompletar..."
                  value={textoCrudoMatrizReemp}
                  onChange={(e) => {
                    setTextoCrudoMatrizReemp(e.target.value);
                    const ext = extraerDatosProveedor(e.target.value);
                    if (ext.correo) setNuevoCorreoMatrizReemp(ext.correo);
                    if (ext.password) setNuevaPassMatrizReemp(ext.password);
                  }}
                  className="w-full bg-well border border-edge-soft rounded-xl p-2 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Nuevo Correo de la Matriz *"
                  value={nuevoCorreoMatrizReemp}
                  onChange={(e) => setNuevoCorreoMatrizReemp(e.target.value)}
                  className="w-full bg-well border border-amber-400 rounded-xl p-2.5 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Nueva Contraseña *"
                  value={nuevaPassMatrizReemp}
                  onChange={(e) => setNuevaPassMatrizReemp(e.target.value)}
                  className="w-full bg-well border border-amber-400 rounded-xl p-2.5 text-xs text-white"
                />
              </>
            )}

            <div className="flex gap-2">
              <button type="button" onClick={() => setMatrizReemplazarCompleta(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="flex-1 py-2.5 bg-amber-400 text-black rounded-xl text-xs font-bold cursor-pointer">
                Confirmar Reemplazo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PERSONITA (INCLUYE OPCIÓN REVENDIDA EN REEMPLAZO POR CAÍDA) */}
      {perfilModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-4">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-accent text-base">
                  {perfilModal.matriz.plataforma} — {perfilModal.perfil.nombre_perfil}
                </h3>
                <p className="text-xs text-gray-400">{recortarLinkVisual(perfilModal.matriz.correo)}</p>
              </div>
              <button onClick={() => setPerfilModal(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-well border border-edge-soft rounded-2xl p-3.5 space-y-2">
              {perfilModal.subOcupante ? (
                <>
                  <p className="text-sm font-bold text-white">
                    {perfilModal.subOcupante.nombre_cliente}
                  </p>
                  <p className="text-xs text-accent font-mono">
                    📞 {perfilModal.subOcupante.telefono_cliente} · Vence: {formatearFechaDMA(perfilModal.subOcupante.fecha_corte)}
                  </p>
                  {esRenovablePlat(perfilModal.matriz.plataforma) && calcularDiasRestantes(perfilModal.subOcupante.fecha_corte) <= 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        marcarNoRenuevaYLiberarCupo(
                          perfilModal.perfil,
                          perfilModal.matriz,
                          perfilModal.subOcupante
                        )
                      }
                      className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs cursor-pointer"
                    >
                      No renueva / Liberar cupo
                    </button>
                  )}
                  {(perfilModal.perfil.caido ||
                    perfilModal.matriz.estado === "Caida" ||
                    perfilModal.subOcupante.estado === "Caida") &&
                    calcularDiasRestantes(perfilModal.subOcupante.fecha_corte) > 0 && (
                    <button
                      type="button"
                      onClick={() => setModoReemplazoEnPersonita(!modoReemplazoEnPersonita)}
                      className="w-full py-2 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCcw className="w-4 h-4" /> 🔄 Dar Reemplazo a este Cliente
                    </button>
                  )}
                </>
              ) : (
                <p className="text-xs text-accent font-semibold">● Perfil libre</p>
              )}
            </div>

            {modoReemplazoEnPersonita && perfilModal.subOcupante ? (
              <div className="bg-well border border-amber-400 rounded-2xl p-3.5 space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOrigenReempPersonita("stock")}
                    className={`py-2 px-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                      origenReempPersonita === "stock"
                        ? "bg-accent text-black border-accent"
                        : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    Otra Matriz
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrigenReempPersonita("revendida")}
                    className={`py-2 px-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                      origenReempPersonita === "revendida"
                        ? "bg-purple-500 text-white border-purple-300"
                        : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    Revendida
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrigenReempPersonita("proveedor")}
                    className={`py-2 px-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                      origenReempPersonita === "proveedor"
                        ? "bg-amber-400 text-black border-amber-400"
                        : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    Proveedor
                  </button>
                </div>

                {origenReempPersonita === "stock" || origenReempPersonita === "revendida" ? (
                  <select
                    value={matrizDestinoReempId}
                    onChange={(e) => setMatrizDestinoReempId(e.target.value)}
                    className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white"
                  >
                    <option value="">-- Seleccionar Matriz con cupo libre --</option>
                    {matrices
                      .filter(
                        (m) =>
                          !m.en_papelera &&
                          m.estado === "Activa" &&
                          m.id !== perfilModal.matriz.id &&
                          matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
                      )
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.plataforma} — {m.correo} (Vence: {formatearFechaDMA(m.fecha_corte_matriz)})
                        </option>
                      ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nuevo Correo *"
                      value={correoProvReempPersonita}
                      onChange={(e) => setCorreoProvReempPersonita(e.target.value)}
                      className="bg-well border border-amber-400 rounded-lg p-2 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Nueva Clave"
                      value={passProvReempPersonita}
                      onChange={(e) => setPassProvReempPersonita(e.target.value)}
                      className="bg-well border border-amber-400 rounded-lg p-2 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="Perfil"
                      value={perfilProvReempPersonita}
                      onChange={(e) => setPerfilProvReempPersonita(e.target.value)}
                      className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                    />
                    <input
                      type="text"
                      placeholder="PIN"
                      value={pinProvReempPersonita}
                      onChange={(e) => setPinProvReempPersonita(e.target.value)}
                      className="bg-well border border-edge rounded-lg p-2 text-xs text-white"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={ejecutarReemplazoDesdePersonita}
                  className="w-full py-2.5 bg-amber-400 text-black font-bold rounded-xl text-xs cursor-pointer"
                >
                  Confirmar Reemplazo y Obtener Mensaje
                </button>
              </div>
            ) : (
              <form onSubmit={guardarEdicionPerfilModal} className="space-y-3">
                <div>
                  <label className="text-xs text-purple-300 font-bold">Contraseña de la Matriz:</label>
                  <input
                    type="text"
                    value={passMatrizEnPerfilEdit}
                    onChange={(e) => setPassMatrizEnPerfilEdit(e.target.value)}
                    className="w-full mt-1 bg-well border border-purple-500 rounded-xl p-2 text-xs text-white font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-gray-400">
                      {perfilModal.subOcupante && esSpotify(perfilModal.matriz.plataforma) ? "Nombre en Spotify" : "Nombre Perfil"}
                    </label>
                    <input
                      type="text"
                      value={nombrePerfilEdit}
                      onChange={(e) => setNombrePerfilEdit(e.target.value)}
                      className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-accent font-bold">PIN / Dato</label>
                    <input
                      type="text"
                      value={pinPerfilEdit}
                      onChange={(e) => setPinPerfilEdit(e.target.value)}
                      className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-mono font-bold"
                    />
                  </div>
                </div>

                <button type="submit" className="w-full py-2.5 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer">
                  Guardar Cambios
                </button>
              </form>
            )}

            <div className="pt-2 border-t border-edge-soft space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const telRev =
                      perfilModal.subOcupante?.tipo_comprador === "revendedor"
                        ? perfilModal.subOcupante.telefono_cliente
                        : "";
                    const msg = generarMensajeCambioCredencial(
                      "Contraseña de la cuenta",
                      perfilModal.matriz.plataforma,
                      perfilModal.matriz.correo,
                      passMatrizEnPerfilEdit,
                      nombrePerfilEdit,
                      pinPerfilEdit,
                      telRev,
                      "",
                      enlaceCodigo(perfilModal.subOcupante, matrices)
                    );
                    navigator.clipboard.writeText(msg);
                    notificar("¡Aviso de Contraseña copiado!");
                  }}
                  className="py-2.5 px-2 bg-purple-600 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Copiar Aviso Clave
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const telRev =
                      perfilModal.subOcupante?.tipo_comprador === "revendedor"
                        ? perfilModal.subOcupante.telefono_cliente
                        : "";
                    const msg = generarMensajeCambioCredencial(
                      "Contraseña de la cuenta",
                      perfilModal.matriz.plataforma,
                      perfilModal.matriz.correo,
                      passMatrizEnPerfilEdit,
                      nombrePerfilEdit,
                      pinPerfilEdit,
                      telRev,
                      "",
                      enlaceCodigo(perfilModal.subOcupante, matrices)
                    );
                    enviarWhatsappDirecto(perfilModal.subOcupante?.telefono_cliente || "", msg);
                  }}
                  className="py-2.5 px-2 bg-accent text-black font-semibold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Enviar Clave WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CALENDARIO DE 30 DÍAS */}
      {modalCalendarioAbierto && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-2xl w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-accent text-base flex items-center gap-2">
                  <Calendar className="w-5 h-5" /> Calendario de 30 Días de Matrices
                </h3>
                <p className="text-xs text-gray-400">
                  Toca un día para ver qué matrices vencen y renovar una por una.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalCalendarioAbierto(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-56 overflow-y-auto pr-1">
              {calendario30Dias.map((diaItem) => {
                const cant = diaItem.matrices.length;
                const seleccionado = filtroFechaCalendario === diaItem.fecha;
                const urgente = cant > 0 && diaItem.diasRestantes <= 3;

                return (
                  <button
                    key={diaItem.fecha}
                    type="button"
                    onClick={() =>
                      setFiltroFechaCalendario(seleccionado ? "" : diaItem.fecha)
                    }
                    className={`rounded-xl border p-2 text-left text-xs transition cursor-pointer ${
                      seleccionado
                        ? "bg-accent/10 border border-accent/50"
                        : urgente
                        ? "bg-orange-950/35 border-orange-400/80"
                        : cant > 0
                        ? "bg-well border-edge"
                        : "bg-well border-raised opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-gray-400">D{diaItem.diaNum}</span>
                      <span className="font-mono font-bold text-white text-[11px]">
                        {formatearFechaDMA(diaItem.fecha).slice(0, 5)}
                      </span>
                    </div>
                    <p className={`text-[11px] font-bold mt-0.5 ${cant > 0 ? "text-amber-300" : "text-gray-600"}`}>
                      {cant > 0 ? `${cant} mat.` : "0 mat."}
                    </p>
                    <p className={`text-xs font-bold ${cant > 0 ? "text-accent" : "text-gray-600"}`}>
                      Bs {diaItem.totalRenovar.toFixed(0)}
                    </p>
                  </button>
                );
              })}
            </div>

            {diaSeleccionadoCalendarioObj && (
              <div className="bg-well border border-accent/50 rounded-2xl p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white">
                    Matrices del {formatearFechaDMA(diaSeleccionadoCalendarioObj.fecha)} (Total día: Bs {diaSeleccionadoCalendarioObj.totalRenovar.toFixed(2)})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setFiltroFechaCalendario("")}
                    className="text-xs text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cerrar día
                  </button>
                </div>

                {diaSeleccionadoCalendarioObj.matrices.length === 0 ? (
                  <p className="text-gray-500 text-center py-3">
                    No hay matrices que venzan este día.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {diaSeleccionadoCalendarioObj.matrices.map((m) => (
                      <div
                        key={m.id}
                        className="bg-panel border border-edge-soft rounded-xl p-2.5 flex flex-wrap justify-between items-center gap-2"
                      >
                        <div className="min-w-0">
                          <span className="px-2 py-0.5 rounded bg-accent/20 text-accent font-bold text-[11px]">
                            {m.plataforma}
                          </span>
                          <p className="font-mono font-bold text-white mt-0.5 truncate">{m.correo}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-bold text-orange-300">
                            Bs {Number(m.costo_total || 0).toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => renovarUnaMatrizDesdeCalendario(m)}
                            className="px-3 py-1.5 bg-accent hover:bg-accent-strong text-black font-bold rounded-xl text-xs cursor-pointer"
                          >
                            Renovar esta
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL HISTORIAL DE RENOVACIONES */}
      {modalHistorialRenovGeneral && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-cyan-400 rounded-2xl p-6 max-w-2xl w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-cyan-300 text-base flex items-center gap-2">
                  <RefreshCw className="w-5 h-5" /> Historial de Renovaciones de Matrices
                </h3>
                <p className="text-xs text-gray-400">
                  Consulta qué correos renovaste, cuál era su fecha de vencimiento anterior y anula cualquier renovación hecha por error.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalHistorialRenovGeneral(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFiltroSoloHoyHistRenov(true)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  filtroSoloHoyHistRenov
                    ? "bg-cyan-400 text-black border-cyan-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Renovadas Hoy ({renovacionesHoyCount})
              </button>
              <button
                type="button"
                onClick={() => setFiltroSoloHoyHistRenov(false)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  !filtroSoloHoyHistRenov
                    ? "bg-cyan-400 text-black border-cyan-300"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                Todas ({historialRenovacionesMatrices.length})
              </button>
            </div>

            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1 text-xs">
              {historialRenovFiltrado.length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  No hay renovaciones registradas en este filtro.
                </p>
              ) : (
                historialRenovFiltrado.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap justify-between items-center gap-3 ${
                      item.anulada
                        ? "bg-gray-900/60 border-gray-700 opacity-60"
                        : "bg-well border-cyan-500/40"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-accent/20 text-accent font-bold text-[11px]">
                          {item.plataforma}
                        </span>
                        <span className="text-gray-400 font-mono text-xs">
                          Renovado: {formatearFechaDMA(item.fechaRenovacion)} {item.hora ? `(${item.hora})` : ""}
                        </span>
                        {item.anulada && (
                          <span className="px-2 py-0.5 rounded bg-red-950 text-red-300 font-bold text-[11px]">
                            Anulada
                          </span>
                        )}
                      </div>

                      <p className="font-mono font-bold text-white text-sm break-all">
                        {item.correo}
                      </p>

                      <p className="text-xs text-gray-300">
                        Vencía antes: <b className="text-amber-300">{formatearFechaDMA(item.fechaAnterior)}</b> 👉{" "}
                        Nueva fecha: <b className="text-accent">{formatearFechaDMA(item.nuevaCorte)}</b> ·{" "}
                        Costo: <b className="text-orange-300">Bs {Number(item.costo || 0).toFixed(2)}</b>
                      </p>
                    </div>

                    {!item.anulada && (
                      <button
                        type="button"
                        onClick={() => anularRenovacionDesdeHistorial(item)}
                        className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-xl text-xs shrink-0 cursor-pointer"
                      >
                        ↩️ Anular Renovación
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {mensajeReemplazoListo && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-accent font-bold text-base flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> Mensaje para {mensajeReemplazoListo.cliente}
              </h3>
              <button onClick={() => setMensajeReemplazoListo(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              readOnly
              rows={9}
              value={mensajeReemplazoListo.completo}
              className="w-full bg-well border border-edge rounded-2xl p-3 text-xs text-gray-200 font-mono"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(mensajeReemplazoListo.completo);
                  notificar("¡Mensaje copiado!");
                }}
                className="py-3 bg-raised text-accent border border-accent/50 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Mensaje
              </button>
              <button
                onClick={() => enviarWhatsappDirecto(mensajeReemplazoListo.telefono, mensajeReemplazoListo.completo)}
                className="py-3 bg-accent text-black rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" /> 📲 Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {matrizEditar && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form onSubmit={guardarEdicionMatriz} role="dialog" aria-modal="true" aria-labelledby="titulo-editar-matriz"
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 id="titulo-editar-matriz" className="font-bold text-accent">Editar matriz</h3>
              <button type="button" disabled={guardandoMatrizEditar} aria-label="Cerrar edición" onClick={() => setMatrizEditar(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <fieldset disabled={guardandoMatrizEditar} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-400">Plataforma
                  <select required value={matrizEditar.plataforma} onChange={(e) => {
                    const plataformaNueva = e.target.value;
                    setMatrizEditar({
                      ...matrizEditar,
                      plataforma: plataformaNueva,
                      cupos: plataformaNueva === matrizEditar.plataformaOriginal
                        ? Number(matrizEditar.capacidad_total) || matrizEditar.perfiles_matriz?.length || 1
                        : cuposPorDefecto(plataformaNueva, matrizEditar.cupos)
                    });
                  }} className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white">
                    {!plataformasList.some((p) => p.nombre === matrizEditar.plataformaOriginal) && (
                      <option value={matrizEditar.plataformaOriginal}>{matrizEditar.plataformaOriginal}</option>
                    )}
                    {plataformasList.map((p) => <option key={p.nombre} value={p.nombre}>{p.nombre}</option>)}
                  </select>
                </label>
                <label className="text-xs text-gray-400">Cupos de la matriz
                  <input required type="number" min="1" step="1" value={matrizEditar.cupos}
                    onChange={(e) => setMatrizEditar({ ...matrizEditar, cupos: e.target.value })}
                    className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white" />
                </label>
              </div>
              {matrizEditar.plataforma !== matrizEditar.plataformaOriginal && (
                <p className="text-xs text-gray-300">Al cambiar de plataforma se ajustan los perfiles libres. Las ventas y sus perfiles se conservan.</p>
              )}

              <div>
                <label className="text-xs text-accent font-bold">🚚 Proveedor de la Matriz</label>
                <select
                  value={matrizEditar.proveedor_id || ""}
                  onChange={(e) => setMatrizEditar({ ...matrizEditar, proveedor_id: e.target.value })}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                >
                  <option value="">-- Seleccionar / Cambiar Proveedor --</option>
                  {proveedores.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} — 📞 {p.telefono}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-400">Correo</label>
                  <input
                    type="text"
                    value={matrizEditar.correo}
                    onChange={(e) => setMatrizEditar({ ...matrizEditar, correo: e.target.value })}
                    className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                  />
                </div>
                {!esMatrizSpotifyInvitacion(matrizEditar.plataforma) && (
                  <div>
                    <label htmlFor="clave-editar-matriz" className="text-xs text-gray-400">Contraseña</label>
                    <input
                      id="clave-editar-matriz"
                      type="text"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={matrizEditar.claveNueva || ""}
                      onChange={(e) => setMatrizEditar({ ...matrizEditar, claveNueva: e.target.value })}
                      className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white font-mono"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs text-gray-400">Costo Total (Bs)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={matrizEditar.costo_total}
                    onChange={(e) => setMatrizEditar({ ...matrizEditar, costo_total: e.target.value })}
                    className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400">Fecha Corte</label>
                  <input
                    type="date"
                    value={matrizEditar.fecha_corte_matriz}
                    onChange={(e) => setMatrizEditar({ ...matrizEditar, fecha_corte_matriz: e.target.value })}
                    className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                  />
                </div>
              </div>

              {!esMatrizSpotifyInvitacion(matrizEditar.plataforma) &&
                String(matrizEditar.claveNueva || "").trim() !== (matrizEditar.password || "") && (
                <p className="text-xs text-amber-300">
                  La contraseña nueva se pasa a los clientes vigentes. {avisoQuienesSalen(matrizEditar)}
                </p>
              )}

              {esMatrizSpotifyInvitacion(matrizEditar.plataforma) && (
                <div className="space-y-2">
                  <label className="block text-xs text-accent font-bold">🔗 Link de invitación de Spotify
                    <input type="text" value={matrizEditar.linkSpotify || ""} placeholder="https://www.spotify.com/bo/family/join/invite/..."
                      onChange={(e) => setMatrizEditar({ ...matrizEditar, linkSpotify: e.target.value })}
                      className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-mono" />
                  </label>
                  {matrizEditar.linkDeNotas && matrizEditar.linkDeNotas !== matrizEditar.linkSpotify && (
                    <p className="text-xs text-amber-300 break-all">
                      En las notas había otro link: {matrizEditar.linkDeNotas}{" "}
                      <button type="button" onClick={() => setMatrizEditar({ ...matrizEditar, linkSpotify: matrizEditar.linkDeNotas })}
                        className="font-bold underline cursor-pointer">Usar ese</button>
                    </p>
                  )}
                  <label className="block text-xs text-accent font-bold">📍 Calle / Dirección
                    <input type="text" value={matrizEditar.calleSpotify || ""}
                      onChange={(e) => setMatrizEditar({ ...matrizEditar, calleSpotify: e.target.value })}
                      className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white" />
                  </label>
                </div>
              )}

              <div>
                <label className="text-xs text-cyan-300 font-bold">
                  {esMatrizSpotifyInvitacion(matrizEditar.plataforma) ? "📝 Notas" : "📝 Notas / Código 2FA / Calle de la Matriz"}
                </label>
                <textarea
                  rows={3}
                  value={matrizEditar.notas || ""}
                  onChange={(e) => setMatrizEditar({ ...matrizEditar, notas: e.target.value })}
                  className="w-full mt-1 bg-well border border-cyan-500/60 rounded-xl p-2 text-xs text-white font-mono"
                />
              </div>

            </fieldset>
            <div className="flex gap-2 pt-2">
              <button type="button" disabled={guardandoMatrizEditar} onClick={() => setMatrizEditar(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoMatrizEditar} className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60">
                {guardandoMatrizEditar ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      )}

      {modalNuevaMatriz && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form onSubmit={crearMatriz} className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-xl w-full space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-bold text-accent">Registrar Nueva Matriz</h2>
              <button type="button" onClick={() => setModalNuevaMatriz(false)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <select value={proveedorId || proveedores[0]?.id || ""} onChange={(e) => setProveedorId(e.target.value)} className="w-full bg-well border border-edge rounded-xl p-2 text-white text-xs">
              {proveedores.map((p) => (<option key={p.id} value={p.id}>{p.nombre} — 📞 {p.telefono}</option>))}
            </select>
            <textarea
              rows={2}
              placeholder="Pega aquí mensaje del proveedor..."
              value={textoProveedorMatriz}
              onChange={(e) => procesarTextoMatriz(e.target.value)}
              className="w-full bg-well border border-edge-soft rounded-lg p-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select value={plataforma} onChange={(e) => handleSelectPlataforma(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-white text-xs font-bold">
                {plataformasList.map((p) => (<option key={p.nombre} value={p.nombre}>{p.nombre}</option>))}
              </select>
              <input type="number" step="0.01" placeholder="Costo Total (Bs)" value={costoTotal} onChange={(e) => setCostoTotal(e.target.value)} className="bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-white text-xs font-bold" />

              {esSpotifyMatriz ? (
                <>
                  <input
                    type="text"
                    placeholder="Correo de la cuenta madre Spotify *"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    className="col-span-2 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-white text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Link de invitación de Spotify"
                    value={spotifyLinkMatriz}
                    onChange={(e) => setSpotifyLinkMatriz(e.target.value)}
                    className="bg-well border border-amber-400 rounded-xl p-2 text-white text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Dirección / Calle que pide para unirse"
                    value={spotifyDireccionMatriz}
                    onChange={(e) => setSpotifyDireccionMatriz(e.target.value)}
                    className="bg-well border border-amber-400 rounded-xl p-2 text-white text-xs"
                  />
                </>
              ) : (
                <>
                  <input type="text" placeholder="Correo *" value={correo} onChange={(e) => setCorreo(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-white text-xs" />
                  <input type="text" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-white text-xs" />
                </>
              )}

              <input type="number" placeholder="Cupos" value={capacidad} onChange={(e) => setCapacidad(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-white text-xs" />
              <input type="date" value={fechaCompra} onChange={(e) => setFechaCompra(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-white text-xs" />
            </div>

            {usaPerfiles(plataforma) && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" role="switch" className="accent-accent"
                  checked={perfilesCreadosNueva} onChange={(e) => setPerfilesCreadosNueva(e.target.checked)} />
                Perfiles creados
              </label>
            )}

            <div>
              <label className="text-xs text-cyan-300 font-bold">📝 Notas / Código 2FA:</label>
              <textarea
                rows={2}
                placeholder="Ej: Código 2FA: OCYUC3VR... | Link: https://2fa.live"
                value={notasNuevaMatriz}
                onChange={(e) => setNotasNuevaMatriz(e.target.value)}
                className="w-full mt-1 bg-well border border-cyan-500/50 rounded-xl p-2 text-xs text-white font-mono"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setModalNuevaMatriz(false)} className="px-4 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">Cancelar</button>
              <button type="submit" disabled={cargando} className="flex-1 py-2.5 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer">Guardar Matriz</button>
            </div>
          </form>
        </div>
      )}

      {modalNuevoProv && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-[60]">
          <form onSubmit={guardarNuevoProveedor} className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-sm w-full space-y-3">
            <h3 className="font-bold text-accent">Registrar Proveedor Compartido</h3>
            <input type="text" placeholder="Nombre" value={nuevoProvNombre} onChange={(e) => setNuevoProvNombre(e.target.value)} className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white" />
            <input type="text" placeholder="Teléfono" value={nuevoProvTelefono} onChange={(e) => setNuevoProvTelefono(e.target.value)} className="w-full bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setModalNuevoProv(false)} className="flex-1 py-2 bg-gray-800 rounded-xl text-xs font-bold">Cancelar</button>
              <button type="submit" className="flex-1 py-2 bg-accent text-black rounded-xl text-xs font-semibold">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

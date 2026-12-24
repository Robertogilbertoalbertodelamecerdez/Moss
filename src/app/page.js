"use client";
import { esReventaSinCobro } from "@/utils/ventasRegistradas";
import { calcularGananciaVenta } from "@/utils/ganancia";
import { actualizarTextoMovimientoMatriz, textoMovimientoMatriz } from "@/utils/ciclosMatriz";
import { admiteCobroRevendedor, esCobroPendienteRevendedor } from "@/utils/cobrosRevendedor";
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  tomarEscrituras, limpiarMontoConSigno, diasHastaFecha,
  supabase,
  PLATAFORMAS,
  formatearFechaDMA,
  obtenerFechaBoliviaISO,
  obtenerLunesDeSemanaBolivia,
  obtenerDomingoDeSemanaBolivia,
  extraerFechaLocalISO
} from "@/config";
import {
  desdeCuandoPedir,
  leerTodasLasFilas,
  planificar,
  planVacio,
  TABLAS_POR_FILAS,
  unirFilas
} from "@/utils/sincronizacion";
import dynamic from "next/dynamic";
import Image from "next/image";
import PaletaComandos from "@/components/PaletaComandos";

// Cada sección se descarga solo cuando se abre (la app inicial carga mucho más rápido)
const CargandoModulo = () => (
  <div className="py-16 flex items-center justify-center gap-2 text-xs text-gray-500">
    <span className="w-2 h-2 rounded-full bg-accent animate-pulse" /> Cargando sección…
  </div>
);
const ModuloVentas = dynamic(() => import("@/components/ModuloVentas"), { loading: CargandoModulo });
const ModuloStock = dynamic(() => import("@/components/ModuloStock"), { loading: CargandoModulo });
const ModuloRenovaciones = dynamic(() => import("@/components/ModuloRenovaciones"), { loading: CargandoModulo });
const ModuloDirectorio = dynamic(() => import("@/components/ModuloDirectorio"), { loading: CargandoModulo });
const ModuloConfig = dynamic(() => import("@/components/ModuloConfig"), { loading: CargandoModulo });
const ModuloEstadisticas = dynamic(() => import("@/components/ModuloEstadisticas"), { loading: CargandoModulo });
const PortalRevendedor = dynamic(() => import("@/components/PortalRevendedor"), { loading: CargandoModulo });

const TABS_ORDEN = ["ventas", "estadisticas", "stock", "renovaciones", "directorio", "config"];
import {
  Wallet,
  TrendingUp,
  DollarSign,
  LogOut,
  Edit,
  Layers,
  ShoppingCart,
  BellRing,
  FolderSearch,
  Settings,
  Sparkles,
  X,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  Bell,
  Trash2,
  Check,
  Calendar,
  Truck,
  Edit3,
  ShieldCheck,
  Search
} from "lucide-react";
import BotonTema from "@/components/BotonTema";

export default function MossCRM() {
  const [montado, setMontado] = useState(false);
  const [sesionActual, setSesionActual] = useState(null);
  const [userInput, setUserInput] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [toast, setToast] = useState(null);

  const [modalNotificaciones, setModalNotificaciones] = useState(false);
  const [filtroTarjetasTop, setFiltroTarjetasTop] = useState("hoy");

  const [tabActiva, setTabActiva] = useState("ventas");
  const [paletaAbierta, setPaletaAbierta] = useState(false);
  // Búsqueda que llega desde la paleta al abrir Directorio o Stock
  const [busquedaDestino, setBusquedaDestino] = useState({ tab: null, texto: "", token: 0 });
  const [perfilesCreadosPorMatriz, setPerfilesCreadosPorMatriz] = useState({});
  const [nombreBilletera, setNombreBilletera] = useState("Yolo");
  const [linkWhatsappMoss, setLinkWhatsappMoss] = useState("");
  const [plataformasList, setPlataformasList] = useState(PLATAFORMAS);

  const [subAdmins, setSubAdmins] = useState([]);
  const [matrices, setMatrices] = useState([]);
  const [suscripciones, setSuscripciones] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [revendedores, setRevendedores] = useState([]);
  const [movimientosYolo, setMovimientosYolo] = useState([]);
  const [movimientosRevendedor, setMovimientosRevendedor] = useState([]);
  const [notificaciones, setNotificaciones] = useState([]);

  // Modal de Cobro / Abono al Fíe de un Sub-Admin (Marcus)
  const [subAdminCobroModal, setSubAdminCobroModal] = useState(null);
  const [montoAbonoFieInput, setMontoAbonoFieInput] = useState("");
  const [notaAbonoFieInput, setNotaAbonoFieInput] = useState("");

  // Modal de Banco (Registrar, Editar o Eliminar Gastos/Ingresos)
  const [modalYolo, setModalYolo] = useState(false);
  const [tipoAjusteYolo, setTipoAjusteYolo] = useState("gasto");
  const [montoAjusteYolo, setMontoAjusteYolo] = useState("");
  const [descAjusteYolo, setDescAjusteYolo] = useState("");
  const [afectaGanancia, setAfectaGanancia] = useState(false);
  const [movEditandoBanco, setMovEditandoBanco] = useState(null);
  const [confirmEliminarMovId, setConfirmEliminarMovId] = useState(null);

  const registrarErrorSistema = useCallback(async (origen, mensajeError, usuarioNombre = "Sistema") => {
    try {
      await supabase.from("notificaciones_sistema").insert([
        {
          tipo: "error",
          titulo: `⚠️ Error en ${origen} (${usuarioNombre})`,
          mensaje: String(mensajeError),
          detalle_tecnico: `Origen: ${origen} | Usuario: ${usuarioNombre} | Error: ${mensajeError}`
        }
      ]);
    } catch {
      // Silencioso
    }
  }, []);

  // Momento del último error de base de datos: evita que un "✓ Guardado"
  // tape el aviso de que en realidad la escritura falló.
  const ultimoErrorDbRef = useRef(0);
  const [guardandoCobros, setGuardandoCobros] = useState(false);
  const [guardandoCount, setGuardandoCount] = useState(0);

  const notificar = useCallback(
    (texto, tipo = "exito", guardarEnConsola = false, confirmado = false) => {
      if (!confirmado && tipo !== "error" && Date.now() - ultimoErrorDbRef.current < 2500) return;
      const id = Date.now();
      setToast({ id, texto, tipo });
      if (tipo === "error" && guardarEnConsola) {
        registrarErrorSistema("Sistema", texto, sesionActual?.nombre || "Admin");
      }
      setTimeout(() => {
        setToast((actual) => (actual?.id === id ? null : actual));
      }, 3000);
    },
    [registrarErrorSistema, sesionActual]
  );

  // Número de la recarga más reciente: si llegan respuestas fuera de orden,
  // solo se aplica la última (evita que datos viejos pisen a los nuevos).
  const secuenciaRecargaRef = useRef(0);

  const avisoCargaRef = useRef(0);
  // Sesión actual accesible desde recargarTodo sin recrear la función
  const sesionRef = useRef(null);
  useEffect(() => {
    sesionRef.current = sesionActual;
  }, [sesionActual]);

  // Momento de la última recarga completa (para no repetir descargas)
  const ultimaRecargaCompletaRef = useRef(0);

  // Lo que hay en pantalla, para unir solo las filas que cambian
  const datosRef = useRef({});
  useEffect(() => {
    datosRef.current = { matrices_stock: matrices, suscripciones, clientes, movimientos_yolo: movimientosYolo };
  }, [matrices, suscripciones, clientes, movimientosYolo]);
  const telefonoRevRef = useRef({ id: null, telefono: "" });
  const cargasCompletasRef = useRef(0);
  const ultimaRevisionRef = useRef(0);

  // Un revendedor solo ve sus cuentas
  const limitarARevendedor = useCallback(async (revId) => {
    if (!revId) return (consulta) => consulta;
    if (telefonoRevRef.current.id !== revId) {
      const { data } = await supabase.from("revendedores").select("telefono").eq("id", revId).maybeSingle();
      if (data) telefonoRevRef.current = { id: revId, telefono: String(data.telefono || "").trim() };
    }
    const telefono = telefonoRevRef.current.id === revId ? telefonoRevRef.current.telefono : "";
    return (consulta) => telefono
      ? consulta.or(`revendedor_id.eq.${revId},telefono_cliente.eq."${telefono.replace(/"/g, "")}"`)
      : consulta.eq("revendedor_id", revId);
  }, []);

  // tablas = null descarga todo; si se pasa una lista, solo esas tablas completas
  const cargarTablas = useCallback(async (tablas = null) => {
    if (!Array.isArray(tablas)) tablas = null;
    // Un revendedor solo descarga lo suyo: su ficha, sus cuentas, sus movimientos,
    // las matrices (para vender de Stock) y la configuración. Nada del resto del negocio.
    const sesion = sesionRef.current;
    const revId = sesion?.rol === "revendedor" ? sesion.revendedorId : null;
    const SOLO_ADMIN = ["clientes", "proveedores", "movimientos_yolo", "notificaciones_sistema", "sub_admins"];
    const pedir = (t) => (!tablas || tablas.includes(t)) && !(revId && SOLO_ADMIN.includes(t));
    const vacio = Promise.resolve({ data: null, error: null });

    const soloDelRevendedor = pedir("suscripciones") ? await limitarARevendedor(revId) : null;
    const completa = !tablas;
    if (completa) {
      ultimaRecargaCompletaRef.current = Date.now();
      ultimaRevisionRef.current = Date.now();
    }
    const miSecuencia = completa ? ++secuenciaRecargaRef.current : secuenciaRecargaRef.current;
    const [mRes, sRes, cRes, pRes, revRes, yRes, movRevRes, platRes, ajuRes, notRes, subAdmRes] = await Promise.all([
      pedir("matrices_stock")
        ? revId
          ? supabase.from("matrices_stock").select("*, perfiles_matriz(*)").not("en_papelera", "is", true).order("creado_en", { ascending: false })
          : supabase.from("matrices_stock").select("*, perfiles_matriz(*)").order("creado_en", { ascending: false })
        : vacio,
      pedir("suscripciones")
        ? leerTodasLasFilas(() => soloDelRevendedor(supabase.from("suscripciones").select("*")).order("creado_en", { ascending: false }), revId ? 1 : 2)
        : vacio,
      pedir("clientes") ? leerTodasLasFilas(() => supabase.from("clientes").select("*").order("creado_en", { ascending: false })) : vacio,
      pedir("proveedores") ? supabase.from("proveedores").select("*").order("creado_en", { ascending: false }) : vacio,
      pedir("revendedores")
        ? revId
          ? supabase.from("revendedores").select("*").eq("id", revId)
          : supabase.from("revendedores").select("*").order("creado_en", { ascending: false })
        : vacio,
      pedir("movimientos_yolo") ? leerTodasLasFilas(() => supabase.from("movimientos_yolo").select("*").order("fecha", { ascending: false }), 2) : vacio,
      pedir("movimientos_revendedor")
        ? revId
          ? supabase.from("movimientos_revendedor").select("*").eq("revendedor_id", revId).order("fecha", { ascending: false })
          : supabase.from("movimientos_revendedor").select("*").order("fecha", { ascending: false })
        : vacio,
      pedir("plataformas") ? supabase.from("plataformas").select("*").order("orden", { ascending: true }).order("creado_en", { ascending: true }) : vacio,
      pedir("ajustes_sistema") ? supabase.from("ajustes_sistema").select("*") : vacio,
      pedir("notificaciones_sistema") ? supabase.from("notificaciones_sistema").select("*").order("creado_en", { ascending: false }).limit(80) : vacio,
      pedir("sub_admins") ? supabase.from("sub_admins").select("*").order("creado_en", { ascending: true }) : vacio
    ]);

    // Una recarga completa más nueva ya trae estos datos
    if (miSecuencia !== secuenciaRecargaRef.current) return;

    // Si la base no responde, avisar en vez de mostrar todo en cero
    const errorCarga = [mRes, sRes, yRes, platRes].find((r) => r.error)?.error;
    if (errorCarga) {
      const ahora = Date.now();
      if (ahora - (avisoCargaRef.current || 0) > 60000) {
        avisoCargaRef.current = ahora;
        const id = ahora;
        setToast({
          id,
          texto: `No se pudieron cargar los datos (la base no responde): ${errorCarga.message || "intenta en un momento"}`,
          tipo: "error"
        });
        setTimeout(() => setToast((actual) => (actual?.id === id ? null : actual)), 10000);
      }
    }

    if (mRes.data) setMatrices(mRes.data);
    if (sRes.data) setSuscripciones(sRes.data);
    if (cRes.data) setClientes(cRes.data);
    if (pRes.data) setProveedores(pRes.data);
    if (revRes.data) setRevendedores(revRes.data);
    if (yRes.data) setMovimientosYolo(yRes.data);
    if (movRevRes.data) setMovimientosRevendedor(movRevRes.data);
    if (notRes.data) setNotificaciones(notRes.data);
    if (subAdmRes.data) setSubAdmins(subAdmRes.data);

    if (platRes.data && platRes.data.length > 0) {
      setPlataformasList(
        platRes.data.map((p, idx) => ({
          id: p.id,
          nombre: p.nombre,
          orden: p.orden ?? idx + 1,
          perfilesDefault: p.perfiles_default ?? 5,
          tieneExtra2020: p.tiene_extra_2020 ?? false,
          pidePass: p.pide_pass ?? true,
          pidePerfil: p.pide_perfil ?? true,
          pidePin: p.pide_pin ?? true,
          precioCliente: p.precio_cliente ?? 20,
          precioRevendedor: p.precio_revendedor ?? 10,
          precioSubAdmin: p.precio_subadmin ?? p.precio_revendedor ?? 10
        }))
      );
    }

    if (ajuRes.data) {
      setPerfilesCreadosPorMatriz(Object.fromEntries(ajuRes.data
        .filter(({ clave }) => clave.startsWith("perfiles_creados_matriz:"))
        .map(({ clave, valor }) => [clave.slice("perfiles_creados_matriz:".length), valor === "true"])));
      const bDB = ajuRes.data.find((a) => a.clave === "nombre_billetera");
      const lDB = ajuRes.data.find((a) => a.clave === "link_whatsapp_moss");
      if (bDB?.valor) setNombreBilletera(bDB.valor);
      if (lDB?.valor !== undefined) setLinkWhatsappMoss(lDB.valor);
    }
  }, [limitarARevendedor]);

  // Lee y une solo lo que indica el plan. Lanza un error si algo no se pudo leer.
  const ejecutarPlan = useCallback(async (plan) => {
    const sesion = sesionRef.current;
    const revId = sesion?.rol === "revendedor" ? sesion.revendedorId : null;
    const poner = {
      matrices_stock: setMatrices,
      suscripciones: setSuscripciones,
      clientes: setClientes,
      movimientos_yolo: setMovimientosYolo
    };
    const visible = (t) => !(revId && ["clientes", "movimientos_yolo"].includes(t));
    const soloDelRevendedor = await limitarARevendedor(revId);
    const leer = async (tabla, filtro) => {
      const { orden, columnas } = TABLAS_POR_FILAS[tabla];
      let consulta = supabase.from(tabla).select(columnas).order(orden, { ascending: false });
      if (tabla === "suscripciones") consulta = soloDelRevendedor(consulta);
      if (tabla === "matrices_stock" && revId) consulta = consulta.not("en_papelera", "is", true);
      if (filtro) {
        consulta = consulta.in(filtro.columna, filtro.valores);
      } else {
        const desde = desdeCuandoPedir(datosRef.current[tabla] || [], tabla);
        if (!desde) return cargarTablas([tabla]);
        consulta = consulta.gte(orden, desde);
      }
      const { data, error } = await consulta;
      if (error || data.length >= 1000) throw error || new Error("Demasiadas filas para unir.");
      poner[tabla]((previas) => unirFilas(previas, data, tabla, filtro));
    };

    await Promise.all([
      plan.completas.size ? cargarTablas([...plan.completas]) : null,
      ...plan.filtros.filter((f) => !plan.completas.has(f.tabla) && visible(f.tabla)).map((f) => leer(f.tabla, f)),
      ...[...plan.nuevas].filter((t) => !plan.completas.has(t) && visible(t)).map((t) => leer(t))
    ]);
  }, [cargarTablas, limitarARevendedor]);

  // Suma al plan lo que pudo cambiar en otros equipos:
  // cada 3 minutos, el stock y lo nuevo; cada 20, también todas las cuentas.
  const agregarRevision = useCallback((plan) => {
    const ahora = Date.now();
    if (ahora - ultimaRevisionRef.current < 180000) return false;
    ultimaRevisionRef.current = ahora;
    ["matrices_stock", "notificaciones_sistema"].forEach((t) => plan.completas.add(t));
    ["suscripciones", "movimientos_yolo", "clientes"].forEach((t) => plan.nuevas.add(t));
    if (ahora - ultimaRecargaCompletaRef.current > 1200000) {
      ultimaRecargaCompletaRef.current = ahora;
      ["suscripciones", "proveedores", "revendedores", "movimientos_revendedor", "plataformas", "ajustes_sistema", "sub_admins"]
        .forEach((t) => plan.completas.add(t));
    }
    return true;
  }, []);

  const colaRef = useRef(Promise.resolve());
  const enCola = useCallback((tarea) => {
    const turno = colaRef.current.then(tarea).catch(() => cargarTablas());
    colaRef.current = turno.catch(() => {});
    return turno;
  }, [cargarTablas]);

  const cargarTodo = useCallback(async () => {
    cargasCompletasRef.current += 1;
    try {
      await cargarTablas();
    } finally {
      cargasCompletasRef.current -= 1;
    }
  }, [cargarTablas]);

  // Después de guardar: actualiza solo lo que cambió. Con una lista, esas tablas completas.
  const recargarTodo = useCallback((tablas = null) => {
    if (Array.isArray(tablas)) return cargarTablas(tablas);
    return enCola(async () => {
      const escrituras = tomarEscrituras();
      // Una descarga completa en camino puede traer datos de antes de guardar
      if (cargasCompletasRef.current > 0) return cargarTodo();
      const plan = planificar(escrituras, datosRef.current.matrices_stock || []);
      const revisa = agregarRevision(plan);
      if (!escrituras.length && !revisa) plan.completas.add("matrices_stock").add("suscripciones");
      return ejecutarPlan(plan);
    });
  }, [agregarRevision, cargarTablas, cargarTodo, ejecutarPlan, enCola]);

  const revisarCambios = useCallback(() => enCola(async () => {
    if (cargasCompletasRef.current > 0) return;
    const plan = planVacio();
    if (agregarRevision(plan)) await ejecutarPlan(plan);
  }), [agregarRevision, ejecutarPlan, enCola]);

  // Restaurar sesión guardada al abrir la app
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee localStorage solo en el navegador (evita desajuste con el render del servidor)
    setMontado(true);
    // Volver a la sección y periodo donde te quedaste
    const tabGuardada = localStorage.getItem("moss_tab_activa");
    if (TABS_ORDEN.includes(tabGuardada)) setTabActiva(tabGuardada);
    const filtroGuardado = localStorage.getItem("moss_filtro_top");
    if (["hoy", "semana", "mes", "siempre"].includes(filtroGuardado)) setFiltroTarjetasTop(filtroGuardado);
    const guardada = localStorage.getItem("moss_sesion_v3");
    if (guardada) {
      try {
        setSesionActual(JSON.parse(guardada));
      } catch {
        localStorage.removeItem("moss_sesion_v3");
      }
    }
  }, []);

  // Avisos globales de escritura: indicador "Guardando…" y errores reales de Supabase
  useEffect(() => {
    const alGuardar = (e) => setGuardandoCount((n) => Math.max(0, n + e.detail));
    const alErrorDb = (e) => {
      ultimoErrorDbRef.current = Date.now();
      const id = Date.now();
      setToast({ id, texto: `No se guardó: ${e.detail}`, tipo: "error" });
      setTimeout(() => setToast((actual) => (actual?.id === id ? null : actual)), 6000);
    };
    window.addEventListener("moss-guardando", alGuardar);
    window.addEventListener("moss-error-db", alErrorDb);
    return () => {
      window.removeEventListener("moss-guardando", alGuardar);
      window.removeEventListener("moss-error-db", alErrorDb);
    };
  }, []);

  // Mientras se guarda, se bloquean los botones para evitar dobles clics
  // (ventas o abonos registrados dos veces).
  useEffect(() => {
    if (guardandoCount > 0) {
      document.body.setAttribute("data-guardando", "true");
      // Seguro: si una escritura se cuelga, no dejar la app bloqueada
      const t = setTimeout(() => setGuardandoCount(0), 15000);
      return () => clearTimeout(t);
    }
    document.body.removeAttribute("data-guardando");
  }, [guardandoCount]);

  // Datos en vivo: solo con sesión iniciada (antes se descargaba toda la base
  // incluso en la pantalla de login).
  const haySesion = Boolean(sesionActual);

  // Si el modo seguro está activo y esta sesión es antigua (sin sesión de
  // Supabase), se pide iniciar sesión de nuevo en vez de mostrar el panel vacío.
  useEffect(() => {
    if (!haySesion) return;
    let cancelado = false;
    (async () => {
      try {
        const [{ data }, estado] = await Promise.all([
          supabase.auth.getSession(),
          fetch("/api/login").then((r) => r.json())
        ]);
        // Solo se expulsan sesiones antiguas (creadas antes del login en servidor)
        if (!cancelado && estado?.seguro && !data?.session && sesionActual?.v !== 2) {
          localStorage.removeItem("moss_sesion_v3");
          setSesionActual(null);
        }
      } catch {
        /* sin conexión: se mantiene la sesión */
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [haySesion, sesionActual?.v]);

  useEffect(() => {
    if (!haySesion) return;

    // Cambios en tiempo real: se juntan y se recarga SOLO la tabla que cambió.
    // Antes cada cambio descargaba las 11 tablas completas en cada dispositivo abierto.
    let temporizador = null;
    let tablasPendientes = new Set();
    let primerCambio = 0;
    const programarRecargaTablas = (tabla) => {
      tablasPendientes.add(tabla === "perfiles_matriz" ? "matrices_stock" : tabla);
      if (!primerCambio) primerCambio = Date.now();
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        const tablas = [...tablasPendientes];
        const desde = primerCambio;
        tablasPendientes = new Set();
        primerCambio = 0;
        // Si después del cambio ya se hizo una recarga completa (p. ej. tras guardar), no repetir
        if (ultimaRecargaCompletaRef.current >= desde) return;
        recargarTodo(tablas);
      }, 1200);
    };

    cargarTodo();

    let estuvoDesconectado = false;
    const canalRealtime = supabase
      .channel("moss-realtime-sync")
      .on("postgres_changes", { event: "*", schema: "public" }, (payload) =>
        programarRecargaTablas(payload.table)
      )
      .subscribe((estado) => {
        if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT" || estado === "CLOSED") {
          estuvoDesconectado = true;
        } else if (estado === "SUBSCRIBED" && estuvoDesconectado) {
          estuvoDesconectado = false;
          revisarCambios();
        }
      });

    // Al volver a la app: revisa solo si pasaron más de 3 minutos
    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      revisarCambios();
    };
    window.addEventListener("focus", alVolver);
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      clearTimeout(temporizador);
      supabase.removeChannel(canalRealtime);
      window.removeEventListener("focus", alVolver);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [haySesion, cargarTodo, recargarTodo, revisarCambios]);

  useEffect(() => {
    if (montado) localStorage.setItem("moss_tab_activa", tabActiva);
  }, [tabActiva, montado]);

  useEffect(() => {
    if (montado) localStorage.setItem("moss_filtro_top", filtroTarjetasTop);
  }, [filtroTarjetasTop, montado]);

  // Atajos de teclado del panel de admin:
  //   Ctrl/Cmd+K o "/" → buscar en todo MOSS    Alt+1…6 → cambiar de sección
  const esPanelAdmin = Boolean(sesionActual) && sesionActual.rol !== "revendedor";
  useEffect(() => {
    if (!esPanelAdmin) return;
    const alTeclear = (e) => {
      const escribiendo =
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName) || e.target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletaAbierta((v) => !v);
      } else if (e.key === "/" && !escribiendo) {
        e.preventDefault();
        setPaletaAbierta(true);
      } else if (e.altKey && /^[1-6]$/.test(e.key)) {
        e.preventDefault();
        setTabActiva(TABS_ORDEN[Number(e.key) - 1]);
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [esPanelAdmin]);

  const cerrarSesion = useCallback(async () => {
    localStorage.removeItem("moss_sesion_v3");
    setSesionActual(null);
    // Limpiar datos de la memoria del navegador al salir
    setMatrices([]);
    setSuscripciones([]);
    setClientes([]);
    setProveedores([]);
    setRevendedores([]);
    setMovimientosYolo([]);
    setMovimientosRevendedor([]);
    setNotificaciones([]);
    setSubAdmins([]);
    try {
      await supabase.auth.signOut();
    } catch {
      /* sin sesión de Supabase */
    }
  }, []);

  if (!montado) return null;

  const esSuperAdmin = sesionActual?.rol === "admin";
  const esSubAdmin = sesionActual?.rol === "subadmin";
  const adminKeyActual = esSubAdmin ? sesionActual.subAdminId : "admin";

  const subAdminLogueadoObj = esSubAdmin
    ? subAdmins.find((sa) => sa.id === sesionActual.subAdminId)
    : null;

  const nombreBilleteraMostrada = esSubAdmin
    ? subAdminLogueadoObj?.nombre_billetera || `Billetera ${sesionActual.nombre}`
    : nombreBilletera;

  const handleLogin = async (e) => {
    e.preventDefault();
    if (entrando) return;
    setEntrando(true);
    try {
      // La verificación del usuario y PIN ocurre en el servidor (/api/login)
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario: userInput, pin: pinInput })
      });
      const resultado = await res.json().catch(() => ({}));

      if (!res.ok || !resultado.ok) {
        return notificar(
          resultado.error || "Usuario o PIN incorrecto (Verifica tus datos)",
          "error",
          false
        );
      }

      let avisoSeguridad = null;
      if (resultado.supabaseSession) {
        const { error: errSet } = await supabase.auth.setSession(resultado.supabaseSession);
        if (errSet) avisoSeguridad = errSet.message;
      } else if (resultado.seguro) {
        avisoSeguridad = resultado.errorSesionSegura || "no se recibió la sesión";
      }

      const nuevaSesion = resultado.sesion;
      localStorage.setItem("moss_sesion_v3", JSON.stringify(nuevaSesion));
      setPinInput("");
      setSesionActual(nuevaSesion);

      if (nuevaSesion.rol === "admin") {
        notificar(`¡Bienvenido a tu Panel Principal, ${nuevaSesion.nombre}!`);
      } else if (nuevaSesion.rol === "subadmin") {
        notificar(`¡Bienvenido a tu Panel Admin, ${nuevaSesion.nombre}!`);
      } else {
        notificar(`¡Bienvenido, ${nuevaSesion.nombre}!`);
      }

      if (avisoSeguridad) {
        // Se entra igual, pero se avisa para poder corregir la configuración
        setTimeout(() => {
          const id = Date.now();
          setToast({ id, texto: `Modo seguro no activo: ${avisoSeguridad}`, tipo: "error" });
          setTimeout(() => setToast((actual) => (actual?.id === id ? null : actual)), 15000);
        }, 3200);
      }
    } catch {
      notificar("Sin conexión: no se pudo verificar tu acceso", "error", false);
    } finally {
      setEntrando(false);
    }
  };

  // =========================================================================
  // CÁLCULO CENTRAL DE DEUDA AL FÍE Y ABONOS PARCIALES DE CADA SUB-ADMIN
  // =========================================================================
  const esCuentaDeMarcusVinculadaAMateus = (s) => {
    if ((s.admin_propietario || "admin") === "admin") return false;
    const provMoss = String(s.nombre_proveedor || "").toLowerCase().includes("moss");
    const matDeMateus =
      s.matriz_id &&
      (matrices.find((m) => m.id === s.matriz_id)?.admin_propietario || "admin") === "admin";
    return provMoss || Boolean(matDeMateus) || s.tipo_comprador === "subadmin";
  };

  const calcularEstadoFieSubAdmin = (subAdminId) => {
    const todasCuentasFie = suscripciones.filter(
      (s) =>
        !s.en_papelera &&
        s.admin_propietario === subAdminId &&
        esCuentaDeMarcusVinculadaAMateus(s)
    );

    const cuentasPendientes = todasCuentasFie.filter((s) => s.pagado_al_admin !== true);
    const brutoPendiente = cuentasPendientes.reduce(
      (acc, s) => acc + Number(s.costo_proveedor || 0),
      0
    );

    const abonosActivos = movimientosYolo.filter(
      (m) =>
        (m.admin_propietario || "admin") === "admin" &&
        m.tipo === "Abono Fie Admin" &&
        m.referencia_id === subAdminId
    );
    const totalAbonado = abonosActivos.reduce((acc, m) => acc + Math.abs(Number(m.monto || 0)), 0);

    const historialPagosFie = movimientosYolo.filter(
      (m) =>
        (m.admin_propietario || "admin") === "admin" &&
        (m.tipo === "Abono Fie Admin" || m.tipo === "Pago Fie Admin Liquidado") &&
        m.referencia_id === subAdminId
    );

    const deudaRestante = Math.max(0, brutoPendiente - totalAbonado);

    return {
      todasCuentasFie,
      cuentasPendientes,
      brutoPendiente,
      abonosActivos,
      totalAbonado,
      deudaRestante,
      historialPagosFie
    };
  };

  // Registrar un abono parcial (colocar cuánto me pagó) o liquidar si cubre toda la deuda
  const registrarAbonoParcialSubAdmin = async (e) => {
    e.preventDefault();
    if (!subAdminCobroModal) return;
    const monto = parseFloat(montoAbonoFieInput);
    if (isNaN(monto) || monto <= 0) {
      return notificar("Ingresa un monto mayor a 0", "error");
    }

    const estado = calcularEstadoFieSubAdmin(subAdminCobroModal.id);
    const cubreTodo = monto >= estado.deudaRestante && estado.deudaRestante > 0;

    if (cubreTodo) {
      if (estado.cuentasPendientes.length > 0) {
        await supabase
          .from("suscripciones")
          .update({ pagado_al_admin: true })
          .in(
            "id",
            estado.cuentasPendientes.map((s) => s.id)
          );
      }
      if (estado.abonosActivos.length > 0) {
        await supabase
          .from("movimientos_yolo")
          .update({ tipo: "Pago Fie Admin Liquidado" })
          .in(
            "id",
            estado.abonosActivos.map((m) => m.id)
          );
      }
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: "admin",
          tipo: "Pago Fie Admin Liquidado",
          monto: Math.abs(monto),
          afecta_ganancia_neta: true,
          descripcion:
            notaAbonoFieInput.trim() ||
            `Liquidación total al fíe de ${subAdminCobroModal.nombre} (Bs ${monto.toFixed(2)})`,
          referencia_id: subAdminCobroModal.id
        }
      ]);
      notificar(`✅ ¡Deuda total de ${subAdminCobroModal.nombre} liquidada (+Bs ${monto.toFixed(2)} en tu banco)!`);
    } else {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: "admin",
          tipo: "Abono Fie Admin",
          monto: Math.abs(monto),
          afecta_ganancia_neta: true,
          descripcion:
            notaAbonoFieInput.trim() ||
            `Abono parcial al fíe de ${subAdminCobroModal.nombre} (Bs ${monto.toFixed(2)})`,
          referencia_id: subAdminCobroModal.id
        }
      ]);
      notificar(`💵 Abono de Bs ${monto.toFixed(2)} registrado. Restante de ${subAdminCobroModal.nombre}: Bs ${Math.max(0, estado.deudaRestante - monto).toFixed(2)}`);
    }

    setMontoAbonoFieInput("");
    setNotaAbonoFieInput("");
    await recargarTodo();
  };

  // Marcar TODA la deuda al fíe de un Sub-Admin como pagada en 1 clic
  const marcarTodoPagadoSubAdmin = async (sa) => {
    const estado = calcularEstadoFieSubAdmin(sa.id);
    if (estado.cuentasPendientes.length === 0 && estado.deudaRestante <= 0) {
      return notificar(`${sa.nombre} no tiene deuda pendiente.`);
    }

    if (estado.cuentasPendientes.length > 0) {
      await supabase
        .from("suscripciones")
        .update({ pagado_al_admin: true })
        .in(
          "id",
          estado.cuentasPendientes.map((s) => s.id)
        );
    }

    if (estado.abonosActivos.length > 0) {
      await supabase
        .from("movimientos_yolo")
        .update({ tipo: "Pago Fie Admin Liquidado" })
        .in(
          "id",
          estado.abonosActivos.map((m) => m.id)
        );
    }

    if (estado.deudaRestante > 0) {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: "admin",
          tipo: "Pago Fie Admin Liquidado",
          monto: Math.abs(estado.deudaRestante),
          afecta_ganancia_neta: true,
          descripcion: `Pago total de deuda al fíe de ${sa.nombre} (${estado.cuentasPendientes.length} ctas)`,
          referencia_id: sa.id
        }
      ]);
    }

    await recargarTodo();
    notificar(`✅ ¡Toda la deuda de ${sa.nombre} marcada como Pagada (+Bs ${estado.deudaRestante.toFixed(2)} en tu banco)!`);
  };

  const cuentasRevendedorPendientes = suscripciones.filter((s) =>
    (s.admin_propietario || "admin") === adminKeyActual && esCobroPendienteRevendedor(s)
  );
  const cuentasRevendedorPorId = new Map(suscripciones.filter(admiteCobroRevendedor).map((s) => [s.id, s]));
  const avisosDeCobro = notificaciones.filter(
    (n) =>
      n.tipo === "venta_revendedor" &&
      (n.admin_destino || "admin") === adminKeyActual &&
      (n.pagado || cuentasRevendedorPorId.has(n.suscripcion_id))
  );
  const cuentasConAvisoPendiente = new Set(avisosDeCobro.filter((n) => !n.pagado).map((n) => n.suscripcion_id));
  const misNotificacionesCobro = [
    ...avisosDeCobro,
    ...cuentasRevendedorPendientes.filter((s) => !cuentasConAvisoPendiente.has(s.id)).map((s) => ({
      id: `cuenta-${s.id}`,
      suscripcion_id: s.id,
      sinNotificacion: true,
      pagado: false,
      titulo: `${s.nombre_cliente} · ${s.plataforma}`,
      mensaje: s.nombre_cliente_final ? `Cliente final: ${s.nombre_cliente_final}` : "Cuenta pendiente de pago",
      nombre_revendedor: s.nombre_cliente,
      monto_cobrar: s.precio_venta,
      creado_en: s.creado_en || s.fecha_venta
    }))
  ];

  const guardarCobroRevendedor = async (aviso) => {
    const monto = Number(aviso.monto_cobrar);
    if (!Number.isFinite(monto) || monto < 0) throw new Error("El cobro debe tener un importe válido.");

    const consultarAvisos = () => {
      const consulta = supabase.from("notificaciones_sistema").select("*")
        .eq("suscripcion_id", aviso.suscripcion_id).eq("tipo", "venta_revendedor");
      return adminKeyActual === "admin"
        ? consulta.or("admin_destino.eq.admin,admin_destino.is.null")
        : consulta.eq("admin_destino", adminKeyActual);
    };
    if (aviso.sinNotificacion) {
      const { data: avisoExistente, error: errorAviso } = await consultarAvisos()
        .order("creado_en", { ascending: false }).limit(1).maybeSingle();
      if (errorAviso) throw new Error("No se pudo verificar si esta cuenta tiene un aviso de cobro.");
      if (avisoExistente && (!aviso.creado_en || Date.parse(avisoExistente.creado_en) >= Date.parse(aviso.creado_en))) {
        return avisoExistente.pagado ? null : guardarCobroRevendedor(avisoExistente);
      }
    }

    const tabla = aviso.sinNotificacion ? "suscripciones" : "notificaciones_sistema";
    const id = aviso.sinNotificacion ? aviso.suscripcion_id : aviso.id;
    const campo = aviso.sinNotificacion ? "pagado_al_admin" : "pagado";
    const cambios = aviso.sinNotificacion ? { [campo]: true } : { [campo]: true, leido: true };
    let reclamo = supabase.from(tabla).update(cambios).eq("id", id).not(campo, "is", true);
    if (aviso.sinNotificacion) reclamo = reclamo.not("en_papelera", "is", true).neq("estado", "Reembolsada");
    const propietario = aviso.sinNotificacion ? "admin_propietario" : "admin_destino";
    reclamo = adminKeyActual === "admin"
      ? reclamo.or(`${propietario}.eq.admin,${propietario}.is.null`)
      : reclamo.eq(propietario, adminKeyActual);
    const { data, error } = await reclamo.select("id").maybeSingle();
    if (error) throw new Error("No se pudo confirmar el estado del cobro.");
    if (!data) return null;

    const { error: errorBanco, status } = monto === 0 ? {} : await supabase.from("movimientos_yolo").insert({
      admin_propietario: adminKeyActual,
      tipo: "Ingreso Venta",
      monto,
      afecta_ganancia_neta: true,
      descripcion: `Pago recibido (${aviso.nombre_revendedor || "Agente"}): ${aviso.titulo}`,
      referencia_id: aviso.suscripcion_id
    });
    if (errorBanco) {
      if (status >= 400 && status < 500) {
        const restaurar = aviso.sinNotificacion ? { [campo]: false } : { [campo]: false, leido: Boolean(aviso.leido) };
        const { error: errorReversion } = await supabase.from(tabla).update(restaurar).eq("id", id).eq(campo, true);
        if (!errorReversion) throw new Error("El banco rechazó el movimiento. El cobro sigue pendiente.");
      }
      throw new Error("No se pudo confirmar el movimiento. Revisa el banco antes de registrar nuevamente ese pago.");
    }

    if (!aviso.sinNotificacion && aviso.suscripcion_id) {
      const { data: pendientes, error: errorPendientes } = await consultarAvisos().not("pagado", "is", true).limit(1);
      if (errorPendientes) return { monto, avisoError: "Falta verificar si quedan cobros de esa cuenta." };
      if (!pendientes?.length) {
        const { error: errorCuenta } = await supabase.from("suscripciones")
          .update({ pagado_al_admin: true }).eq("id", aviso.suscripcion_id).select("id").single();
        if (errorCuenta) return { monto, avisoError: "Falta actualizar el estado de la cuenta." };
      }
    }
    return { monto };
  };

  const procesarCobrosRevendedor = async (avisos) => {
    if (!avisos.length || guardandoCobros) return;
    setGuardandoCobros(true);
    let total = 0;
    let registrados = 0;
    try {
      for (const aviso of avisos) {
        const cobro = await guardarCobroRevendedor(aviso);
        if (!cobro) continue;
        total += cobro.monto;
        registrados += 1;
        if (cobro.avisoError) throw new Error(cobro.avisoError);
      }
      notificar(registrados ? `Cobros confirmados por Bs ${total.toFixed(2)} en ${nombreBilleteraMostrada}.` : "Esos cobros ya fueron procesados.");
    } catch (error) {
      notificar(`Bs ${total.toFixed(2)} confirmados en esta operación. ${error.message}`, "error");
    } finally {
      try {
        await recargarTodo();
      } finally {
        setGuardandoCobros(false);
      }
    }
  };

  const marcarCobroRevendedorComoPagado = (aviso) => procesarCobrosRevendedor([aviso]);
  const cobrarTodasLasPendientes = () => procesarCobrosRevendedor(misNotificacionesCobro.filter((aviso) => !aviso.pagado));

  const misSuscripcionesPropias = suscripciones.filter(
    (s) => (s.admin_propietario || "admin") === adminKeyActual
  );

  const misMatricesPropias = matrices.filter(
    (m) => !m.en_papelera && (m.admin_propietario || "admin") === adminKeyActual
  );

  const misMovimientosBilleteraPropios = movimientosYolo.filter(
    (m) => (m.admin_propietario || "admin") === adminKeyActual
  );

  const misRevendedoresPropios = revendedores.filter(
    (r) => (r.admin_propietario || "admin") === adminKeyActual
  );

  const hoyBolivia = obtenerFechaBoliviaISO();
  const lunesEstaSemana = obtenerLunesDeSemanaBolivia(hoyBolivia);
  const domingoEstaSemana = obtenerDomingoDeSemanaBolivia(hoyBolivia);
  const mesActualBolivia = hoyBolivia.slice(0, 7);

  const cumpleFiltroTop = (fechaRaw) => {
    const f = extraerFechaLocalISO(fechaRaw);
    if (filtroTarjetasTop === "hoy") return f === hoyBolivia;
    if (filtroTarjetasTop === "semana") return f >= lunesEstaSemana && f <= domingoEstaSemana;
    if (filtroTarjetasTop === "mes") return f.startsWith(mesActualBolivia);
    return true;
  };

  const calcularGananciaUnitariaVenta = (s) =>
    calcularGananciaVenta(s, s.matriz_id ? matrices.find((m) => m.id === s.matriz_id) : null);

  const ventasEnPeriodoTop = misSuscripcionesPropias.filter(
    (s) => !s.en_papelera && !esReventaSinCobro(s) && cumpleFiltroTop(s.fecha_venta)
  );

  const ingresoMostradoTop = ventasEnPeriodoTop.reduce(
    (acc, s) => acc + Number(s.precio_venta || 0),
    0
  );

  const ajustesEnPeriodoTop = misMovimientosBilleteraPropios
    .filter(
      (m) =>
        ((m.tipo === "Ajuste Manual" && m.afecta_ganancia_neta) || m.tipo === "Renovacion") &&
        cumpleFiltroTop(m.fecha)
    )
    .reduce((acc, m) => acc + Number(m.monto || 0), 0);

  const gananciaMostradaTop =
    ventasEnPeriodoTop.reduce((acc, s) => acc + calcularGananciaUnitariaVenta(s), 0) +
    ajustesEnPeriodoTop;

  const gastoMatricesPeriodoTop = misMatricesPropias
    .filter((m) => cumpleFiltroTop(m.fecha_compra))
    .reduce((acc, m) => acc + Number(m.costo_total || 0), 0);

  const fiadoDeMateusPeriodoTop = esSubAdmin
    ? ventasEnPeriodoTop
        .filter((s) => esCuentaDeMarcusVinculadaAMateus(s))
        .reduce((acc, s) => acc + Number(s.costo_proveedor || 0), 0)
    : 0;

  const deudaPendienteFieMarcus = esSubAdmin
    ? calcularEstadoFieSubAdmin(adminKeyActual).deudaRestante
    : 0;

  const pagadoProveedoresExternosTop = ventasEnPeriodoTop
    .filter((s) => !esCuentaDeMarcusVinculadaAMateus(s))
    .reduce((acc, s) => acc + Number(s.costo_proveedor || 0), 0);

  const saldoActualYolo = misMovimientosBilleteraPropios.reduce((acc, m) => acc + Number(m.monto), 0);

  const etiquetaPeriodoTop =
    filtroTarjetasTop === "hoy"
      ? `DE HOY (${formatearFechaDMA(hoyBolivia).slice(0, 5)})`
      : filtroTarjetasTop === "semana"
      ? `ESTA SEMANA (${formatearFechaDMA(lunesEstaSemana).slice(0, 5)} - ${formatearFechaDMA(domingoEstaSemana).slice(0, 5)})`
      : filtroTarjetasTop === "mes"
      ? "DE ESTE MES"
      : "HISTÓRICO";

  const calcularDiasSafe = (fechaCorte) => diasHastaFecha(fechaCorte, hoyBolivia);

  const cantidadPorRenovar = misSuscripcionesPropias.filter((s) => {
    if (s.en_papelera) return false;
    if (s.estado && String(s.estado).trim().toLowerCase() !== "activa") return false;
    const dias = calcularDiasSafe(s.fecha_corte);
    const venceCliente = dias <= 3 && !s.avisado_renovacion;
    const venceProveedorIntermedio =
      s.fecha_renovacion_proveedor &&
      extraerFechaLocalISO(s.fecha_renovacion_proveedor) < extraerFechaLocalISO(s.fecha_corte) &&
      calcularDiasSafe(s.fecha_renovacion_proveedor) <= 3;
    return venceCliente || venceProveedorIntermedio;
  }).length;

  const cantidadCaidos = misSuscripcionesPropias.filter((s) => !s.en_papelera && s.estado === "Caida").length;

  const subAdminsConDeudaCount = esSuperAdmin
    ? subAdmins.filter((sa) => calcularEstadoFieSubAdmin(sa.id).deudaRestante > 0).length
    : 0;
  const cobrosPendientesCount = misNotificacionesCobro.filter((n) => !n.pagado).length;

  // ----- Paleta de comandos (Ctrl+K) -----
  const abrirEnSeccion = (tab, texto = "") => {
    if (texto) setBusquedaDestino((b) => ({ tab, texto, token: b.token + 1 }));
    setTabActiva(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const verMatrizEnStock = (matriz) => {
    setBusquedaDestino((b) => ({ tab: "stock", texto: matriz.correo || "", matrizId: matriz.id, token: b.token + 1 }));
    setTabActiva("stock");
  };

  const accionesPaleta = [
    { id: "ventas", label: "Ir a Ventas · registrar venta", Icono: ShoppingCart, atajo: "Alt 1", palabras: "vender nueva venta combo", ejecutar: () => abrirEnSeccion("ventas") },
    { id: "estadisticas", label: "Ir a Estadísticas", Icono: BarChart3, atajo: "Alt 2", palabras: "ganancias graficos", ejecutar: () => abrirEnSeccion("estadisticas") },
    { id: "stock", label: "Ir a Stock · matrices", Icono: Layers, atajo: "Alt 3", palabras: "matriz inventario", ejecutar: () => abrirEnSeccion("stock") },
    { id: "renovaciones", label: "Ir a Renovaciones", Icono: BellRing, atajo: "Alt 4", palabras: "vencen avisar renovar", ejecutar: () => abrirEnSeccion("renovaciones") },
    { id: "directorio", label: "Ir a Directorio · clientes", Icono: FolderSearch, atajo: "Alt 5", palabras: "clientes cuentas", ejecutar: () => abrirEnSeccion("directorio") },
    { id: "config", label: "Ir a Ajustes", Icono: Settings, atajo: "Alt 6", palabras: "configuracion proveedores revendedores catalogo backup", ejecutar: () => abrirEnSeccion("config") },
    { id: "banco", label: `Registrar gasto / editar ${nombreBilleteraMostrada}`, Icono: Wallet, palabras: "banco billetera gasto ingreso saldo", ejecutar: () => setModalYolo(true) },
    { id: "alertas", label: "Ver alertas y cobros", Icono: Bell, palabras: "notificaciones deuda cobrar", ejecutar: () => setModalNotificaciones(true) },
    { id: "periodo-hoy", label: "Resumen: ver Hoy", Icono: Calendar, palabras: "periodo dia", ejecutar: () => setFiltroTarjetasTop("hoy") },
    { id: "periodo-semana", label: "Resumen: ver Esta semana", Icono: Calendar, palabras: "periodo semana", ejecutar: () => setFiltroTarjetasTop("semana") },
    { id: "periodo-mes", label: "Resumen: ver Este mes", Icono: Calendar, palabras: "periodo mes", ejecutar: () => setFiltroTarjetasTop("mes") },
    { id: "salir", label: "Cerrar sesión", Icono: LogOut, palabras: "salir logout", ejecutar: cerrarSesion }
  ];
  const erroresCount = esSuperAdmin
    ? notificaciones.filter((n) => n.tipo === "error" && !n.leido).length
    : 0;
  const alertasTotalesBadge = cobrosPendientesCount + erroresCount + subAdminsConDeudaCount;

  const registrarAjusteYolo = async (e) => {
    e.preventDefault();
    const numBase = parseFloat(montoAjusteYolo);
    if (isNaN(numBase) || numBase === 0) {
      return notificar("Ingresa un monto numérico válido", "error");
    }
    const montoFinal =
      String(montoAjusteYolo).startsWith("-")
        ? -Math.abs(numBase)
        : String(montoAjusteYolo).startsWith("+")
        ? Math.abs(numBase)
        : tipoAjusteYolo === "gasto"
        ? -Math.abs(numBase)
        : Math.abs(numBase);

    await supabase.from("movimientos_yolo").insert([
      {
        admin_propietario: adminKeyActual,
        tipo: "Ajuste Manual",
        monto: montoFinal,
        afecta_ganancia_neta: afectaGanancia,
        descripcion: descAjusteYolo || `Ajuste / Gasto manual en ${nombreBilleteraMostrada}`
      }
    ]);

    setMontoAjusteYolo("");
    setDescAjusteYolo("");
    await recargarTodo();
    notificar(`Saldo de ${nombreBilleteraMostrada} actualizado`);
  };

  const guardarEdicionMovimientoBanco = async () => {
    if (!movEditandoBanco) return;
    const num = parseFloat(movEditandoBanco.monto);
    if (isNaN(num)) return notificar("Monto inválido", "error");

    await supabase
      .from("movimientos_yolo")
      .update({
        monto: num,
        descripcion: actualizarTextoMovimientoMatriz(
          movimientosYolo.find((movimiento) => movimiento.id === movEditandoBanco.id)?.descripcion,
          movEditandoBanco.descripcion
        ),
        afecta_ganancia_neta: Boolean(movEditandoBanco.afecta_ganancia_neta)
      })
      .eq("id", movEditandoBanco.id);

    setMovEditandoBanco(null);
    await recargarTodo();
    notificar("Movimiento de banco actualizado y saldo recalculado");
  };

  const eliminarMovimientoBancoConfirmado = async (idMov) => {
    await supabase.from("movimientos_yolo").delete().eq("id", idMov);
    setConfirmEliminarMovId(null);
    await recargarTodo();
    notificar("Movimiento eliminado. Tu saldo volvió a como estaba antes.");
  };

  const revendedorLogueadoObj =
    sesionActual?.rol === "revendedor"
      ? revendedores.find((r) => r.id === sesionActual.revendedorId)
      : null;

  const estadoModalCobroActual = subAdminCobroModal
    ? calcularEstadoFieSubAdmin(subAdminCobroModal.id)
    : null;

  return (
    <div className="min-h-screen text-white pb-16">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[100] max-w-sm px-4 py-3 rounded-2xl border shadow-2xl flex items-center gap-2.5 animate-modal backdrop-blur-xl ${
            toast.tipo === "error"
              ? "bg-red-950/95 border-red-500 text-red-100"
              : "bg-panel/95 border-accent text-white shadow-glow"
          }`}
        >
          {toast.tipo === "error" ? (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-accent shrink-0" />
          )}
          <span className="text-xs font-semibold">{toast.texto}</span>
          <button onClick={() => setToast(null)} className="ml-2 text-gray-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {guardandoCount > 0 && (
        <div className="fixed bottom-4 right-4 z-[100] px-3 py-2 rounded-lg bg-panel/95 border border-accent/40 text-xs font-semibold text-accent flex items-center gap-2 shadow-glow backdrop-blur-xl">
          <span className="w-2 h-2 rounded-full bg-accent animate-pulse" /> Guardando…
        </div>
      )}

      {!sesionActual ? (
        <div className="min-h-screen flex items-center justify-center p-4">
          <form
            onSubmit={handleLogin}
            className="bg-panel/80 backdrop-blur-xl border border-edge rounded-2xl p-8 max-w-sm w-full text-center space-y-6 shadow-2xl shadow-black/40 animate-modal"
          >
            <Image
              src="/logo-moss.webp"
              alt="MOSS"
              width={128}
              height={128}
              priority
              className="w-32 h-32 mx-auto rounded-2xl ring-1 ring-accent/30 shadow-glow"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-[0.2em] text-white">MOSS</h1>
              <p className="text-xs text-gray-400 font-medium mt-1.5">
                Acceso Admins & Revendedores
              </p>
            </div>
            <div className="space-y-3 text-left">
              <div>
                <label className="text-xs font-medium text-gray-400">Usuario o Teléfono</label>
                <input
                  type="text"
                  placeholder="Tu usuario"
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  className="w-full mt-1.5 bg-well border border-edge rounded-lg px-3 py-2.5 text-sm text-white focus:border-accent/70 outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-400">PIN / Contraseña</label>
                <input
                  type="password"
                  placeholder="••••"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="w-full mt-1.5 bg-well border border-edge rounded-lg px-3 py-2.5 text-sm text-white text-center tracking-widest focus:border-accent/70 outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={entrando}
              className="w-full py-2.5 disabled:opacity-60 bg-accent hover:bg-accent-strong text-black text-sm font-bold tracking-wide rounded-lg shadow-glow transition cursor-pointer"
            >
              {entrando ? "VERIFICANDO..." : "ENTRAR AL SISTEMA"}
            </button>
          </form>
        </div>
      ) : sesionActual.rol === "revendedor" ? (
        <>
          <header className="v-head z-40">
            <div className="max-w-5xl mx-auto px-4 py-3.5 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <Image
                  src="/logo-moss.webp"
                  alt="MOSS"
                  width={40}
                  height={40}
                  priority
                  className="w-10 h-10 rounded-xl ring-1 ring-accent/30 shadow-glow"
                />
                <div>
                  <h1 className="font-bold text-base text-white">
                    MOSS · Panel de {revendedorLogueadoObj?.nombre || sesionActual.nombre}
                  </h1>
                  <span className="text-xs text-accent">Portal Oficial de Revendedor (En Vivo)</span>
                </div>
              </div>
              <div className="flex items-center gap-2"><BotonTema />
<button
                onClick={cerrarSesion}
                className="px-3 py-1.5 rounded-lg bg-panel hover:bg-raised border border-edge text-xs text-gray-300 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Salir
              </button></div>
            </div>
          </header>

          <main className="v-main max-w-5xl mx-auto px-4 pt-5">
            {revendedorLogueadoObj ? (
              <PortalRevendedor
                revendedor={revendedorLogueadoObj}
                suscripciones={suscripciones}
                matrices={matrices}
                movimientosRevendedor={movimientosRevendedor.filter(
                  (m) => m.revendedor_id === revendedorLogueadoObj.id
                )}
                plataformasList={plataformasList}
                recargarTodo={recargarTodo}
                notificar={notificar}
                registrarErrorSistema={registrarErrorSistema}
              />
            ) : (
              <div className="text-center py-12 text-gray-400 text-sm">
                Cargando tu perfil de revendedor...
              </div>
            )}
          </main>
        </>
      ) : (
        <>
          <header className="v-head z-40">
            <div className="max-w-6xl mx-auto px-4 py-3.5 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <Image
                  src="/logo-moss.webp"
                  alt="MOSS"
                  width={40}
                  height={40}
                  priority
                  className="w-10 h-10 rounded-xl ring-1 ring-accent/30 shadow-glow"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-bold tracking-[0.18em] text-base leading-none text-white">MOSS</h1>
                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-md bg-accent/10 text-accent border border-accent/25 hidden sm:flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" />{" "}
                      {esSuperAdmin ? "CABEZA PRINCIPAL" : "ADMIN ASOCIADO"}
                    </span>
                  </div>
                  <span className="text-xs text-gray-400">Panel de {sesionActual.nombre}</span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaletaAbierta(true)}
                  title="Buscar en todo MOSS (Ctrl+K)"
                  className="px-3 py-2 rounded-lg bg-panel hover:bg-raised border border-edge flex items-center gap-2 text-xs text-gray-400 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-accent" />
                  <span className="hidden md:inline">Buscar</span>
                  <kbd className="hidden md:inline text-[10px] text-gray-500 border border-edge rounded px-1">Ctrl K</kbd>
                </button>
                <button
                  onClick={() => setModalNotificaciones(true)}
                  className="relative px-3 py-2 rounded-lg bg-panel hover:bg-raised border border-edge flex items-center gap-1.5 text-xs font-medium text-gray-200 cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-accent" />
                  <span className="hidden sm:inline">Alertas / Cobros</span>
                  {alertasTotalesBadge > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-black font-bold text-[11px]">
                      {alertasTotalesBadge}
                    </span>
                  )}
                </button>

                <BotonTema />
<button
                  onClick={cerrarSesion}
                  className="px-3 py-2 rounded-lg bg-panel hover:bg-red-950/60 hover:border-red-900 border border-edge flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Salir
                </button>
              </div>
            </div>
          </header>

          {paletaAbierta && (
          <PaletaComandos
            abierta
            onCerrar={() => setPaletaAbierta(false)}
            suscripciones={misSuscripcionesPropias}
            matrices={misMatricesPropias}
            revendedores={misRevendedoresPropios}
            pendientes={{
              porRenovar: cantidadPorRenovar,
              caidos: cantidadCaidos,
              cobros: cobrosPendientesCount,
              abrirCobros: () => setModalNotificaciones(true)
            }}
            acciones={accionesPaleta}
            onAbrirEn={abrirEnSeccion}
            notificar={notificar}
          />
          )}

          <main className="v-main max-w-6xl mx-auto px-4 pt-5 space-y-5">
            <div className="v-top">
              <h1>{{ ventas: "¿Qué vendes hoy?", estadisticas: "Estadísticas", stock: "Stock", renovaciones: "Renovaciones", directorio: "Directorio", config: "Ajustes" }[tabActiva]}</h1>
              <small>{tabActiva === "ventas" ? "Toca una plataforma para registrar la venta." : new Date().toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" })}</small>
            </div>
            {tabActiva === "estadisticas" && (<>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-panel/90 px-4 py-2.5 rounded-2xl border border-edge-soft">
              <span className="text-xs text-gray-400 font-bold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-accent" /> Resumen superior de {sesionActual.nombre}:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "hoy", label: "Hoy" },
                  { id: "semana", label: "Esta Semana (Lun - Dom)" },
                  { id: "mes", label: "Este Mes" },
                  { id: "siempre", label: "Siempre (Total)" }
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setFiltroTarjetasTop(op.id)}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      filtroTarjetasTop === op.id
                        ? "bg-accent text-black border-accent"
                        : "bg-well text-gray-300 border-edge hover:border-accent/50"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="v-tira grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              <div className="bg-panel border border-edge rounded-2xl p-4 flex items-center justify-between shadow-lg">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Ingreso {etiquetaPeriodoTop}
                  </p>
                  <p className="text-2xl font-bold text-white mt-1 tabular-nums">Bs {ingresoMostradoTop.toFixed(2)}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">{ventasEnPeriodoTop.length} venta(s)</p>
                </div>
                <div className="w-10 h-10 rounded-2xl bg-accent/10 border border-accent/30 flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-accent" />
                </div>
              </div>

              <div className="bg-panel border border-edge rounded-2xl p-4 flex items-center justify-between shadow-lg">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Ganancia Neta (Profit)
                  </p>
                  <p className={`text-2xl font-bold mt-1 ${gananciaMostradaTop >= 0 ? "text-accent text-glow" : "text-red-400"}`}>
                    Bs {gananciaMostradaTop.toFixed(2)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Libre del periodo</p>
                </div>
                <div className="w-10 h-10 rounded-2xl bg-accent/10 border border-accent/30 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-accent" />
                </div>
              </div>

              <div className="bg-panel border border-amber-500/40 rounded-2xl p-4 flex flex-col justify-between shadow-lg">
                {esSubAdmin ? (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-bold uppercase text-amber-300">
                        👑 Fiado de Mateus ({etiquetaPeriodoTop.slice(0, 10)})
                      </span>
                      <span className="text-xs font-bold text-amber-400">
                        Deuda Fíe: Bs {deudaPendienteFieMarcus.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-xl font-bold text-white mt-0.5">
                      Bs {fiadoDeMateusPeriodoTop.toFixed(2)}
                    </p>
                    <div className="text-[11px] text-gray-300 flex justify-between pt-1 border-t border-edge-soft">
                      <span>Otros Prov: <b className="text-orange-300">Bs {pagadoProveedoresExternosTop.toFixed(1)}</b></span>
                      <span>Mis Matrices: <b className="text-purple-300">Bs {gastoMatricesPeriodoTop.toFixed(1)}</b></span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-bold uppercase text-orange-300">
                        🚚 Pagos Prov. & Matrices
                      </span>
                      <Truck className="w-4 h-4 text-orange-400" />
                    </div>
                    <p className="text-xl font-bold text-white mt-0.5">
                      Bs {(pagadoProveedoresExternosTop + gastoMatricesPeriodoTop).toFixed(2)}
                    </p>
                    <div className="text-[11px] text-gray-300 flex justify-between pt-1 border-t border-edge-soft">
                      <span>A Proveedores: <b className="text-orange-300">Bs {pagadoProveedoresExternosTop.toFixed(1)}</b></span>
                      <span>Mis Matrices: <b className="text-purple-300">Bs {gastoMatricesPeriodoTop.toFixed(1)}</b></span>
                    </div>
                  </>
                )}
              </div>

              <div className="bg-panel border border-accent/40 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-glow">
                <div className="min-w-0">
                  <p className="text-xs text-accent font-semibold uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-accent animate-pulse" /> Saldo en {nombreBilleteraMostrada}
                  </p>
                  <p className="text-2xl font-bold text-white mt-1 whitespace-nowrap tabular-nums">Bs {saldoActualYolo.toFixed(2)}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">Toca Editar para ver/borrar gastos</p>
                </div>
                <button
                  onClick={() => setModalYolo(true)}
                  className="self-start shrink-0 px-3 py-1.5 bg-accent hover:bg-accent-strong text-black rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" /> Gasto / Editar
                </button>
              </div>
            </div>

            {/* ===================================================================== */}
            {/* BARRA VISIBLE DE DEUDA AL FÍE DE ADMINS ASOCIADOS (SOLO PARA MATEUS)  */}
            {/* ===================================================================== */}
            {esSuperAdmin && subAdmins.length > 0 && (
              <div className="bg-panel border border-amber-500/30 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="px-2.5 py-1 rounded-xl bg-amber-400 text-black font-bold text-xs flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Deuda al Fíe de Admins
                  </span>

                  {subAdmins.map((sa) => {
                    const est = calcularEstadoFieSubAdmin(sa.id);
                    return (
                      <div
                        key={sa.id}
                        className="flex flex-wrap items-center gap-2 bg-well border border-amber-500/40 rounded-xl px-3 py-1.5 text-xs"
                      >
                        <span className="font-bold text-white">👑 {sa.nombre}:</span>
                        <span
                          className={`font-bold text-sm ${
                            est.deudaRestante > 0 ? "text-amber-400" : "text-accent"
                          }`}
                        >
                          {est.deudaRestante > 0
                            ? `Te debe Bs ${est.deudaRestante.toFixed(2)}`
                            : "✓ Al día (Bs 0)"}
                        </span>
                        {est.totalAbonado > 0 && (
                          <span className="text-[11px] text-cyan-300 font-bold">
                            (Abonó Bs {est.totalAbonado.toFixed(1)})
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSubAdminCobroModal(sa);
                            setMontoAbonoFieInput("");
                            setNotaAbonoFieInput("");
                          }}
                          className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-lg text-xs cursor-pointer"
                        >
                          💵 Cobrar / Abonar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            </>)}
            <nav
              aria-label="Secciones del panel"
              className="v-nav"
            >
              {[
                { id: "ventas", label: "Ventas", Icono: ShoppingCart },
                { id: "estadisticas", label: "Estadísticas", Icono: BarChart3 },
                {
                  id: "stock",
                  label: `Stock (${matrices.filter((m) => !m.en_papelera).length})`,
                  Icono: Layers
                },
                {
                  id: "renovaciones",
                  label: "Renovaciones",
                  Icono: BellRing,
                  badge: cantidadPorRenovar,
                  badgeClase: "bg-orange-500 text-black"
                },
                {
                  id: "directorio",
                  label: "Directorio",
                  Icono: FolderSearch,
                  badge: cantidadCaidos,
                  badgeClase: "bg-red-600 text-white"
                },
                { id: "config", label: "Ajustes", Icono: Settings }
              ].map(({ id, label, Icono, badge, badgeClase }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTabActiva(id)}
                  aria-current={tabActiva === id ? "page" : undefined}
                  className=""
                >
                  <Icono /> <span className="v-l">{label}</span>
                  {badge > 0 && (
                    <span className={`px-1.5 py-0.5 text-[11px] font-bold rounded-full ${badgeClase}`}>{badge}</span>
                  )}
                </button>
              ))}
            </nav>

            {tabActiva === "ventas" && (
              <ModuloVentas
                esSuperAdmin={esSuperAdmin}
                sesionActual={sesionActual}
                adminKeyActual={adminKeyActual}
                subAdmins={subAdmins}
                matrices={matrices}
                clientes={clientes}
                proveedores={proveedores}
                revendedores={misRevendedoresPropios}
                suscripciones={misSuscripcionesPropias}
                linkWhatsappMoss={linkWhatsappMoss}
                plataformasList={plataformasList}
                recargarTodo={recargarTodo}
                notificar={notificar}
              />
            )}

            {tabActiva === "estadisticas" && (
              <ModuloEstadisticas
                esSuperAdmin={esSuperAdmin}
                adminKeyActual={adminKeyActual}
                subAdmins={subAdmins}
                suscripciones={suscripciones}
                matrices={matrices}
                movimientosYolo={movimientosYolo}
                revendedores={revendedores}
                nombreBilletera={nombreBilleteraMostrada}
                recargarTodo={recargarTodo}
                notificar={notificar}
              />
            )}

            {tabActiva === "stock" && (
              <ModuloStock
                key={`stock-${busquedaDestino.tab === "stock" ? busquedaDestino.token : 0}`}
                busquedaInicial={busquedaDestino.tab === "stock" ? busquedaDestino.texto : ""}
                matrizInicialId={busquedaDestino.tab === "stock" ? busquedaDestino.matrizId : null}
                esSuperAdmin={esSuperAdmin}
                adminKeyActual={adminKeyActual}
                subAdmins={subAdmins}
                matrices={matrices}
                movimientosYolo={movimientosYolo}
                perfilesCreadosPorMatriz={perfilesCreadosPorMatriz}
                suscripciones={suscripciones}
                proveedores={proveedores}
                plataformasList={plataformasList}
                recargarTodo={recargarTodo}
                notificar={notificar}
              />
            )}

            {tabActiva === "renovaciones" && (
              <ModuloRenovaciones
                suscripciones={misSuscripcionesPropias}
                matrices={matrices.filter((m) => (m.admin_propietario || "admin") === adminKeyActual)}
                proveedores={proveedores}
                recargarTodo={recargarTodo}
                notificar={notificar}
              />
            )}

            {tabActiva === "directorio" && (
              <ModuloDirectorio
                key={`dir-${busquedaDestino.tab === "directorio" ? busquedaDestino.token : 0}`}
                busquedaInicial={busquedaDestino.tab === "directorio" ? busquedaDestino.texto : ""}
                esSuperAdmin={esSuperAdmin}
                adminKeyActual={adminKeyActual}
                subAdmins={subAdmins}
                suscripciones={suscripciones}
                matrices={matrices}
                clientes={clientes}
                proveedores={proveedores}
                revendedores={esSuperAdmin ? revendedores : misRevendedoresPropios}
                linkWhatsappMoss={linkWhatsappMoss}
                plataformasList={plataformasList}
                onVerMatriz={verMatrizEnStock}
                recargarTodo={recargarTodo}
                notificar={notificar}
              />
            )}

            {tabActiva === "config" && (
              <ModuloConfig
                esSuperAdmin={esSuperAdmin}
                adminKeyActual={adminKeyActual}
                sesionActual={sesionActual}
                subAdmins={subAdmins}
                matrices={matrices}
                suscripciones={suscripciones}
                clientes={clientes}
                proveedores={proveedores}
                revendedores={revendedores}
                movimientosYolo={movimientosYolo}
                nombreBilletera={nombreBilleteraMostrada}
                setNombreBilletera={setNombreBilletera}
                linkWhatsappMoss={linkWhatsappMoss}
                setLinkWhatsappMoss={setLinkWhatsappMoss}
                plataformasList={plataformasList}
                recargarTodo={recargarTodo}
                notificar={notificar}
              />
            )}
          </main>

          {/* ========================================================================= */}
          {/* MODAL COBRAR / REGISTRAR ABONO PARCIAL O LIQUIDAR FÍE DE UN SUB-ADMIN     */}
          {/* ========================================================================= */}
          {subAdminCobroModal && estadoModalCobroActual && (
            <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
              <div className="bg-panel border border-amber-400 rounded-2xl p-6 max-w-2xl w-full space-y-5 max-h-[92vh] overflow-y-auto animate-modal">
                <div className="flex justify-between items-center border-b border-edge-soft pb-3">
                  <div>
                    <h3 className="font-bold text-amber-400 text-base flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5" /> Cuenta al Fíe de {subAdminCobroModal.nombre}
                    </h3>
                    <p className="text-xs text-gray-400">
                      Registra cuánto te pagó (abono parcial) o marca toda la deuda como pagada.
                    </p>
                  </div>
                  <button
                    onClick={() => setSubAdminCobroModal(null)}
                    className="text-gray-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* RESUMEN NUMÉRICO DE LA DEUDA */}
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="bg-well border border-edge-soft rounded-2xl p-3">
                    <p className="text-[11px] text-gray-400 uppercase font-bold">Total Sacado Pend.</p>
                    <p className="text-lg font-bold text-white mt-0.5">
                      Bs {estadoModalCobroActual.brutoPendiente.toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-well border border-cyan-500/40 rounded-2xl p-3">
                    <p className="text-[11px] text-cyan-300 uppercase font-bold">Abonado a Cuenta</p>
                    <p className="text-lg font-bold text-cyan-300 mt-0.5">
                      Bs {estadoModalCobroActual.totalAbonado.toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-amber-950/40 border border-amber-400 rounded-2xl p-3">
                    <p className="text-[11px] text-amber-300 uppercase font-bold">Te Debe Ahora</p>
                    <p className="text-xl font-bold text-amber-400 mt-0.5">
                      Bs {estadoModalCobroActual.deudaRestante.toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* FORMULARIO: COLOCAR CUÁNTO ME PAGÓ + BOTÓN MARCAR TODO PAGADO */}
                <form
                  onSubmit={registrarAbonoParcialSubAdmin}
                  className="bg-well border border-amber-500/40 rounded-2xl p-4 space-y-3"
                >
                  <p className="text-xs font-bold text-amber-300">
                    💵 Colocar cuánto te pagó {subAdminCobroModal.nombre} (Abono Parcial o Total):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder={`Ej: 50 (Debe Bs ${estadoModalCobroActual.deudaRestante.toFixed(2)})`}
                      value={montoAbonoFieInput}
                      onChange={(e) => setMontoAbonoFieInput(limpiarMontoConSigno(e.target.value))}
                      className="bg-panel border border-amber-400 rounded-xl p-2.5 text-white font-bold text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Nota opcional (Ej: Pago por QR Yape)"
                      value={notaAbonoFieInput}
                      onChange={(e) => setNotaAbonoFieInput(e.target.value)}
                      className="bg-panel border border-edge rounded-xl p-2.5 text-white text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="submit"
                      className="py-2.5 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-xl text-xs cursor-pointer"
                    >
                      💵 Registrar Abono / Pago Parcial
                    </button>
                    <button
                      type="button"
                      onClick={() => marcarTodoPagadoSubAdmin(subAdminCobroModal)}
                      className="py-2.5 bg-accent hover:bg-accent-strong text-black font-bold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> ✅ Marcar Todo Pagado (+Bs{" "}
                      {estadoModalCobroActual.deudaRestante.toFixed(2)})
                    </button>
                  </div>
                </form>

                {/* CUENTAS PENDIENTES AL FÍE */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase text-gray-300">
                    📋 Cuentas sin saldar de {subAdminCobroModal.nombre} ({estadoModalCobroActual.cuentasPendientes.length})
                  </h4>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {estadoModalCobroActual.cuentasPendientes.length === 0 ? (
                      <p className="text-xs text-gray-500 text-center py-3 bg-well rounded-xl">
                        ✓ No tiene cuentas pendientes al fíe.
                      </p>
                    ) : (
                      estadoModalCobroActual.cuentasPendientes.map((s) => (
                        <div
                          key={s.id}
                          className="bg-well border border-amber-500/30 rounded-xl p-2.5 flex justify-between items-center text-xs gap-2"
                        >
                          <div className="min-w-0">
                            <span className="px-2 py-0.5 rounded bg-amber-400 text-black font-bold text-[11px]">
                              {s.plataforma}
                            </span>
                            <span className="ml-2 text-gray-400 font-mono text-[11px]">
                              {formatearFechaDMA(s.fecha_venta)}
                            </span>
                            <p className="text-white font-semibold truncate mt-0.5">
                              {s.correo_cuenta} · Cliente: {s.nombre_cliente}
                            </p>
                          </div>
                          <span className="font-bold text-amber-300 shrink-0">
                            Bs {Number(s.costo_proveedor || 0).toFixed(2)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* HISTORIAL DE ABONOS Y PAGOS REGISTRADOS */}
                {estadoModalCobroActual.historialPagosFie.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-edge-soft">
                    <h4 className="text-xs font-bold uppercase text-cyan-300">
                      📜 Historial de Pagos / Abonos de {subAdminCobroModal.nombre}
                    </h4>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                      {estadoModalCobroActual.historialPagosFie.map((m) => (
                        <div
                          key={m.id}
                          className="bg-well border border-edge-soft rounded-xl p-2 flex justify-between items-center text-xs"
                        >
                          <div className="truncate">
                            <span className="text-gray-400 font-mono text-[11px] mr-2">
                              {formatearFechaDMA(m.fecha)}
                            </span>
                            <span className="text-gray-200">{textoMovimientoMatriz(m.descripcion)}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-accent">
                              +Bs {Math.abs(Number(m.monto || 0)).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await supabase.from("movimientos_yolo").delete().eq("id", m.id);
                                await recargarTodo();
                                notificar("Abono eliminado y deuda recalculada");
                              }}
                              className="text-gray-500 hover:text-red-400 cursor-pointer"
                              title="Eliminar abono"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODAL ALERTAS / COBROS (INCLUYE DEUDA AL FÍE DE ADMINS + REVENDEDORES) */}
          {modalNotificaciones && (
            <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
              <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-2xl w-full space-y-5 max-h-[90vh] overflow-y-auto animate-modal">
                <div className="flex justify-between items-center border-b border-edge-soft pb-3">
                  <h3 className="font-bold text-accent text-base flex items-center gap-2">
                    <Bell className="w-5 h-5" /> Centro de Cobros ({sesionActual.nombre})
                  </h3>
                  <button onClick={() => setModalNotificaciones(false)} className="text-gray-400 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* SECCIÓN DEUDA AL FÍE DE SUB-ADMINS DENTRO DE ALERTAS/COBROS */}
                {esSuperAdmin && subAdmins.length > 0 && (
                  <div className="space-y-2 pb-3 border-b border-edge-soft">
                    <h4 className="text-xs font-bold uppercase text-amber-300">
                      👑 Deuda al Fíe de Usuarios Admin Asociados
                    </h4>
                    {subAdmins.map((sa) => {
                      const est = calcularEstadoFieSubAdmin(sa.id);
                      return (
                        <div
                          key={sa.id}
                          className="p-3.5 rounded-2xl border border-amber-400/60 bg-amber-950/25 flex flex-wrap justify-between items-center gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-white text-sm">
                              👑 {sa.nombre} — <span className="text-amber-300">Te debe Bs {est.deudaRestante.toFixed(2)}</span>
                            </p>
                            <p className="text-gray-300 text-xs">
                              {est.cuentasPendientes.length} cuenta(s) pendiente(s) · Abonado: Bs {est.totalAbonado.toFixed(2)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setModalNotificaciones(false);
                                setSubAdminCobroModal(sa);
                                setMontoAbonoFieInput("");
                                setNotaAbonoFieInput("");
                              }}
                              className="px-3.5 py-2 bg-amber-400 text-black font-bold rounded-xl text-xs cursor-pointer"
                            >
                              💵 Abonar / Ver Detalle
                            </button>
                            {est.deudaRestante > 0 && (
                              <button
                                type="button"
                                onClick={() => marcarTodoPagadoSubAdmin(sa)}
                                className="px-3.5 py-2 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
                              >
                                ✅ Marcar Todo Pagado
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h4 className="text-xs font-semibold uppercase text-amber-300">
                      🛒 Cuentas de Revendedores ({misNotificacionesCobro.length})
                    </h4>
                    {cobrosPendientesCount > 1 && (
                      <button
                        onClick={cobrarTodasLasPendientes}
                        disabled={guardandoCobros}
                        className="px-3.5 py-1.5 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
                      >
                        ✅ Marcar Todas como Pagadas ({cobrosPendientesCount})
                      </button>
                    )}
                  </div>

                  {misNotificacionesCobro.length === 0 ? (
                    <p className="text-xs text-gray-500 bg-well p-3 rounded-xl">
                      No hay cobros de revendedores pendientes.
                    </p>
                  ) : (
                    misNotificacionesCobro.map((n) => (
                      <div
                        key={n.id}
                        className={`p-3.5 rounded-2xl border flex flex-wrap justify-between items-center gap-3 text-xs ${
                          n.pagado
                            ? "bg-well border-edge-soft opacity-70"
                            : "bg-amber-950/30 border-amber-500"
                        }`}
                      >
                        <div className="space-y-1">
                          <p className="font-bold text-white text-sm">{n.titulo}</p>
                          <p className="text-gray-300">{n.mensaje}</p>
                          <p className="text-[11px] text-gray-500">{formatearFechaDMA(n.creado_en)}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          {n.pagado ? (
                            <span className="px-3 py-1.5 rounded-xl bg-green-900/40 text-green-300 font-bold">
                              ✓ Pagado (Bs {n.monto_cobrar})
                            </span>
                          ) : (
                            <button
                              // eslint-disable-next-line react-hooks/refs -- El cobro y la recarga se ejecutan al hacer clic.
                              onClick={() => marcarCobroRevendedorComoPagado(n)}
                              disabled={guardandoCobros}
                              className="px-4 py-2 bg-accent hover:bg-accent-strong text-black font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-4 h-4" /> Marcar Pagado (+Bs {n.monto_cobrar})
                            </button>
                          )}
                          {n.pagado && <button
                            onClick={async () => {
                              await supabase.from("notificaciones_sistema").delete().eq("id", n.id);
                              await recargarTodo();
                            }}
                            className="p-1.5 text-gray-500 hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MODAL DE BANCO: REGISTRAR + EDITAR O ELIMINAR GASTOS / MOVIMIENTOS */}
          {modalYolo && (
            <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
              <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-xl w-full space-y-4 max-h-[92vh] overflow-y-auto animate-modal">
                <div className="flex justify-between items-center border-b border-edge-soft pb-3">
                  <h3 className="font-semibold text-accent flex items-center gap-2 text-base">
                    <Wallet className="w-5 h-5" /> Banco / Billetera ({nombreBilleteraMostrada})
                  </h3>
                  <button type="button" onClick={() => setModalYolo(false)} className="text-gray-400 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={registrarAjusteYolo} className="bg-well border border-edge-soft rounded-2xl p-4 space-y-3">
                  <p className="text-xs font-bold text-accent">+ Registrar Nuevo Gasto o Ingreso</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTipoAjusteYolo("gasto")}
                      className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        tipoAjusteYolo === "gasto"
                          ? "bg-red-600 text-white border-red-400"
                          : "bg-panel text-gray-300 border-edge"
                      }`}
                    >
                      ➖ Gasto / Retiro (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoAjusteYolo("ingreso")}
                      className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        tipoAjusteYolo === "ingreso"
                          ? "bg-accent text-black border-accent"
                          : "bg-panel text-gray-300 border-edge"
                      }`}
                    >
                      ➕ Ingreso Extra (+)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Monto (Bs) Ej: 15.50"
                      value={montoAjusteYolo}
                      onChange={(e) => setMontoAjusteYolo(limpiarMontoConSigno(e.target.value))}
                      className="bg-panel border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-white font-bold text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Motivo / Descripción"
                      value={descAjusteYolo}
                      onChange={(e) => setDescAjusteYolo(e.target.value)}
                      className="bg-panel border border-edge rounded-xl p-2.5 text-white text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={afectaGanancia}
                        onChange={(e) => setAfectaGanancia(e.target.checked)}
                      />
                      ¿Afecta también la Ganancia Neta?
                    </label>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Guardar Movimiento
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase text-gray-300">
                    📜 Historial de Gastos y Movimientos (Editar o Eliminar para restaurar saldo)
                  </h4>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {misMovimientosBilleteraPropios.length === 0 ? (
                      <p className="text-xs text-gray-500 text-center py-4">
                        No hay movimientos registrados en tu banco.
                      </p>
                    ) : (
                      misMovimientosBilleteraPropios.slice(0, 40).map((m) => {
                        const editandoEste = movEditandoBanco?.id === m.id;
                        const confirmandoEste = confirmEliminarMovId === m.id;

                        return (
                          <div
                            key={m.id}
                            className="bg-well border border-edge-soft rounded-2xl p-3 text-xs space-y-2"
                          >
                            {editandoEste ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[11px] text-gray-400">
                                      Monto (Negativo - gasto, Positivo + ingreso)
                                    </label>
                                    <input
                                      type="text"
                                      value={movEditandoBanco.monto}
                                      onChange={(e) =>
                                        setMovEditandoBanco({
                                          ...movEditandoBanco,
                                          monto: limpiarMontoConSigno(e.target.value)
                                        })
                                      }
                                      className="w-full mt-0.5 bg-panel border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-white font-bold"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[11px] text-gray-400">Descripción</label>
                                    <input
                                      type="text"
                                      value={textoMovimientoMatriz(movEditandoBanco.descripcion)}
                                      onChange={(e) =>
                                        setMovEditandoBanco({
                                          ...movEditandoBanco,
                                          descripcion: e.target.value
                                        })
                                      }
                                      className="w-full mt-0.5 bg-panel border border-edge rounded-lg p-2 text-white"
                                    />
                                  </div>
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setMovEditandoBanco(null)}
                                    className="px-3 py-1 bg-gray-800 text-white rounded-lg font-bold"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={guardarEdicionMovimientoBanco}
                                    className="px-3.5 py-1 bg-accent text-black rounded-lg font-bold cursor-pointer"
                                  >
                                    Guardar Cambios
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="min-w-0 flex-1">
                                  <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-300 font-bold text-[11px]">
                                    {m.tipo}
                                  </span>
                                  <span className="ml-2 text-gray-500 font-mono text-[11px]">
                                    {formatearFechaDMA(m.fecha)}
                                  </span>
                                  <p className="text-gray-200 font-semibold truncate mt-0.5">
                                    {textoMovimientoMatriz(m.descripcion)}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2">
                                  <span
                                    className={`font-bold text-sm ${
                                      Number(m.monto) >= 0 ? "text-accent" : "text-red-400"
                                    }`}
                                  >
                                    {Number(m.monto) >= 0
                                      ? `+Bs ${Number(m.monto).toFixed(2)}`
                                      : `-Bs ${Math.abs(Number(m.monto)).toFixed(2)}`}
                                  </span>

                                  {confirmandoEste ? (
                                    <div className="flex items-center gap-1 bg-red-950/80 border border-red-500 px-2 py-1 rounded-xl">
                                      <span className="text-[11px] text-red-200 font-bold mr-1">
                                        ¿Eliminar?
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => eliminarMovimientoBancoConfirmado(m.id)}
                                        className="px-2 py-0.5 bg-red-600 text-white rounded font-bold text-[11px] cursor-pointer"
                                      >
                                        Sí
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmEliminarMovId(null)}
                                        className="px-2 py-0.5 bg-gray-800 text-gray-300 rounded font-bold text-[11px] cursor-pointer"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setMovEditandoBanco(m)}
                                        className="p-1.5 text-gray-400 hover:text-accent cursor-pointer"
                                      >
                                        <Edit3 className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmEliminarMovId(m.id)}
                                        className="p-1.5 text-gray-500 hover:text-red-400 cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

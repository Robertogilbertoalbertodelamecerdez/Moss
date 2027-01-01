"use client";
import React, { useState, useMemo, useEffect } from "react";
import { coincideBusqueda } from "@/utils/telefonos";
import { esCobroPendienteRevendedor, perteneceAlRevendedor } from "@/utils/cobrosRevendedor";
import { esRenovable } from "@/utils/renovables";
import { invitacionDeCuenta } from "@/utils/spotify";
import { enlaceCodigo } from "@/utils/enlaceCodigo";
import { liberarPerfil } from "@/utils/perfiles";
import { generarAvisoRenovacion } from "@/utils/avisosRenovacion";
import { limpiarMontoConSigno, diasHastaFecha, matrizVigente,
  supabase,
  PLATAFORMAS,
  formatearFechaDMA,
  obtenerFechaBoliviaISO,
  obtenerLunesDeSemanaBolivia,
  obtenerDomingoDeSemanaBolivia,
  sumarDiasBoliviaISO,
  extraerFechaLocalISO
} from "@/config";
import {
  generarMensajeCambioCredencial,
  generarMensajeEntrega,
  enviarWhatsappDirecto
} from "@/utils/mensajesMoss";
import {
  BellRing,
  FolderSearch,
  Edit3,
  Copy,
  CheckCircle2,
  X,
  AlertCircle,
  MessageSquare,
  PlusCircle,
  BarChart3,
  Wallet,
  Trophy,
  Trash2,
  TrendingUp,
  Calendar,
  RefreshCw,
  Send,
  Search,
  Check,
  XCircle
} from "lucide-react";
import AvisosRevendedor from "@/components/AvisosRevendedor";
import LogoPlataforma from "@/components/LogoPlataforma";
import GraficaGanancia from "@/components/GraficaGanancia";
import { avisarVentaTelegram } from "@/utils/avisarVentaTelegram";
import { calcularPrevision30Dias } from "@/utils/prevision";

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

  const varA = a.match(/\(([^)]+)\)/)?.[1] || "";
  const varB = b.match(/\(([^)]+)\)/)?.[1] || "";
  if (varA && varB && varA !== varB) return false;
  if (
    (varA.includes("invit") && !varB.includes("invit")) ||
    (!varA.includes("invit") && varB.includes("invit"))
  ) {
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

const matrizDisponibleParaRevendedor = (m, revendedorId) => {
  // Una matriz vencida ya no ofrece cupos aunque tenga perfiles libres
  if (!m || m.en_papelera || !matrizVigente(m)) return false;
  const est = String(m.estado || "Activa").trim().toLowerCase();
  if (est !== "activa" && est !== "disponible" && est !== "") return false;
  // Si la matriz tiene lista de revendedores habilitados, exige que revendedorId esté incluido
  if (Array.isArray(m.revendedores_habilitados) && m.revendedores_habilitados.length > 0) {
    return m.revendedores_habilitados.includes(revendedorId);
  }
  return true;
};

export default function PortalRevendedor({
  revendedor,
  subAdmins = [],
  suscripciones = [],
  matrices = [],
  movimientosRevendedor = [],
  plataformasList = PLATAFORMAS,
  recargarTodo,
  notificar,
  registrarErrorSistema
}) {
  const [tabRev, setTabRev] = useState("ventas");
  const [busqueda, setBusqueda] = useState("");
  const [verRenovacionesAvisadas, setVerRenovacionesAvisadas] = useState(false);
  const [filtroDiaDirectorio, setFiltroDiaDirectorio] = useState("");
  const [filtroPlataformaDir, setFiltroPlataformaDir] = useState("Todas");
  const [filtroTarjetasRev, setFiltroTarjetasRev] = useState("semana");
  const [confirmarNoRenuevaRevId, setConfirmarNoRenuevaRevId] = useState(null);

  const hoyISO = obtenerFechaBoliviaISO();
  const lunesSemanaISO = obtenerLunesDeSemanaBolivia(hoyISO);
  const domingoSemanaISO = obtenerDomingoDeSemanaBolivia(hoyISO);

  const catalogoActivo = useMemo(
    () => (Array.isArray(plataformasList) && plataformasList.length > 0 ? plataformasList : PLATAFORMAS),
    [plataformasList]
  );

  const esRenovablePlataforma = (nombrePlat) => esRenovable(nombrePlat, catalogoActivo);

  const subAdminPadre = useMemo(() => {
    if (!revendedor?.admin_propietario || revendedor.admin_propietario === "admin") return null;
    return subAdmins.find((sa) => sa.id === revendedor.admin_propietario) || null;
  }, [revendedor, subAdmins]);

  const telSoporteAdmin = subAdminPadre?.telefono || "78953018";

  const [modalNuevaVentaRev, setModalNuevaVentaRev] = useState(false);
  const [plataformaSel, setPlataformaSel] = useState(catalogoActivo[0]?.nombre || "Netflix");
  const [nomClienteFinal, setNomClienteFinal] = useState("");
  const [telClienteFinal, setTelClienteFinal] = useState("");
  const [correoClienteInv, setCorreoClienteInv] = useState("");
  const [nombrePerfilSpotify, setNombrePerfilSpotify] = useState("");
  const [mesesVenta, setMesesVenta] = useState(1);
  const [diasVenta, setDiasVenta] = useState(30);
  const [precioQueMePagaRev, setPrecioQueMePagaRev] = useState("");
  const [precioCobradoClienteFinal, setPrecioCobradoClienteFinal] = useState("");
  const [guardandoVenta, setGuardandoVenta] = useState(false);

  const [periodoEst, setPeriodoEst] = useState("semana");
  const [fechaDiaEst, setFechaDiaEst] = useState(hoyISO);
  const [mesEst, setMesEst] = useState(hoyISO.slice(0, 7));
  const [puntoActivoIdx, setPuntoActivoIdx] = useState(null);

  const [nombreBanca, setNombreBanca] = useState(revendedor?.nombre_billetera || "Mi Billetera");
  const [modalAjusteBanca, setModalAjusteBanca] = useState(false);
  const [tipoMovBanca, setTipoMovBanca] = useState("gasto");
  const [montoBanca, setMontoBanca] = useState("");
  const [descBanca, setDescBanca] = useState("");
  const [movEditandoRev, setMovEditandoRev] = useState(null);

  const [subEditarRev, setSubEditarRev] = useState(null);
  const [nomEditDir, setNomEditDir] = useState("");
  const [telEditDir, setTelEditDir] = useState("");
  const [precioCobroEditDir, setPrecioCobroEditDir] = useState("");
  const [precioBaseEditDir, setPrecioBaseEditDir] = useState("");
  const [pinEditDir, setPinEditDir] = useState("");

  const [subRenovarRev, setSubRenovarRev] = useState(null);
  const [mesesRenovarRev, setMesesRenovarRev] = useState(1);
  const [diasRenovarRev, setDiasRenovarRev] = useState(30);
  const [precioCobradoRenovarRev, setPrecioCobradoRenovarRev] = useState("");
  const [precioBaseRenovarRev, setPrecioBaseRenovarRev] = useState("");
  const [guardandoRenovRev, setGuardandoRenovRev] = useState(false);

  const [mensajeModal, setMensajeModal] = useState(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza el nombre editable cuando cambia en la base
    setNombreBanca(revendedor?.nombre_billetera || "Mi Billetera");
  }, [revendedor?.nombre_billetera]);

  const obtenerPrecioFijoRevendedor = (nombrePlat, cantMeses = 1) => {
    const p = catalogoActivo.find((x) => coincidePlataforma(x.nombre, nombrePlat));
    const unitario = Number(p?.precioRevendedor ?? 10);
    return Number((unitario * Math.max(1, Number(cantMeses || 1))).toFixed(2));
  };

  const obtenerPrecioSugeridoCliente = (nombrePlat, cantMeses = 1) => {
    const p = catalogoActivo.find((x) => coincidePlataforma(x.nombre, nombrePlat));
    const unitario = Number(p?.precioCliente ?? 20);
    return Number((unitario * Math.max(1, Number(cantMeses || 1))).toFixed(2));
  };

  const contarCuposLibresPlataforma = (nombrePlat) => {
    return matrices
      .filter(
        (m) =>
          matrizDisponibleParaRevendedor(m, revendedor?.id) &&
          coincidePlataforma(m.plataforma, nombrePlat)
      )
      .reduce(
        (acc, m) =>
          acc +
          (Array.isArray(m.perfiles_matriz) ? m.perfiles_matriz : []).filter(
            (pf) => !pf.ocupado && !pf.caido
          ).length,
        0
      );
  };

  const encontrarCupoLibreParaPlataforma = (nombrePlat) => {
    const candidatas = matrices.filter(
      (m) =>
        matrizDisponibleParaRevendedor(m, revendedor?.id) &&
        coincidePlataforma(m.plataforma, nombrePlat)
    );
    for (const mat of candidatas) {
      const libres = (Array.isArray(mat.perfiles_matriz) ? mat.perfiles_matriz : [])
        .filter((pf) => !pf.ocupado && !pf.caido)
        .sort((a, b) =>
          a.es_extra_final !== b.es_extra_final
            ? a.es_extra_final
              ? 1
              : -1
            : Number(a.numero_slot || 0) - Number(b.numero_slot || 0)
        );
      if (libres[0]) {
        return { matriz: mat, perfil: libres[0] };
      }
    }
    return null;
  };

  const abrirModalNuevaVenta = (platInicial = null, cuentaAnterior = null) => {
    const plat = catalogoActivo.find((p) => coincidePlataforma(p.nombre, platInicial || ""))?.nombre || platInicial || plataformaSel || catalogoActivo[0]?.nombre || "Netflix";
    const mIni = 1;
    setPlataformaSel(plat);
    setMesesVenta(mIni);
    setDiasVenta(30);
    setNomClienteFinal(cuentaAnterior?.nombre_cliente_final || "");
    setTelClienteFinal(cuentaAnterior?.telefono_cliente_final || "");
    setCorreoClienteInv("");
    setNombrePerfilSpotify("");
    setPrecioQueMePagaRev(String(obtenerPrecioFijoRevendedor(plat, mIni)));
    setPrecioCobradoClienteFinal(String(obtenerPrecioSugeridoCliente(plat, mIni)));
    setModalNuevaVentaRev(true);
  };

  const cambiarMesesNuevaVenta = (cantMeses) => {
    const m = Math.max(1, Number(cantMeses || 1));
    const d = m === 12 ? 365 : m * 30;
    setMesesVenta(m);
    setDiasVenta(d);
    setPrecioQueMePagaRev(String(obtenerPrecioFijoRevendedor(plataformaSel, m)));
    setPrecioCobradoClienteFinal(String(obtenerPrecioSugeridoCliente(plataformaSel, m)));
  };

  const cambiarDiasNuevaVenta = (cantDias) => {
    const d = Math.max(1, Number(cantDias || 30));
    const mAprox = Math.max(1, Math.round(d / 30));
    setDiasVenta(d);
    setMesesVenta(mAprox);
    setPrecioQueMePagaRev(String(obtenerPrecioFijoRevendedor(plataformaSel, mAprox)));
    setPrecioCobradoClienteFinal(String(obtenerPrecioSugeridoCliente(plataformaSel, mAprox)));
  };

  const misVentas = useMemo(() => {
    if (!revendedor) return [];
    return suscripciones
      .filter((s) => !s.en_papelera && perteneceAlRevendedor(s, revendedor))
      .sort((a, b) => String(b.creado_en || "").localeCompare(String(a.creado_en || "")));
  }, [suscripciones, revendedor]);

  const cuentasSinPagarAlAdmin = misVentas.filter(esCobroPendienteRevendedor);
  const bloqueadoPorDeuda = cuentasSinPagarAlAdmin.length >= 3;

  const misVentasTarjetasTop = useMemo(() => {
    return misVentas.filter((s) => {
      const f = extraerFechaLocalISO(s.fecha_venta);
      if (filtroTarjetasRev === "hoy") return f === hoyISO;
      if (filtroTarjetasRev === "semana") return f >= lunesSemanaISO && f <= domingoSemanaISO;
      if (filtroTarjetasRev === "mes") return f.startsWith(hoyISO.slice(0, 7));
      return true;
    });
  }, [misVentas, filtroTarjetasRev, hoyISO, lunesSemanaISO, domingoSemanaISO]);

  const misVentasEstadisticas = useMemo(() => {
    return misVentas.filter((s) => {
      const f = extraerFechaLocalISO(s.fecha_venta);
      if (periodoEst === "dia" && f !== fechaDiaEst) return false;
      if (periodoEst === "semana" && (f < lunesSemanaISO || f > domingoSemanaISO)) return false;
      if (periodoEst === "mes" && !f.startsWith(mesEst)) return false;
      return true;
    });
  }, [misVentas, periodoEst, fechaDiaEst, lunesSemanaISO, domingoSemanaISO, mesEst]);

  const cobradoPeriodoTop = misVentasTarjetasTop.reduce(
    (acc, s) => acc + Number(s.precio_venta_revendedor || 0),
    0
  );
  const costoAdminPeriodoTop = misVentasTarjetasTop.reduce(
    (acc, s) => acc + Number(s.precio_venta || 0),
    0
  );
  const gananciaNetaPeriodoTop = cobradoPeriodoTop - costoAdminPeriodoTop;

  const gananciaHistoricaTotal = misVentas.reduce(
    (acc, s) => acc + (Number(s.precio_venta_revendedor || 0) - Number(s.precio_venta || 0)),
    0
  );
  const ajustesManualesBanca = movimientosRevendedor.reduce((acc, m) => acc + Number(m.monto || 0), 0);
  const saldoBilleteraRevendedor = gananciaHistoricaTotal + ajustesManualesBanca;
  const deudaPendienteAdmin = cuentasSinPagarAlAdmin.reduce(
    (acc, s) => acc + Number(s.precio_venta || 0),
    0
  );

  const etiquetaFiltroRev =
    filtroTarjetasRev === "hoy"
      ? "DE HOY"
      : filtroTarjetasRev === "semana"
      ? `LUN ${formatearFechaDMA(lunesSemanaISO).slice(0, 5)} - DOM ${formatearFechaDMA(domingoSemanaISO).slice(0, 5)}`
      : filtroTarjetasRev === "mes"
      ? "ESTE MES"
      : "HISTÓRICO";

  const serieRevBursatil = useMemo(() => {
    const mapa = {};
    misVentasEstadisticas.forEach((s) => {
      const f = extraerFechaLocalISO(s.fecha_venta);
      if (!mapa[f]) mapa[f] = { fecha: f, ventas: 0, ingreso: 0, ganancia: 0, esPrediccion: false };
      const cobro = Number(s.precio_venta_revendedor || 0);
      const costo = Number(s.precio_venta || 0);
      mapa[f].ventas += 1;
      mapa[f].ingreso += cobro > 0 ? cobro : costo;
      mapa[f].ganancia += cobro > 0 ? cobro - costo : 0;
    });

    const reales = Object.values(mapa)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .slice(-12);

    if (reales.length === 0) return [];

    const n = reales.length;
    const promGan = reales.reduce((a, b) => a + b.ganancia, 0) / n;
    const promIng = reales.reduce((a, b) => a + b.ingreso, 0) / n;
    const promVtas = Math.max(1, Math.round(reales.reduce((a, b) => a + b.ventas, 0) / n));

    let pendiente = 0;
    if (n >= 2) {
      pendiente = (reales[n - 1].ganancia - reales[Math.max(0, n - 3)].ganancia) / Math.min(3, n);
    }

    const ultFecha = reales[n - 1].fecha;
    const proyecciones = [1, 2, 3].map((d) => {
      const fFutura = sumarDiasBoliviaISO(d, ultFecha);
      const ganEst = Math.max(promGan * 0.6, promGan + pendiente * d * 0.45);
      const ingEst = Math.max(ganEst, promIng + pendiente * d * 0.5);
      return {
        fecha: fFutura,
        ventas: promVtas,
        ingreso: Number(ingEst.toFixed(2)),
        ganancia: Number(ganEst.toFixed(2)),
        esPrediccion: true
      };
    });

    return [...reales, ...proyecciones];
  }, [misVentasEstadisticas]);

  // Igual que la gráfica, solo suma ganancia si se anotó cuánto se cobró al cliente
  const previsionMensualRev = calcularPrevision30Dias(
    misVentas.map((s) => {
      const cobro = Number(s.precio_venta_revendedor || 0);
      return {
        fecha: extraerFechaLocalISO(s.fecha_venta),
        ganancia: cobro > 0 ? cobro - Number(s.precio_venta || 0) : 0
      };
    }),
    hoyISO
  );

  const puntosGrafica = serieRevBursatil.map((d, idx) => ({ ...d, idx }));

  const calcularDias = (fechaCorte) => diasHastaFecha(fechaCorte, hoyISO);

  // El revendedor solo renueva cuentas de matriz; las de proveedor las renueva el admin
  const puedeRenovarCuenta = (s) =>
    Boolean(s?.matriz_id) && s.estado === "Activa" && esRenovablePlataforma(s.plataforma);

  const venceHoyOManana = (s) => s.estado === "Activa" && [0, 1].includes(calcularDias(s.fecha_corte));
  // El aviso rojo de Ventas y Directorio es solo para las que se renuevan (ChatGPT y Prime no salen ahí)
  const seCortaPronto = (s) => venceHoyOManana(s) && esRenovablePlataforma(s.plataforma);
  // Renovaciones: todas las que vencen hoy o mañana, porque a todos los clientes se les avisa
  const misRenovaciones = misVentas.filter(venceHoyOManana);
  const cortesProximos = misVentas.filter(seCortaPronto).sort((a, b) => calcularDias(a.fecha_corte) - calcularDias(b.fecha_corte));

  // Cuentas vigentes que el admin cambió y el cliente todavía no sabe (columna de avisos_cambios.sql)
  const cambiosPorAvisar = misVentas.filter((s) => s.aviso_cambio && s.estado === "Activa" && calcularDias(s.fecha_corte) >= 0);

  const mensajeDeCambio = (s) => {
    const tipo = { clave: "contraseña", pin: "PIN o perfil", "clave,pin": "contraseña y PIN" }[s.aviso_cambio];
    const esInvitacion = s.tipo_cuenta === "Por Invitación" || /invitaci/i.test(s.plataforma || "");
    if (!tipo || esInvitacion) {
      return armarObjetoMensajeDeVenta(s, s.aviso_cambio === "reemplazo" ? "REEMPLAZO DE CUENTA" : "DATOS ACTUALIZADOS").completo;
    }
    return generarMensajeCambioCredencial(tipo, s.plataforma, s.correo_cuenta, s.password_cuenta, s.nombre_perfil, s.pin_perfil, revendedor.telefono, telSoporteAdmin,
      enlaceCodigo(s, matrices));
  };

  const copiarCambio = async (s) => {
    try {
      await navigator.clipboard.writeText(mensajeDeCambio(s));
      notificar("Mensaje copiado. Cuando lo envíes, toca \"Ya le avisé\".");
    } catch {
      notificar("No se pudo copiar el mensaje.", "error");
    }
  };

  const marcarCambioEnviado = async (s) => {
    const { error } = await supabase.from("suscripciones").update({ aviso_cambio: null })
      .eq("id", s.id).eq("aviso_cambio", s.aviso_cambio);
    if (error) return notificar("No se pudo quitar el aviso. Toca \"Ya le avisé\" en un momento.", "error");
    await recargarTodo(["suscripciones"]);
  };

  // Se lee la cuenta otra vez para no enviar una clave que ya cambió de nuevo
  const enviarCambio = async (s) => {
    const { data, error } = await supabase.from("suscripciones").select("*").eq("id", s.id).single();
    if (error || !data) return notificar("No se pudo leer la cuenta. Intenta otra vez.", "error");
    if (!data.aviso_cambio) {
      await recargarTodo(["suscripciones"]);
      return notificar("Ese cambio ya estaba avisado.");
    }
    enviarWhatsappDirecto(data.telefono_cliente_final, mensajeDeCambio(data));
    await marcarCambioEnviado(data);
  };

  const abrirRenovarRev = (s) => {
    if (bloqueadoPorDeuda) return notificar("⛔ Tienes 3 cuentas sin pagar al Admin.", "error");
    setSubRenovarRev(s);
    setMesesRenovarRev(1);
    setDiasRenovarRev(30);
    setPrecioBaseRenovarRev(String(obtenerPrecioFijoRevendedor(s.plataforma, 1)));
    setPrecioCobradoRenovarRev(String(s.precio_venta_revendedor || ""));
  };

  const renovacionesPendientes = misRenovaciones.filter((sub) => !sub.avisado_renovacion);
  const renovacionesVisibles = verRenovacionesAvisadas
    ? misRenovaciones.filter((sub) => sub.avisado_renovacion)
    : renovacionesPendientes;

  const abrirAvisoRenovacion = async (sub, dias) => {
    // Confirmar el estado más reciente antes de preparar otro mensaje.
    const { data, error } = await supabase.from("suscripciones").select("avisado_renovacion").eq("id", sub.id).single();
    if (error || !data) return notificar("No se pudo verificar si el cliente ya recibió el aviso.", "error");
    if (data.avisado_renovacion) {
      await recargarTodo(["suscripciones"]);
      return notificar("Este cliente ya está marcado como avisado.", "exito", false, true);
    }
    enviarWhatsappDirecto(sub.telefono_cliente_final, generarAvisoRenovacion(sub, dias, esRenovablePlataforma(sub.plataforma)));
  };

  const copiarAvisoRenovacion = async (sub, dias) => {
    try {
      await navigator.clipboard.writeText(generarAvisoRenovacion(sub, dias, esRenovablePlataforma(sub.plataforma)));
      notificar("Aviso copiado. Cuando lo envíes, toca \"Avisado\".");
    } catch {
      notificar("No se pudo copiar el aviso.", "error");
    }
  };

  const marcarAvisadoRevendedor = async (sub, estadoBool) => {
    const { error } = await supabase.from("suscripciones").update({ avisado_renovacion: estadoBool }).eq("id", sub.id).select("id").single();
    if (error) return notificar("No se pudo actualizar el aviso de renovación.", "error");
    await recargarTodo();
    notificar(estadoBool ? "✓ Marcado como avisado" : "Check de avisado quitado");
  };

  const ejecutarNoVaARenovarRevendedor = async (sub) => {
    if (sub.perfil_id) {
      await liberarPerfil(sub.perfil_id, sub.id);
    }
    await supabase.from("suscripciones").update({ estado: "No Renovo", perfil_id: null }).eq("id", sub.id);
    setConfirmarNoRenuevaRevId(null);
    await recargarTodo();
    notificar("Marcada como No va a renovar. Ya solo quedará en tu Directorio.");
  };

  const armarObjetoMensajeDeVenta = (s, titulo = null) => {
    const platLower = String(s.plataforma || "").toLowerCase();
    const esInv =
      s.tipo_cuenta === "Por Invitación" || platLower.includes("invitaci");
    const esSpotifyInv = platLower.includes("spotify") && esInv;
    const diasPlan = s.dias_totales || Number(s.meses_contratados || 1) * 30;

    const msg = generarMensajeEntrega(
      s.nombre_cliente_final || "Cliente",
      revendedor.telefono,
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
          diasTotales: diasPlan,
          fechaCorte: s.fecha_corte,
          precioVenta: Number(s.precio_venta_revendedor || s.precio_venta || 0),
          linkCodigo: enlaceCodigo(s, matrices)
        }
      ],
      "",
      titulo,
      true,
      telSoporteAdmin
    );
    msg.telefonoClienteFinal = s.telefono_cliente_final || "";
    return msg;
  };

  const registrarVentaRevendedor = async (e) => {
    e.preventDefault();
    if (bloqueadoPorDeuda) {
      return notificar("⛔ Tienes 3 cuentas sin pagar. Paga tus pendientes para sacar más.", "error");
    }
    if (!nomClienteFinal.trim() || !telClienteFinal.trim()) {
      return notificar("Completa el nombre y teléfono de tu cliente", "error");
    }
    if (precioQueMePagaRev === "" || Number(precioQueMePagaRev) < 0) {
      return notificar("Ingresa el precio que me pagas por esta venta", "error");
    }

    const cupoStock = encontrarCupoLibreParaPlataforma(plataformaSel);
    // Si no hay cupos disponibles en stock, el revendedor no puede sacar cuentas
    if (!cupoStock) {
      return notificar(
        `No hay cupos disponibles en ${plataformaSel}. No puedes sacar cuentas sin stock.`,
        "error"
      );
    }

    const cfgPlat = catalogoActivo.find((p) => coincidePlataforma(p.nombre, plataformaSel)) || {
      nombre: plataformaSel,
      pidePass: true
    };
    const esInvitacion = cfgPlat.pidePass === false || plataformaSel.toLowerCase().includes("invitaci");
    const esSpotifyInv = plataformaSel.toLowerCase().includes("spotify") && esInvitacion;

    setGuardandoVenta(true);
    try {
      const diasTotales = Math.max(1, Number(diasVenta || 30));
      const mesesContratados = Math.max(1, Number(mesesVenta || Math.round(diasTotales / 30)));
      const montoBaseParaAdmin = Number(precioQueMePagaRev);
      const montoCobradoCliente = Number(
        precioCobradoClienteFinal !== "" ? precioCobradoClienteFinal : montoBaseParaAdmin
      );
      const fechaCorte = sumarDiasBoliviaISO(diasTotales, hoyISO);

      const mat = cupoStock.matriz;
      const slot = cupoStock.perfil;
      const adminDueñoDeMatriz = mat.admin_propietario || "admin";
      const adminDueñoDelRevendedor = revendedor.admin_propietario || "admin";

      let correoCuentaFinal = mat.correo;
      let passCuentaFinal = mat.password || "";
      let perfilCuentaFinal = slot.nombre_perfil || "Perfil 1";
      let pinCuentaFinal = slot.pin || "";

      if (esSpotifyInv) {
        const linkMat =
          (String(mat.password || "").startsWith("http") ? mat.password.trim() : "") ||
          ((mat.notas || "").match(/https?:\/\/\S+/i)?.[0] || "");
        const dirMat =
          slot.pin ||
          ((mat.notas || "").match(/📍\s*Dirección:\s*(.+)/i)?.[1]?.trim() || "");
        correoCuentaFinal = correoClienteInv.trim() || mat.correo;
        passCuentaFinal = linkMat;
        perfilCuentaFinal = nombrePerfilSpotify.trim() || slot.nombre_perfil || "Perfil Spotify";
        pinCuentaFinal = dirMat;
      }

      const guardarCliente = () => supabase.from("clientes").upsert(
        [
          {
            telefono: telClienteFinal.trim(),
            nombre: `${nomClienteFinal.trim()} (Cliente de ${revendedor.nombre})`
          }
        ],
        { onConflict: "telefono", ignoreDuplicates: true }
      );

      const { data: nuevaSub, error: errSub } = await supabase
        .from("suscripciones")
        .insert([
          {
            admin_propietario: adminDueñoDelRevendedor,
            tipo_comprador: "revendedor",
            revendedor_id: revendedor.id,
            nombre_cliente: revendedor.nombre,
            telefono_cliente: revendedor.telefono,
            nombre_cliente_final: nomClienteFinal.trim(),
            telefono_cliente_final: telClienteFinal.trim(),
            precio_venta_revendedor: montoCobradoCliente,
            pagado_al_admin: false,
            plataforma: plataformaSel,
            tipo_cuenta: esInvitacion ? "Por Invitación" : "1 Dispositivo",
            origen: "stock",
            matriz_id: mat.id,
            perfil_id: slot.id,
            proveedor_id: mat.proveedor_id || null,
            nombre_proveedor: mat.nombre_proveedor || null,
            telefono_proveedor: mat.telefono_proveedor || null,
            correo_cuenta: correoCuentaFinal,
            password_cuenta: passCuentaFinal,
            nombre_perfil: perfilCuentaFinal,
            pin_perfil: pinCuentaFinal,
            costo_proveedor: 0,
            precio_venta: montoBaseParaAdmin,
            meses_contratados: mesesContratados,
            dias_totales: diasTotales,
            fecha_venta: hoyISO,
            fecha_corte: fechaCorte,
            estado: "Activa"
          }
        ])
        .select()
        .single();

      if (errSub) throw errSub;

      // Con la venta guardada ya se puede entregar. Lo demás se envía a la vez.
      const guardarAviso = () => supabase.from("notificaciones_sistema").insert([
        {
          admin_destino: adminDueñoDeMatriz,
          tipo: "venta_revendedor",
          titulo: `🛒 ${revendedor.nombre} vendió ${plataformaSel} (${diasTotales}d / ${mesesContratados}M)`,
          mensaje: `Cliente: ${nomClienteFinal.trim()} (${telClienteFinal.trim()}) · Cobrar a revendedor: Bs ${montoBaseParaAdmin.toFixed(2)}.`,
          revendedor_id: revendedor.id,
          nombre_revendedor: revendedor.nombre,
          suscripcion_id: nuevaSub.id,
          monto_cobrar: montoBaseParaAdmin,
          pagado: false
        }
      ]);

      const guardado = Promise.all([
        supabase.from("perfiles_matriz").update({ ocupado: true }).eq("id", slot.id),
        guardarCliente(),
        guardarAviso()
      ]);
      const msgObj = armarObjetoMensajeDeVenta(nuevaSub);
      setModalNuevaVentaRev(false);
      setMensajeModal(msgObj);
      const [perfilOcupado, , avisoGuardado] = await guardado;
      if (!avisoGuardado.error) avisarVentaTelegram(nuevaSub.id);
      await recargarTodo();
      if (perfilOcupado.error || avisoGuardado.error) {
        return notificar("La venta se guardó, pero falta confirmar un dato. Avisa a tu administrador y no la registres otra vez.", "error");
      }
      notificar("¡Venta registrada y mensaje listo para copiar!");
    } catch (err) {
      registrarErrorSistema("Venta de Revendedor", err.message, revendedor.nombre);
      notificar("Error al registrar venta: " + err.message, "error");
    } finally {
      setGuardandoVenta(false);
    }
  };

  const abrirModalEditarVentaDir = (s) => {
    setSubEditarRev(s);
    setNomEditDir(s.nombre_cliente_final || "");
    setTelEditDir(s.telefono_cliente_final || "");
    setPrecioCobroEditDir(String(s.precio_venta_revendedor ?? ""));
    setPrecioBaseEditDir(String(s.precio_venta ?? 0));
    setPinEditDir(s.pin_perfil || "");
  };

  const guardarEdicionVentaDir = async (e) => {
    e.preventDefault();
    if (!subEditarRev) return;
    try {
      const nuevoBase = Number(precioBaseEditDir || 0);
      const nuevoCobro = Number(precioCobroEditDir || 0);

      await supabase
        .from("suscripciones")
        .update({
          nombre_cliente_final: nomEditDir.trim(),
          telefono_cliente_final: telEditDir.trim(),
          precio_venta_revendedor: nuevoCobro,
          precio_venta: nuevoBase,
          pin_perfil: pinEditDir.trim()
        })
        .eq("id", subEditarRev.id);

      if (subEditarRev.perfil_id && pinEditDir.trim() !== (subEditarRev.pin_perfil || "")) {
        await supabase
          .from("perfiles_matriz")
          .update({ pin: pinEditDir.trim() })
          .eq("id", subEditarRev.perfil_id);
      }

      await supabase
        .from("notificaciones_sistema")
        .update({ monto_cobrar: nuevoBase })
        .eq("suscripcion_id", subEditarRev.id)
        .eq("pagado", false);

      setSubEditarRev(null);
      await recargarTodo();
      notificar("¡Venta actualizada!");
    } catch (err) {
      notificar("Error al editar: " + err.message, "error");
    }
  };

  const confirmarRenovacionPorRevendedor = async (e) => {
    e.preventDefault();
    if (bloqueadoPorDeuda) {
      return notificar("⛔ Tienes 3 cuentas pendientes de pago. Liquida para poder renovar.", "error");
    }
    if (!subRenovarRev) return;

    if (!puedeRenovarCuenta(subRenovarRev)) {
      return notificar(
        `Esta cuenta de ${subRenovarRev.plataforma} la renueva el administrador. Escríbele para renovarla.`,
        "error"
      );
    }

    setGuardandoRenovRev(true);
    try {
      const diasSumar = Math.max(1, Number(diasRenovarRev || 30));
      const mesesSumar = Math.max(1, Number(mesesRenovarRev || Math.round(diasSumar / 30)));
      const costoCobrarAlRev = Number(
        precioBaseRenovarRev !== ""
          ? precioBaseRenovarRev
          : obtenerPrecioFijoRevendedor(subRenovarRev.plataforma, mesesSumar)
      );
      const cobroAlClienteRenov = Number(
        precioCobradoRenovarRev !== ""
          ? precioCobradoRenovarRev
          : subRenovarRev.precio_venta_revendedor || 0
      );

      const fCorteLimpia = extraerFechaLocalISO(subRenovarRev.fecha_corte);
      const baseCorte = fCorteLimpia > hoyISO ? fCorteLimpia : hoyISO;
      const nuevaFechaCorte = sumarDiasBoliviaISO(diasSumar, baseCorte);

      const matAsociada = subRenovarRev.matriz_id
        ? matrices.find((m) => m.id === subRenovarRev.matriz_id)
        : null;
      const adminDestinoCobro =
        matAsociada?.admin_propietario || revendedor.admin_propietario || "admin";

      const { data: renovada, error } = await supabase
        .from("suscripciones")
        .update({
          fecha_corte: nuevaFechaCorte,
          fecha_venta: hoyISO,
          meses_contratados: mesesSumar,
          dias_totales: diasSumar,
          precio_venta: costoCobrarAlRev,
          precio_venta_revendedor: cobroAlClienteRenov,
          pagado_al_admin: false,
          avisado_renovacion: false,
          creado_en: new Date().toISOString(),
          estado: "Activa"
        })
        .eq("id", subRenovarRev.id)
        .select()
        .single();

      if (error) throw error;

      const msg = armarObjetoMensajeDeVenta(renovada || subRenovarRev, "RENOVACIÓN EXITOSA");
      setSubRenovarRev(null);
      setMensajeModal(msg);

      const { error: errorAviso } = await supabase.from("notificaciones_sistema").insert([
        {
          admin_destino: adminDestinoCobro,
          tipo: "venta_revendedor",
          titulo: `🔄 ${revendedor.nombre} renovó ${subRenovarRev.plataforma} (+${diasSumar}d)`,
          mensaje: `Cuenta: ${subRenovarRev.correo_cuenta} · Cliente: ${subRenovarRev.nombre_cliente_final || "S/N"} · Nuevo corte: ${formatearFechaDMA(nuevaFechaCorte)}. Cobrar: Bs ${costoCobrarAlRev.toFixed(2)}.`,
          revendedor_id: revendedor.id,
          nombre_revendedor: revendedor.nombre,
          suscripcion_id: subRenovarRev.id,
          monto_cobrar: costoCobrarAlRev,
          pagado: false
        }
      ]);

      if (!errorAviso) avisarVentaTelegram(subRenovarRev.id);
      await recargarTodo();
      notificar(`¡Renovación aplicada hasta el ${formatearFechaDMA(nuevaFechaCorte)}!`);
    } catch (err) {
      registrarErrorSistema("Renovación por Revendedor", err.message, revendedor.nombre);
      notificar("Error: " + err.message, "error");
    } finally {
      setGuardandoRenovRev(false);
    }
  };

  const registrarMovimientoPropio = async (e) => {
    e.preventDefault();
    const numBase = parseFloat(montoBanca);
    if (isNaN(numBase) || numBase === 0) {
      return notificar("Ingresa un monto numérico válido", "error");
    }
    const montoFinal =
      String(montoBanca).startsWith("-")
        ? -Math.abs(numBase)
        : String(montoBanca).startsWith("+")
        ? Math.abs(numBase)
        : tipoMovBanca === "gasto"
        ? -Math.abs(numBase)
        : Math.abs(numBase);

    const { error } = await supabase.from("movimientos_revendedor").insert([
      {
        revendedor_id: revendedor.id,
        tipo: montoFinal >= 0 ? "Ingreso Manual" : "Gasto / Retiro",
        monto: montoFinal,
        descripcion: descBanca || (montoFinal >= 0 ? "Ingreso manual" : "Gasto / Retiro")
      }
    ]);

    if (error) {
      registrarErrorSistema("Movimiento Billetera Revendedor", error.message, revendedor.nombre);
      return notificar("Error al guardar: " + error.message, "error");
    }

    setMontoBanca("");
    setDescBanca("");
    setModalAjusteBanca(false);
    await recargarTodo();
    notificar("¡Movimiento registrado en tu billetera!");
  };

  const guardarEdicionMovimientoRevendedor = async () => {
    if (!movEditandoRev) return;
    const num = parseFloat(movEditandoRev.monto);
    if (isNaN(num)) return notificar("Monto inválido", "error");

    const { error } = await supabase
      .from("movimientos_revendedor")
      .update({
        monto: num,
        tipo: num >= 0 ? "Ingreso Manual" : "Gasto / Retiro",
        descripcion: movEditandoRev.descripcion || ""
      })
      .eq("id", movEditandoRev.id);

    if (error) return notificar("Error al actualizar: " + error.message, "error");
    setMovEditandoRev(null);
    await recargarTodo();
    notificar("Gasto / movimiento actualizado y saldo recalculado");
  };

  const guardarNombreBilleteraRev = async () => {
    await supabase
      .from("revendedores")
      .update({ nombre_billetera: nombreBanca.trim() || "Mi Billetera" })
      .eq("id", revendedor.id);
    await recargarTodo();
    notificar("Nombre de tu billetera actualizado");
  };

  const ventasDirectorioFiltradas = useMemo(() => {
    return misVentas.filter((s) => {
      if (filtroDiaDirectorio) {
        const fVenta = extraerFechaLocalISO(s.fecha_venta);
        if (fVenta !== filtroDiaDirectorio) return false;
      }
      if (filtroPlataformaDir !== "Todas" && !coincidePlataforma(s.plataforma, filtroPlataformaDir)) {
        return false;
      }
      if (busqueda.trim()) {
        if (!coincideBusqueda(busqueda, [s.nombre_cliente_final, s.correo_cuenta, s.nombre_perfil, s.plataforma], [s.telefono_cliente_final])) return false;
      }
      return true;
    });
  }, [misVentas, filtroDiaDirectorio, filtroPlataformaDir, busqueda]);

  const cfgPlatVentaActual =
    catalogoActivo.find((p) => coincidePlataforma(p.nombre, plataformaSel)) || {
      nombre: plataformaSel,
      pidePass: true
    };
  const esInvVentaActual =
    cfgPlatVentaActual.pidePass === false || plataformaSel.toLowerCase().includes("invitaci");
  const esSpotifyInvVentaActual =
    plataformaSel.toLowerCase().includes("spotify") && esInvVentaActual;

  return (
    <div className="space-y-5">
      {bloqueadoPorDeuda && (
        <div className="bg-red-950/80 border border-red-500 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-6 h-6 text-red-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-white">
                ⛔ Límite alcanzado: Tienes {cuentasSinPagarAlAdmin.length} cuentas pendientes de pago (Bs {deudaPendienteAdmin.toFixed(2)})
              </h3>
              <p className="text-xs text-red-200">
                No puedes registrar nuevas ventas ni renovar hasta que el Administrador marque tus cuentas pendientes como pagadas.
              </p>
            </div>
          </div>
        </div>
      )}

      {revendedor.mostrar_bono_semanal && (
        <div className="bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-panel border border-amber-400 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-400 text-black flex items-center justify-center shrink-0">
              <Trophy className="w-7 h-7" />
            </div>
            <div>
              <span className="px-2.5 py-0.5 text-[11px] font-bold uppercase rounded-full bg-amber-400 text-black">
                🏆 Premio Semanal Activo
              </span>
              <h3 className="text-base sm:text-lg font-bold text-white mt-1">
                ¡Felicidades {revendedor.nombre}! Tienes un bono semanal asignado de{" "}
                <b className="text-amber-300">Bs {Number(revendedor.monto_bono_semanal || 0).toFixed(2)}</b>.
              </h3>
            </div>
          </div>
          <span
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              revendedor.bono_semanal_pagado
                ? "bg-accent text-black"
                : "bg-amber-950 text-amber-300 border border-amber-400"
            }`}
          >
            {revendedor.bono_semanal_pagado ? "✓ BONO PAGADO" : "⏳ PENDIENTE DE PAGO"}
          </span>
        </div>
      )}

      {(tabRev === "ventas" || tabRev === "directorio") && (
        <AvisosRevendedor
          cambios={cambiosPorAvisar}
          cortes={cortesProximos}
          calcularDias={calcularDias}
          copiarCambio={copiarCambio}
          enviarCambio={enviarCambio}
          marcarEnviado={marcarCambioEnviado}
          insistir={(s) => enviarWhatsappDirecto(s.telefono_cliente_final, generarAvisoRenovacion(s, calcularDias(s.fecha_corte)))}
          puedeRenovar={puedeRenovarCuenta}
          renovar={abrirRenovarRev}
        />
      )}

      <div className="v-top">
        <h1>{{ ventas: "¿Qué vendes hoy?", directorio: "Mi directorio", renovaciones: "Renovaciones", estadisticas: "Estadísticas" }[tabRev]}</h1>
        {tabRev === "ventas" && <small>Toca una plataforma para vender. Cuentas sin pagar: <b>{cuentasSinPagarAlAdmin.length} de 3</b> (Bs {deudaPendienteAdmin.toFixed(2)}).</small>}
      </div>
      {tabRev === "estadisticas" && (<>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-panel/90 px-4 py-2.5 rounded-2xl border border-edge-soft">
        <span className="text-xs text-gray-400 font-bold flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-accent" /> Mis métricas superiores mostrando:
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
              onClick={() => setFiltroTarjetasRev(op.id)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                filtroTarjetasRev === op.id
                  ? "bg-accent text-black border-accent"
                  : "bg-well text-gray-300 border-edge hover:border-accent/50"
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      <div className="v-tira grid grid-cols-2 sm:grid-cols-4">
        <div className="bg-panel border border-edge-soft rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-bold">Total Cobrado ({etiquetaFiltroRev})</p>
          <p className="text-2xl font-bold text-white mt-1">Bs {cobradoPeriodoTop.toFixed(2)}</p>
          <p className="text-[11px] text-gray-500">{misVentasTarjetasTop.length} venta(s) / renov.</p>
        </div>

        <div className="bg-panel border border-edge-soft rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-bold">Mi Costo Base ({etiquetaFiltroRev})</p>
          <p className="text-2xl font-bold text-orange-300 mt-1">Bs {costoAdminPeriodoTop.toFixed(2)}</p>
          <p className={`text-[11px] font-bold ${bloqueadoPorDeuda ? "text-red-400" : "text-amber-300"}`}>
            Sin pagar: {cuentasSinPagarAlAdmin.length}/3 máx (Bs {deudaPendienteAdmin.toFixed(0)})
          </p>
        </div>

        <div className="bg-panel border border-edge-soft rounded-2xl p-4">
          <p className="text-xs text-accent uppercase font-semibold">Mi Ganancia Neta ({etiquetaFiltroRev})</p>
          <p className={`text-2xl font-bold mt-1 ${gananciaNetaPeriodoTop >= 0 ? "text-accent" : "text-red-400"}`}>
            Bs {gananciaNetaPeriodoTop.toFixed(2)}
          </p>
          <p className="text-[11px] text-cyan-300 font-bold">
            Previsión 30d: Bs {previsionMensualRev.toFixed(0)}
          </p>
        </div>

        <div className="bg-panel border border-accent rounded-2xl p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs text-accent uppercase font-semibold">
              Saldo en {revendedor.nombre_billetera || "Mi Billetera"}
            </p>
            <p className="text-2xl font-bold text-white mt-1">Bs {saldoBilleteraRevendedor.toFixed(2)}</p>
          </div>
          <button
            type="button"
            onClick={() => setModalAjusteBanca(true)}
            className="mt-2 py-1.5 px-2.5 bg-accent hover:bg-accent-strong text-black font-bold rounded-lg text-xs cursor-pointer transition"
          >
            + Registrar Gasto / Ingreso
          </button>
        </div>
      </div>

      </>)}

      <div className="v-nav" role="navigation" aria-label="Secciones">
        <button
          type="button"
          onClick={() => setTabRev("ventas")}
          className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
            tabRev === "ventas" ? "bg-accent text-black" : "text-gray-300"
          }`}
        >
          <PlusCircle className="w-4 h-4" /> Ventas ({misVentas.length})
        </button>

        <button
          type="button"
          onClick={() => setTabRev("directorio")}
          className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
            tabRev === "directorio" ? "bg-accent text-black" : "text-gray-300"
          }`}
        >
          <FolderSearch className="w-4 h-4" /> Mi Directorio
        </button>

        <button
          type="button"
          onClick={() => setTabRev("renovaciones")}
          className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
            tabRev === "renovaciones" ? "bg-accent text-black" : "text-gray-300"
          }`}
        >
          <BellRing className="w-4 h-4" /> Renovaciones ({renovacionesPendientes.length})
        </button>

        <button
          type="button"
          onClick={() => setTabRev("estadisticas")}
          className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
            tabRev === "estadisticas" ? "bg-accent text-black" : "text-gray-300"
          }`}
        >
          <BarChart3 className="w-4 h-4" /> Estadísticas
        </button>
      </div>

      {/* PESTAÑA 1: VENTAS */}
      {tabRev === "ventas" && (
        <div className="space-y-5">
          <div className="space-y-4">
            <div>


              <div className="v-grid">
                {catalogoActivo.map((p) => {
                  const libres = contarCuposLibresPlataforma(p.nombre);
                  const precioRevPlat = obtenerPrecioFijoRevendedor(p.nombre, 1);

                  return (
                    <button
                      key={p.nombre}
                      type="button"
                      onClick={() => abrirModalNuevaVenta(p.nombre)}
                      className={`v-plat font-bold transition flex items-center cursor-pointer ${
                        libres > 0
                          ? "bg-panel hover:bg-accent text-white hover:text-black border-accent"
                          : "bg-well/70 text-gray-500 border-gray-800 opacity-70"
                      }`}
                    >
                      <LogoPlataforma nombre={p.nombre} />
                      <span>{p.nombre}</span>
                      <span className="text-[11px] opacity-80">Bs {precioRevPlat}</span>
                      {libres > 0 ? (
                        <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-accent text-black">
                          {libres} {libres === 1 ? "cupo" : "cupos"}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-gray-900 text-gray-500">
                          Sin cupos
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={bloqueadoPorDeuda}
              onClick={() => abrirModalNuevaVenta(null)}
              className="w-full md:w-auto px-7 py-4 bg-accent disabled:bg-gray-800 disabled:text-gray-500 text-black font-bold text-sm rounded-2xl shadow-glow flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <PlusCircle className="w-5 h-5" /> {bloqueadoPorDeuda ? "Bloqueado" : "+ Nueva Venta"}
            </button>
          </div>

          <div className="bg-panel border border-edge-soft rounded-2xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-accent uppercase">
              Últimas Ventas ({misVentas.length})
            </h3>

            {misVentas.length === 0 ? (
              <div className="text-center py-6 text-gray-400 text-xs">
                Aún no registraste ventas. Toca <b>+ Nueva Venta</b> para comenzar.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {misVentas.slice(0, 8).map((s) => {
                  const msgObj = armarObjetoMensajeDeVenta(s);
                  const diasPlan = s.dias_totales || Number(s.meses_contratados || 1) * 30;
                  const ganEsta = Number(s.precio_venta_revendedor || 0) - Number(s.precio_venta || 0);

                  return (
                    <div
                      key={s.id}
                      className={`border rounded-2xl p-3.5 flex flex-col justify-between gap-3 ${
                        seCortaPronto(s) ? "bg-red-950/40 border-red-500" : "bg-well border-edge-soft"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-accent/20 text-accent">
                              {s.plataforma}
                            </span>
                            <span className="text-[11px] text-gray-400 font-mono">
                              {formatearFechaDMA(s.fecha_venta)}
                            </span>
                          </div>
                          <span className="text-xs font-bold text-orange-300">
                            A cobrar: Bs {Number(s.precio_venta || 0).toFixed(2)}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-white">
                          Cliente: {s.nombre_cliente_final || "Sin nombre"} ·{" "}
                          <span className="text-accent font-mono">
                            {s.telefono_cliente_final || "S/N"}
                          </span>
                        </p>

                        <p className="text-xs text-gray-400 truncate font-mono">
                          {s.correo_cuenta}
                        </p>

                        <p className="text-xs text-gray-500">
                          Plan: {diasPlan}d · Vence: {formatearFechaDMA(s.fecha_corte)}
                          {Number(s.precio_venta_revendedor) > 0 && (
                            <span className="text-accent font-bold ml-2">
                              Ganancia: +Bs {ganEsta.toFixed(2)}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex gap-2 pt-2 border-t border-raised">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(msgObj.completo);
                            notificar("¡Mensaje de entrega copiado!");
                          }}
                          className="flex-1 py-2 px-2.5 bg-accent hover:bg-accent-strong text-black font-bold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copiar Mensaje
                        </button>
                        <button
                          type="button"
                          onClick={() => setMensajeModal(msgObj)}
                          className="py-2 px-3 bg-raised text-accent border border-accent/40 font-bold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Ver
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 2: MI DIRECTORIO */}
      {tabRev === "directorio" && (
        <div className="space-y-4">
          <div className="bg-panel border border-edge-soft rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-accent absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Buscar por cliente, teléfono, plataforma o correo..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full bg-well border border-edge rounded-xl pl-10 pr-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-[11px] text-accent font-bold block mb-0.5">
                  Filtrar por Día de Venta
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={filtroDiaDirectorio}
                    onChange={(e) => setFiltroDiaDirectorio(e.target.value)}
                    className="w-full bg-well border border-accent/60 rounded-xl px-2.5 py-1.5 text-xs text-white"
                  />
                  {filtroDiaDirectorio && (
                    <button
                      type="button"
                      onClick={() => setFiltroDiaDirectorio("")}
                      className="px-2 py-1.5 bg-gray-800 text-gray-200 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] text-gray-400 font-bold block mb-0.5">
                  Plataforma
                </label>
                <select
                  value={filtroPlataformaDir}
                  onChange={(e) => setFiltroPlataformaDir(e.target.value)}
                  className="w-full bg-well border border-edge rounded-xl px-2.5 py-1.5 text-xs text-white font-bold"
                >
                  <option value="Todas">Todas</option>
                  {catalogoActivo.map((p) => (
                    <option key={p.nombre} value={p.nombre}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {ventasDirectorioFiltradas.length === 0 ? (
              <div className="bg-panel border border-edge-soft rounded-2xl p-8 text-center text-gray-400 text-xs">
                <p>No hay cuentas que coincidan.</p>
                {(filtroDiaDirectorio || filtroPlataformaDir !== "Todas") && (
                  <button type="button" className="mt-3 px-3 py-2 bg-accent text-black font-bold rounded-xl cursor-pointer" onClick={() => {
                    setFiltroDiaDirectorio("");
                    setFiltroPlataformaDir("Todas");
                  }}>
                    Quitar fecha y plataforma{busqueda.trim() ? " y buscar en todas" : ""}
                  </button>
                )}
              </div>
            ) : (
              ventasDirectorioFiltradas.map((s) => {
                const dias = calcularDias(s.fecha_corte);
                const estaVencida = dias < 0 && s.estado === "Activa";
                const diasPlan = s.dias_totales || Number(s.meses_contratados || 1) * 30;
                const ganIndividual =
                  Number(s.precio_venta_revendedor || 0) - Number(s.precio_venta || 0);
                const puedeRenovarEsta = puedeRenovarCuenta(s);

                return (
                  <div
                    key={s.id}
                    className={`border rounded-2xl p-4 space-y-3 ${
                      estaVencida
                        ? "bg-gray-900/75 border-gray-700 opacity-75"
                        : seCortaPronto(s)
                        ? "bg-red-950/40 border-red-500"
                        : "bg-panel border-edge-soft"
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-accent/20 text-accent">
                            {s.plataforma}
                          </span>
                          <span className="text-xs text-gray-400 font-mono">
                            Venta: {formatearFechaDMA(s.fecha_venta)}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-800 text-gray-300">
                            ⏳ Plan: {diasPlan}d
                          </span>
                          {seCortaPronto(s) && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-red-600 text-white">
                              {dias === 0 ? "Se corta hoy" : "Se corta mañana"}
                            </span>
                          )}
                          {estaVencida && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-700 text-gray-200">
                              Vencida
                            </span>
                          )}
                          {s.estado === "No Renovo" && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gray-800 text-gray-400">
                              No renovó
                            </span>
                          )}
                          {esCobroPendienteRevendedor(s) ? (
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500 text-black">
                              ⏳ Por pagar: Bs {Number(s.precio_venta || 0).toFixed(2)}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-green-900/50 text-green-300">
                              ✓ Pagado
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-bold text-white pt-0.5">
                          {s.nombre_cliente_final || "Sin nombre"} —{" "}
                          <span className="text-accent font-mono">
                            {s.telefono_cliente_final || "S/N"}
                          </span>
                        </p>

                        <p className="text-xs text-gray-300 font-mono">
                          {s.correo_cuenta}
                          {s.password_cuenta && !String(s.password_cuenta).startsWith("http")
                            ? ` · ${s.password_cuenta}`
                            : ""}
                          {s.nombre_perfil &&
                          !String(s.plataforma || "").toLowerCase().includes("chat") &&
                          !String(s.plataforma || "").toLowerCase().includes("gpt")
                            ? ` · ${s.nombre_perfil}`
                            : ""}
                        </p>
                      </div>

                      <div className="text-right text-xs space-y-0.5">
                        <p className="text-gray-400">
                          Tu costo: <b className="text-orange-300">Bs {Number(s.precio_venta || 0).toFixed(2)}</b>
                        </p>
                        <p className="text-gray-400">
                          Cobrado: <b className="text-white">Bs {Number(s.precio_venta_revendedor || 0).toFixed(2)}</b>
                        </p>
                        {Number(s.precio_venta_revendedor) > 0 && (
                          <p className="text-accent font-bold">
                            Ganancia: +Bs {ganIndividual.toFixed(2)}
                          </p>
                        )}
                        <p className={`text-xs font-bold ${dias < 0 ? "text-gray-400" : dias <= 1 ? "text-orange-400" : "text-gray-400"}`}>
                          Corte: {formatearFechaDMA(s.fecha_corte)} ({dias < 0 ? `Venció hace ${Math.abs(dias)}d` : dias === 0 ? "Hoy" : `${dias}d`})
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-edge-soft">
                      <button
                        type="button"
                        onClick={() => {
                          const m = armarObjetoMensajeDeVenta(s);
                          navigator.clipboard.writeText(m.completo);
                          notificar("¡Mensaje copiado!");
                        }}
                        className="px-3 py-1.5 bg-accent text-black font-semibold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copiar Mensaje
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirModalEditarVentaDir(s)}
                        className="px-3 py-1.5 bg-raised text-white border border-accent/40 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-accent" /> Editar
                      </button>

                      {puedeRenovarEsta && (
                        <button
                          type="button"
                          onClick={() => abrirRenovarRev(s)}
                          className="px-3 py-1.5 bg-amber-400 text-black font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Renovar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: RENOVACIONES (SOLO HOY Y 1 DÍA + BOTÓN AVISADO + BOTÓN NO VA A RENOVAR) */}
      {tabRev === "renovaciones" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!verRenovacionesAvisadas} onClick={() => setVerRenovacionesAvisadas(false)}
              className="px-3 py-1.5 rounded-xl border border-edge text-xs aria-pressed:bg-accent aria-pressed:text-black">
              Por avisar ({renovacionesPendientes.length})
            </button>
            <button type="button" aria-pressed={verRenovacionesAvisadas} onClick={() => setVerRenovacionesAvisadas(true)}
              className="px-3 py-1.5 rounded-xl border border-edge text-xs aria-pressed:bg-accent aria-pressed:text-black">
              Avisadas ({misRenovaciones.length - renovacionesPendientes.length})
            </button>
          </div>
          {renovacionesVisibles.length === 0 ? (
            <div className="bg-panel border border-edge-soft rounded-2xl p-8 text-center text-gray-400 text-xs">
              {verRenovacionesAvisadas ? "No tienes renovaciones avisadas." : "No tienes avisos pendientes para hoy o mañana."}
            </div>
          ) : (
            renovacionesVisibles.map((s) => {
              const dias = calcularDias(s.fecha_corte);
              const textoDias = dias === 0 ? "¡Vence HOY!" : "Vence en 1 día";

              return (
                <div
                  key={s.id}
                  className="bg-panel border border-edge-soft rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <span className="px-2 py-0.5 text-xs font-bold rounded bg-accent/20 text-accent">
                        {s.plataforma}
                      </span>
                      <span className="ml-2 text-xs font-bold text-orange-400">{textoDias}</span>
                      {!esRenovablePlataforma(s.plataforma) && (
                        <span className="ml-2 text-xs text-gray-400">No se renueva · se vende cuenta nueva</span>
                      )}
                      <p className="font-bold text-white text-sm mt-1">
                        Cliente: {s.nombre_cliente_final || "Sin nombre anotado"} — 📞{" "}
                        {s.telefono_cliente_final || "Sin número"}
                      </p>
                      <p className="text-xs text-gray-400 font-mono">{s.correo_cuenta}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => marcarAvisadoRevendedor(s, !s.avisado_renovacion)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                          s.avisado_renovacion
                            ? "bg-emerald-500 text-black border-emerald-300"
                            : "bg-well text-gray-300 border-edge hover:border-emerald-400"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {s.avisado_renovacion ? "Avisado ✓" : "Avisado"}
                      </button>

                      {!s.avisado_renovacion && (
                        <button
                          type="button"
                          onClick={() => abrirAvisoRenovacion(s, dias)}
                          className="px-3 py-1.5 bg-accent text-black font-semibold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => copiarAvisoRenovacion(s, dias)}
                        className="px-3 py-1.5 bg-raised text-white border border-accent/40 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copiar aviso
                      </button>

                      {!esRenovablePlataforma(s.plataforma) ? (
                        <button
                          type="button"
                          onClick={() => bloqueadoPorDeuda
                            ? notificar("⛔ Tienes 3 cuentas sin pagar al Admin.", "error")
                            : abrirModalNuevaVenta(s.plataforma, s)}
                          className="px-3 py-1.5 bg-amber-400 text-black font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <PlusCircle className="w-3.5 h-3.5" /> Vender cuenta nueva
                        </button>
                      ) : puedeRenovarCuenta(s) ? (
                        <button
                          type="button"
                          onClick={() => abrirRenovarRev(s)}
                          className="px-3 py-1.5 bg-amber-400 text-black font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Renovar
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-400 border border-edge-soft">
                          La renueva el admin
                        </span>
                      )}
                    </div>
                  </div>

                  {esRenovablePlataforma(s.plataforma) && <div className="flex justify-end pt-2 border-t border-edge-soft">
                    {confirmarNoRenuevaRevId === s.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-red-300 font-bold">
                          ¿Quitar de renovaciones y dejar solo en Directorio?
                        </span>
                        <button
                          type="button"
                          onClick={() => ejecutarNoVaARenovarRevendedor(s)}
                          className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Sí
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmarNoRenuevaRevId(null)}
                          className="px-2.5 py-1 bg-gray-800 text-xs rounded-lg cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmarNoRenuevaRevId(s.id)}
                        className="px-3 py-1 bg-red-950/70 text-red-300 border border-red-800/50 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> No va a renovar
                      </button>
                    )}
                  </div>}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* PESTAÑA 4: ESTADÍSTICAS Y BANCA */}
      {tabRev === "estadisticas" && (
        <div className="space-y-5">
          <div className="bg-panel border border-edge-soft rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "dia", label: "Por Día" },
                { id: "semana", label: "Esta Semana (Lun - Dom)" },
                { id: "mes", label: "Por Mes" },
                { id: "todo", label: "Histórico" }
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setPeriodoEst(p.id);
                    setPuntoActivoIdx(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    periodoEst === p.id
                      ? "bg-accent text-black border-accent"
                      : "bg-well text-gray-300 border-edge"
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {periodoEst === "dia" && (
                <input
                  type="date"
                  value={fechaDiaEst}
                  onChange={(e) => setFechaDiaEst(e.target.value)}
                  className="bg-well border border-edge focus:border-accent/60 outline-none rounded-xl px-2.5 py-1 text-xs text-white"
                />
              )}
              {periodoEst === "mes" && (
                <input
                  type="month"
                  value={mesEst}
                  onChange={(e) => setMesEst(e.target.value)}
                  className="bg-well border border-edge focus:border-accent/60 outline-none rounded-xl px-2.5 py-1 text-xs text-white"
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={nombreBanca}
                onChange={(e) => setNombreBanca(e.target.value)}
                placeholder="Nombre de tu billetera"
                className="bg-well border border-edge rounded-xl px-3 py-1.5 text-xs text-white"
              />
              <button
                onClick={guardarNombreBilleteraRev}
                className="px-3 py-1.5 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
              >
                Renombrar Banca
              </button>
            </div>
          </div>

          <div className="bg-panel border border-edge-soft rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-accent uppercase flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Cómo voy
            </h3>

            <GraficaGanancia puntos={puntosGrafica} activo={puntoActivoIdx} onActivo={setPuntoActivoIdx} prevision30={previsionMensualRev} />
          </div>

          <div className="bg-panel border border-edge-soft rounded-2xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-accent uppercase flex items-center gap-2">
                <Wallet className="w-4 h-4" /> Gastos y Movimientos en {revendedor.nombre_billetera || "Mi Billetera"}
              </h3>
              <button
                type="button"
                onClick={() => setModalAjusteBanca(true)}
                className="px-3.5 py-1.5 bg-accent text-black font-semibold rounded-xl text-xs cursor-pointer"
              >
                + Nuevo Gasto / Ingreso
              </button>
            </div>

            {movimientosRevendedor.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">
                Aún no registraste gastos o ingresos extras en tu billetera.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {movimientosRevendedor.map((m) => {
                  const estaEditandoEste = movEditandoRev?.id === m.id;
                  return (
                    <div
                      key={m.id}
                      className="bg-well border border-edge-soft rounded-xl p-2.5 text-xs space-y-2"
                    >
                      {estaEditandoEste ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] text-gray-400">
                                Monto (Negativo - gasto, Positivo + ingreso)
                              </label>
                              <input
                                type="text"
                                value={movEditandoRev.monto}
                                onChange={(e) =>
                                  setMovEditandoRev({
                                    ...movEditandoRev,
                                    monto: limpiarMontoConSigno(e.target.value)
                                  })
                                }
                                className="w-full mt-0.5 bg-panel border border-edge focus:border-accent/60 outline-none rounded-lg p-1.5 text-white font-bold"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-gray-400">Descripción / Motivo</label>
                              <input
                                type="text"
                                value={movEditandoRev.descripcion || ""}
                                onChange={(e) =>
                                  setMovEditandoRev({
                                    ...movEditandoRev,
                                    descripcion: e.target.value
                                  })
                                }
                                className="w-full mt-0.5 bg-panel border border-edge rounded-lg p-1.5 text-white"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setMovEditandoRev(null)}
                              className="px-3 py-1 bg-gray-800 text-white rounded-lg font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={guardarEdicionMovimientoRevendedor}
                              className="px-3.5 py-1 bg-accent text-black rounded-lg font-bold cursor-pointer"
                            >
                              Guardar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-between items-center gap-2">
                          <div className="min-w-0">
                            <span className="font-bold text-white">{m.tipo}: </span>
                            <span className="text-gray-300">{m.descripcion}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`font-bold ${Number(m.monto) >= 0 ? "text-accent" : "text-red-400"}`}>
                              {Number(m.monto) >= 0 ? `+Bs ${Number(m.monto).toFixed(2)}` : `-Bs ${Math.abs(Number(m.monto)).toFixed(2)}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setMovEditandoRev(m)}
                              className="text-gray-400 hover:text-accent cursor-pointer"
                              title="Editar monto o motivo"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await supabase.from("movimientos_revendedor").delete().eq("id", m.id);
                                await recargarTodo();
                              }}
                              className="text-gray-500 hover:text-red-400 cursor-pointer"
                              title="Eliminar movimiento"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL NUEVA VENTA */}
      {modalNuevaVentaRev && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form
            onSubmit={registrarVentaRevendedor}
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-4 animate-modal"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-2.5">
              <h3 className="font-bold text-accent text-base">
                + Nueva Venta ({revendedor.nombre})
              </h3>
              <button type="button" onClick={() => setModalNuevaVentaRev(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs text-accent font-bold">Plataforma y Cupos Disponibles</label>
              <select
                value={plataformaSel}
                onChange={(e) => {
                  const nuevaPlat = e.target.value;
                  setPlataformaSel(nuevaPlat);
                  setPrecioQueMePagaRev(String(obtenerPrecioFijoRevendedor(nuevaPlat, mesesVenta)));
                  setPrecioCobradoClienteFinal(String(obtenerPrecioSugeridoCliente(nuevaPlat, mesesVenta)));
                }}
                className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-xs text-white font-bold"
              >
                {catalogoActivo.map((p) => {
                  const libres = contarCuposLibresPlataforma(p.nombre);
                  const precioRev = obtenerPrecioFijoRevendedor(p.nombre, 1);
                  return (
                    <option key={p.nombre} value={p.nombre}>
                      {p.nombre} — {libres > 0 ? `🟢 ${libres} cupos` : "0 cupos"} (Fijo Bs {precioRev})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="bg-well border border-edge-soft rounded-2xl p-3 space-y-2">
              <div className="flex gap-1">
                {[
                  { valor: 1, texto: "1M (30d)" },
                  { valor: 2, texto: "2M (60d)" },
                  { valor: 3, texto: "3M (90d)" },
                  { valor: 6, texto: "6M (180d)" },
                  { valor: 12, texto: "1A (365d)" }
                ].map((op) => (
                  <button
                    key={op.valor}
                    type="button"
                    onClick={() => cambiarMesesNuevaVenta(op.valor)}
                    className={`flex-1 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                      Number(mesesVenta) === op.valor
                        ? "bg-accent text-black border-accent"
                        : "bg-well text-gray-300 border-edge"
                    }`}
                  >
                    {op.texto}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-gray-400">Meses</label>
                  <input
                    type="number"
                    min="1"
                    value={mesesVenta}
                    onChange={(e) => cambiarMesesNuevaVenta(e.target.value)}
                    className="w-full mt-0.5 bg-well border border-edge rounded-lg p-1.5 text-xs text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-accent font-bold">Días</label>
                  <input
                    type="number"
                    min="1"
                    value={diasVenta}
                    onChange={(e) => cambiarDiasNuevaVenta(e.target.value)}
                    className="w-full mt-0.5 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-1.5 text-xs text-white text-center font-bold"
                  />
                </div>
              </div>
            </div>

            {esInvVentaActual && (
              <div className="bg-well border border-cyan-500/40 rounded-2xl p-3 space-y-2">
                <div>
                  <label className="text-xs text-cyan-300 font-bold">
                    {esSpotifyInvVentaActual ? "📧 Correo del Cliente Spotify *" : "📧 Correo de Activación *"}
                  </label>
                  <input
                    type="text"
                    placeholder="cliente@gmail.com"
                    value={correoClienteInv}
                    onChange={(e) => setCorreoClienteInv(e.target.value)}
                    className="w-full mt-1 bg-well border border-cyan-500/60 rounded-lg p-2 text-xs text-white"
                  />
                </div>
                {esSpotifyInvVentaActual && (
                  <div>
                    <label className="text-xs text-accent font-bold">
                      👤 Nombre del Perfil en Spotify *
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: Nombre del cliente o Perfil 1"
                      value={nombrePerfilSpotify}
                      onChange={(e) => setNombrePerfilSpotify(e.target.value)}
                      className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-gray-400">Nombre de tu Cliente *</label>
                <input
                  type="text"
                  placeholder="Nombre del cliente"
                  value={nomClienteFinal}
                  onChange={(e) => setNomClienteFinal(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Teléfono de tu Cliente *</label>
                <input
                  type="text"
                  placeholder="Ej: 77012345"
                  value={telClienteFinal}
                  onChange={(e) => setTelClienteFinal(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-amber-300 font-bold">
                  Precio Fijo que me pagas (Editable si hay descuento) *
                </label>
                <input
                  type="text"
                  value={precioQueMePagaRev}
                  onChange={(e) => setPrecioQueMePagaRev(limpiarMontoConSigno(e.target.value))}
                  className="w-full mt-1 bg-well border border-amber-400 rounded-xl p-2 text-xs text-amber-300 font-bold"
                />
              </div>
              <div>
                <label className="text-xs text-accent font-bold">
                  A cuánto se lo vendiste al cliente (Bs)
                </label>
                <input
                  type="text"
                  value={precioCobradoClienteFinal}
                  onChange={(e) => setPrecioCobradoClienteFinal(limpiarMontoConSigno(e.target.value))}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalNuevaVentaRev(false)}
                className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoVenta}
                className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer"
              >
                {guardandoVenta ? "Registrando..." : "Registrar y Generar Mensaje"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL EDITAR VENTA EN DIRECTORIO */}
      {subEditarRev && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={guardarEdicionVentaDir}
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-md w-full space-y-4 animate-modal"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-accent text-sm">
                Editar Venta — {subEditarRev.plataforma}
              </h3>
              <button type="button" onClick={() => setSubEditarRev(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs text-gray-400">Nombre Cliente</label>
                <input
                  type="text"
                  value={nomEditDir}
                  onChange={(e) => setNomEditDir(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Teléfono Cliente</label>
                <input
                  type="text"
                  value={telEditDir}
                  onChange={(e) => setTelEditDir(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-amber-300 font-bold">Precio a pagar (Bs)</label>
                <input
                  type="text"
                  value={precioBaseEditDir}
                  onChange={(e) => setPrecioBaseEditDir(limpiarMontoConSigno(e.target.value))}
                  className="w-full mt-1 bg-well border border-amber-400 rounded-xl p-2 text-xs text-amber-300 font-bold"
                />
              </div>
              <div>
                <label className="text-xs text-accent font-bold">Cobrado al Cliente (Bs)</label>
                <input
                  type="text"
                  value={precioCobroEditDir}
                  onChange={(e) => setPrecioCobroEditDir(limpiarMontoConSigno(e.target.value))}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                />
              </div>
            </div>

            {!String(subEditarRev.plataforma || "").toLowerCase().includes("chat") &&
              !String(subEditarRev.plataforma || "").toLowerCase().includes("gpt") && (
                <div>
                  <label className="text-xs text-accent font-bold">PIN / Dato</label>
                  <input
                    type="text"
                    value={pinEditDir}
                    onChange={(e) => setPinEditDir(e.target.value)}
                    className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-mono"
                  />
                </div>
              )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSubEditarRev(null)}
                className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer"
              >
                Guardar Cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL AJUSTE BANCA REVENDEDOR */}
      {modalAjusteBanca && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form
            onSubmit={registrarMovimientoPropio}
            className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-sm w-full space-y-4 animate-modal"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-accent text-sm flex items-center gap-2">
                <Wallet className="w-4 h-4" /> Ajustar Saldo en {revendedor.nombre_billetera || "Mi Billetera"}
              </h3>
              <button type="button" onClick={() => setModalAjusteBanca(false)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipoMovBanca("gasto")}
                className={`py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  tipoMovBanca === "gasto"
                    ? "bg-red-600 text-white border-red-400"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                ➖ Gasto / Retiro (-)
              </button>
              <button
                type="button"
                onClick={() => setTipoMovBanca("ingreso")}
                className={`py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  tipoMovBanca === "ingreso"
                    ? "bg-accent text-black border-accent"
                    : "bg-well text-gray-300 border-edge"
                }`}
              >
                ➕ Ingreso Extra (+)
              </button>
            </div>

            <div>
              <label className="text-xs text-gray-400">Monto (Bs)</label>
              <input
                type="text"
                autoComplete="off"
                placeholder={tipoMovBanca === "gasto" ? "Ej: 15 o -15" : "Ej: 20 o +20"}
                value={montoBanca}
                onChange={(e) => setMontoBanca(limpiarMontoConSigno(e.target.value))}
                className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2.5 text-sm text-white font-bold"
              />
            </div>

            <div>
              <label className="text-xs text-gray-400">Motivo / Descripción</label>
              <input
                type="text"
                placeholder="Ej: Soda, retiro o pago"
                value={descBanca}
                onChange={(e) => setDescBanca(e.target.value)}
                className="w-full mt-1 bg-well border border-edge rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalAjusteBanca(false)}
                className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL RENOVAR REVENDEDOR */}
      {subRenovarRev && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={confirmarRenovacionPorRevendedor}
            className="bg-panel border border-amber-400 rounded-2xl p-6 max-w-md w-full space-y-4 animate-modal"
          >
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-amber-400 text-base">
                Renovar {subRenovarRev.plataforma}
              </h3>
              <button type="button" onClick={() => setSubRenovarRev(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-1">
              {[
                { valor: 1, dias: 30, texto: "1M (30d)" },
                { valor: 2, dias: 60, texto: "2M (60d)" },
                { valor: 3, dias: 90, texto: "3M (90d)" },
                { valor: 6, dias: 180, texto: "6M (180d)" }
              ].map((op) => (
                <button
                  key={op.valor}
                  type="button"
                  onClick={() => {
                    setMesesRenovarRev(op.valor);
                    setDiasRenovarRev(op.dias);
                    setPrecioBaseRenovarRev(
                      String(obtenerPrecioFijoRevendedor(subRenovarRev.plataforma, op.valor))
                    );
                  }}
                  className={`flex-1 py-2 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                    Number(mesesRenovarRev) === op.valor
                      ? "bg-amber-400 text-black border-amber-400"
                      : "bg-well text-gray-300 border-edge"
                  }`}
                >
                  {op.texto}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-gray-400">Días</label>
                <input
                  type="number"
                  min="1"
                  value={diasRenovarRev}
                  onChange={(e) => {
                    const d = Math.max(1, Number(e.target.value || 30));
                    const mAprox = Math.max(1, Math.round(d / 30));
                    setDiasRenovarRev(d);
                    setMesesRenovarRev(mAprox);
                    setPrecioBaseRenovarRev(
                      String(obtenerPrecioFijoRevendedor(subRenovarRev.plataforma, mAprox))
                    );
                  }}
                  className="w-full mt-0.5 bg-well border border-edge rounded-xl p-2 text-xs text-white text-center font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] text-amber-300 font-bold">Precio a pagar (Bs)</label>
                <input
                  type="text"
                  value={precioBaseRenovarRev}
                  onChange={(e) => setPrecioBaseRenovarRev(limpiarMontoConSigno(e.target.value))}
                  className="w-full mt-0.5 bg-well border border-amber-400 rounded-xl p-2 text-xs text-amber-300 text-center font-bold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-accent font-bold">Cobrado al cliente (Bs)</label>
              <input
                type="text"
                placeholder="Precio cobrado al cliente (Bs)"
                value={precioCobradoRenovarRev}
                onChange={(e) => setPrecioCobradoRenovarRev(limpiarMontoConSigno(e.target.value))}
                className="w-full mt-0.5 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold text-center"
              />
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setSubRenovarRev(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoRenovRev} className="flex-1 py-2.5 bg-amber-400 text-black rounded-xl text-xs font-bold cursor-pointer">
                {guardandoRenovRev ? "Renovando..." : "Confirmar Renovación"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL MENSAJE PARA COPIAR / ENVIAR */}
      {mensajeModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-accent font-bold text-sm flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> Datos Listos para Entregar
              </h3>
              <button onClick={() => setMensajeModal(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              readOnly
              rows={10}
              value={mensajeModal.completo}
              className="w-full bg-well border border-edge rounded-2xl p-3 text-xs text-white font-mono"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(mensajeModal.completo);
                  notificar("¡Copiado!");
                }}
                className="py-3 bg-raised text-accent border border-accent/50 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Mensaje
              </button>
              <button
                onClick={() =>
                  enviarWhatsappDirecto(
                    mensajeModal.telefonoClienteFinal || "",
                    mensajeModal.completo
                  )
                }
                className="py-3 bg-accent text-black rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-glow"
              >
                <Send className="w-4 h-4" /> 📲 Enviar Pedido por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

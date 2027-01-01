"use client";
import React, { useState } from "react";
import { matrizVigente, diasHastaFecha,
  supabase,
  formatearFechaDMA,
  obtenerFechaBoliviaISO,
  sumarDiasBoliviaISO,
  extraerFechaLocalISO
} from "@/config";
import { esClienteDirecto, esRenovable } from "@/utils/renovables";
import { enlaceCodigo } from "@/utils/enlaceCodigo";
import { liberarPerfil } from "@/utils/perfiles";
import { generarAvisoRenovacion } from "@/utils/avisosRenovacion";
import { guardarRenovacion } from "@/utils/renovarSuscripcion";
import SelectorPerfilRevender from "@/components/SelectorPerfilRevender";
import { datosDelPerfil, perfilesParaRevender } from "@/utils/perfilRenovacion";
import { extraerDatosProveedor } from "@/utils/extractorProveedor";
import { coincideBusqueda } from "@/utils/telefonos";
import {
  generarMensajeRenovado,
  enviarWhatsappDirecto
} from "@/utils/mensajesMoss";
import {
  Copy,
  Check,
  RefreshCw,
  XCircle,
  X,
  Truck,
  Send,
  Layers,
  Search,
  ShoppingCart
} from "lucide-react";

export default function ModuloRenovaciones({
  suscripciones = [],
  matrices = [],
  proveedores = [],
  plataformasList = [],
  onVenderNueva,
  onBuscarEnDirectorio,
  recargarTodo,
  notificar
}) {
  const [subTab, setSubTab] = useState("por_avisar");
  const [busqueda, setBusqueda] = useState("");
  const [subRenovar, setSubRenovar] = useState(null);
  const [guardandoRenovacion, setGuardandoRenovacion] = useState(false);
  const [confirmandoNoRenuevaId, setConfirmandoNoRenuevaId] = useState(null);

  const [precioRenovacion, setPrecioRenovacion] = useState("");
  const [mesesRenovacion, setMesesRenovacion] = useState(1);
  const [origenRenovacion, setOrigenRenovacion] = useState("misma");
  const [nuevaMatrizId, setNuevaMatrizId] = useState("");
  const [perfilRevenderId, setPerfilRevenderId] = useState("");
  const [provIdRenov, setProvIdRenov] = useState("");
  const [textoProvRenov, setTextoProvRenov] = useState("");
  const [provCorreo, setProvCorreo] = useState("");
  const [provPass, setProvPass] = useState("");
  const [provPerfil, setProvPerfil] = useState("");
  const [provPin, setProvPin] = useState("");
  const [costoProv, setCostoProv] = useState("0");
  const [mensajeRenovado, setMensajeRenovado] = useState(null);

  const hoyISO = obtenerFechaBoliviaISO();

  const calcularDias = (fechaCorte) => diasHastaFecha(fechaCorte, hoyISO);

  const estaActiva = (estado) =>
    !estado || String(estado).trim().toLowerCase() === "activa";

  const subsActivasDirectas = suscripciones.filter(
    (s) => !s.en_papelera && estaActiva(s.estado) && esClienteDirecto(s)
  );
  // ChatGPT, Prime y las no renovables también se avisan; para seguir se vende una cuenta nueva
  const seRenueva = (s) => esRenovable(s.plataforma, plataformasList);

  const subsPorVencer = subsActivasDirectas
    .filter((s) => {
      const d = calcularDias(s.fecha_corte);
      return d === 0 || d === 1;
    });

  const subsProveedorPorRenovar = subsActivasDirectas.filter((s) => {
    if (!s.fecha_renovacion_proveedor || !seRenueva(s)) return false;
    const fProv = extraerFechaLocalISO(s.fecha_renovacion_proveedor);
    const fCorte = extraerFechaLocalISO(s.fecha_corte);
    if (fProv >= fCorte) return false;
    const d = calcularDias(fProv);
    return d === 0 || d === 1;
  });

  const listaPorAvisar = subsPorVencer.filter((s) => !s.avisado_renovacion);
  const listaAvisados = subsPorVencer.filter((s) => s.avisado_renovacion);

  const avanzarCicloProveedor = async (sub, mesesAgregar = null) => {
    const intervalo = Number(mesesAgregar || sub.cada_cuantos_meses_avisar_prov || 1);
    const fProvLimpia = extraerFechaLocalISO(sub.fecha_renovacion_proveedor);
    const baseFecha = fProvLimpia > hoyISO ? fProvLimpia : hoyISO;
    const nuevaFechaProv = sumarDiasBoliviaISO(intervalo * 30, baseFecha);
    const nuevosMesesPagados = Number(sub.meses_pagados_proveedor || 1) + intervalo;

    await supabase
      .from("suscripciones")
      .update({
        meses_pagados_proveedor: nuevosMesesPagados,
        fecha_renovacion_proveedor:
          nuevaFechaProv > extraerFechaLocalISO(sub.fecha_corte)
            ? extraerFechaLocalISO(sub.fecha_corte)
            : nuevaFechaProv
      })
      .eq("id", sub.id);

    await recargarTodo();
    notificar(
      `¡Ciclo de proveedor avanzado +${intervalo}M! Próximo aviso: ${formatearFechaDMA(nuevaFechaProv)}`
    );
  };

  const marcarComoAvisado = async (sub, estadoBool) => {
    const { error } = await supabase.from("suscripciones").update({ avisado_renovacion: estadoBool }).eq("id", sub.id).select("id").single();
    if (error) return notificar("No se pudo actualizar el aviso de renovación.", "error");
    await recargarTodo();
    notificar(estadoBool ? "✓ Marcado como avisado" : "Check de avisado quitado");
  };

  const ejecutarNoVaARenovar = async (sub) => {
    const quedoLibre = await liberarPerfil(sub.perfil_id, sub.id);
    await supabase.from("suscripciones").update({ estado: "No Renovo", perfil_id: null }).eq("id", sub.id);
    setConfirmandoNoRenuevaId(null);
    await recargarTodo();
    notificar(
      sub.perfil_id && !quedoLibre
        ? "Cliente dado de baja. El perfil sigue ocupado por otro cliente."
        : "Perfil liberado. Ya solo quedará en el Directorio."
    );
  };


  // Cuenta conseguida de un proveedor (no de una matriz propia) y no es un Fíe
  const esCuentaDeProveedor = (s) =>
    Boolean(s) && !s.matriz_id && s.origen !== "stock" && s.origen !== "revendida" && s.pagado_al_admin !== false;

  const opcionesRevender = subRenovar
    ? perfilesParaRevender(subRenovar, matrices, suscripciones, matrizVigente)
    : [];

  const abrirModalRenovar = (sub) => {
    const matricesLibresMismaPlat = matrices.filter(
      (m) =>
        !m.en_papelera &&
        m.estado === "Activa" &&
        m.plataforma === sub.plataforma &&
        matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
    );
    setSubRenovar(sub);
    setPrecioRenovacion(sub.precio_venta);
    setMesesRenovacion(1);
    setOrigenRenovacion("misma");
    setPerfilRevenderId("");
    setNuevaMatrizId(matricesLibresMismaPlat[0]?.id || "");
    setProvIdRenov(sub.proveedor_id || proveedores[0]?.id || "");
    setTextoProvRenov("");
    setProvCorreo("");
    setProvPass("");
    setProvPerfil(sub.nombre_perfil || "1 Dispositivo");
    setProvPin("");
    setCostoProv(esCuentaDeProveedor(sub) ? String(sub.costo_proveedor ?? "0") : "0");
  };

  const confirmarRenovacion = async (e) => {
    e.preventDefault();
    if (!subRenovar || guardandoRenovacion) return;
    const diasSumar = Number(mesesRenovacion) === 12 ? 365 : Number(mesesRenovacion) * 30;
    const fCorteLimpia = extraerFechaLocalISO(subRenovar.fecha_corte);
    const baseFecha = fCorteLimpia > hoyISO ? fCorteLimpia : hoyISO;
    const nuevaFechaCorte = sumarDiasBoliviaISO(diasSumar, baseFecha);

    let datosUpdate = {
      precio_venta: Number(precioRenovacion),
      meses_contratados: Number(mesesRenovacion),
      dias_totales: diasSumar,
      fecha_venta: hoyISO,
      fecha_corte: nuevaFechaCorte,
      creado_en: new Date().toISOString(),
      avisado_renovacion: false,
      estado: "Activa"
    };

    if (origenRenovacion === "otra_matriz") {
      const mat = matrices.find((m) => m.id === nuevaMatrizId);
      if (!mat) return notificar("Selecciona una matriz de Stock con cupos libres", "error");
      const libres = (mat.perfiles_matriz || [])
        .filter((p) => !p.ocupado && !p.caido)
        .sort((a, b) => a.numero_slot - b.numero_slot);
      const slot = libres[0];
      if (!slot) return notificar("Esa matriz no tiene perfiles libres", "error");
      datosUpdate = { ...datosUpdate, ...datosDelPerfil(subRenovar, mat, slot, "stock") };
    } else if (origenRenovacion === "revender") {
      const elegida = opcionesRevender.find((o) => o.perfil.id === perfilRevenderId) || opcionesRevender[0];
      if (!elegida) return notificar("No hay perfiles para revender de esta plataforma", "error");
      datosUpdate = { ...datosUpdate, ...datosDelPerfil(subRenovar, elegida.matriz, elegida.perfil, "revendida") };
    } else if (origenRenovacion === "misma" && esCuentaDeProveedor(subRenovar)) {
      datosUpdate = { ...datosUpdate, costo_proveedor: Number(costoProv || 0) };
    } else if (origenRenovacion === "proveedor") {
      if (!provCorreo.trim()) return notificar("Ingresa el correo de la cuenta del proveedor", "error");
      const provObj = proveedores.find((p) => p.id === (provIdRenov || proveedores[0]?.id));
      datosUpdate = {
        ...datosUpdate,
        origen: "proveedor",
        matriz_id: null,
        perfil_id: null,
        proveedor_id: provObj ? provObj.id : null,
        nombre_proveedor: provObj ? provObj.nombre : "Proveedor Externo",
        telefono_proveedor: provObj ? provObj.telefono : "",
        correo_cuenta: provCorreo.trim(),
        password_cuenta: provPass.trim(),
        nombre_perfil: provPerfil.trim() || "1 Dispositivo",
        costo_proveedor: Number(costoProv || 0)
      };
    }

    setGuardandoRenovacion(true);
    try {
      const { renovada, errorBanco } = await guardarRenovacion(subRenovar, datosUpdate, {
        compartirPerfil: origenRenovacion === "revender"
      });

      setSubRenovar(null);
      if (!errorBanco) setMensajeRenovado(generarMensajeRenovado(
        renovada, origenRenovacion !== "misma", enlaceCodigo(renovada, matrices)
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

  const bandejas = [
    { id: "por_avisar", etiqueta: "Por avisar", cuentas: listaPorAvisar },
    { id: "avisados", etiqueta: "Avisados", cuentas: listaAvisados },
    { id: "proveedores_largos", etiqueta: "Pagos a proveedores", cuentas: subsProveedorPorRenovar }
  ];
  const bandeja = bandejas.find((item) => item.id === subTab);
  const viendoProveedores = subTab === "proveedores_largos";
  const consulta = busqueda.trim();
  const listaMostrar = bandeja.cuentas.filter((s) =>
    coincideBusqueda(consulta, [s.nombre_cliente, s.plataforma, s.correo_cuenta, s.nombre_proveedor], [s.telefono_cliente]));
  const grupos = [0, 1].map((dias) => ({
    dias,
    titulo: dias === 0 ? "Hoy" : "Mañana",
    fecha: sumarDiasBoliviaISO(dias, hoyISO),
    cuentas: listaMostrar.filter((s) =>
      calcularDias(viendoProveedores ? s.fecha_renovacion_proveedor : s.fecha_corte) === dias)
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <nav aria-label="Bandejas de renovaciones" className="flex flex-wrap gap-2">
          {bandejas.map(({ id, etiqueta, cuentas }) => (
            <button
              key={id}
              type="button"
              aria-pressed={subTab === id}
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                subTab === id ? "border-accent bg-accent text-black" : "border-edge bg-panel text-gray-300 hover:bg-raised"
              }`}
            >
              {etiqueta}
              <span className={`rounded-md px-1.5 py-0.5 tabular-nums ${subTab === id ? "bg-black/15" : "bg-well text-gray-300"}`}>
                {cuentas.length}
              </span>
            </button>
          ))}
        </nav>

        <label className="flex w-full items-center gap-2 rounded-xl border border-edge bg-well px-3 focus-within:border-accent/60 sm:w-72">
          <Search className="w-4 h-4 shrink-0 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar renovaciones"
            placeholder="Cliente, teléfono, plataforma o correo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full min-w-0 bg-transparent py-2.5 text-xs text-white outline-none"
          />
        </label>
      </div>

      {listaMostrar.length === 0 ? (
        <div className="rounded-2xl border border-edge-soft bg-panel p-8 text-center text-sm text-gray-400">
          {consulta ? (
            <>
              <p>Aquí solo se busca entre tus clientes de hoy y mañana.</p>
              <button type="button" onClick={() => onBuscarEnDirectorio?.(consulta)}
                className="mt-3 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-black cursor-pointer">
                Buscar “{consulta}” en todo el Directorio
              </button>
            </>
          ) : viendoProveedores
            ? "No hay pagos a proveedores para hoy o mañana."
            : subTab === "avisados" ? "Aún no marcaste clientes como avisados para hoy o mañana."
              : "No hay clientes pendientes de avisar para hoy o mañana."}
        </div>
      ) : grupos.filter((grupo) => grupo.cuentas.length > 0).map(({ dias, titulo, fecha, cuentas }) => (
        <section key={fecha} aria-labelledby={`renovaciones-${fecha}`} className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-edge-soft pb-2">
            <h2 id={`renovaciones-${fecha}`} className="text-sm font-bold text-white">{titulo}</h2>
            <span className="text-xs text-gray-400">{formatearFechaDMA(fecha)}</span>
            <span className="ml-auto text-xs font-semibold text-gray-300">
              {cuentas.length} {viendoProveedores ? (cuentas.length === 1 ? "pago" : "pagos") : (cuentas.length === 1 ? "cliente" : "clientes")}
            </span>
          </div>

          {cuentas.map((s) => {
            if (viendoProveedores) {
              return (
                <article key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge bg-panel p-4">
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-semibold text-white">{s.nombre_proveedor || "Proveedor externo"}</h3>
                    <p className="break-words text-xs text-gray-300">{s.plataforma} · {s.nombre_cliente}</p>
                    <p className="break-all font-mono text-xs text-gray-300">{s.correo_cuenta}</p>
                    <p className="text-xs text-gray-400">
                      Plan de {s.dias_totales || Number(s.meses_contratados || 1) * 30} días · Cliente vence el {formatearFechaDMA(s.fecha_corte)}
                    </p>
                    <p className="text-xs text-amber-300">
                      Meses pagados al proveedor: {s.meses_pagados_proveedor || 1}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => avanzarCicloProveedor(s, 1)}
                      className="rounded-xl bg-accent px-3 py-2 text-xs font-bold text-black cursor-pointer">
                      Registrar pago +1 mes
                    </button>
                    <button type="button" onClick={() => avanzarCicloProveedor(s, 3)}
                      className="rounded-xl border border-edge bg-raised px-3 py-2 text-xs font-semibold text-gray-200 cursor-pointer">
                      Registrar pago +3 meses
                    </button>
                  </div>
                </article>
              );
            }

            const matriz = matrices.find((m) => m.id === s.matriz_id);
            const telefono = s.telefono_cliente;
            return (
              <article key={s.id} className="space-y-3 rounded-2xl border border-edge-soft bg-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h3 className="break-words text-sm font-bold text-white">{s.nombre_cliente || "Cliente sin nombre"}</h3>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-semibold text-accent">{s.plataforma}</span>
                      {telefono && <span className="font-mono text-gray-300">{telefono}</span>}
                      {!seRenueva(s) && <span className="rounded-md border border-edge px-1.5 py-0.5 text-gray-300">No se renueva · cuenta nueva</span>}
                      {s.avisado_renovacion && <span className="text-emerald-300">Avisado</span>}
                    </p>
                    <p className="break-all text-xs text-gray-300">
                      <span className="font-mono">{s.correo_cuenta || "Sin correo"}</span>
                      {s.nombre_perfil && ` · ${s.nombre_perfil}`}
                    </p>
                    {matriz ? (
                      <p className="flex flex-wrap items-center gap-1 break-all text-xs text-cyan-300">
                        <Layers className="w-3.5 h-3.5" /> Matriz: <span className="font-mono">{matriz.correo}</span>
                        <span>· Vence el {formatearFechaDMA(matriz.fecha_corte_matriz)}</span>
                      </p>
                    ) : s.origen === "proveedor" && (
                      <p className="flex items-center gap-1 text-xs text-amber-300">
                        <Truck className="w-3.5 h-3.5" /> Proveedor: {s.nombre_proveedor || "Externo"}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(generarAvisoRenovacion(s, dias, seRenueva(s)));
                        notificar("Aviso de renovación copiado");
                      } catch {
                        notificar("No se pudo copiar el aviso de renovación.", "error");
                      }
                    }} className="flex items-center gap-1 rounded-xl border border-edge bg-raised px-3 py-1.5 text-xs font-semibold text-gray-200 cursor-pointer">
                      <Copy className="w-3.5 h-3.5" /> Copiar aviso
                    </button>
                    <button type="button" onClick={() => enviarWhatsappDirecto(telefono, generarAvisoRenovacion(s, dias, seRenueva(s)))}
                      className="flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-black cursor-pointer">
                      <Send className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-edge-soft pt-2">
                  <button type="button" onClick={() => marcarComoAvisado(s, !s.avisado_renovacion)}
                    className="flex items-center gap-1 rounded-xl border border-edge px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-raised cursor-pointer">
                    <Check className="w-3.5 h-3.5" /> {s.avisado_renovacion ? "Desmarcar aviso" : "Marcar avisado"}
                  </button>
                  {seRenueva(s) ? (
                    <button type="button" onClick={() => abrirModalRenovar(s)}
                      className="flex items-center gap-1 rounded-xl border border-accent/40 bg-raised px-3 py-1.5 text-xs font-semibold text-accent cursor-pointer">
                      <RefreshCw className="w-3.5 h-3.5" /> Renovar
                    </button>
                  ) : (
                    <button type="button" onClick={() => onVenderNueva?.(s)}
                      className="flex items-center gap-1 rounded-xl border border-accent/40 bg-raised px-3 py-1.5 text-xs font-semibold text-accent cursor-pointer">
                      <ShoppingCart className="w-3.5 h-3.5" /> Vender cuenta nueva
                    </button>
                  )}
                  {!seRenueva(s) ? null : confirmandoNoRenuevaId === s.id ? (
                    <div className="ml-auto flex gap-1.5">
                      <button type="button" onClick={() => ejecutarNoVaARenovar(s)} className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white cursor-pointer">Sí, liberar</button>
                      <button type="button" onClick={() => setConfirmandoNoRenuevaId(null)} className="rounded-lg bg-gray-800 px-2.5 py-1 text-xs cursor-pointer">Cancelar</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setConfirmandoNoRenuevaId(s.id)}
                      className="ml-auto flex items-center gap-1 rounded-xl border border-red-900/60 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-950/70 cursor-pointer">
                      <XCircle className="w-3.5 h-3.5" /> No renueva
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ))}

      {subRenovar && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form onSubmit={confirmarRenovacion} className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center border-b border-edge-soft pb-2">
              <h3 className="font-bold text-accent">Renovar {subRenovar.plataforma} — {subRenovar.nombre_cliente}</h3>
              <button type="button" disabled={guardandoRenovacion} onClick={() => setSubRenovar(null)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "misma", label: "Misma Cuenta" },
                { id: "otra_matriz", label: "📦 Stock (Otra)" },
                { id: "revender", label: "🔁 Revender perfil" },
                { id: "proveedor", label: "🚚 Proveedor" }
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setOrigenRenovacion(op.id)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    origenRenovacion === op.id
                      ? "bg-accent text-black border-accent"
                      : "bg-well text-gray-300 border-edge"
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>

            {origenRenovacion === "misma" && (
              <div className="bg-well border border-edge-soft rounded-xl p-3 text-xs text-gray-300">
                Se mantendrá en la cuenta actual: <b className="text-white font-mono">{subRenovar.correo_cuenta}</b> ({subRenovar.nombre_perfil}).
              </div>
            )}

            {origenRenovacion === "otra_matriz" && (
              <div className="bg-well border border-accent/50 rounded-xl p-3 space-y-2">
                <label className="text-xs font-bold text-accent">Selecciona Matriz de Stock con cupo libre:</label>
                <select
                  value={nuevaMatrizId}
                  onChange={(e) => setNuevaMatrizId(e.target.value)}
                  className="w-full bg-panel border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                >
                  <option value="">-- Selecciona Matriz --</option>
                  {matrices
                    .filter(
                      (m) =>
                        !m.en_papelera &&
                        m.estado === "Activa" &&
                        matrizVigente(m) &&
(m.perfiles_matriz || []).some((p) => !p.ocupado && !p.caido)
                    )
                    .map((m) => {
                      const libres = (m.perfiles_matriz || []).filter((p) => !p.ocupado && !p.caido);
                      return (
                        <option key={m.id} value={m.id}>
                          {m.plataforma} — {m.correo} ({libres.length} libres)
                        </option>
                      );
                    })}
                </select>
              </div>
            )}

            {origenRenovacion === "revender" && (
              <SelectorPerfilRevender
                opciones={opcionesRevender}
                valor={perfilRevenderId}
                onCambiar={setPerfilRevenderId}
                hoyISO={hoyISO}
              />
            )}

            {origenRenovacion === "proveedor" && (
              <div className="bg-well border border-amber-400/60 rounded-xl p-3 space-y-2.5">
                <select
                  value={provIdRenov || proveedores[0]?.id || ""}
                  onChange={(e) => setProvIdRenov(e.target.value)}
                  className="w-full bg-panel border border-edge rounded-xl p-2 text-xs text-white"
                >
                  {proveedores.map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre} — 📞 {p.telefono}</option>
                  ))}
                </select>

                <textarea
                  rows={2}
                  placeholder="Pegar mensaje del proveedor para extraer datos..."
                  value={textoProvRenov}
                  onChange={(e) => {
                    setTextoProvRenov(e.target.value);
                    const ext = extraerDatosProveedor(e.target.value);
                    if (ext.correo) setProvCorreo(ext.correo);
                    if (ext.password) setProvPass(ext.password);
                    if (ext.perfil) setProvPerfil(ext.perfil);
                    if (ext.pin) setProvPin(ext.pin);
                  }}
                  className="w-full bg-panel border border-edge-soft rounded-lg p-2 text-xs text-white"
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nuevo Correo *"
                    value={provCorreo}
                    onChange={(e) => setProvCorreo(e.target.value)}
                    className="bg-panel border border-amber-400 rounded-lg p-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Nueva Clave"
                    value={provPass}
                    onChange={(e) => setProvPass(e.target.value)}
                    className="bg-panel border border-amber-400 rounded-lg p-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Perfil"
                    value={provPerfil}
                    onChange={(e) => setProvPerfil(e.target.value)}
                    className="bg-panel border border-edge rounded-lg p-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {(origenRenovacion === "proveedor" ||
              (origenRenovacion === "misma" && esCuentaDeProveedor(subRenovar))) && (
              <div>
                <label className="text-xs text-orange-300 font-bold">
                  Costo de la renovación al proveedor (Bs)
                  {subRenovar.nombre_proveedor && origenRenovacion === "misma"
                    ? ` · ${subRenovar.nombre_proveedor}`
                    : ""}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={costoProv}
                  onChange={(e) => setCostoProv(e.target.value)}
                  className="w-full mt-1 bg-well border border-orange-500/60 focus:border-orange-400 outline-none rounded-xl p-2 text-white font-bold text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-accent font-bold">Precio Cobrado (Bs)</label>
                <input
                  type="number"
                  step="0.01"
                  value={precioRenovacion}
                  onChange={(e) => setPrecioRenovacion(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-white font-bold text-xs"
                  placeholder="Precio Bs"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Duración</label>
                <select
                  value={mesesRenovacion}
                  onChange={(e) => setMesesRenovacion(e.target.value)}
                  className="w-full mt-1 bg-well border border-edge rounded-xl p-2 text-white text-xs"
                >
                  <option value={1}>1 Mes (+30d)</option>
                  <option value={2}>2 Meses (+60d)</option>
                  <option value={3}>3 Meses (+90d)</option>
                  <option value={6}>6 Meses (+180d)</option>
                  <option value={12}>1 Año (+365d)</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" disabled={guardandoRenovacion} onClick={() => setSubRenovar(null)} className="flex-1 py-2.5 bg-gray-800 rounded-xl text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" disabled={guardandoRenovacion} className="flex-1 py-2.5 bg-accent text-black rounded-xl text-xs font-semibold cursor-pointer">
                {guardandoRenovacion ? "Guardando..." : "Confirmar Renovación"}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* MENSAJE DE RENOVACIÓN */}
      {mensajeRenovado && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-accent font-bold text-base flex items-center gap-2">
                <Check className="w-5 h-5" /> Renovación lista · {mensajeRenovado.cliente}
              </h3>
              <button type="button" onClick={() => setMensajeRenovado(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea readOnly rows={8} value={mensajeRenovado.completo} className="w-full bg-well border border-edge rounded-2xl p-3 text-xs text-gray-200 font-mono" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(mensajeRenovado.completo);
                  notificar("¡Mensaje copiado!");
                }}
                className="py-3 bg-raised text-accent border border-accent/50 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copiar Mensaje
              </button>
              <button
                type="button"
                onClick={() => enviarWhatsappDirecto(mensajeRenovado.telefono, mensajeRenovado.completo)}
                className="py-3 bg-accent text-black rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-glow"
              >
                <Send className="w-4 h-4" /> 📲 Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

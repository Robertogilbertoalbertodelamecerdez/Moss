"use client";
import { coincideBusquedaTelefono } from "@/utils/telefonos";
import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Copy,
  CornerDownLeft,
  User,
  Layers,
  Users,
  Zap,
  BellRing,
  AlertTriangle,
  Wallet
} from "lucide-react";
import { diasHastaFecha, formatearFechaDMA } from "@/config";

// Quita tildes y pasa a minúsculas para buscar sin importar cómo se escribió
const normalizar = (txt) =>
  String(txt ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const contiene = (campos, q) => campos.some((c) => normalizar(c).includes(q));

function EtiquetaDias({ dias }) {
  if (dias === 999) return null;
  const clase =
    dias < 0
      ? "bg-red-500/15 text-red-300 border-red-500/30"
      : dias <= 3
        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
        : "bg-accent/10 text-accent border-accent/25";
  const texto = dias < 0 ? `Venció hace ${Math.abs(dias)}d` : dias === 0 ? "Vence hoy" : `${dias}d`;
  return <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${clase}`}>{texto}</span>;
}

/**
 * Paleta de comandos (Ctrl+K): busca en todo MOSS, copia accesos con un clic
 * y salta a cualquier sección sin usar el mouse.
 */
export default function PaletaComandos({
  abierta,
  onCerrar,
  suscripciones,
  matrices,
  revendedores,
  pendientes,
  acciones,
  onAbrirEn,
  notificar
}) {
  const [texto, setTexto] = useState("");
  const [indice, setIndice] = useState(0);
  const inputRef = useRef(null);
  const listaRef = useRef(null);
  const q = normalizar(useDeferredValue(texto));

  const copiar = async (valor, etiqueta) => {
    if (!valor) return notificar(`No hay ${etiqueta} guardado`, "error");
    try {
      await navigator.clipboard.writeText(String(valor));
      notificar(`${etiqueta} copiado`);
    } catch {
      notificar("No se pudo copiar", "error");
    }
  };

  const textoAcceso = (s) =>
    [
      `📺 ${s.plataforma || ""}`,
      s.correo_cuenta && `Correo: ${s.correo_cuenta}`,
      s.password_cuenta && `Contraseña: ${s.password_cuenta}`,
      s.nombre_perfil && `Perfil: ${s.nombre_perfil}`,
      s.pin_perfil && `PIN: ${s.pin_perfil}`,
      s.fecha_corte && `Vence: ${formatearFechaDMA(s.fecha_corte)}`
    ]
      .filter(Boolean)
      .join("\n");

  const items = useMemo(() => {
    const lista = [];

    // Acciones rápidas
    const accionesFiltradas = q
      ? acciones.filter((a) => contiene([a.label, a.palabras || ""], q))
      : acciones;
    accionesFiltradas.forEach((a) =>
      lista.push({ tipo: "accion", id: `a-${a.id}`, grupo: "Acciones", ...a })
    );

    if (!q) {
      // Sin texto: mostrar lo pendiente del día
      if (pendientes.porRenovar > 0)
        lista.push({
          tipo: "pendiente",
          id: "p-renovar",
          grupo: "Pendientes",
          label: `${pendientes.porRenovar} cuenta(s) por renovar o avisar`,
          Icono: BellRing,
          color: "text-orange-300",
          ejecutar: () => onAbrirEn("renovaciones")
        });
      if (pendientes.caidos > 0)
        lista.push({
          tipo: "pendiente",
          id: "p-caidos",
          grupo: "Pendientes",
          label: `${pendientes.caidos} cuenta(s) caída(s) por reemplazar`,
          Icono: AlertTriangle,
          color: "text-red-300",
          ejecutar: () => onAbrirEn("directorio")
        });
      if (pendientes.cobros > 0)
        lista.push({
          tipo: "pendiente",
          id: "p-cobros",
          grupo: "Pendientes",
          label: `${pendientes.cobros} cobro(s) pendiente(s)`,
          Icono: Wallet,
          color: "text-amber-300",
          ejecutar: pendientes.abrirCobros
        });
      return lista;
    }

    // Cuentas de clientes
    suscripciones
      .filter(
        (s) =>
          !s.en_papelera &&
          (coincideBusquedaTelefono(s.telefono_cliente, q) ||
          coincideBusquedaTelefono(s.telefono_cliente_final, q) ||
          contiene(
            [
              s.nombre_cliente,
              s.nombre_cliente_final,
              s.correo_cuenta,
              s.nombre_perfil,
              s.pin_perfil,
              s.plataforma,
              s.nombre_proveedor
            ],
            q
          ))
      )
      // Primero las activas y por vencer pronto; al final las vencidas o dadas de baja
      .map((s) => {
        const dias = diasHastaFecha(s.fecha_corte);
        const activa = !s.estado || String(s.estado).toLowerCase() === "activa";
        return { s, rango: [activa ? 0 : 1, dias < 0 ? 1 : 0, Math.abs(dias)] };
      })
      .sort((a, b) => a.rango[0] - b.rango[0] || a.rango[1] - b.rango[1] || a.rango[2] - b.rango[2])
      .map(({ s }) => s)
      .slice(0, 8)
      .forEach((s) =>
        lista.push({
          tipo: "cuenta",
          id: `s-${s.id}`,
          grupo: "Cuentas de clientes",
          sub: s,
          ejecutar: () => onAbrirEn("directorio", s.correo_cuenta || s.telefono_cliente || s.nombre_cliente)
        })
      );

    // Matrices
    matrices
      .filter((m) => !m.en_papelera && contiene([m.correo, m.plataforma, m.nombre_proveedor, m.notas], q))
      .slice(0, 5)
      .forEach((m) =>
        lista.push({
          tipo: "matriz",
          id: `m-${m.id}`,
          grupo: "Matrices (Stock)",
          mat: m,
          ejecutar: () => onAbrirEn("stock", m.correo || m.plataforma)
        })
      );

    // Revendedores
    revendedores
      .filter((r) => contiene([r.nombre, r.usuario], q) || coincideBusquedaTelefono(r.telefono, q))
      .slice(0, 4)
      .forEach((r) =>
        lista.push({
          tipo: "revendedor",
          id: `r-${r.id}`,
          grupo: "Revendedores",
          rev: r,
          ejecutar: () => onAbrirEn("directorio", r.nombre)
        })
      );

    return lista;
  }, [q, acciones, pendientes, suscripciones, matrices, revendedores, onAbrirEn]);

  const indiceSeguro = Math.min(indice, Math.max(0, items.length - 1));

  useEffect(() => {
    listaRef.current
      ?.querySelector(`[data-idx="${indiceSeguro}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [indiceSeguro]);

  if (!abierta) return null;

  const ejecutar = (item) => {
    if (!item) return;
    onCerrar();
    item.ejecutar?.();
  };

  const alTeclear = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndice((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndice((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[indiceSeguro];
      // Ctrl+Enter en una cuenta: copiar el acceso completo
      if ((e.ctrlKey || e.metaKey) && item?.tipo === "cuenta") {
        copiar(textoAcceso(item.sub), "Acceso completo");
        return;
      }
      ejecutar(item);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCerrar();
    }
  };

  let grupoAnterior = null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-start justify-center p-4 pt-[12vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div
        role="dialog"
        aria-label="Buscar en MOSS"
        className="w-full max-w-xl bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/60 overflow-hidden animate-modal"
      >
        <div className="flex items-center gap-2.5 px-4 border-b border-edge-soft">
          <Search className="w-4 h-4 text-accent shrink-0" />
          <input
            ref={inputRef}
            autoFocus
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setIndice(0);
            }}
            onKeyDown={alTeclear}
            placeholder="Busca cliente, teléfono, correo, PIN, matriz… o escribe una acción"
            className="flex-1 bg-transparent py-3.5 text-sm text-white outline-none placeholder:text-gray-500 focus:shadow-none"
            style={{ boxShadow: "none" }}
          />
          <kbd className="text-[10px] text-gray-500 border border-edge rounded px-1.5 py-0.5">Esc</kbd>
        </div>

        <div ref={listaRef} className="max-h-[60vh] overflow-y-auto p-2">
          {items.length === 0 && (
            <p className="text-center text-xs text-gray-500 py-8">Sin resultados para “{texto}”</p>
          )}

          {items.map((item, idx) => {
            const cabecera =
              item.grupo !== grupoAnterior ? (
                <p className="px-2.5 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                  {item.grupo}
                </p>
              ) : null;
            grupoAnterior = item.grupo;
            const activo = idx === indiceSeguro;
            const base = `w-full text-left flex items-center gap-3 px-2.5 py-2 rounded-lg cursor-pointer ${
              activo ? "bg-accent/10 ring-1 ring-accent/30" : "hover:bg-raised"
            }`;

            let contenido;
            if (item.tipo === "accion" || item.tipo === "pendiente") {
              const Icono = item.Icono || Zap;
              contenido = (
                <>
                  <Icono className={`w-4 h-4 shrink-0 ${item.color || "text-accent"}`} />
                  <span className="flex-1 text-sm text-gray-100">{item.label}</span>
                  {item.atajo && (
                    <kbd className="text-[10px] text-gray-500 border border-edge rounded px-1.5 py-0.5">
                      {item.atajo}
                    </kbd>
                  )}
                </>
              );
            } else if (item.tipo === "cuenta") {
              const s = item.sub;
              contenido = (
                <>
                  <User className="w-4 h-4 shrink-0 text-gray-400" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-white truncate">
                        {s.nombre_cliente_final || s.nombre_cliente || "Sin nombre"}
                      </span>
                      <span className="text-[10px] font-semibold text-accent shrink-0">{s.plataforma}</span>
                      <EtiquetaDias dias={diasHastaFecha(s.fecha_corte)} />
                    </div>
                    <p className="text-[11px] text-gray-400 truncate">
                      {s.correo_cuenta || "—"}
                      {s.nombre_perfil ? ` · ${s.nombre_perfil}` : ""}
                      {s.telefono_cliente ? ` · ${s.telefono_cliente}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {[
                      ["Correo", s.correo_cuenta],
                      ["Clave", s.password_cuenta],
                      ["PIN", s.pin_perfil]
                    ].map(([etq, val]) =>
                      val ? (
                        <span
                          key={etq}
                          role="button"
                          tabIndex={-1}
                          title={`Copiar ${etq.toLowerCase()}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            copiar(val, etq);
                          }}
                          className="px-1.5 py-1 rounded-md text-[10px] font-semibold text-gray-300 border border-edge hover:border-accent/50 hover:text-accent"
                        >
                          {etq}
                        </span>
                      ) : null
                    )}
                    <span
                      role="button"
                      tabIndex={-1}
                      title="Copiar acceso completo (Ctrl+Enter)"
                      onClick={(e) => {
                        e.stopPropagation();
                        copiar(textoAcceso(s), "Acceso completo");
                      }}
                      className="p-1 rounded-md text-accent border border-accent/30 hover:bg-accent/10"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </>
              );
            } else if (item.tipo === "matriz") {
              const m = item.mat;
              const libres = (m.perfiles_matriz || []).filter((p) => !p.ocupado && !p.caido).length;
              contenido = (
                <>
                  <Layers className="w-4 h-4 shrink-0 text-gray-400" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">{m.correo || "Sin correo"}</span>
                      <EtiquetaDias dias={diasHastaFecha(m.fecha_corte_matriz)} />
                    </div>
                    <p className="text-[11px] text-gray-400 truncate">
                      {m.plataforma} · {libres} libre(s){m.nombre_proveedor ? ` · ${m.nombre_proveedor}` : ""}
                    </p>
                  </div>
                </>
              );
            } else {
              const r = item.rev;
              contenido = (
                <>
                  <Users className="w-4 h-4 shrink-0 text-purple-300" />
                  <span className="flex-1 text-sm text-white truncate">{r.nombre}</span>
                  <span className="text-[11px] text-gray-400">{r.telefono}</span>
                </>
              );
            }

            return (
              <React.Fragment key={item.id}>
                {cabecera}
                <div
                  data-idx={idx}
                  className={base}
                  onMouseEnter={() => setIndice(idx)}
                  onClick={() => ejecutar(item)}
                >
                  {contenido}
                </div>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 border-t border-edge-soft text-[10px] text-gray-500">
          <span>
            <kbd className="border border-edge rounded px-1">↑</kbd> <kbd className="border border-edge rounded px-1">↓</kbd>{" "}
            moverse
          </span>
          <span className="flex items-center gap-1">
            <CornerDownLeft className="w-3 h-3" /> abrir
          </span>
          <span>
            <kbd className="border border-edge rounded px-1">Ctrl</kbd>+<CornerDownLeft className="inline w-3 h-3" /> copiar
            acceso
          </span>
          <span className="ml-auto">Alt+1…6 cambia de sección</span>
        </div>
      </div>
    </div>
  );
}

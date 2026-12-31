"use client";
import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export const claseCampo = "w-full mt-1.5 border px-3 py-2.5 text-sm outline-none";

const TONOS = {
  principal: "bg-accent hover:bg-accent-strong text-black",
  normal: "bg-well border border-edge text-gray-200",
  peligro: "bg-red-600 hover:bg-red-500 text-white",
  alerta: "bg-amber-400 hover:bg-amber-300 text-black"
};

export function Boton({ ayuda, tono = "normal", className = "", children, ...resto }) {
  return (
    <button type="button" data-ayuda={ayuda} {...resto}
      className={`px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${TONOS[tono]} ${className}`}>
      {children}
    </button>
  );
}

export function Campo({ ayuda, titulo, children }) {
  return (
    <label data-ayuda={ayuda} className="block text-sm font-semibold text-gray-300 rounded-2xl">
      {titulo}
      {children}
    </label>
  );
}

export function Filtros({ ayuda, valor, onCambio, opciones, etiqueta }) {
  return (
    <div data-ayuda={ayuda} role="group" aria-label={etiqueta} className="flex flex-wrap gap-2 rounded-2xl">
      {opciones.map(([id, texto]) => (
        <button key={id} type="button" aria-pressed={valor === id} onClick={() => onCambio(id)}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${valor === id ? "bg-accent text-black" : "bg-well border border-edge"}`}>
          {texto}
        </button>
      ))}
    </div>
  );
}

export function Etiqueta({ tono = "gris", children }) {
  const clase = {
    gris: "bg-gray-700 text-gray-200", rojo: "bg-red-600 text-black", ambar: "bg-amber-400 text-black", verde: "bg-accent text-black"
  }[tono];
  return <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${clase}`}>{children}</span>;
}

export function Panel({ titulo, detalle, accion, children }) {
  return (
    <section className="bg-panel border border-edge rounded-2xl p-5 space-y-4">
      {(titulo || accion) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl text-white">{titulo}</h2>
            {detalle && <p className="text-sm text-gray-400 mt-0.5">{detalle}</p>}
          </div>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function Vacio({ children }) {
  return <p className="py-8 text-center text-sm text-gray-400">{children}</p>;
}

export function Ventana({ titulo, onCerrar, onGuardar, children }) {
  const id = useId();
  const caja = useRef(null);
  const cerrar = useRef(onCerrar);
  useEffect(() => {
    cerrar.current = onCerrar;
  });
  useEffect(() => {
    const antes = document.activeElement;
    caja.current?.focus();
    const tecla = (e) => {
      // Si el tutorial está mostrando una explicación, Escape cierra primero esa
      if (e.key === "Escape" && !document.querySelector(".demo-globo")) cerrar.current();
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      antes?.focus?.();
    };
  }, []);
  const Caja = onGuardar ? "form" : "div";
  const enviar = onGuardar && ((e) => {
    e.preventDefault();
    onGuardar();
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-ventana>
      <Caja ref={caja} tabIndex={-1} onSubmit={enviar} role="dialog" aria-modal="true" aria-labelledby={id}
        className="bg-panel border border-edge rounded-2xl p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto space-y-4 outline-none animate-modal">
        <div className="flex items-start justify-between gap-3">
          <h2 id={id} className="text-xl text-white">{titulo}</h2>
          <button type="button" data-ayuda="cerrar" aria-label="Cerrar" onClick={onCerrar} className="p-1.5 rounded-full text-gray-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </Caja>
    </div>
  );
}

export function LogoMarca({ marca, tam = 40 }) {
  return (
    <span className={`demo-logo ${marca.logo ? "con-imagen" : ""}`} style={{ width: tam, height: tam, fontSize: tam * 0.42 }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- es una imagen local del visitante, no hay nada que optimizar */}
      {marca.logo ? <img src={marca.logo} alt="" /> : marca.nombre.trim().slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}

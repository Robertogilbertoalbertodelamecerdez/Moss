"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AYUDA } from "./ayuda";
import { Boton } from "./piezas";

const visible = (el) => el.getClientRects().length > 0;

// Todo lo explicable de la pantalla actual, sin repetir el mismo botón de cada fila
function elementos(raiz, { tab, primera }) {
  const buscar = (selector) => [...raiz.querySelectorAll(selector)].filter(visible);
  const ventana = [...raiz.querySelectorAll("[data-ventana]")].at(-1);
  const lista = ventana
    ? [...ventana.querySelectorAll("[data-ayuda]")].filter((el) => visible(el) && el.dataset.ayuda !== "cerrar")
    : [
        ...(primera ? buscar("header [data-ayuda]") : []),
        ...buscar(`nav [data-ayuda="tab-${tab}"]`),
        ...buscar("main [data-ayuda]")
      ];
  const vistas = new Set();
  return lista.filter((el) => !vistas.has(el.dataset.ayuda) && vistas.add(el.dataset.ayuda));
}

// Con el tutorial activo, tocar algo primero lo explica; "Probar" hace la acción de verdad.
export function useTutorial({ raizRef, tab, setTab, tabs }) {
  const [activo, setActivo] = useState(false);
  const [paso, setPaso] = useState(null); // { el, clave, recorrido, i, total }
  const [terminado, setTerminado] = useState(false);
  const dejarPasar = useRef(false);
  const espera = useRef(null);
  useEffect(() => () => clearTimeout(espera.current), []);

  const mostrar = useCallback((tabId, i) => {
    const lista = elementos(raizRef.current, { tab: tabId, primera: tabId === tabs[0] });
    const el = lista[i];
    if (!el) return false;
    setPaso({ el, clave: el.dataset.ayuda, recorrido: true, i, total: lista.length, tab: tabId });
    return true;
  }, [raizRef, tabs]);

  const irA = useCallback((tabId) => {
    setPaso(null);
    setTab(tabId);
    window.scrollTo({ top: 0 });
    clearTimeout(espera.current);
    // Espera a que se dibuje la pantalla nueva
    espera.current = setTimeout(() => mostrar(tabId, 0), 150);
  }, [mostrar, setTab]);

  const cerrarPaso = useCallback(() => setPaso(null), []);
  const cambiar = () => {
    clearTimeout(espera.current);
    setPaso(null);
    setTerminado(false);
    setActivo(!activo);
  };
  const recorrer = () => {
    setTerminado(false);
    setActivo(true);
    irA(tabs[0]);
  };
  const siguiente = () => {
    if (mostrar(paso.tab, paso.i + 1)) return;
    const proxima = tabs[tabs.indexOf(paso.tab) + 1];
    if (raizRef.current.querySelector("[data-ventana]")) return setPaso(null);
    if (proxima) return irA(proxima);
    setPaso(null);
    setTerminado(true);
  };
  const anterior = () => mostrar(paso.tab, paso.i - 1);
  const probar = () => {
    const { el } = paso;
    setPaso(null);
    const campo = el.matches("label") ? el.querySelector("input,select,textarea") : null;
    if (campo && campo.type !== "file") return campo.focus();
    const boton = campo || (el.matches("button,a") ? el : null);
    if (!boton) return;
    dejarPasar.current = true;
    boton.click();
    dejarPasar.current = false;
  };

  const interceptar = (e) => {
    if (!activo || dejarPasar.current) return;
    const el = e.target.closest?.("[data-ayuda]");
    if (!el) return;
    // Un campo que ya se está llenando no se vuelve a explicar
    if (e.type === "mousedown") {
      if (e.target.matches("select,input") && document.activeElement !== e.target) e.preventDefault();
      return;
    }
    if (e.target.matches("input,select,textarea") && document.activeElement === e.target && e.target.type !== "file") return;
    e.preventDefault();
    e.stopPropagation();
    setPaso({ el, clave: el.dataset.ayuda, recorrido: false, tab });
  };

  return {
    activo, paso, terminado, cambiar, recorrer, siguiente, anterior, probar, cerrarPaso, cerrarFin: () => setTerminado(false),
    eventos: { onClickCapture: interceptar, onMouseDownCapture: interceptar }
  };
}

const probable = (el) => el.matches("button,a,label");

export function GloboTutorial({ tutorial }) {
  const { paso, cerrarPaso } = tutorial;
  const [sitio, setSitio] = useState(null);
  const globo = useRef(null);
  const el = paso?.el;

  useEffect(() => {
    if (!el) return;
    const fijo = el.closest("nav,header,[data-ventana]");
    if (!fijo || fijo.matches("[data-ventana]")) el.scrollIntoView({ block: "center", behavior: "instant" });
    let vigente = true;
    const medir = () => {
      if (!vigente) return;
      if (!el.isConnected) return cerrarPaso();
      const r = el.getBoundingClientRect();
      const [w, h] = [document.documentElement.clientWidth, window.innerHeight];
      const ancho = Math.min(350, w - 24);
      const izquierda = Math.min(Math.max(12, r.left + r.width / 2 - ancho / 2), w - ancho - 12);
      const alto = globo.current?.offsetHeight || 230;
      const abajo = h - r.bottom - 24;
      const arriba = r.top - 24;
      // Debajo si cabe, si no encima; si no cabe en ningún lado, pegado al borde inferior
      const top = abajo >= alto ? r.bottom + 14 : arriba >= alto ? r.top - alto - 14 : h - alto - 12;
      setSitio({ foco: { left: r.left - 7, top: r.top - 7, width: r.width + 14, height: r.height + 14 }, globo: { left: izquierda, top, width: ancho } });
    };
    const cuadro = requestAnimationFrame(() => {
      medir();
      globo.current?.focus({ preventScroll: true });
      requestAnimationFrame(medir);
    });
    const tecla = (e) => e.key === "Escape" && cerrarPaso();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    document.addEventListener("keydown", tecla);
    return () => {
      vigente = false;
      cancelAnimationFrame(cuadro);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
      document.removeEventListener("keydown", tecla);
    };
  }, [el, cerrarPaso]);

  if (!paso) return null;
  const [titulo, texto] = AYUDA[paso.clave] || ["", ""];
  return (
    <>
      <div className="demo-foco" style={sitio?.foco || { display: "none" }} />
      <div ref={globo} tabIndex={-1} role="dialog" aria-label={`Tutorial: ${titulo}`} className="demo-globo outline-none space-y-3"
        style={sitio?.globo || { opacity: 0, left: 12, top: 12, width: 350, maxWidth: "calc(100vw - 24px)" }}>
        <h3 className="text-lg text-white">{titulo}</h3>
        <p className="text-sm text-gray-300 leading-relaxed" aria-live="polite">{texto}</p>
        <div className="flex flex-wrap items-center gap-2">
          {paso.recorrido ? (
            <>
              <Boton tono="principal" onClick={tutorial.siguiente}>Siguiente</Boton>
              {paso.i > 0 && <Boton onClick={tutorial.anterior}>Atrás</Boton>}
              <Boton onClick={cerrarPaso}>Salir</Boton>
              <span className="ml-auto text-xs text-gray-400 tabular-nums">{paso.i + 1} de {paso.total}</span>
            </>
          ) : (
            <>
              {probable(paso.el) && <Boton tono="principal" onClick={tutorial.probar}>Probar ahora</Boton>}
              <Boton onClick={cerrarPaso}>Entendido</Boton>
            </>
          )}
        </div>
      </div>
    </>
  );
}

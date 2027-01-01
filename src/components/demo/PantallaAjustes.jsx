"use client";
import React, { useState } from "react";
import { Check, ImagePlus, Plus, RotateCcw, Trash2 } from "lucide-react";
import LogoPlataforma from "@/components/LogoPlataforma";
import { crearDatos } from "./datos";
import { COLORES, prepararLogo } from "./marca";
import { Boton, Campo, claseCampo, LogoMarca, Panel } from "./piezas";

export function EditorMarca({ marca, setMarca, avisar }) {
  const subir = async (e) => {
    const campo = e.target;
    const archivo = campo.files?.[0];
    campo.value = "";
    if (!archivo) return;
    try {
      const logo = await prepararLogo(archivo);
      setMarca((m) => ({ ...m, logo }));
    } catch (error) {
      avisar(error.message);
    }
  };
  return (
    <div className="space-y-5">
      <Campo ayuda="aj-nombre" titulo="Nombre de tu negocio">
        <input value={marca.nombre} maxLength={30} onChange={(e) => setMarca((m) => ({ ...m, nombre: e.target.value }))} onFocus={(e) => e.target.select()} className={claseCampo} autoComplete="off" />
      </Campo>
      <div className="flex flex-wrap items-center gap-3">
        <LogoMarca marca={marca} tam={56} />
        <label data-ayuda="aj-logo" className="relative px-4 py-2 rounded-full border border-edge bg-well text-sm font-bold text-gray-200 inline-flex items-center gap-2 cursor-pointer focus-within:outline-2 focus-within:outline-accent">
          <ImagePlus className="w-4 h-4" /> {marca.logo ? "Cambiar logo" : "Subir logo"}
          <input type="file" accept="image/*" onChange={subir} className="sr-only" />
        </label>
        {marca.logo && (
          <Boton ayuda="aj-quitar-logo" onClick={() => setMarca((m) => ({ ...m, logo: "" }))}><Trash2 className="w-4 h-4" /> Quitar</Boton>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold text-gray-300">Color de tu marca</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <div data-ayuda="aj-color" role="group" aria-label="Color de tu marca" className="flex flex-wrap gap-2.5 rounded-full">
            {COLORES.map((c, i) => (
              <button key={c} type="button" aria-label={`Color ${i + 1}`} aria-pressed={marca.color === c} onClick={() => setMarca((m) => ({ ...m, color: c }))}
                className="w-9 h-9 rounded-full grid place-items-center text-[#fff] cursor-pointer" style={{ background: c }}>
                {marca.color === c && <Check className="w-4 h-4" />}
              </button>
            ))}
          </div>
          <label data-ayuda="aj-color-libre" className="flex items-center gap-2 text-sm font-semibold text-gray-300 rounded-full cursor-pointer">
            <input type="color" value={marca.color} onChange={(e) => setMarca((m) => ({ ...m, color: e.target.value }))} className="w-9 h-9 border cursor-pointer" /> Otro
          </label>
        </div>
      </div>
    </div>
  );
}

export function PantallaAjustes({ datos, setDatos, hoy, marca, setMarca, avisar }) {
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState(false);

  const agregar = (e) => {
    e.preventDefault();
    const nombre = nueva.trim();
    if (!nombre) return avisar("Escribe el nombre de la plataforma");
    if (datos.plataformas.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) return avisar("Esa plataforma ya está en tu lista");
    setDatos({ ...datos, plataformas: [...datos.plataformas, { nombre, precio: 20, cupos: 5 }] });
    setNueva("");
    avisar(`${nombre} agregada. Ponle su precio.`);
  };
  const cambiarPrecio = (nombre, precio) =>
    setDatos({ ...datos, plataformas: datos.plataformas.map((p) => (p.nombre === nombre ? { ...p, precio } : p)) });

  return (
    <>
      <Panel titulo="Tu marca" detalle="Los cambios se ven al instante.">
        <EditorMarca marca={marca} setMarca={setMarca} avisar={avisar} />
      </Panel>
      <Panel titulo="Plataformas y precios">
        <div className="grid sm:grid-cols-2 gap-x-8">
          {datos.plataformas.map((p) => (
            <div key={p.nombre} className="flex items-center gap-3 py-2">
              <LogoPlataforma nombre={p.nombre} />
              <span className="flex-1 min-w-0 font-bold text-white break-words">{p.nombre}</span>
              <label data-ayuda="aj-precio" className="flex items-center gap-2 text-sm text-gray-400 rounded-2xl">
                Bs <input type="number" min="0" step="0.01" aria-label={`Precio de ${p.nombre}`} value={p.precio}
                  onChange={(e) => cambiarPrecio(p.nombre, e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))} className="w-24 border px-3 py-2 text-sm" />
              </label>
            </div>
          ))}
        </div>
        <form onSubmit={agregar} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-52">
            <Campo ayuda="aj-nueva-plataforma" titulo="Agregar otra">
              <input value={nueva} onChange={(e) => setNueva(e.target.value)} maxLength={30} placeholder="Ej: Canva Pro" className={claseCampo} />
            </Campo>
          </div>
          <Boton ayuda="aj-agregar" type="submit" tono="principal" className="py-2.5"><Plus className="w-4 h-4" /> Agregar</Boton>
        </form>
      </Panel>
      <Panel titulo="Datos de la demo" detalle="Lo que pruebes no se guarda: al cerrar o recargar la página, la demo empieza de cero.">
        {confirmar ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            ¿Volver a los datos de ejemplo?
            <Boton tono="peligro" onClick={() => {
              setDatos(crearDatos(hoy));
              setConfirmar(false);
              avisar("Demo reiniciada");
            }}>Sí, reiniciar</Boton>
            <Boton onClick={() => setConfirmar(false)}>No</Boton>
          </div>
        ) : (
          <Boton ayuda="aj-reiniciar" onClick={() => setConfirmar(true)}><RotateCcw className="w-4 h-4" /> Reiniciar la demo</Boton>
        )}
      </Panel>
    </>
  );
}

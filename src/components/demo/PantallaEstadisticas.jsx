"use client";
import React, { useMemo, useState } from "react";
import GraficaGanancia from "@/components/GraficaGanancia";
import LogoPlataforma from "@/components/LogoPlataforma";
import { sumarDiasBoliviaISO } from "@/utils/fechas";
import { calcularPrevision30Dias } from "@/utils/prevision";
import { bs, resumen } from "./datos";
import { Filtros, Panel, Vacio } from "./piezas";

export default function PantallaEstadisticas({ datos, hoy }) {
  const [dias, setDias] = useState(30);
  const [activo, setActivo] = useState(null);
  const total = useMemo(() => resumen(datos, dias, hoy), [datos, dias, hoy]);
  const puntos = useMemo(() => {
    const diasConVentas = Math.max(1, total.porDia.filter((d) => d.ventas > 0).length);
    const promedio = (campo) => total[campo] / diasConVentas;
    const futuros = [1, 2, 3, 4].map((d) => ({
      fecha: sumarDiasBoliviaISO(d, hoy), ventas: 0, ingreso: promedio("ingreso"), ganancia: promedio("ganancia"), esPrediccion: true
    }));
    return [...total.porDia, ...futuros].map((p, idx) => ({ ...p, idx }));
  }, [total, hoy]);
  const prevision = useMemo(() => calcularPrevision30Dias(resumen(datos, 30, hoy).porDia, hoy), [datos, hoy]);
  const mayor = Math.max(1, ...total.porPlataforma.map((p) => p.ganancia));

  return (
    <>
      <Filtros ayuda="est-periodo" etiqueta="Periodo" valor={dias} opciones={[[7, "7 días"], [30, "30 días"]]}
        onCambio={(d) => {
          setDias(d);
          setActivo(null);
        }} />
      <div data-ayuda="est-resumen" className="v-tira grid grid-cols-2 sm:grid-cols-4">
        {[["Ventas", total.ventas], ["Cobrado", bs(total.ingreso)], ["Costo", bs(total.costo)], ["Ganancia", bs(total.ganancia)]].map(([t, v]) => (
          <div key={t} className="p-4">
            <p className="text-sm text-gray-400">{t}</p>
            <p className={`text-2xl font-extrabold tabular-nums ${t === "Ganancia" ? "text-accent" : "text-white"}`}>{v}</p>
          </div>
        ))}
      </div>
      <Panel titulo="Día por día">
        <div data-ayuda="est-grafica" className="rounded-2xl">
          <GraficaGanancia puntos={puntos} activo={activo} onActivo={setActivo} prevision30={prevision} />
        </div>
      </Panel>
      <Panel titulo="Ganancia por plataforma">
        <div data-ayuda="est-plataformas" className="space-y-4 rounded-2xl">
          {total.porPlataforma.length === 0 && <Vacio>Sin ventas en este periodo.</Vacio>}
          {total.porPlataforma.map((p) => (
            <div key={p.nombre} className="flex items-center gap-3">
              <LogoPlataforma nombre={p.nombre} />
              <div className="flex-1 min-w-0">
                <p className="flex justify-between gap-3 text-sm">
                  <span className="font-bold text-white">{p.nombre} <span className="font-normal text-gray-400">· {p.ventas} ventas</span></span>
                  <b className="text-white tabular-nums">{bs(p.ganancia)}</b>
                </p>
                <div className="mt-1.5 h-2 rounded-full bg-gray-800">
                  <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.max(2, (p.ganancia / mayor) * 100)}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

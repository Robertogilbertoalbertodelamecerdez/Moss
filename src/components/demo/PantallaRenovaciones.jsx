"use client";
import React, { useState } from "react";
import { BellRing, RefreshCw, UserX } from "lucide-react";
import LogoPlataforma from "@/components/LogoPlataforma";
import { diasHastaFecha, formatearFechaDMA } from "@/utils/fechas";
import { bs, enUso, mensajeAviso, mensajeRenovado, renovarVenta, sacarCliente } from "./datos";
import { Boton, Campo, claseCampo, Etiqueta, Filtros, Panel, Vacio, Ventana } from "./piezas";

const GRUPOS = {
  todos: () => true,
  vencidos: (d) => d < 0,
  hoy: (d) => d === 0,
  proximos: (d) => d > 0
};
const textoDias = (d) => (d < 0 ? `Venció hace ${-d} d` : d === 0 ? "Vence hoy" : d === 1 ? "Vence mañana" : `En ${d} días`);

export default function PantallaRenovaciones({ datos, setDatos, hoy, marca, avisar, setMensaje }) {
  const [filtro, setFiltro] = useState("todos");
  const [renovando, setRenovando] = useState(null);
  const [form, setForm] = useState({ dias: "30", precio: "" });
  const [porSacar, setPorSacar] = useState(null);

  const porVencer = datos.ventas.filter(enUso).map((v) => ({ ...v, faltan: diasHastaFecha(v.corte, hoy) }))
    .filter((v) => v.faltan <= 7).sort((a, b) => a.faltan - b.faltan);
  const lista = porVencer.filter((v) => GRUPOS[filtro](v.faltan));
  const cuantos = (g) => porVencer.filter((v) => GRUPOS[g](v.faltan)).length;

  const guardar = () => {
    const [dias, precio] = [Number(form.dias), Number(form.precio)];
    if (!Number.isInteger(dias) || dias < 1 || dias > 730) return avisar("Pon entre 1 y 730 días");
    if (form.precio === "" || !(precio >= 0)) return avisar("Pon un monto válido");
    const hecho = renovarVenta(datos, renovando.id, { dias, precio }, hoy);
    setDatos(hecho.datos);
    setRenovando(null);
    setMensaje({ titulo: "Renovación guardada", texto: mensajeRenovado(marca.nombre, hecho.venta) });
  };
  const sacar = (v) => {
    setDatos(sacarCliente(datos, v.id));
    setPorSacar(null);
    avisar(`Perfil liberado. ${v.cliente} pasó al historial.`);
  };

  return (
    <>
      <Filtros ayuda="ren-filtro" etiqueta="Vencimientos" valor={filtro} onCambio={setFiltro}
        opciones={[["todos", `Todos (${cuantos("todos")})`], ["vencidos", `Vencidos (${cuantos("vencidos")})`], ["hoy", `Hoy (${cuantos("hoy")})`], ["proximos", `Próximos 7 días (${cuantos("proximos")})`]]} />
      <Panel titulo="Por renovar" detalle="Primero los más urgentes.">
        <div>
          {lista.length === 0 && <Vacio>No hay nadie en esta lista.</Vacio>}
          {lista.map((v) => (
            <div key={v.id} className="demo-fila">
              <div className="flex items-center gap-3 min-w-0">
                <LogoPlataforma nombre={v.plataforma} />
                <div className="min-w-0">
                  <p className="font-bold text-white flex flex-wrap items-center gap-2">
                    {v.cliente} <Etiqueta tono={v.faltan < 0 ? "rojo" : v.faltan <= 1 ? "ambar" : "gris"}>{textoDias(v.faltan)}</Etiqueta>
                  </p>
                  <p className="text-sm text-gray-400">{v.plataforma} · {bs(v.precio)} · {formatearFechaDMA(v.corte)}</p>
                </div>
              </div>
              {porSacar === v.id ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  ¿Liberar su perfil?
                  <Boton tono="peligro" onClick={() => sacar(v)}>Sí, liberar</Boton>
                  <Boton onClick={() => setPorSacar(null)}>No</Boton>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Boton ayuda="ren-avisar" onClick={() => setMensaje({ titulo: "Aviso de vencimiento", texto: mensajeAviso(marca.nombre, v, hoy) })}><BellRing className="w-4 h-4" /> Avisar</Boton>
                  <Boton ayuda="ren-renovar" tono="principal" onClick={() => {
                    setForm({ dias: String(v.dias), precio: String(v.precio) });
                    setRenovando(v);
                  }}><RefreshCw className="w-4 h-4" /> Renovar</Boton>
                  <Boton ayuda="ren-no" onClick={() => setPorSacar(v.id)}><UserX className="w-4 h-4" /> No renueva</Boton>
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>
      {renovando && (
        <Ventana titulo={`Renovar a ${renovando.cliente}`} onCerrar={() => setRenovando(null)} onGuardar={guardar}>
          <div className="grid grid-cols-2 gap-4">
            <Campo ayuda="ren-dias" titulo="Días a sumar"><input type="number" min="1" value={form.dias} onChange={(e) => setForm({ ...form, dias: e.target.value })} className={claseCampo} /></Campo>
            <Campo ayuda="ren-monto" titulo="Monto (Bs)"><input type="number" min="0" step="0.01" value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} className={claseCampo} /></Campo>
          </div>
          <Boton ayuda="ren-guardar" type="submit" tono="principal" className="w-full py-3">Guardar renovación</Boton>
        </Ventana>
      )}
    </>
  );
}

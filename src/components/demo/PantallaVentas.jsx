"use client";
import React, { useState } from "react";
import { MessageSquareText, ShoppingCart } from "lucide-react";
import LogoPlataforma from "@/components/LogoPlataforma";
import { formatearFechaDMA } from "@/utils/fechas";
import { bs, cuposLibres, enUso, mensajeEntrega, perfilesLibres, vender } from "./datos";
import { Boton, Campo, claseCampo, Panel } from "./piezas";

export default function PantallaVentas({ datos, setDatos, hoy, marca, avisar, setMensaje, matrizElegida }) {
  const precioDe = (nombre) => String(datos.plataformas.find((p) => p.nombre === nombre)?.precio ?? "");
  const [plataforma, setPlataforma] = useState(matrizElegida?.plataforma || datos.plataformas[0].nombre);
  const [form, setForm] = useState({ cliente: "", telefono: "", dias: "30", precio: precioDe(plataforma), matrizId: matrizElegida?.id || "" });
  const poner = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });

  const elegir = (nombre) => {
    setPlataforma(nombre);
    setForm({ ...form, precio: precioDe(nombre), matrizId: "" });
  };
  const conCupo = datos.matrices.filter((m) => m.plataforma === plataforma)
    .map((m) => ({ ...m, libres: perfilesLibres(datos, m, hoy).length })).filter((m) => m.libres > 0);

  const registrar = (e) => {
    e.preventDefault();
    const [dias, precio] = [Number(form.dias), Number(form.precio)];
    if (!form.cliente.trim()) return avisar("Escribe el nombre del cliente");
    if (!Number.isInteger(dias) || dias < 1 || dias > 730) return avisar("Pon entre 1 y 730 días");
    if (form.precio === "" || !(precio >= 0)) return avisar("Pon un precio válido");
    const hecho = vender(datos, { cliente: form.cliente.trim(), telefono: form.telefono.trim(), plataforma, matrizId: form.matrizId, dias, precio }, hoy);
    if (!hecho) return avisar(`No quedan cupos de ${plataforma}. Agrega una matriz en Stock.`);
    setDatos(hecho.datos);
    setForm({ ...form, cliente: "", telefono: "", matrizId: "" });
    setMensaje({ titulo: "Venta registrada", texto: mensajeEntrega(marca.nombre, hecho.datos, hecho.venta) });
  };

  const ultimas = datos.ventas.filter(enUso).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5);

  return (
    <>
      <Panel titulo="¿Qué vas a vender?">
        <div className="v-grid" data-ayuda="ventas-plataforma">
          {datos.plataformas.map(({ nombre }) => {
            const libres = cuposLibres(datos, nombre, hoy);
            return (
              <button key={nombre} type="button" aria-pressed={plataforma === nombre} onClick={() => elegir(nombre)}
                className={`v-plat cursor-pointer font-bold ${plataforma === nombre ? "border-accent" : ""}`} style={{ order: 0 }}>
                <LogoPlataforma nombre={nombre} />
                <span>{nombre}</span>
                <span>{libres} {libres === 1 ? "libre" : "libres"}</span>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel titulo={`Nueva venta de ${plataforma}`}>
        <form onSubmit={registrar} className="grid sm:grid-cols-2 gap-4">
          <Campo ayuda="ventas-cliente" titulo="Nombre del cliente">
            <input value={form.cliente} onChange={poner("cliente")} maxLength={60} className={claseCampo} placeholder="Ej: María" autoComplete="off" />
          </Campo>
          <Campo ayuda="ventas-telefono" titulo="WhatsApp">
            <input value={form.telefono} onChange={poner("telefono")} maxLength={20} inputMode="tel" className={claseCampo} placeholder="Ej: 70000000" autoComplete="off" />
          </Campo>
          <Campo ayuda="ventas-matriz" titulo="Cuenta">
            <select value={form.matrizId} onChange={poner("matrizId")} className={claseCampo}>
              <option value="">Automático (primer perfil libre)</option>
              {conCupo.map((m) => <option key={m.id} value={m.id}>{m.correo} · {m.libres} libres</option>)}
            </select>
          </Campo>
          <div className="grid grid-cols-2 gap-4">
            <Campo ayuda="ventas-dias" titulo="Días">
              <input type="number" min="1" value={form.dias} onChange={poner("dias")} className={claseCampo} />
            </Campo>
            <Campo ayuda="ventas-precio" titulo="Precio (Bs)">
              <input type="number" min="0" step="0.01" value={form.precio} onChange={poner("precio")} className={claseCampo} />
            </Campo>
          </div>
          <Boton ayuda="ventas-registrar" type="submit" tono="principal" className="sm:col-span-2 py-3">
            <ShoppingCart className="w-4 h-4" /> Registrar venta
          </Boton>
        </form>
      </Panel>

      <Panel titulo="Últimas ventas">
        <div>
          {ultimas.map((v) => (
            <div key={v.id} className="demo-fila">
              <div className="min-w-0">
                <p className="font-bold text-white">{v.cliente}</p>
                <p className="text-sm text-gray-400">{v.plataforma} · {bs(v.precio)} · vence {formatearFechaDMA(v.corte)}</p>
              </div>
              <Boton ayuda="ventas-ultimas" onClick={() => setMensaje({ titulo: "Mensaje de entrega", texto: mensajeEntrega(marca.nombre, datos, v) })}>
                <MessageSquareText className="w-4 h-4" /> Mensaje
              </Boton>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

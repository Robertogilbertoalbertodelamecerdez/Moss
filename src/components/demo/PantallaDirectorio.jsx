"use client";
import React, { useState } from "react";
import { AlertTriangle, MessageSquareText, Pencil, Repeat, Search, UserX } from "lucide-react";
import { diasHastaFecha, formatearFechaDMA } from "@/utils/fechas";
import { bs, editarVenta, enUso, matrizDe, mensajeEntrega, reemplazar, sacarCliente } from "./datos";
import { Boton, Campo, claseCampo, Etiqueta, Filtros, Panel, Vacio, Ventana } from "./piezas";

const limpiar = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

export default function PantallaDirectorio({ datos, setDatos, hoy, marca, avisar, setMensaje }) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("activos");
  const [editando, setEditando] = useState(null);
  const [porSacar, setPorSacar] = useState(null);

  const texto = limpiar(busqueda.trim());
  const grupos = { activos: enUso, caidas: (v) => v.estado === "Caida", historial: (v) => !enUso(v) };
  const lista = datos.ventas.filter(grupos[filtro])
    .filter((v) => limpiar(`${v.cliente} ${v.telefono} ${v.plataforma} ${matrizDe(datos, v)?.correo || ""}`).includes(texto))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, "es"));

  const guardar = () => {
    const precio = Number(editando.precio);
    if (!editando.cliente.trim()) return avisar("Escribe el nombre del cliente");
    if (editando.precio === "" || !(precio >= 0)) return avisar("Pon un precio válido");
    if (!editando.corte) return avisar("Elige la fecha de vencimiento");
    setDatos(editarVenta(datos, editando.id, { cliente: editando.cliente.trim(), telefono: editando.telefono.trim(), precio, corte: editando.corte }));
    setEditando(null);
    avisar("Cambios guardados");
  };
  const darReemplazo = (v) => {
    const hecho = reemplazar(datos, v.id, hoy);
    if (!hecho) return avisar(`No quedan cupos libres de ${v.plataforma}`);
    setDatos(hecho.datos);
    setMensaje({ titulo: "Reemplazo listo", texto: mensajeEntrega(marca.nombre, hecho.datos, hecho.venta, "REEMPLAZO DE CUENTA") });
  };
  const sacar = (v) => {
    setDatos(sacarCliente(datos, v.id));
    setPorSacar(null);
    avisar(`${v.cliente} pasó al historial`);
  };
  const poner = (campo) => (e) => setEditando({ ...editando, [campo]: e.target.value });

  return (
    <>
      <Campo ayuda="dir-buscar" titulo={<span className="flex items-center gap-2"><Search className="w-4 h-4" /> Buscar cliente</span>}>
        <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, teléfono, correo o plataforma" className={claseCampo} />
      </Campo>
      <Filtros ayuda="dir-filtro" etiqueta="Estado" valor={filtro} onCambio={setFiltro}
        opciones={[["activos", "Activos"], ["caidas", "Caídas"], ["historial", "Historial"]].map(([id, t]) => [id, `${t} (${datos.ventas.filter(grupos[id]).length})`])} />
      <Panel>
        <div>
          {lista.length === 0 && <Vacio>No se encontró a nadie.</Vacio>}
          {lista.map((v) => {
            const activa = enUso(v);
            return (
              <div key={v.id} className="demo-fila">
                <div className="min-w-0">
                  <p className="font-bold text-white flex flex-wrap items-center gap-2">
                    {v.cliente}
                    {v.estado === "Caida" && <Etiqueta tono="rojo">Caída</Etiqueta>}
                    {activa && diasHastaFecha(v.corte, hoy) < 0 && <Etiqueta tono="ambar">Vencido</Etiqueta>}
                  </p>
                  <p className="text-sm text-gray-400">
                    {v.telefono || "Sin teléfono"} · {v.plataforma}{v.perfil ? ` · Perfil ${v.perfil}` : ""} · {bs(v.precio)} · {activa ? "vence" : "venció"} {formatearFechaDMA(v.corte)}
                  </p>
                </div>
                {activa && (porSacar === v.id ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    ¿Sacar a {v.cliente}?
                    <Boton tono="peligro" onClick={() => sacar(v)}>Sí, sacar</Boton>
                    <Boton onClick={() => setPorSacar(null)}>No</Boton>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Boton ayuda="dir-mensaje" onClick={() => setMensaje({ titulo: "Datos de acceso", texto: mensajeEntrega(marca.nombre, datos, v) })}><MessageSquareText className="w-4 h-4" /> Mensaje</Boton>
                    <Boton ayuda="dir-editar" onClick={() => setEditando({ ...v, precio: String(v.precio) })}><Pencil className="w-4 h-4" /> Editar</Boton>
                    {v.estado === "Caida" ? (
                      <Boton ayuda="dir-reemplazo" tono="alerta" onClick={() => darReemplazo(v)}><Repeat className="w-4 h-4" /> Reemplazo</Boton>
                    ) : (
                      <Boton ayuda="dir-caida" onClick={() => {
                        setDatos(editarVenta(datos, v.id, { estado: "Caida" }));
                        avisar("Marcada como caída. Ya puedes darle reemplazo.");
                      }}><AlertTriangle className="w-4 h-4" /> Caída</Boton>
                    )}
                    <Boton ayuda="dir-sacar" onClick={() => setPorSacar(v.id)}><UserX className="w-4 h-4" /> Sacar</Boton>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Panel>
      {editando && (
        <Ventana titulo="Editar cliente" onCerrar={() => setEditando(null)} onGuardar={guardar}>
          <Campo ayuda="ed-cliente" titulo="Nombre"><input value={editando.cliente} onChange={poner("cliente")} maxLength={60} className={claseCampo} /></Campo>
          <Campo ayuda="ed-telefono" titulo="WhatsApp"><input value={editando.telefono} onChange={poner("telefono")} maxLength={20} inputMode="tel" className={claseCampo} /></Campo>
          <div className="grid grid-cols-2 gap-4">
            <Campo ayuda="ed-precio" titulo="Precio (Bs)"><input type="number" min="0" step="0.01" value={editando.precio} onChange={poner("precio")} className={claseCampo} /></Campo>
            <Campo ayuda="ed-corte" titulo="Vence"><input type="date" value={editando.corte} onChange={poner("corte")} className={claseCampo} /></Campo>
          </div>
          <Boton ayuda="ed-guardar" type="submit" tono="principal" className="w-full py-3">Guardar cambios</Boton>
        </Ventana>
      )}
    </>
  );
}

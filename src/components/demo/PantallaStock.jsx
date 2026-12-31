"use client";
import React, { useState } from "react";
import { ChevronDown, KeyRound, Plus, RefreshCw, ShoppingCart } from "lucide-react";
import LogoPlataforma from "@/components/LogoPlataforma";
import { diasHastaFecha, formatearFechaDMA } from "@/utils/fechas";
import { agregarMatriz, bs, editarMatriz, ocupanteDe, perfilesLibres, recuperadoDe, renovarMatriz } from "./datos";
import { Boton, Campo, claseCampo, Etiqueta, Filtros, Vacio, Ventana } from "./piezas";

const entero = (v, max) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= max;
const monto = (v) => v !== "" && Number(v) >= 0;

export default function PantallaStock({ datos, setDatos, hoy, avisar, venderDe }) {
  const [filtro, setFiltro] = useState("todas");
  const [abierta, setAbierta] = useState(datos.matrices[0]?.id);
  const [ventana, setVentana] = useState(null); // { tipo, matriz }
  const [form, setForm] = useState({});
  const poner = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });
  const cerrar = () => setVentana(null);
  const abrir = (tipo, inicial, matriz) => {
    setForm(inicial);
    setVentana({ tipo, matriz });
  };
  const cuposDe = (nombre) => String(datos.plataformas.find((p) => p.nombre === nombre)?.cupos || 5);

  const guardar = () => {
    const { tipo, matriz } = ventana;
    if (tipo === "clave") {
      if (!form.clave.trim()) return avisar("Escribe la contraseña nueva");
      setDatos(editarMatriz(datos, matriz.id, { clave: form.clave.trim() }));
      avisar("Contraseña guardada");
    } else {
      if (!entero(form.dias, 730)) return avisar("Pon entre 1 y 730 días");
      if (!monto(form.costo)) return avisar("Pon un costo válido");
      if (tipo === "renovar") {
        setDatos(renovarMatriz(datos, matriz.id, { dias: Number(form.dias), costo: Number(form.costo) }));
        avisar("Matriz renovada");
      } else {
        if (!form.correo.trim() || !form.clave.trim()) return avisar("Completa el correo y la contraseña");
        if (!entero(form.cupos, 20)) return avisar("Pon entre 1 y 20 cupos");
        setDatos(agregarMatriz(datos, {
          plataforma: form.plataforma, correo: form.correo.trim(), clave: form.clave.trim(),
          costo: Number(form.costo), cupos: Number(form.cupos), dias: Number(form.dias)
        }, hoy));
        setFiltro("todas");
        avisar("Matriz agregada a tu stock");
      }
    }
    cerrar();
  };

  const nombres = [...new Set(datos.matrices.map((m) => m.plataforma))];
  const matrices = datos.matrices.filter((m) => filtro === "todas" || m.plataforma === filtro);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Filtros ayuda="stock-filtro" etiqueta="Plataforma" valor={filtro} onCambio={setFiltro} opciones={[["todas", "Todas"], ...nombres.map((n) => [n, n])]} />
        <Boton ayuda="stock-nueva" tono="principal"
          onClick={() => abrir("nueva", { plataforma: datos.plataformas[0].nombre, correo: "", clave: "", costo: "", cupos: cuposDe(datos.plataformas[0].nombre), dias: "30" })}>
          <Plus className="w-4 h-4" /> Nueva matriz
        </Boton>
      </div>

      <div className="grid md:grid-cols-2 gap-4 items-start">
        {matrices.length === 0 && <Vacio>No hay cuentas de esa plataforma.</Vacio>}
        {matrices.map((m) => {
          const libres = perfilesLibres(datos, m, hoy).length;
          const dias = diasHastaFecha(m.corte, hoy);
          const balance = recuperadoDe(datos, m) - m.costo;
          return (
            <section key={m.id} className="bg-panel border border-edge rounded-2xl p-5 space-y-4">
              <div data-ayuda="stock-tarjeta" className="rounded-2xl space-y-3">
                <div className="flex items-center gap-3">
                  <LogoPlataforma nombre={m.plataforma} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg text-white leading-tight">{m.plataforma}</h2>
                    <p className="text-sm text-gray-400 truncate">{m.correo}</p>
                  </div>
                  <Etiqueta tono={libres ? "verde" : "gris"}>{libres} de {m.cupos} libres</Etiqueta>
                </div>
                <p className="text-sm text-gray-300">
                  Vence <b className="text-white">{formatearFechaDMA(m.corte)}</b>{" "}
                  <span className={dias <= 3 ? "text-red-400 font-bold" : "text-gray-400"}>({dias < 0 ? "vencida" : dias === 0 ? "hoy" : `${dias} d`})</span>
                  <br />
                  Costo {bs(m.costo)} · Recuperado {bs(recuperadoDe(datos, m))} ·{" "}
                  <b className={balance >= 0 ? "text-accent" : "text-amber-300"}>{balance >= 0 ? `Ganas ${bs(balance)}` : `Falta ${bs(-balance)}`}</b>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {libres > 0 && <Boton ayuda="stock-vender" tono="principal" onClick={() => venderDe(m)}><ShoppingCart className="w-4 h-4" /> Vender</Boton>}
                <Boton ayuda="stock-renovar" onClick={() => abrir("renovar", { dias: "30", costo: String(m.costo) }, m)}><RefreshCw className="w-4 h-4" /> Renovar</Boton>
                <Boton ayuda="stock-clave" onClick={() => abrir("clave", { clave: "" }, m)}><KeyRound className="w-4 h-4" /> Contraseña</Boton>
                <Boton ayuda="stock-perfiles" aria-expanded={abierta === m.id} onClick={() => setAbierta(abierta === m.id ? null : m.id)}>
                  <ChevronDown className={`w-4 h-4 ${abierta === m.id ? "rotate-180" : ""}`} /> Perfiles
                </Boton>
              </div>
              {abierta === m.id && (
                <ul className="text-sm">
                  {Array.from({ length: m.cupos }, (_, i) => i + 1).map((n) => {
                    const v = ocupanteDe(datos, m, n);
                    return (
                      <li key={n} className="flex justify-between gap-3 py-2 border-t border-edge-soft">
                        <span className="text-gray-300">Perfil {n}{v && <b className="text-white"> · {v.cliente}</b>}</span>
                        <span className={v ? "text-gray-400" : "text-accent font-bold"}>{v ? formatearFechaDMA(v.corte) : dias < 0 ? "Vencida" : "Libre"}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {ventana && (
        <Ventana titulo={{ nueva: "Nueva matriz", renovar: `Renovar ${ventana.matriz?.plataforma}`, clave: "Cambiar contraseña" }[ventana.tipo]} onCerrar={cerrar} onGuardar={guardar}>
          {ventana.tipo === "nueva" && (
            <>
              <Campo ayuda="nm-plataforma" titulo="Plataforma">
                <select value={form.plataforma} onChange={(e) => setForm({ ...form, plataforma: e.target.value, cupos: cuposDe(e.target.value) })} className={claseCampo}>
                  {datos.plataformas.map((p) => <option key={p.nombre}>{p.nombre}</option>)}
                </select>
              </Campo>
              <Campo ayuda="nm-correo" titulo="Correo">
                <input value={form.correo} onChange={poner("correo")} maxLength={80} placeholder="Inventa uno para probar" autoComplete="off" className={claseCampo} />
              </Campo>
            </>
          )}
          {ventana.tipo !== "renovar" && (
            <Campo ayuda="nm-clave" titulo={ventana.tipo === "clave" ? "Contraseña nueva" : "Contraseña"}>
              <input value={form.clave} onChange={poner("clave")} maxLength={60} placeholder="Inventa una para probar" autoComplete="off" className={claseCampo} />
            </Campo>
          )}
          {ventana.tipo !== "clave" && (
            <div className="grid grid-cols-2 gap-4">
              <Campo ayuda="nm-costo" titulo="Costo (Bs)"><input type="number" min="0" step="0.01" value={form.costo} onChange={poner("costo")} className={claseCampo} /></Campo>
              <Campo ayuda="nm-dias" titulo="Días"><input type="number" min="1" value={form.dias} onChange={poner("dias")} className={claseCampo} /></Campo>
              {ventana.tipo === "nueva" && (
                <Campo ayuda="nm-cupos" titulo="Cupos"><input type="number" min="1" max="20" value={form.cupos} onChange={poner("cupos")} className={claseCampo} /></Campo>
              )}
            </div>
          )}
          <Boton ayuda={{ nueva: "nm-guardar", renovar: "stock-renovar", clave: "stock-clave" }[ventana.tipo]} type="submit" tono="principal" className="w-full py-3">
            {{ nueva: "Guardar matriz", renovar: "Guardar renovación", clave: "Guardar contraseña" }[ventana.tipo]}
          </Boton>
        </Ventana>
      )}
    </>
  );
}

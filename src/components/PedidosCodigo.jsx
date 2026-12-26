"use client";
import React, { useState } from "react";
import { supabase } from "@/config";
import { MINUTOS_CODIGO } from "@/utils/enlaceCodigo";

// Clientes que ya gastaron sus minutos y piden ver otra vez el código 2FA
export default function PedidosCodigo({ suscripciones, recargarTodo, notificar }) {
  const [guardando, setGuardando] = useState(null);
  const pedidos = suscripciones.filter((s) => s.codigo_pedido_en && s.estado === "Activa" && !s.en_papelera);
  if (pedidos.length === 0) return null;

  const resolver = async (s, dar) => {
    if (guardando) return;
    setGuardando(s.id);
    const { error } = await supabase.from("suscripciones")
      .update(dar ? { codigo_inicio: null, codigo_pedido_en: null } : { codigo_pedido_en: null }).eq("id", s.id);
    setGuardando(null);
    if (error) return notificar("No se pudo guardar. Intenta otra vez.", "error");
    await recargarTodo(["suscripciones"]);
    notificar(dar ? `Listo: ya puede usar el mismo enlace ${MINUTOS_CODIGO} minutos más.` : "Pedido descartado.");
  };

  return (
    <section aria-label="Pedidos de código 2FA" className="bg-panel border border-cyan-500 rounded-2xl p-4 space-y-2">
      <h2 className="text-sm font-bold text-cyan-300">Piden el código 2FA otra vez: {pedidos.length}</h2>
      {pedidos.map((s) => (
        <div key={s.id} className="bg-well border border-edge-soft rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-300">
            <b className="text-white">{s.nombre_cliente_final || s.nombre_cliente}</b> ({s.telefono_cliente_final || s.telefono_cliente}) · {s.plataforma}
            {s.nombre_cliente_final ? ` · Cliente de ${s.nombre_cliente}` : ""}
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={guardando === s.id} onClick={() => resolver(s, true)}
              className="px-3 py-1.5 bg-accent text-black rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60">Dar {MINUTOS_CODIGO} minutos</button>
            <button type="button" disabled={guardando === s.id} onClick={() => resolver(s, false)}
              className="px-3 py-1.5 bg-raised text-gray-200 border border-edge rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60">Descartar</button>
          </div>
        </div>
      ))}
    </section>
  );
}

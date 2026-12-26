"use client";
import React, { useState } from "react";
import { Check, Copy, RefreshCw, Send } from "lucide-react";
import { formatearFechaDMA } from "@/config";

const TITULOS = {
  reemplazo: "Cuenta de reemplazo",
  clave: "Nueva contraseña",
  pin: "Nuevo PIN o perfil",
  "clave,pin": "Nueva contraseña y PIN"
};

const boton = "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60";

function Cliente({ s }) {
  return (
    <p className="text-sm font-bold text-white">
      {s.nombre_cliente_final || "Sin nombre"} —{" "}
      <span className="text-accent font-mono">{s.telefono_cliente_final || "Sin número"}</span>
    </p>
  );
}

// Lo que el revendedor tiene que decirles hoy a sus clientes
export default function AvisosRevendedor({ cambios, cortes, calcularDias, copiarCambio, enviarCambio, marcarEnviado, insistir, puedeRenovar, renovar }) {
  const [ocupado, setOcupado] = useState(null);
  const ejecutar = async (id, accion) => {
    if (ocupado) return;
    setOcupado(id);
    try {
      await accion();
    } finally {
      setOcupado(null);
    }
  };

  return (
    <>
      {cambios.length > 0 && (
        <section aria-label="Cambios para avisar" className="bg-panel border border-amber-400 rounded-2xl p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-amber-300">Avisa a tus clientes: {cambios.length} {cambios.length === 1 ? "cuenta cambió" : "cuentas cambiaron"}</h2>
            <p className="text-xs text-gray-400">Al tocar WhatsApp, la cuenta sale de esta lista. Siempre la encuentras en Mi Directorio.</p>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {cambios.map((s) => (
              <div key={s.id} className="bg-well border border-edge-soft rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-amber-300">{TITULOS[s.aviso_cambio] || "Datos nuevos"} · {s.plataforma}</p>
                  <Cliente s={s} />
                  <p className="text-xs text-gray-400 font-mono break-all">{s.correo_cuenta}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={ocupado === s.id} onClick={() => ejecutar(s.id, () => enviarCambio(s))} className={`${boton} bg-accent text-black`}>
                    <Send className="w-3.5 h-3.5" /> WhatsApp
                  </button>
                  <button type="button" onClick={() => copiarCambio(s)} className={`${boton} bg-raised text-white border border-accent/40`}>
                    <Copy className="w-3.5 h-3.5" /> Copiar
                  </button>
                  <button type="button" disabled={ocupado === s.id} onClick={() => ejecutar(s.id, () => marcarEnviado(s))} className={`${boton} bg-well text-gray-300 border border-edge`}>
                    <Check className="w-3.5 h-3.5" /> Ya le avisé
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {cortes.length > 0 && (
        <section aria-label="Cuentas que se cortan" className="bg-red-950/40 border border-red-500 rounded-2xl p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-red-300">Se cortan hoy o mañana: {cortes.length}</h2>
            <p className="text-xs text-gray-300">Insiste con quienes todavía no renovaron.</p>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {cortes.map((s) => (
              <div key={s.id} className="bg-well border border-red-500/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-red-300">
                    {calcularDias(s.fecha_corte) === 0 ? "Se corta hoy" : "Se corta mañana"} · {s.plataforma} · {formatearFechaDMA(s.fecha_corte)}
                  </p>
                  <Cliente s={s} />
                  <p className="text-xs text-gray-400">{s.avisado_renovacion ? "Ya le avisaste" : "Todavía no le avisaste"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => insistir(s)} className={`${boton} bg-accent text-black`}>
                    <Send className="w-3.5 h-3.5" /> {s.avisado_renovacion ? "Insistir" : "Avisar"}
                  </button>
                  {puedeRenovar(s) && (
                    <button type="button" onClick={() => renovar(s)} className={`${boton} bg-amber-400 text-black`}>
                      <RefreshCw className="w-3.5 h-3.5" /> Renovar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

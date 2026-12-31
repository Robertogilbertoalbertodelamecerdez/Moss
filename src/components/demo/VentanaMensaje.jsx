"use client";
import React from "react";
import { Copy, Send } from "lucide-react";
import { Boton, Ventana } from "./piezas";

export default function VentanaMensaje({ mensaje, avisar, onCerrar }) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensaje.texto);
      avisar("Mensaje copiado");
    } catch {
      avisar("No se pudo copiar. Selecciona el texto y cópialo a mano.");
    }
  };
  return (
    <Ventana titulo={mensaje.titulo} onCerrar={onCerrar}>
      <textarea readOnly rows={12} value={mensaje.texto} aria-label="Mensaje para el cliente" className="w-full border p-3 text-sm" />
      <div className="grid sm:grid-cols-2 gap-2">
        <Boton ayuda="msj-copiar" onClick={copiar}><Copy className="w-4 h-4" /> Copiar</Boton>
        <Boton ayuda="msj-whatsapp" tono="principal" onClick={() => avisar("En tu CRM se abre el WhatsApp del cliente. En la demo no se envía.")}>
          <Send className="w-4 h-4" /> WhatsApp
        </Boton>
      </div>
    </Ventana>
  );
}

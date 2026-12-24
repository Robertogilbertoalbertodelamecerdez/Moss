import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

// Icono de copiar, sin texto. "que" describe lo copiado para el aviso y los lectores de pantalla.
export default function BotonCopiar({ texto, que, notificar }) {
  const [copiado, setCopiado] = useState(false);
  const espera = useRef(null);
  useEffect(() => () => clearTimeout(espera.current), []);
  if (!texto) return null;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      clearTimeout(espera.current);
      espera.current = setTimeout(() => setCopiado(false), 1500);
    } catch {
      notificar?.(`No se pudo copiar ${que}.`, "error");
    }
  };

  return (
    <button type="button" onClick={copiar} title={copiado ? "Copiado" : `Copiar ${que}`} aria-label={`Copiar ${que}`}
      className="inline-flex shrink-0 items-center justify-center w-7 h-7 rounded-lg text-gray-400 hover:text-accent hover:bg-raised align-middle cursor-pointer">
      {copiado ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

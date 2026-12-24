import { useEffect, useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { extraerClaves2FA, generarCodigo2FA, PERIODO_2FA_MS } from "@/utils/codigo2fa";

function Codigo2FA({ clave, notificar, compacto }) {
  const [estado, setEstado] = useState(null);

  useEffect(() => {
    let vigente = true;
    const actualizar = async () => {
      const ahora = Date.now();
      try {
        const codigo = await generarCodigo2FA(clave, ahora);
        if (vigente) setEstado({ codigo, quedan: Math.ceil((PERIODO_2FA_MS - (ahora % PERIODO_2FA_MS)) / 1000) });
      } catch {
        if (vigente) setEstado({ error: true });
      }
    };
    actualizar();
    const reloj = setInterval(actualizar, 1000);
    return () => {
      vigente = false;
      clearInterval(reloj);
    };
  }, [clave]);

  const copiar = async (texto, aviso) => {
    try {
      await navigator.clipboard.writeText(texto);
      notificar?.(aviso);
    } catch {
      notificar?.("No se pudo copiar.", "error");
    }
  };

  const copiarCodigo = async () => {
    // Se calcula al hacer clic para no copiar uno que acaba de cambiar
    const codigo = await generarCodigo2FA(clave).catch(() => null);
    if (codigo) await copiar(codigo, `Código ${codigo} copiado`);
  };

  const visible = estado?.codigo ? `${estado.codigo.slice(0, 3)} ${estado.codigo.slice(3)}` : "··· ···";

  if (compacto) {
    if (estado?.error) return null;
    return (
      <button type="button" onClick={copiarCodigo} title="Copiar código 2FA" aria-label="Copiar código 2FA"
        className="inline-flex items-center gap-1.5 mt-1 px-2 py-1 rounded-lg border border-cyan-500/50 bg-well text-xs text-cyan-300 cursor-pointer">
        <KeyRound className="w-3.5 h-3.5" />
        <b className="font-mono text-sm tabular-nums">{visible}</b>
        <span className="tabular-nums text-gray-400">{estado ? `${estado.quedan}s` : ""}</span>
      </button>
    );
  }

  return (
    <div className="bg-well border border-cyan-500/50 rounded-2xl p-3 space-y-2">
      {estado?.error ? (
        <p className="text-xs text-amber-300">Aquí no se pudo generar el código. Copia la clave y ábrela en 2fa.live.</p>
      ) : (
        <button type="button" onClick={copiarCodigo} aria-label="Copiar código 2FA"
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer">
          <span>
            <span className="block font-mono text-3xl font-bold tabular-nums text-cyan-300">{visible}</span>
            <span className="text-xs text-gray-400">Toca para copiar el código</span>
          </span>
          <span className="text-sm font-bold tabular-nums text-gray-300">{estado ? `${estado.quedan}s` : ""}</span>
        </button>
      )}
      <button type="button" onClick={() => copiar(clave, "Clave 2FA copiada")}
        className="w-full py-2 border border-edge bg-raised text-gray-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
        <Copy className="w-3.5 h-3.5" /> Copiar clave para 2fa.live
      </button>
    </div>
  );
}

export default function Codigos2FA({ nota, notificar, compacto = false }) {
  return extraerClaves2FA(nota).map((clave) => (
    <Codigo2FA key={clave} clave={clave} notificar={notificar} compacto={compacto} />
  ));
}

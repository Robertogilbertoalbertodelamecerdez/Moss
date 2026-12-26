"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { MINUTOS_CODIGO } from "@/utils/enlaceCodigo";

const reloj = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const botonPrincipal = "w-full py-4 rounded-2xl bg-accent hover:bg-accent-strong text-black font-bold text-base cursor-pointer disabled:opacity-60";

// Página que abre el cliente desde el mensaje de entrega
export default function CodigoCliente() {
  const [estado, setEstado] = useState(null); // respuesta del servidor + "recibido" (hora de este equipo)
  const [aviso, setAviso] = useState("");
  const [cargando, setCargando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [ahora, setAhora] = useState(0);
  const ocupado = useRef(false);

  const consultar = useCallback(async (accion = "ver") => {
    if (ocupado.current) return;
    ocupado.current = true;
    if (accion !== "ver") setCargando(true);
    try {
      const respuesta = await fetch("/api/codigo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: window.location.hash.slice(1), accion })
      });
      const datos = await respuesta.json();
      const recibido = performance.now();
      setAhora(recibido);
      if (respuesta.ok) {
        setEstado({ ...datos, recibido });
        setAviso("");
      } else if (respuesta.status === 404) setEstado({ fase: "sin_enlace" });
      else setAviso(datos.error);
    } catch {
      setAviso("Sin conexión. Revisa tu internet e intenta otra vez.");
    } finally {
      ocupado.current = false;
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el enlace solo se puede leer en el navegador
    consultar();
    const volver = () => document.visibilityState === "visible" && consultar();
    const otroEnlace = () => consultar();
    document.addEventListener("visibilitychange", volver);
    window.addEventListener("hashchange", otroEnlace);
    return () => {
      document.removeEventListener("visibilitychange", volver);
      window.removeEventListener("hashchange", otroEnlace);
    };
  }, [consultar]);

  const fase = estado?.fase;
  const pasaron = estado ? ahora - estado.recibido : 0;
  const quedaCodigo = fase === "activo" ? estado.cambiaEn - pasaron : 0;
  const quedaTotal = fase === "activo" ? estado.terminaEn - pasaron : 0;
  const vigente = fase === "activo" && quedaCodigo > 0 && quedaTotal > 0;

  // Cuenta regresiva: al terminar los 30 segundos pide el código siguiente
  useEffect(() => {
    if (fase !== "activo") return;
    const cada = setInterval(() => setAhora(performance.now()), 250);
    const pedir = setTimeout(consultar, Math.max(300, Math.min(estado.cambiaEn, estado.terminaEn) + 250));
    return () => {
      clearInterval(cada);
      clearTimeout(pedir);
    };
  }, [fase, estado, consultar]);

  // Si falló la conexión justo al cambiar, reintenta
  useEffect(() => {
    if (!aviso || fase !== "activo") return;
    const reintento = setTimeout(consultar, 3000);
    return () => clearTimeout(reintento);
  }, [aviso, fase, consultar]);

  // Mientras espera permiso, revisa cada 10 segundos si ya se lo dieron
  const esperando = fase === "terminado" && estado.pedido;
  useEffect(() => {
    if (!esperando) return;
    const cada = setInterval(() => document.visibilityState === "visible" && consultar(), 10_000);
    return () => clearInterval(cada);
  }, [esperando, consultar]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(estado.codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setAviso("No se pudo copiar. Escríbelo a mano.");
    }
  };

  return (
    <main className="flex-1 min-h-screen flex items-center justify-center p-4">
      <div className="bg-panel border border-edge rounded-3xl p-6 max-w-sm w-full space-y-5 text-center">
        <div className="space-y-1">
          <KeyRound className="w-8 h-8 text-accent mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white">Tu código de acceso</h1>
          {estado?.plataforma && <p className="text-sm font-bold text-accent">{estado.plataforma}</p>}
        </div>

        {!estado && !aviso && <p className="text-sm text-gray-400">Cargando…</p>}

        {fase === "listo" && (
          <>
            <ol className="text-sm text-gray-300 text-left list-decimal pl-5 space-y-1.5">
              {/chat|gpt/i.test(estado.plataforma || "") ? (
                <>
                  <li>Coloca el correo y toca <b>Continuar</b>.</li>
                  <li>Abajo, toca <b>Continuar con contraseña</b>.</li>
                  <li>Coloca la contraseña y toca <b>Continuar</b>.</li>
                </>
              ) : (
                <li>Coloca el correo y la contraseña en la aplicación.</li>
              )}
              <li>Recién cuando te pida el código del <b>AUTENTICADOR</b>, toca <b>Iniciar</b>. Tendrás <b>{MINUTOS_CODIGO} minutos</b>.</li>
            </ol>
            <p className="text-xs text-amber-300 text-left">
              Si te pide un código de la bandeja de entrada, este no sirve: vuelve y entra con la contraseña.
            </p>
            <button type="button" disabled={cargando} onClick={() => consultar("iniciar")} className={botonPrincipal}>
              {cargando ? "Iniciando…" : "Iniciar"}
            </button>
          </>
        )}

        {fase === "activo" && (
          <>
            <div className="space-y-3">
              <p className="font-mono text-5xl font-bold tabular-nums text-white">
                {vigente ? `${estado.codigo.slice(0, 3)} ${estado.codigo.slice(3)}` : "··· ···"}
              </p>
              <div className="h-2 rounded-full bg-raised overflow-hidden" aria-hidden="true">
                <div className="h-full bg-accent" style={{ width: `${Math.max(0, Math.min(100, quedaCodigo / 300))}%` }} />
              </div>
              <p className="text-sm text-gray-300 tabular-nums">
                {vigente ? `Cambia en ${Math.ceil(quedaCodigo / 1000)} segundos` : "Buscando el siguiente código…"}
              </p>
            </div>
            <button type="button" disabled={!vigente} onClick={copiar} className={`${botonPrincipal} flex items-center justify-center gap-2`}>
              {copiado ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />} {copiado ? "Copiado" : "Copiar código"}
            </button>
            <p className="text-sm text-gray-400 tabular-nums">Este enlace se cierra en <b>{reloj(quedaTotal)}</b></p>
          </>
        )}

        {fase === "terminado" && (estado.pedido ? (
          <p role="status" className="text-sm text-gray-300">
            <b>Pedido enviado.</b> Deja esta página abierta: cuando te den permiso, aparecerá otra vez el botón Iniciar.
          </p>
        ) : (
          <>
            <p className="text-sm text-gray-300">Ya pasaron tus {MINUTOS_CODIGO} minutos. Si todavía necesitas entrar, pide permiso para usarlo otra vez.</p>
            <button type="button" disabled={cargando} onClick={() => consultar("pedir")} className={botonPrincipal}>
              {cargando ? "Enviando…" : "Pedir otro código"}
            </button>
          </>
        ))}

        {fase === "sin_enlace" && (
          <p className="text-sm text-gray-300">Este enlace ya no está disponible. Escribe a quien te vendió la cuenta.</p>
        )}

        {aviso && (
          <div role="alert" className="space-y-2">
            <p className="text-sm text-red-300">{aviso}</p>
            {fase !== "activo" && (
              <button type="button" onClick={() => consultar()} className="text-sm font-bold text-accent underline cursor-pointer">Intentar otra vez</button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

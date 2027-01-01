"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, BellRing, FolderSearch, GraduationCap, Layers, MessageCircle, Settings, ShoppingCart } from "lucide-react";
import BotonTema from "@/components/BotonTema";
import { diasHastaFecha, obtenerFechaBoliviaISO } from "@/utils/fechas";
import { crearDatos, enUso, perfilesLibres } from "./datos";
import { coloresDeMarca, MARCA_INICIAL } from "./marca";
import { Boton, LogoMarca } from "./piezas";
import { EditorMarca, PantallaAjustes } from "./PantallaAjustes";
import PantallaDirectorio from "./PantallaDirectorio";
import PantallaEstadisticas from "./PantallaEstadisticas";
import PantallaRenovaciones from "./PantallaRenovaciones";
import PantallaStock from "./PantallaStock";
import PantallaVentas from "./PantallaVentas";
import { GloboTutorial, useTutorial } from "./Tutorial";
import VentanaMensaje from "./VentanaMensaje";

// Número que recibe a los interesados. Se pone en Vercel; sin él, el botón no aparece.
const WHATSAPP_VENTAS = (process.env.NEXT_PUBLIC_WHATSAPP_VENTAS || "").replace(/\D/g, "");

const TABS = [
  { id: "ventas", label: "Ventas", Icono: ShoppingCart, Pantalla: PantallaVentas },
  { id: "estadisticas", label: "Estadísticas", Icono: BarChart3, Pantalla: PantallaEstadisticas },
  { id: "stock", label: "Stock", Icono: Layers, Pantalla: PantallaStock },
  { id: "renovaciones", label: "Renovaciones", Icono: BellRing, Pantalla: PantallaRenovaciones },
  { id: "directorio", label: "Directorio", Icono: FolderSearch, Pantalla: PantallaDirectorio },
  { id: "ajustes", label: "Ajustes", Icono: Settings, Pantalla: PantallaAjustes }
];
const ORDEN = TABS.map((t) => t.id);

export default function DemoCRM() {
  const [hoy] = useState(() => obtenerFechaBoliviaISO());
  const [marca, setMarca] = useState(MARCA_INICIAL);
  const [bienvenida, setBienvenida] = useState(true);
  const [datos, setDatos] = useState(() => crearDatos(hoy));
  const [tab, setTab] = useState("ventas");
  const [matrizElegida, setMatrizElegida] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [aviso, setAviso] = useState(null);
  const raizRef = useRef(null);
  const tutorial = useTutorial({ raizRef, tab, setTab, tabs: ORDEN });

  const nombre = marca.nombre.trim() || MARCA_INICIAL.nombre;
  const marcaLista = useMemo(() => ({ ...marca, nombre }), [marca, nombre]);

  useEffect(() => {
    document.title = `${nombre} · CRM`;
  }, [nombre]);
  // Al volver con "atrás" el navegador puede mostrar la página tal como quedó: se recarga para empezar de cero
  useEffect(() => {
    const alVolver = (e) => e.persisted && window.location.reload();
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  const avisar = (texto) => setAviso({ texto });
  const abrirTab = (id) => {
    setTab(id);
    setMatrizElegida(null);
    window.scrollTo({ top: 0 });
  };
  const estilo = useMemo(() => coloresDeMarca(marca.color), [marca.color]);

  if (bienvenida) {
    const entrar = (conTutorial) => {
      setBienvenida(false);
      if (conTutorial) setTimeout(tutorial.recorrer, 50);
    };
    return (
      <div className="demo grid place-items-center p-4" style={estilo} ref={raizRef}>
        <div className="bg-panel border border-edge rounded-2xl p-6 sm:p-8 w-full max-w-lg space-y-6 animate-modal">
          <div className="flex items-center gap-4">
            <LogoMarca marca={marcaLista} tam={64} />
            <div className="min-w-0">
              <h1 className="text-3xl text-white break-words leading-tight">{nombre}</h1>
              <p className="text-sm text-gray-400 mt-1">Así se verá tu CRM</p>
            </div>
          </div>
          <EditorMarca marca={marca} setMarca={setMarca} avisar={avisar} />
          <div className="grid gap-2">
            <Boton tono="principal" className="py-3" onClick={() => entrar(true)}>
              <GraduationCap className="w-5 h-5" /> Entrar con tutorial
            </Boton>
            <Boton className="py-3" onClick={() => entrar(false)}>Entrar y explorar</Boton>
          </div>
          <p className="text-xs text-gray-400 text-center">
            Es una demo con clientes inventados. Nada se guarda: cada vez que entras empieza de cero.
          </p>
        </div>
        {aviso && <Aviso texto={aviso.texto} />}
      </div>
    );
  }

  const actual = TABS.find((t) => t.id === tab);
  const activas = datos.ventas.filter(enUso);
  const contadores = {
    stock: datos.matrices.reduce((t, m) => t + perfilesLibres(datos, m, hoy).length, 0),
    renovaciones: activas.filter((v) => diasHastaFecha(v.corte, hoy) <= 1).length,
    directorio: activas.filter((v) => v.estado === "Caida").length
  };
  const contexto = {
    datos, setDatos, hoy, marca: marcaLista, avisar, setMensaje, matrizElegida,
    venderDe: (matriz) => {
      abrirTab("ventas");
      setMatrizElegida(matriz);
    }
  };

  return (
    <div className={`demo ${tutorial.activo ? "con-tutorial" : ""}`} style={estilo} ref={raizRef} {...tutorial.eventos}>
      <header className="v-head z-40">
        <div className="max-w-5xl mx-auto px-4 flex justify-between items-center gap-2">
          <button type="button" data-ayuda="marca" onClick={() => abrirTab("ajustes")} className="flex items-center gap-3 min-w-0 text-left rounded-2xl cursor-pointer">
            <LogoMarca marca={marcaLista} />
            <span className="min-w-0">
              <b className="block text-white truncate leading-tight">{nombre}</b>
              <small className="text-gray-400">Demo</small>
            </span>
          </button>
          <div className="flex items-center gap-2">
            <Boton tono={tutorial.activo ? "principal" : "normal"} aria-pressed={tutorial.activo} onClick={tutorial.cambiar}>
              <GraduationCap className="w-4 h-4" />
              <span><span className="hidden sm:inline">{tutorial.activo ? "Desactivar" : "Activar"} </span><span className="capitalize sm:lowercase">tutorial</span></span>
            </Boton>
            <span data-ayuda="tema" className="rounded-full"><BotonTema /></span>
          </div>
        </div>
      </header>

      <main className="v-main mx-auto px-4 space-y-5">
        <div className="v-top flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-white">{actual.label}</h1>
          {WHATSAPP_VENTAS && (
            <a data-ayuda="contacto" target="_blank" rel="noopener noreferrer"
              href={`https://wa.me/${WHATSAPP_VENTAS}?text=${encodeURIComponent("Hola, probé la demo del CRM y quiero uno con mi marca.")}`}
              className="px-4 py-2.5 rounded-full bg-accent text-black text-sm font-bold inline-flex items-center gap-2">
              <MessageCircle className="w-4 h-4" /> Quiero este CRM
            </a>
          )}
        </div>

        {tutorial.activo && (
          <div className="demo-aviso rounded-2xl bg-accent text-black px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold">
              {tutorial.terminado ? "¡Listo! Ya conoces todo. Puedes tocar cualquier botón para repasarlo." : "Tutorial activado: toca cualquier botón marcado y te explico para qué sirve."}
            </p>
            <button type="button" onClick={tutorial.recorrer} className="text-sm font-bold underline underline-offset-4 cursor-pointer">
              {tutorial.terminado ? "Repetir recorrido" : "Recorrer paso a paso"}
            </button>
          </div>
        )}

        <actual.Pantalla key={tab} {...contexto} setMarca={setMarca} />
      </main>

      <nav aria-label="Secciones" className="v-nav">
        {TABS.map(({ id, label, Icono }) => (
          <button key={id} type="button" data-ayuda={`tab-${id}`} onClick={() => abrirTab(id)} aria-current={tab === id ? "page" : undefined}>
            <Icono /> <span className="v-l">{label}{id === "stock" ? ` (${contadores.stock})` : ""}</span>
            {id !== "stock" && contadores[id] > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-red-600 text-black">{contadores[id]}</span>
            )}
          </button>
        ))}
      </nav>

      {mensaje && <VentanaMensaje mensaje={mensaje} avisar={avisar} onCerrar={() => setMensaje(null)} />}
      {aviso && <Aviso texto={aviso.texto} />}
      <GloboTutorial tutorial={tutorial} />
    </div>
  );
}

function Aviso({ texto }) {
  return (
    <div role="status" className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-max max-w-[calc(100vw-24px)] px-4 py-3 rounded-2xl border border-accent bg-panel text-white text-sm font-semibold shadow-2xl">
      {texto}
    </div>
  );
}

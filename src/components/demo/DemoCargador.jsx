"use client";
import dynamic from "next/dynamic";

// La demo depende de la fecha y de lo guardado en el navegador: se arma solo ahí
const DemoCRM = dynamic(() => import("./DemoCRM"), {
  ssr: false,
  loading: () => <p className="min-h-screen grid place-items-center text-sm text-gray-400">Abriendo la demo…</p>
});

export default function DemoCargador() {
  return <DemoCRM />;
}

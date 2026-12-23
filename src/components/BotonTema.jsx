import { Moon } from "lucide-react";

export default function BotonTema() {
  const alternar = () => {
    const oscuro = document.documentElement.classList.toggle("noche");
    localStorage.setItem("moss_tema", oscuro ? "noche" : "claro");
  };
  return (
    <button type="button" className="v-luna" aria-label="Cambiar entre claro y oscuro" onClick={alternar}>
      <Moon className="w-4 h-4" />
    </button>
  );
}

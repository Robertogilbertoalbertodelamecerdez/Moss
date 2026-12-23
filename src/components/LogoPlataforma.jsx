import {
  Bot, Castle, CirclePlay, Clapperboard, Film, Headphones, Mountain, Palette,
  PenLine, Popcorn, Scissors, Sparkles, Swords, Tv, Waves
} from "lucide-react";

// Iconos y colores propios de MOSS CRM: no usa los logos de las marcas
const ICONOS = [
  [/netflix/i, Clapperboard, "#b3262e"],
  [/disney|espn/i, Castle, "#2f55b5"],
  [/hbo|\bmax\b/i, Film, "#6a3fb5"],
  [/prime|amazon/i, Popcorn, "#1f739c"],
  [/crunchy/i, Swords, "#b8540f"],
  [/flujo/i, Waves, "#0e7a80"],
  [/iptv/i, Tv, "#4b5a78"],
  [/spotify/i, Headphones, "#23794a"],
  [/youtube/i, CirclePlay, "#c0322f"],
  [/gpt/i, Bot, "#2b6f63"],
  [/claude/i, PenLine, "#a5522f"],
  [/gemini/i, Sparkles, "#4a5fc4"],
  [/canva/i, Palette, "#8a3aa8"],
  [/capcut/i, Scissors, "#3d4650"],
  [/paramount/i, Mountain, "#2563a8"]
];

export default function LogoPlataforma({ nombre = "" }) {
  const [, Icono, color] = ICONOS.find(([patron]) => patron.test(nombre)) || [];
  return (
    <span className="v-logo" style={color ? { background: color } : undefined} aria-hidden="true">
      {Icono ? <Icono strokeWidth={1.9} /> : nombre.slice(0, 1).toUpperCase()}
    </span>
  );
}

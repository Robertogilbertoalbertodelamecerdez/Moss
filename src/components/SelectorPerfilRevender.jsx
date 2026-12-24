import { diasHastaFecha, formatearFechaDMA } from "@/config";

const cuandoVence = (dias) =>
  dias < 0 ? `venció hace ${-dias}d` : dias === 0 ? "vence hoy" : dias === 1 ? "vence mañana" : `vence en ${dias}d`;

// Perfiles ocupados para compartir, primero los que están por vencer
export default function SelectorPerfilRevender({ opciones, valor, onCambiar, hoyISO }) {
  if (opciones.length === 0) {
    return (
      <p className="bg-well border border-edge-soft rounded-xl p-3 text-xs text-gray-300">
        No hay perfiles ocupados de esta plataforma en matrices vigentes.
      </p>
    );
  }
  const elegida = opciones.find((o) => o.perfil.id === valor) || opciones[0];
  const nombres = elegida.ocupantes.map((s) => s.nombre_cliente_final || s.nombre_cliente).join(", ");
  return (
    <div className="bg-well border border-purple-500/50 rounded-xl p-3 space-y-2">
      <label className="block text-xs font-bold text-purple-300">
        Perfil a revender (primero los que están por vencer)
        <select
          value={elegida.perfil.id}
          onChange={(e) => onCambiar(e.target.value)}
          className="w-full mt-1 bg-panel border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
        >
          {opciones.map(({ matriz, perfil, ocupantes, corte }) => (
            <option key={perfil.id} value={perfil.id}>
              {cuandoVence(diasHastaFecha(corte, hoyISO))} · {ocupantes.map((s) => s.nombre_cliente_final || s.nombre_cliente).join(", ")} · {perfil.nombre_perfil} · {matriz.correo}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-gray-300">
        Lo compartirá con <b className="text-white">{nombres}</b> hasta el {formatearFechaDMA(elegida.corte)}. Si no renueva y lo das de baja, el perfil queda solo para este cliente.
      </p>
    </div>
  );
}

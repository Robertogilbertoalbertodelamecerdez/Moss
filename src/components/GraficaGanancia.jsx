"use client";
import React, { useEffect, useId, useRef, useState } from "react";
import { formatearFechaDMA } from "@/config";

const corta = (f) => formatearFechaDMA(f).slice(0, 5);
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const nombreDia = (f) => DIAS[new Date(`${f}T12:00:00`).getDay()];
const bs = (n) => `Bs ${Number(n || 0).toFixed(2)}`;

function pasoRedondo(max) {
  const bruto = max / 4;
  const base = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].find((m) => m * base >= bruto) * base;
}

// Curva suave que nunca sube ni baja más allá de los puntos reales
function curva(p) {
  if (!p.length) return "";
  const n = p.length;
  const m = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const t = p.map((_, i) => {
    if (i === 0) return m[0] || 0;
    if (i === n - 1) return m[n - 2];
    return m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i]);
  });
  return p.slice(1).reduce((d, q, i) => {
    const a = p[i], h = (q[0] - a[0]) / 3;
    return `${d}C${a[0] + h} ${a[1] + t[i] * h} ${q[0] - h} ${q[1] - t[i + 1] * h} ${q[0]} ${q[1]}`;
  }, `M${p[0][0]} ${p[0][1]}`);
}

// Línea por día con previsión punteada. Solo dibuja: los números llegan ya calculados.
export default function GraficaGanancia({ puntos, activo, onActivo, prevision30 }) {
  const cajaRef = useRef(null);
  const id = useId().replace(/:/g, "");
  const [ancho, setAncho] = useState(640);
  const [dato, setDato] = useState("ganancia");

  const hayDatos = puntos.length > 0;
  useEffect(() => {
    if (!cajaRef.current) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(cajaRef.current);
    return () => ro.disconnect();
  }, [hayDatos]);

  if (!hayDatos) return <p className="py-10 text-center text-sm text-gray-400">Sin ventas en este periodo.</p>;

  const reales = puntos.filter((p) => !p.esPrediccion);
  const futuros = puntos.filter((p) => p.esPrediccion);
  const elegido = puntos[activo] ?? reales[reales.length - 1];
  const alto = 260, izq = 38, der = 14, sup = 16, inf = 32;
  const maximo = Math.max(1, ...puntos.map((p) => p[dato]));
  const paso = pasoRedondo(maximo);
  const tope = Math.ceil(maximo / paso) * paso;
  const y = (v) => sup + (1 - Math.max(0, v) / tope) * (alto - sup - inf);
  const sep = (ancho - izq - der) / Math.max(1, puntos.length - 1);
  const x = (i) => izq + sep * i;
  const xy = puntos.map((p, i) => [x(i), y(p[dato])]);
  const linea = curva(xy.slice(0, reales.length));
  const prevista = curva(xy.slice(reales.length - 1));
  const iSel = puntos.indexOf(elegido);
  const cada = Math.ceil(44 / sep);
  const sumaFutura = futuros.reduce((a, p) => a + p[dato], 0);

  const mover = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round((e.clientX - r.left - izq) / sep);
    onActivo(puntos[Math.min(puntos.length - 1, Math.max(0, i))].idx);
  };
  const teclas = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d && puntos[iSel + d]) { e.preventDefault(); onActivo(puntos[iSel + d].idx); }
  };

  return (
    <div className="grafica">
      <div className="grafica-cabeza">
        <div aria-live="polite">
          <span>{nombreDia(elegido.fecha)} {corta(elegido.fecha)} · {elegido.esPrediccion ? "previsión" : `${elegido.ventas} venta${elegido.ventas === 1 ? "" : "s"}`}</span>
          <strong>{bs(elegido[dato])}</strong>
        </div>
        <div className="grafica-modo" role="group" aria-label="Dato de la gráfica">
          {[["ganancia", "Ganancia"], ["ingreso", "Ingresos"]].map(([k, n]) => (
            <button key={k} type="button" aria-pressed={dato === k} onClick={() => setDato(k)}>{n}</button>
          ))}
        </div>
      </div>
      <div ref={cajaRef}>
        <svg width={ancho} height={alto} tabIndex={0} role="img" aria-label={`${dato === "ganancia" ? "Ganancia" : "Ingresos"} por día con previsión`} onPointerMove={mover} onPointerDown={mover} onKeyDown={teclas}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--linea)" stopOpacity=".28" />
              <stop offset="100%" stopColor="var(--linea)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso).map((v) => (
            <g key={v}>
              <line x1={izq} x2={ancho - der} y1={y(v)} y2={y(v)} stroke="var(--pelo)" />
              <text x={izq - 9} y={y(v) + 4} textAnchor="end">{Number(v.toFixed(1))}</text>
            </g>
          ))}
          <line x1={x(iSel)} x2={x(iSel)} y1={sup} y2={y(0)} stroke="var(--pelo2)" />
          {reales.length > 1 && <path d={`${linea}L${x(reales.length - 1)} ${y(0)}L${izq} ${y(0)}Z`} fill={`url(#${id})`} />}
          <path d={linea} fill="none" stroke="var(--linea)" strokeWidth="3" strokeLinecap="round" />
          <path d={prevista} fill="none" stroke="var(--prevista)" strokeWidth="2.5" strokeDasharray="2 7" strokeLinecap="round" />
          {puntos.map((p, i) => (
            <g key={p.fecha}>
              {(i === iSel || p.esPrediccion || i === reales.length - 1) && (
                <circle cx={xy[i][0]} cy={xy[i][1]} r={i === iSel ? 7 : 4} fill={p.esPrediccion ? "var(--prevista)" : "var(--linea)"} stroke="var(--papel)" strokeWidth={i === iSel ? 3 : 2} />
              )}
              {(i === iSel || (i % cada === 0 && Math.abs(i - iSel) >= cada)) && (
                <text x={Math.min(ancho - 18, x(i))} y={alto - 8} textAnchor="middle" className={i === iSel ? "sel" : ""}>{corta(p.fecha)}</text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <div className="grafica-pie">
        <span><i /> Real</span>
        {futuros.length > 0 && <span><i className="p" /> Previsión: próximos {futuros.length} días <b>{bs(sumaFutura)}</b></span>}
        {prevision30 > 0 && <span>En 30 días a este ritmo: <b>{bs(prevision30)}</b> de ganancia</span>}
      </div>
    </div>
  );
}

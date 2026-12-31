import { diasHastaFecha, formatearFechaDMA, sumarDiasBoliviaISO } from "@/utils/fechas";

// Datos inventados y reglas de la demo. Todo pasa en el navegador: nada se envía a ningún servidor.

export const bs = (n) => `Bs ${Number(n || 0).toFixed(2)}`;
export const nuevoId = () => Math.random().toString(36).slice(2, 10);

const PLATAFORMAS = [
  ["Netflix", 30, 6], ["Disney+", 20, 7], ["Max (HBO)", 12, 5],
  ["Prime Video", 12, 6], ["Spotify", 30, 5], ["ChatGPT Plus", 28, 5]
];

// [plataforma, correo, clave, costo, días hasta el corte]
const MATRICES = [
  ["Netflix", "netflix1@ejemplo.com", "Clave-Demo1", 95, 18],
  ["Netflix", "netflix2@ejemplo.com", "Clave-Demo2", 95, 2],
  ["Disney+", "disney1@ejemplo.com", "Clave-Demo3", 70, 11],
  ["Max (HBO)", "max1@ejemplo.com", "Clave-Demo4", 35, 24],
  ["Prime Video", "prime1@ejemplo.com", "Clave-Demo5", 35, 6],
  ["Spotify", "spotify1@ejemplo.com", "Clave-Demo6", 90, 21],
  ["ChatGPT Plus", "chatgpt1@ejemplo.com", "Clave-Demo7", 80, 15]
];

// [cliente, matriz, perfil, días hasta el corte, estado]
const VENTAS = [
  ["Ana Ejemplo", 0, 1, 12], ["Bruno Muestra", 0, 2, 0], ["Carla Prueba", 0, 3, 3], ["Diego Ficticio", 0, 4, 25],
  ["Elena Modelo", 1, 1, 1], ["Fabio Ejemplo", 1, 2, -2], ["Gina Muestra", 1, 3, 16],
  ["Hugo Prueba", 2, 1, 9], ["Inés Ficticia", 2, 2, 20], ["Jorge Modelo", 2, 3, 2, "Caida"],
  ["Karen Ejemplo", 3, 1, 22], ["Luis Muestra", 3, 2, 5], ["Marta Prueba", 4, 1, 14], ["Nico Ficticio", 4, 2, -1],
  ["Olga Modelo", 5, 1, 27], ["Pablo Ejemplo", 5, 2, 7], ["Rosa Muestra", 5, 3, 18],
  ["Saúl Prueba", 6, 1, 0], ["Tania Ficticia", 6, 2, 13], ["Víctor Modelo", 6, 3, 28]
];

export function crearDatos(hoy) {
  const plataformas = PLATAFORMAS.map(([nombre, precio, cupos]) => ({ nombre, precio, cupos }));
  const cuposDe = (nombre) => plataformas.find((p) => p.nombre === nombre).cupos;
  const matrices = MATRICES.map(([plataforma, correo, clave, costo, corte], i) => ({
    id: `m${i}`, plataforma, correo, clave, costo, cupos: cuposDe(plataforma),
    corte: sumarDiasBoliviaISO(corte, hoy), inicio: sumarDiasBoliviaISO(corte - 30, hoy)
  }));
  const pagos = [];
  const ventas = VENTAS.map(([cliente, m, perfil, corte, estado = "Activa"], i) => {
    const matriz = matrices[m];
    const precio = plataformas.find((p) => p.nombre === matriz.plataforma).precio;
    const venta = {
      id: `v${i}`, cliente, telefono: `700000${String(i + 1).padStart(2, "0")}`, plataforma: matriz.plataforma,
      matrizId: matriz.id, perfil, precio, estado, dias: 30,
      fecha: sumarDiasBoliviaISO(corte - 30, hoy), corte: sumarDiasBoliviaISO(corte, hoy)
    };
    pagos.push(crearPago(venta, matriz, venta.fecha));
    // Ventas de clientes que ya salieron, para que las estadísticas tengan historia
    pagos.push(crearPago({ ...venta, id: null }, matriz, sumarDiasBoliviaISO(-((i * 7) % 29), hoy)));
    return venta;
  });
  ventas.push({
    id: "h1", cliente: "Zoe Ejemplo", telefono: "70000099", plataforma: "Netflix", matrizId: null, perfil: null, precio: 30,
    estado: "Historial", dias: 30, fecha: sumarDiasBoliviaISO(-45, hoy), corte: sumarDiasBoliviaISO(-15, hoy)
  });
  return { plataformas, matrices, ventas, pagos: pagos.filter((p) => p.fecha <= hoy) };
}

function crearPago(venta, matriz, fecha) {
  return {
    id: nuevoId(), ventaId: venta.id, matrizId: matriz?.id ?? null, plataforma: venta.plataforma,
    fecha, monto: Number(venta.precio), costo: matriz ? matriz.costo / matriz.cupos : 0
  };
}

export const enUso = (v) => v.estado !== "Historial";
export const matrizDe = (datos, venta) => datos.matrices.find((m) => m.id === venta.matrizId) || null;
export const ocupanteDe = (datos, matriz, perfil) =>
  datos.ventas.find((v) => enUso(v) && v.matrizId === matriz.id && v.perfil === perfil) || null;

export function perfilesLibres(datos, matriz, hoy) {
  if (diasHastaFecha(matriz.corte, hoy) < 0) return [];
  return Array.from({ length: matriz.cupos }, (_, i) => i + 1).filter((n) => !ocupanteDe(datos, matriz, n));
}

export const cuposLibres = (datos, plataforma, hoy) =>
  datos.matrices.filter((m) => m.plataforma === plataforma)
    .reduce((total, m) => total + perfilesLibres(datos, m, hoy).length, 0);

export const recuperadoDe = (datos, matriz) =>
  datos.pagos.filter((p) => p.matrizId === matriz.id && p.fecha >= matriz.inicio).reduce((t, p) => t + p.monto, 0);

// Busca el primer perfil libre; si se pasa una matriz, solo ahí
function buscarCupo(datos, plataforma, hoy, { matrizId = "", evitar = null } = {}) {
  for (const m of datos.matrices) {
    if (m.plataforma !== plataforma || (matrizId && m.id !== matrizId) || m.id === evitar) continue;
    const [perfil] = perfilesLibres(datos, m, hoy);
    if (perfil) return { matriz: m, perfil };
  }
  return null;
}

export function vender(datos, { cliente, telefono, plataforma, matrizId, dias, precio }, hoy) {
  const cupo = buscarCupo(datos, plataforma, hoy, { matrizId });
  if (!cupo) return null;
  const venta = {
    id: nuevoId(), cliente, telefono, plataforma, matrizId: cupo.matriz.id, perfil: cupo.perfil, precio, dias,
    estado: "Activa", fecha: hoy, corte: sumarDiasBoliviaISO(dias, hoy)
  };
  return {
    venta,
    datos: { ...datos, ventas: [venta, ...datos.ventas], pagos: [...datos.pagos, crearPago(venta, cupo.matriz, hoy)] }
  };
}

const conVenta = (datos, venta) => ({ ...datos, ventas: datos.ventas.map((v) => (v.id === venta.id ? venta : v)) });
export const editarVenta = (datos, id, cambios) =>
  conVenta(datos, { ...datos.ventas.find((v) => v.id === id), ...cambios });

// Suma los días al corte que tenía; si ya venció, cuenta desde hoy
export function renovarVenta(datos, id, { dias, precio }, hoy) {
  const anterior = datos.ventas.find((v) => v.id === id);
  const base = anterior.corte > hoy ? anterior.corte : hoy;
  const venta = { ...anterior, dias, precio, corte: sumarDiasBoliviaISO(dias, base), estado: "Activa" };
  const nuevos = conVenta(datos, venta);
  return { venta, datos: { ...nuevos, pagos: [...datos.pagos, crearPago(venta, matrizDe(datos, venta), hoy)] } };
}

export const sacarCliente = (datos, id) => editarVenta(datos, id, { estado: "Historial", matrizId: null, perfil: null });

// Pasa al cliente a otra cuenta de la misma plataforma, con su misma fecha de corte
export function reemplazar(datos, id, hoy) {
  const actual = datos.ventas.find((v) => v.id === id);
  const cupo = buscarCupo(datos, actual.plataforma, hoy, { evitar: actual.matrizId }) || buscarCupo(datos, actual.plataforma, hoy);
  if (!cupo) return null;
  const venta = { ...actual, matrizId: cupo.matriz.id, perfil: cupo.perfil, estado: "Activa" };
  return { venta, datos: conVenta(datos, venta) };
}

export const editarMatriz = (datos, id, cambios) =>
  ({ ...datos, matrices: datos.matrices.map((m) => (m.id === id ? { ...m, ...cambios } : m)) });

export function renovarMatriz(datos, id, { dias, costo }) {
  const m = datos.matrices.find((x) => x.id === id);
  return editarMatriz(datos, id, { inicio: m.corte, corte: sumarDiasBoliviaISO(dias, m.corte), costo });
}

export const agregarMatriz = (datos, { plataforma, correo, clave, costo, cupos, dias }, hoy) => ({
  ...datos,
  matrices: [
    { id: nuevoId(), plataforma, correo, clave, costo, cupos, inicio: hoy, corte: sumarDiasBoliviaISO(dias, hoy) },
    ...datos.matrices
  ]
});

export function resumen(datos, dias, hoy) {
  const desde = sumarDiasBoliviaISO(1 - dias, hoy);
  const pagos = datos.pagos.filter((p) => p.fecha >= desde && p.fecha <= hoy);
  const sumar = (lista) => {
    const ingreso = lista.reduce((t, p) => t + p.monto, 0);
    const costo = lista.reduce((t, p) => t + p.costo, 0);
    return { ventas: lista.length, ingreso, costo, ganancia: ingreso - costo };
  };
  const porDia = Array.from({ length: dias }, (_, i) => {
    const fecha = sumarDiasBoliviaISO(i, desde);
    return { fecha, ...sumar(pagos.filter((p) => p.fecha === fecha)) };
  });
  const porPlataforma = datos.plataformas
    .map(({ nombre }) => ({ nombre, ...sumar(pagos.filter((p) => p.plataforma === nombre)) }))
    .filter((p) => p.ventas > 0)
    .sort((a, b) => b.ganancia - a.ganancia);
  return { ...sumar(pagos), porDia, porPlataforma };
}

// ---- Mensajes para el cliente ----
export function mensajeEntrega(marca, datos, venta, titulo = "ENTREGA DE CUENTA") {
  const m = matrizDe(datos, venta);
  return [
    `✨ *${marca.toUpperCase()} - ${titulo}*`,
    `¡Hola *${venta.cliente}*!`,
    [
      `📺 *Plataforma:* ${venta.plataforma}`,
      `📧 *Correo:* ${m?.correo || "—"}`,
      `🔑 *Contraseña:* ${m?.clave || "—"}`,
      `👤 *Perfil:* ${venta.perfil ? `Perfil ${venta.perfil}` : "—"}`,
      `⏳ *Plan:* ${venta.dias} días | 📅 *Vence:* ${formatearFechaDMA(venta.corte)}`
    ].join("\n"),
    "📋 *REGLAS:*\n- Solo 1 dispositivo.\n- No cambiar el correo ni la contraseña.",
    `Gracias por confiar en *${marca}*.`
  ].join("\n\n");
}

export function mensajeRenovado(marca, venta) {
  return `✅ *${marca.toUpperCase()} - RENOVACIÓN LISTA*\n\n¡Gracias *${venta.cliente}*!\n📺 ${venta.plataforma} · Perfil ${venta.perfil}\n⏳ Renovado ${venta.dias} días\n📅 *Nuevo vencimiento:* ${formatearFechaDMA(venta.corte)}`;
}

export function mensajeAviso(marca, venta, hoy) {
  const d = diasHastaFecha(venta.corte, hoy);
  const cuando = d < 0 ? `venció el ${formatearFechaDMA(venta.corte)}` : d === 0 ? "vence hoy" : d === 1 ? "vence mañana" : `vence en ${d} días`;
  return `Hola *${venta.cliente}* 👋\nTe escribe *${marca}*. Tu cuenta de *${venta.plataforma}* ${cuando}.\n\n¿Te la renuevo por ${venta.dias} días más? Son *${bs(venta.precio)}*.`;
}

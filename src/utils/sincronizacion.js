// Decide qué volver a pedir a Supabase después de guardar, para no descargar toda la base.
// Una escritura se anota con las filas que tocó; solo esas filas se vuelven a leer.

export const TABLAS_POR_FILAS = {
  suscripciones: { orden: "creado_en", columnas: "*" },
  movimientos_yolo: { orden: "fecha", columnas: "*" },
  clientes: { orden: "creado_en", columnas: "*" },
  matrices_stock: { orden: "creado_en", columnas: "*, perfiles_matriz(*)" }
};

// Columnas que sirven para volver a encontrar las mismas filas después de cambiarlas
const COLUMNAS_FIJAS = ["id", "referencia_id", "matriz_id", "suscripcion_id"];
const MAX_VALORES = 80;
const MARGEN_NUEVAS_MS = 10 * 60 * 1000;

const leerJson = (texto) => {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
};
const enLista = (valor) => (Array.isArray(valor) ? valor : valor ? [valor] : []);
const valoresDe = (filas, columna) =>
  filas.length > 0 && filas.every((f) => f?.[columna] != null) ? [...new Set(filas.map((f) => String(f[columna])))] : null;

// Resume una escritura ya aceptada: { tabla, metodo, filtro } | { tabla, metodo, nuevas } | { tabla, metodo }
export function describirEscritura(url, metodo, cuerpo, respuesta) {
  const { pathname, searchParams } = new URL(url);
  const ruta = pathname.split("/rest/v1/")[1] || "";
  if (ruta.startsWith("rpc/")) return { rpc: ruta.slice(4) };
  const base = { tabla: ruta, metodo };
  const enviadas = enLista(leerJson(cuerpo));

  const ids = valoresDe(enLista(leerJson(respuesta)), "id");
  if (ids) return { ...base, filtro: { columna: "id", valores: ids } };

  if (metodo === "POST") {
    const matrices = ruta === "perfiles_matriz" ? valoresDe(enviadas, "matriz_id") : null;
    if (matrices) return { ...base, filtro: { columna: "matriz_id", valores: matrices } };
    return searchParams.has("on_conflict") ? base : { ...base, nuevas: true };
  }
  for (const columna of COLUMNAS_FIJAS) {
    const condicion = searchParams.get(columna) || "";
    const valores = condicion.startsWith("eq.") ? [condicion.slice(3)]
      : /^in\.\(.+\)$/.test(condicion) ? condicion.slice(4, -1).split(",").map((v) => v.replace(/^"|"$/g, "")) : null;
    // Si la escritura cambia esa misma columna, ya no sirve para encontrar las filas
    if (valores && !enviadas.some((f) => Object.hasOwn(f, columna))) return { ...base, filtro: { columna, valores } };
  }
  return base;
}

export const planVacio = () => ({ completas: new Set(), filtros: [], nuevas: new Set() });

export function planificar(escrituras, matrices) {
  const plan = planVacio();
  const agregarFiltro = (tabla, { columna, valores }) => {
    if (valores.length > MAX_VALORES) return plan.completas.add(tabla);
    const igual = plan.filtros.find((f) => f.tabla === tabla && f.columna === columna);
    if (!igual) return plan.filtros.push({ tabla, columna, valores: [...valores] });
    igual.valores = [...new Set([...igual.valores, ...valores])];
    if (igual.valores.length > MAX_VALORES) plan.completas.add(tabla);
  };

  for (const { rpc, tabla, metodo, filtro, nuevas } of escrituras) {
    if (rpc) {
      ["matrices_stock", "suscripciones", "ajustes_sistema"].forEach((t) => plan.completas.add(t));
    } else if (tabla === "perfiles_matriz") {
      // Los perfiles se leen dentro de su matriz
      const ids = filtro?.columna === "matriz_id" ? filtro.valores
        : filtro?.columna === "id" ? filtro.valores.map((id) =>
          matrices.find((m) => (m.perfiles_matriz || []).some((p) => String(p.id) === id))?.id) : [undefined];
      if (ids.some((id) => id == null)) plan.completas.add("matrices_stock");
      else agregarFiltro("matrices_stock", { columna: "id", valores: ids.map(String) });
    } else if (!TABLAS_POR_FILAS[tabla]) {
      plan.completas.add(tabla);
    } else if (filtro) {
      agregarFiltro(tabla, filtro);
    } else if (nuevas) {
      plan.nuevas.add(tabla);
    } else {
      plan.completas.add(tabla);
    }
    // Al borrar una matriz la base también puede cambiar sus cuentas
    if (tabla === "matrices_stock" && metodo === "DELETE") plan.completas.add("suscripciones");
  }
  return plan;
}

// Une las filas recién leídas con las que ya estaban. Con filtro, las que ya no vuelven se quitan.
export function unirFilas(previas, leidas, tabla, filtro = null) {
  const { orden } = TABLAS_POR_FILAS[tabla];
  const ids = new Set(leidas.map((f) => f.id));
  const buscados = filtro ? new Set(filtro.valores) : null;
  const quedan = previas.filter((f) => !ids.has(f.id) && !(buscados && buscados.has(String(f[filtro.columna]))));
  return [...quedan, ...leidas].sort((a, b) => String(b[orden] || "").localeCompare(String(a[orden] || "")));
}

// Desde cuándo pedir filas nuevas, con un margen por si dos equipos guardan casi a la vez
export function desdeCuandoPedir(filas, tabla, ahora = Date.now()) {
  const { orden } = TABLAS_POR_FILAS[tabla];
  let ultima = 0;
  for (const fila of filas) {
    const momento = Date.parse(fila[orden]);
    if (momento > ultima && momento <= ahora) ultima = momento;
  }
  return ultima ? new Date(ultima - MARGEN_NUEVAS_MS).toISOString() : null;
}

const POR_PAGINA = 1000;

// Supabase entrega como máximo 1000 filas por consulta: se piden todas las páginas
export async function leerTodasLasFilas(crearConsulta, paginasJuntas = 1) {
  const filas = new Map();
  for (let pagina = 0; ; pagina += paginasJuntas) {
    const respuestas = await Promise.all(Array.from({ length: paginasJuntas }, (_, i) => {
      const inicio = (pagina + i) * POR_PAGINA;
      return crearConsulta().order("id", { ascending: true }).range(inicio, inicio + POR_PAGINA - 1);
    }));
    const fallida = respuestas.find((r) => r.error);
    if (fallida) return { data: null, error: fallida.error };
    for (const { data } of respuestas) for (const fila of data) filas.set(fila.id, fila);
    if (respuestas.at(-1).data.length < POR_PAGINA) return { data: [...filas.values()], error: null };
  }
}

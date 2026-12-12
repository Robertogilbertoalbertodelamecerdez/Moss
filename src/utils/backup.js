import { supabase } from "@/config";

// El orden conserva las dependencias que usa la restauración.
const tablasBackup = [
  ["sub_admins", "id"],
  ["plataformas", "nombre"],
  ["ajustes_sistema", "clave"],
  ["proveedores", "id"],
  ["revendedores", "id"],
  ["clientes", "id"],
  ["matrices_stock", "id"],
  ["perfiles_matriz", "id"],
  ["suscripciones", "id"],
  ["movimientos_yolo", "id"]
];
const tamanoLote = 500;

async function leerTabla(tabla, clave) {
  const filas = [];
  while (true) {
    const { data, error } = await supabase.from(tabla).select("*").order(clave)
      .range(filas.length, filas.length + tamanoLote - 1);
    if (error || !Array.isArray(data)) {
      throw new Error(`No se pudo leer ${tabla}${error?.message ? `: ${error.message}` : "."}`);
    }
    if (data.length === 0) return filas;
    filas.push(...data);
  }
}

export async function prepararBackup() {
  const tablas = await Promise.all(tablasBackup.map(async ([tabla, clave]) => [tabla, await leerTabla(tabla, clave)]));
  return {
    fecha_backup: new Date().toISOString(),
    version: "MOSS_CRM_8.0",
    ...Object.fromEntries(tablas)
  };
}

export async function restaurarBackup(backup) {
  if (!backup || typeof backup !== "object" || Array.isArray(backup)) {
    throw new Error("El archivo no contiene un respaldo válido.");
  }
  const tablasPresentes = tablasBackup.filter(([tabla]) => Object.hasOwn(backup, tabla));
  if (tablasPresentes.length === 0) throw new Error("El archivo no contiene tablas de MOSS.");
  for (const [tabla, clave] of tablasPresentes) {
    const filas = backup[tabla];
    if (!Array.isArray(filas) || filas.some((fila) => !fila || typeof fila !== "object" || fila[clave] == null || fila[clave] === "")) {
      throw new Error(`La tabla ${tabla} contiene datos inválidos.`);
    }
  }

  for (const [tabla, clave] of tablasPresentes) {
    const filas = backup[tabla];
    for (let inicio = 0; inicio < filas.length; inicio += tamanoLote) {
      const { error } = await supabase.from(tabla).upsert(filas.slice(inicio, inicio + tamanoLote), {
        onConflict: clave,
        ignoreDuplicates: true
      });
      if (error) {
        throw new Error(`La restauración se detuvo en ${tabla}: ${error.message}. Las filas ya aplicadas se conservan. Puedes reintentar con el mismo archivo.`);
      }
    }
  }
}

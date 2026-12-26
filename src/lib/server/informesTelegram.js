import "server-only";
import { extraerFechaLocalISO, formatearFechaDMA, obtenerFechaBoliviaISO, obtenerLunesDeSemanaBolivia, sumarDiasBoliviaISO } from "@/config";
import { admiteCobroRevendedor, esCobroPendienteRevendedor } from "@/utils/cobrosRevendedor";
import { esRenovable } from "@/utils/renovables";
import { calcularGananciaVenta } from "@/utils/ganancia";
import { esReventaSinCobro } from "@/utils/ventasRegistradas";
import { darMasTiempo, informeCodigos } from "@/lib/server/codigosCliente";
import { baseDeDatos } from "@/lib/server/baseDeDatos";
import { informeSeguridad, resumenSeguridad } from "@/lib/server/seguridadMoss";
import { escaparTelegram as escapar, negritaTelegram as negrita } from "@/lib/server/telegramMoss";

const moneda = (monto) => `Bs ${monto.toFixed(2)}`;
const importe = (valor) => Number.isFinite(Number(valor)) ? Number(valor) : 0;
const nombre = (valor, respaldo) => String(valor || respaldo).replace(/\s+/g, " ").trim().slice(0, 70);
const columnasCobros = "id,estado,en_papelera,tipo_comprador,pagado_al_admin,precio_venta,nombre_cliente";
const columnasMatriz = "id,plataforma,correo,fecha_corte_matriz,nombre_proveedor";
const columnasAcceso = "id,matriz_id,perfil_id,estado,fecha_corte";
const estadosLiberables = ["Activa", "Caida", "Vencida"];
const ayuda = [
  negrita("MOSS · Comandos"),
  `${negrita("/reporte")} — ventas de ayer, pagos pendientes y vencimientos`,
  `${negrita("/vencimientos")} — matrices, proveedores y clientes vigentes`,
  `${negrita("/liberar")} — clientes que vencen hoy y accesos por revocar. Usa /liberar mañana para ver el siguiente día`,
  `${negrita("/claves")} — matrices donde conviene cambiar la contraseña y cuántos cupos se liberan`,
  `${negrita("/ventas")} — hoy, ayer, semana o mes. Ejemplo: /ventas ayer`,
  `${negrita("/pagos")} — cobros pendientes de revendedores y fiado de subadministradores`,
  `${negrita("/codigos")} — clientes que piden usar otra vez el código 2FA`,
  `${negrita("/seguridad")} — intentos fallidos, bloqueos y entradas. Usa /seguridad semana para ver 7 días`,
  `${negrita("/ayuda")} o ${negrita("/help")} — muestra esta lista`
].join("\n\n");

const delAdmin = (consulta, campo = "admin_propietario") => consulta.or(`${campo}.eq.admin,${campo}.is.null`);

async function leerFilas(crearConsulta) {
  const filas = [];
  let ultimoId;
  while (true) {
    let consulta = crearConsulta().order("id", { ascending: true }).limit(500);
    if (ultimoId != null) consulta = consulta.gt("id", ultimoId);
    const { data, error } = await consulta;
    if (error) throw new Error("No se pudo leer un informe de MOSS.");
    if (!data.length) return filas;
    filas.push(...data);
    ultimoId = data.at(-1).id;
  }
}

async function leerPorIds(ids, crearConsulta) {
  const filas = [];
  for (let i = 0; i < ids.length; i += 80) {
    filas.push(...await leerFilas(() => crearConsulta(ids.slice(i, i + 80))));
  }
  return filas;
}

function interpretarConsulta(texto) {
  const consulta = texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()
    .replace(/^\/(\w+)@\w+/, "/$1");
  if (/^\/(ayuda|help|start)(\s|$)/.test(consulta)) return { tipo: "ayuda" };
  const permiso = consulta.match(/^\/codigo_([0-9a-f]{12})\b/);
  if (permiso) return { tipo: "permiso", prefijo: permiso[1] };
  if (/\bcodigos?\b/.test(consulta)) return { tipo: "codigos" };
  const periodo = consulta.includes("ayer") ? "ayer" : consulta.includes("semana") ? "semana" :
    /\bmes\b/.test(consulta) ? "mes" : "hoy";
  if (/\b(reporte|resumen)\b/.test(consulta)) return { tipo: "reporte" };
  const pideHoy = /\bhoy\b/.test(consulta);
  const pideManana = /\bmanana\b/.test(consulta);
  if (/^\/liberar(\s|$)/.test(consulta)) {
    return { tipo: "liberar", solo: pideHoy && pideManana ? null : pideManana ? "manana" : "hoy" };
  }
  if (/\b(seguridad|accesos?)\b/.test(consulta)) return { tipo: "seguridad", dias: periodo === "semana" ? 7 : 1 };
  if (/\b(claves?|contrasenas?)\b/.test(consulta)) return { tipo: "claves" };
  if (/\b(vencimientos?|vencen?|vencer|caducan?)\b/.test(consulta)) {
    return { tipo: "vencimientos", solo: pideHoy === pideManana ? null : pideHoy ? "hoy" : "manana" };
  }
  if (/\b(pendientes?|pagos?|deben|deudas?|cobros?)\b/.test(consulta)) return { tipo: "pagos" };
  if (/\b(ventas?|vendi|vendimos|vendido|facture|cobre)\b/.test(consulta)) return { tipo: "ventas", periodo };
  return { tipo: "ayuda" };
}

async function informeVentas(db, hoy, periodo) {
  const hasta = periodo === "ayer" ? sumarDiasBoliviaISO(-1, hoy) : hoy;
  const desde = periodo === "semana" ? obtenerLunesDeSemanaBolivia(hoy) :
    periodo === "mes" ? `${hoy.slice(0, 7)}-01` : hasta;
  const fin = sumarDiasBoliviaISO(1, hasta);
  const [ventas, movimientos] = await Promise.all([
    leerFilas(() => delAdmin(db.from("suscripciones").select("id,precio_venta,costo_proveedor,origen,matriz_id,admin_propietario,estado,plataforma")
      .not("en_papelera", "is", true).gte("fecha_venta", desde).lt("fecha_venta", fin))),
    leerFilas(() => delAdmin(db.from("movimientos_yolo").select("id,tipo,monto,fecha,afecta_ganancia_neta")
      .gte("fecha", desde)
      .lt("fecha", sumarDiasBoliviaISO(1, fin))))
  ]);
  const registradas = ventas.filter((venta) => venta.estado !== "Reembolsada" && !esReventaSinCobro(venta));
  const total = registradas.reduce((suma, venta) => suma + importe(venta.precio_venta), 0);
  const delPeriodo = movimientos.filter((mov) => {
    const fecha = extraerFechaLocalISO(mov.fecha);
    return fecha >= desde && fecha <= hasta;
  });
  const sumar = (filas) => filas.reduce((suma, mov) => suma + importe(mov.monto), 0);
  const cobrado = delPeriodo.reduce((suma, mov) => {
    if (!["Ingreso Venta", "Renovacion", "Reembolso"].includes(mov.tipo)) return suma;
    const monto = importe(mov.monto);
    return suma + (mov.tipo === "Reembolso" ? -Math.abs(monto) : monto);
  }, 0);

  // Misma cuenta que la tarjeta "Ganancia Neta (Profit)" del panel
  const matrizIds = [...new Set(registradas.filter((venta) => venta.origen === "stock" && venta.matriz_id)
    .map((venta) => venta.matriz_id))];
  const matrices = await leerPorIds(matrizIds, (ids) => db.from("matrices_stock")
    .select("id,costo_total,capacidad_total,admin_propietario").in("id", ids));
  const matrizPorId = new Map(matrices.map((matriz) => [matriz.id, matriz]));
  const ganancia = registradas.reduce((suma, venta) => suma + calcularGananciaVenta(venta, matrizPorId.get(venta.matriz_id)), 0) +
    sumar(delPeriodo.filter((mov) => mov.tipo === "Renovacion" || (mov.tipo === "Ajuste Manual" && mov.afecta_ganancia_neta)));
  const netoBanco = sumar(delPeriodo.filter((mov) => mov.afecta_ganancia_neta));

  const fecha = desde === hasta ? formatearFechaDMA(hasta) : `${formatearFechaDMA(desde)} al ${formatearFechaDMA(hasta)}`;
  const lineas = [
    negrita(`Ventas · ${fecha}`),
    `Ventas registradas: ${registradas.length}`,
    `Importe de las ventas: ${moneda(total)}`,
    `Cobrado en banco, descontando reembolsos: ${moneda(cobrado)}`,
    negrita(`Ganancia neta (profit): ${moneda(ganancia)}`),
    `Neto del banco, con pagos de matrices y proveedores: ${moneda(netoBanco)}`
  ];
  if (registradas.length) lineas.push("", negrita("Ventas por plataforma"), ...listarPlataformas(registradas));
  return lineas.join("\n");
}

const sumarPorNombre = (grupos, etiqueta, monto) => grupos.set(etiqueta, (grupos.get(etiqueta) || 0) + monto);

async function informePagos(db) {
  const [avisos, cuentasPendientes, fiadas, abonos, subAdmins] = await Promise.all([
    leerFilas(() => delAdmin(db.from("notificaciones_sistema")
      .select("id,suscripcion_id,monto_cobrar,nombre_revendedor").eq("tipo", "venta_revendedor")
      .not("pagado", "is", true), "admin_destino")),
    leerFilas(() => delAdmin(db.from("suscripciones").select(columnasCobros).eq("tipo_comprador", "revendedor")
      .eq("pagado_al_admin", false).not("en_papelera", "is", true))),
    leerFilas(() => db.from("suscripciones").select("id,admin_propietario,tipo_comprador,matriz_id,nombre_proveedor,costo_proveedor")
      .neq("admin_propietario", "admin").not("pagado_al_admin", "is", true).not("en_papelera", "is", true)),
    leerFilas(() => delAdmin(db.from("movimientos_yolo").select("id,referencia_id,monto").eq("tipo", "Abono Fie Admin"))),
    leerFilas(() => db.from("sub_admins").select("id,nombre").not("activo", "is", false))
  ]);
  const cuentasPorId = new Map(cuentasPendientes.map((cuenta) => [cuenta.id, cuenta]));
  const faltantes = [...new Set(avisos.map((aviso) => aviso.suscripcion_id).filter((id) => id && !cuentasPorId.has(id)))];
  for (let i = 0; i < faltantes.length; i += 80) {
    const ids = faltantes.slice(i, i + 80);
    const cuentas = await leerFilas(() => db.from("suscripciones").select(columnasCobros).in("id", ids));
    for (const cuenta of cuentas) cuentasPorId.set(cuenta.id, cuenta);
  }
  const conAviso = new Set();
  const revendedores = new Map();
  let cantidad = 0;
  for (const aviso of avisos) {
    const cuenta = cuentasPorId.get(aviso.suscripcion_id);
    if (!admiteCobroRevendedor(cuenta)) continue;
    conAviso.add(cuenta.id);
    const monto = importe(aviso.monto_cobrar);
    if (monto <= 0) continue;
    sumarPorNombre(revendedores, nombre(aviso.nombre_revendedor || cuenta.nombre_cliente, "Revendedor"), monto);
    cantidad++;
  }
  for (const cuenta of cuentasPendientes) {
    if (conAviso.has(cuenta.id) || !esCobroPendienteRevendedor(cuenta)) continue;
    sumarPorNombre(revendedores, nombre(cuenta.nombre_cliente, "Revendedor"), importe(cuenta.precio_venta));
    cantidad++;
  }
  const totalRev = [...revendedores.values()].reduce((suma, monto) => suma + monto, 0);
  const lineas = [
    negrita("Pagos pendientes"),
    "",
    negrita("Revendedores"),
    `Cobros pendientes: ${cantidad}`,
    `Total por cobrar: ${moneda(totalRev)}`,
    ...[...revendedores].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([persona, monto]) => `• ${negrita(persona)}: ${moneda(monto)}`)
  ];
  if (revendedores.size > 12) lineas.push(`• Otros revendedores: ${revendedores.size - 12}`);

  if (fiadas.length) {
    const matrices = await leerFilas(() => db.from("matrices_stock").select("id,admin_propietario"));
    const propietarios = new Map(matrices.map((matriz) => [matriz.id, matriz.admin_propietario || "admin"]));
    const saldos = new Map();
    for (const cuenta of fiadas) {
      const matrizDelAdmin = cuenta.matriz_id && (propietarios.get(cuenta.matriz_id) || "admin") === "admin";
      if (matrizDelAdmin || cuenta.tipo_comprador === "subadmin" || /moss/i.test(cuenta.nombre_proveedor || "")) {
        sumarPorNombre(saldos, cuenta.admin_propietario, importe(cuenta.costo_proveedor));
      }
    }
    for (const abono of abonos) sumarPorNombre(saldos, abono.referencia_id, -Math.abs(importe(abono.monto)));
    const deudores = subAdmins.filter((sub) => saldos.get(sub.id) > 0);
    if (deudores.length) {
      const total = deudores.reduce((suma, sub) => suma + saldos.get(sub.id), 0);
      lineas.push("", negrita("Fiado de subadministradores"), `Total por cobrar: ${moneda(total)}`,
        ...deudores.slice(0, 8).map((sub) => `• ${negrita(nombre(sub.nombre, "Subadministrador"))}: ${moneda(saldos.get(sub.id))}`));
    }
  }
  return lineas.join("\n");
}

function listarPlataformas(cuentas) {
  const plataformas = new Map();
  for (const cuenta of cuentas) sumarPorNombre(plataformas, nombre(cuenta.plataforma, "Sin plataforma"), 1);
  const resumen = [...plataformas].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
  const lineas = resumen.slice(0, 8).map(([plataforma, cantidad]) => `• ${negrita(plataforma)}: ${cantidad}`);
  if (plataformas.size > 8) {
    const otros = resumen.slice(8).reduce((suma, [, cantidad]) => suma + cantidad, 0);
    lineas.push(`• ${negrita("Otras plataformas")}: ${otros}`);
  }
  return lineas;
}

function diasDelInforme(hoy, solo) {
  const manana = sumarDiasBoliviaISO(1, hoy);
  return solo === "hoy" ? [["Hoy", hoy]] : solo === "manana" ? [["Mañana", manana]] :
    [["Hoy", hoy], ["Mañana", manana]];
}

const estadoConPlanVigente = (cuenta) => !cuenta.estado || cuenta.estado === "Activa" || cuenta.estado === "Caida";

function contarPlanesPorMatriz(cuentas, desde) {
  const totales = new Map();
  for (const cuenta of cuentas) {
    const fecha = extraerFechaLocalISO(cuenta.fecha_corte);
    if (estadoConPlanVigente(cuenta) && fecha >= desde) {
      sumarPorNombre(totales, cuenta.matriz_id, 1);
    }
  }
  return totales;
}

function leerPlanesVigentes(db, matrices, hoy) {
  return leerPorIds(matrices.map((matriz) => matriz.id), (ids) => db.from("suscripciones")
    .select(columnasAcceso).not("en_papelera", "is", true).in("matriz_id", ids).gte("fecha_corte", hoy)
    .or("estado.in.(Activa,Caida),estado.is.null"));
}

// ChatGPT, Prime y las marcadas como No Renovable no salen en vencimientos, liberar ni claves
async function leerFiltroRenovables(db) {
  const { data } = await db.from("plataformas").select("*");
  return ({ plataforma }) => esRenovable(plataforma, data || []);
}

function identificarMatriz(matriz) {
  const correo = String(matriz.correo || "").replace(/\s+/g, " ").trim().slice(0, 254);
  return [
    negrita(nombre(matriz.plataforma, "Matriz")),
    `Correo: ${escapar(correo || "Sin correo")}`,
    `Proveedor: ${escapar(nombre(matriz.nombre_proveedor, "Sin asignar"))}`
  ].join("\n");
}

function vencimientoDeMatriz(matriz, hoy) {
  const corte = extraerFechaLocalISO(matriz.fecha_corte_matriz);
  if (!corte) return "La matriz no tiene fecha de vencimiento";
  const cuando = corte < hoy ? "La matriz venció" : "La matriz vence";
  return `${cuando}: ${formatearFechaDMA(corte)}${corte === hoy ? " (hoy)" : ""}`;
}

async function informeVencimientos(db, hoy, solo, detallado = true) {
  const dias = diasDelInforme(hoy, solo);
  const fechas = dias.map(([, fecha]) => fecha);
  const [seRenueva, todasLasMatrices, cuentas] = await Promise.all([
    leerFiltroRenovables(db),
    leerFilas(() => delAdmin(db.from("matrices_stock").select(columnasMatriz)
      .not("en_papelera", "is", true).in("fecha_corte_matriz", fechas))),
    leerFilas(() => delAdmin(db.from("suscripciones").select("id,plataforma,fecha_corte,fecha_renovacion_proveedor,avisado_renovacion,estado")
      .not("en_papelera", "is", true)
      .or(`fecha_corte.in.(${fechas.join(",")}),fecha_renovacion_proveedor.in.(${fechas.join(",")})`)))
  ]);
  const matrices = todasLasMatrices.filter(seRenueva);
  const activas = cuentas.filter((cuenta) => estadoConPlanVigente(cuenta) && seRenueva(cuenta));
  const planes = detallado ? await leerPlanesVigentes(db, matrices, hoy) : [];
  const clientesVigentes = contarPlanesPorMatriz(planes, hoy);
  const secciones = dias.map(([etiqueta, fecha]) => {
    const matricesDia = matrices.filter((matriz) => extraerFechaLocalISO(matriz.fecha_corte_matriz) === fecha);
    const subsDia = activas.filter((cuenta) => extraerFechaLocalISO(cuenta.fecha_corte) === fecha);
    const proveedorDia = activas.filter((cuenta) => extraerFechaLocalISO(cuenta.fecha_renovacion_proveedor) === fecha &&
      fecha < extraerFechaLocalISO(cuenta.fecha_corte));
    const siguen = contarPlanesPorMatriz(planes, sumarDiasBoliviaISO(1, fecha));
    const resumenMatrices = negrita(`Matrices que vencen: ${matricesDia.length}`);
    const detalleMatrices = detallado ? matricesDia.map((matriz) => [
      identificarMatriz(matriz),
      `Clientes vigentes hoy: ${clientesVigentes.get(matriz.id) || 0}`,
      `Siguen vigentes después del corte: ${siguen.get(matriz.id) || 0}`
    ].join("\n")) : matricesDia.slice(0, 5).map((matriz) =>
      `• ${negrita(nombre(matriz.plataforma, "Matriz"))} · Proveedor: ${escapar(nombre(matriz.nombre_proveedor, "Sin asignar"))}`);
    if (!detallado && matricesDia.length > 5) {
      detalleMatrices.push(`Otras matrices: ${matricesDia.length - 5}. Consulta /vencimientos para verlas.`);
    }
    const resumenClientes = [
      negrita("Suscripciones de clientes"),
      `Vencen: ${subsDia.length}`,
      `Falta avisar a: ${subsDia.filter((cuenta) => !cuenta.avisado_renovacion).length}`,
      ...listarPlataformas(subsDia)
    ];
    if (proveedorDia.length) resumenClientes.push(`Renovaciones con proveedor antes del corte del cliente: ${proveedorDia.length}`);
    const fichas = detallado ? detalleMatrices : [detalleMatrices.join("\n")].filter(Boolean);
    return [negrita(`${etiqueta} · ${formatearFechaDMA(fecha)}`), resumenMatrices, ...fichas,
      resumenClientes.join("\n")].join("\n\n");
  });
  return [negrita("Vencimientos"), ...secciones].join("\n\n");
}

async function informeLiberar(db, hoy, solo) {
  const dias = diasDelInforme(hoy, solo);
  const fechas = dias.map(([, fecha]) => fecha);
  const [conCorte, porRevocar] = await Promise.all([
    leerFilas(() => db.from("suscripciones").select(columnasAcceso).not("en_papelera", "is", true)
      .not("perfil_id", "is", null).in("estado", estadosLiberables).in("fecha_corte", fechas)),
    leerFilas(() => db.from("suscripciones").select("id,matriz_id").not("en_papelera", "is", true)
      .is("perfil_id", null).not("matriz_id", "is", null).in("estado", ["Por Revocar", "Vencida"]))
  ]);
  const perfilIds = [...new Set(conCorte.map((cuenta) => cuenta.perfil_id))];
  const perfiles = await leerPorIds(perfilIds, (ids) => db.from("perfiles_matriz").select("id,matriz_id").in("id", ids));
  const matrizPorPerfil = new Map(perfiles.map((perfil) => [perfil.id, perfil.matriz_id]));
  const vencenPorDia = new Map(fechas.map((fecha) => [fecha, new Map()]));
  for (const cuenta of conCorte) {
    const matrizId = matrizPorPerfil.get(cuenta.perfil_id);
    const conteo = vencenPorDia.get(extraerFechaLocalISO(cuenta.fecha_corte));
    if (matrizId != null && conteo) sumarPorNombre(conteo, matrizId, 1);
  }
  const pendientes = new Map();
  for (const cuenta of porRevocar) sumarPorNombre(pendientes, cuenta.matriz_id, 1);

  const matrizIds = [...new Set([...pendientes.keys(), ...[...vencenPorDia.values()].flatMap((mapa) => [...mapa.keys()])])];
  const matrices = (await leerPorIds(matrizIds, (ids) => delAdmin(db.from("matrices_stock").select(columnasMatriz)
    .not("en_papelera", "is", true).in("id", ids)))).filter(await leerFiltroRenovables(db));
  const planes = await leerPlanesVigentes(db, matrices, hoy);
  const secciones = dias.map(([etiqueta, fecha]) => {
    const vence = vencenPorDia.get(fecha);
    const siguen = contarPlanesPorMatriz(planes, sumarDiasBoliviaISO(1, fecha));
    const detalle = matrices.filter((matriz) => vence.has(matriz.id)).map((matriz) => {
      const corteMatriz = extraerFechaLocalISO(matriz.fecha_corte_matriz);
      const estado = corteMatriz && corteMatriz < hoy ? "Estado: matriz vencida. Revisar soporte." :
        corteMatriz && corteMatriz <= fecha ? "Estado: la matriz vence para esa fecha." : "";
      const lineas = [
        identificarMatriz(matriz),
        `Clientes que vencen: ${vence.get(matriz.id)}`,
        `Siguen vigentes después: ${siguen.get(matriz.id) || 0}`,
        vencimientoDeMatriz(matriz, hoy)
      ];
      if (estado) lineas.push(estado);
      return lineas.join("\n");
    });
    return [negrita(`${etiqueta} · ${formatearFechaDMA(fecha)}`),
      ...(detalle.length ? detalle : ["Ninguna matriz con clientes que vencen ese día."])].join("\n\n");
  });
  const listos = matrices.filter((matriz) => pendientes.has(matriz.id));
  if (listos.length) {
    secciones.push([negrita("Cambios de contraseña pendientes"),
      ...listos.map((matriz) => `${identificarMatriz(matriz)}\nAccesos por revocar en Stock: ${pendientes.get(matriz.id)}\n${vencimientoDeMatriz(matriz, hoy)}`)].join("\n\n"));
  }
  if (matrices.length) {
    secciones.push("Cuando termine el plan, revisa Liberar en Stock. Si cambias la contraseña de la plataforma, actualízala en MOSS y comparte la nueva con quienes siguen vigentes.");
  }
  return [negrita("Liberar cupos"), ...secciones].join("\n\n");
}

// Mismas reglas que el cambio de contraseña en Stock: salen los clientes ya vencidos y
// el cupo queda libre solo si nadie más usa ese perfil.
async function leerCambiosDeClave(db, hoy) {
  const [vencidos, porRevocar] = await Promise.all([
    leerFilas(() => db.from("suscripciones").select(columnasAcceso).not("en_papelera", "is", true)
      .not("perfil_id", "is", null).in("estado", estadosLiberables).lt("fecha_corte", hoy)),
    leerFilas(() => db.from("suscripciones").select("id,matriz_id").not("en_papelera", "is", true)
      .is("perfil_id", null).not("matriz_id", "is", null).in("estado", ["Por Revocar", "Vencida"]))
  ]);
  const perfilIds = [...new Set(vencidos.map((cuenta) => cuenta.perfil_id))];
  const [perfiles, ocupantes] = await Promise.all([
    leerPorIds(perfilIds, (ids) => db.from("perfiles_matriz").select("id,matriz_id,nombre_perfil,numero_slot,caido").in("id", ids)),
    leerPorIds(perfilIds, (ids) => db.from("suscripciones").select("id,perfil_id").in("perfil_id", ids)
      .not("en_papelera", "is", true).in("estado", ["Activa", "Caida"]))
  ]);
  const salen = new Set(vencidos.map((cuenta) => cuenta.id));
  const enUso = new Set(ocupantes.filter((cuenta) => !salen.has(cuenta.id)).map((cuenta) => cuenta.perfil_id));
  const matrizPorPerfil = new Map(perfiles.map((perfil) => [perfil.id, perfil.matriz_id]));

  const accesos = new Map();
  for (const cuenta of vencidos) {
    const matrizId = matrizPorPerfil.get(cuenta.perfil_id);
    if (matrizId != null) sumarPorNombre(accesos, matrizId, 1);
  }
  for (const cuenta of porRevocar) sumarPorNombre(accesos, cuenta.matriz_id, 1);

  // Las matrices que no se renovaron no cuentan: sus cupos no se pueden vender
  const matrices = await leerPorIds([...accesos.keys()], (ids) => delAdmin(db.from("matrices_stock").select(columnasMatriz)
    .not("en_papelera", "is", true).gte("fecha_corte_matriz", hoy).in("id", ids)));
  return matrices.filter(await leerFiltroRenovables(db)).map((matriz) => ({
    matriz,
    accesos: accesos.get(matriz.id),
    cupos: perfiles.filter((perfil) => perfil.matriz_id === matriz.id && !perfil.caido && !enUso.has(perfil.id))
      .sort((a, b) => importe(a.numero_slot) - importe(b.numero_slot))
  })).sort((a, b) => b.cupos.length - a.cupos.length || b.accesos - a.accesos);
}

const contar = (cantidad, singular, plural) => `${cantidad} ${cantidad === 1 ? singular : plural}`;

function totalDeClaves(cambios) {
  const cupos = cambios.reduce((suma, { cupos }) => suma + cupos.length, 0);
  return `${contar(cambios.length, "matriz", "matrices")} · ${contar(cupos, "cupo", "cupos")} por liberar`;
}

async function informeClaves(db, hoy) {
  const cambios = await leerCambiosDeClave(db, hoy);
  if (!cambios.length) return [negrita("Cambiar contraseña"), "Ninguna matriz vigente lo necesita hoy."].join("\n\n");
  const vigentes = contarPlanesPorMatriz(await leerPlanesVigentes(db, cambios.map(({ matriz }) => matriz), hoy), hoy);
  const fichas = cambios.map(({ matriz, accesos, cupos }) => {
    const siguen = vigentes.get(matriz.id) || 0;
    const nombres = cupos.map((perfil) => escapar(nombre(perfil.nombre_perfil, `Perfil ${perfil.numero_slot}`))).join(", ");
    return [
      identificarMatriz(matriz),
      `${negrita(`Cupos que se liberan: ${cupos.length}`)}${nombres ? ` (${nombres})` : ""}`,
      `Clientes que pierden el acceso: ${accesos}`,
      `Siguen vigentes: ${siguen}${siguen ? ". Pásales la clave nueva" : ""}`,
      vencimientoDeMatriz(matriz, hoy)
    ].join("\n");
  });
  return [negrita(`Cambiar contraseña: ${totalDeClaves(cambios)}`), ...fichas,
    "Cambia la clave en la plataforma y después en Stock. MOSS libera los cupos al guardar la nueva."].join("\n\n");
}

async function resumenClaves(db, hoy) {
  const cambios = await leerCambiosDeClave(db, hoy);
  return [negrita("Cambios de contraseña"),
    cambios.length ? `${totalDeClaves(cambios)}. Consulta /claves para verlas.` : "Ninguna matriz vigente lo necesita hoy."].join("\n");
}

export async function responderConsultaTelegram(texto, ahora = new Date()) {
  const consulta = interpretarConsulta(texto);
  if (consulta.tipo === "ayuda") return ayuda;
  if (consulta.tipo === "permiso") return darMasTiempo(consulta.prefijo);
  if (consulta.tipo === "codigos") return informeCodigos();
  const db = baseDeDatos();
  const hoy = obtenerFechaBoliviaISO(ahora);
  if (consulta.tipo === "ventas") return informeVentas(db, hoy, consulta.periodo);
  if (consulta.tipo === "pagos") return informePagos(db);
  if (consulta.tipo === "vencimientos") return informeVencimientos(db, hoy, consulta.solo);
  if (consulta.tipo === "seguridad") return informeSeguridad(consulta.dias, ahora);
  if (consulta.tipo === "claves") return informeClaves(db, hoy);
  if (consulta.tipo === "liberar") return informeLiberar(db, hoy, consulta.solo);
  const partes = await Promise.all([informeVentas(db, hoy, "ayer"), informeVencimientos(db, hoy, null, false),
    resumenClaves(db, hoy), informePagos(db), resumenSeguridad(ahora)]);
  return [negrita(`MOSS · Reporte del ${formatearFechaDMA(hoy)}`), ...partes].join("\n\n");
}

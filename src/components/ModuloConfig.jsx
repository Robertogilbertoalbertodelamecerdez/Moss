"use client";
import React, { useState, useRef, useMemo } from "react";
import { coincideBusquedaTelefono } from "@/utils/telefonos";
import { prepararBackup, restaurarBackup } from "@/utils/backup";
import { supabase, PLATAFORMAS, formatearFechaDMA, extraerFechaLocalISO } from "@/config";
import {
  Download,
  Upload,
  Settings,
  Wallet,
  Trash2,
  Truck,
  Link2,
  Tv,
  X,
  MailCheck,
  KeyRound,
  Users,
  Edit3,
  Check,
  Layers,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  History,
  ChevronDown,
  ChevronUp,
  Phone,
  RefreshCw
} from "lucide-react";

const esNoRenovablePorDefecto = (nombrePlat = "") => {
  const p = String(nombrePlat || "").toLowerCase();
  return p.includes("chat") || p.includes("gpt") || p.includes("prime") || p.includes("amazon");
};

export default function ModuloConfig({
  esSuperAdmin = true,
  adminKeyActual = "admin",
  sesionActual = null,
  subAdmins: subAdminsTodos = [],
  matrices = [],
  suscripciones = [],
  clientes = [],
  proveedores = [],
  revendedores = [],
  movimientosYolo = [],
  nombreBilletera = "Yolo",
  setNombreBilletera,
  linkWhatsappMoss = "",
  setLinkWhatsappMoss,
  plataformasList = PLATAFORMAS,
  recargarTodo,
  notificar
}) {
  const subAdmins = subAdminsTodos.filter((sa) => sa.activo !== false);
  const subAdminsInactivos = subAdminsTodos.filter((sa) => sa.activo === false);
  const hayAdminsAsociados = subAdmins.length > 0;
  const subAdminActualObj = !esSuperAdmin
    ? subAdmins.find((sa) => sa.id === adminKeyActual)
    : null;

  const [miTelefonoSoporte, setMiTelefonoSoporte] = useState(
    subAdminActualObj?.telefono || sesionActual?.telefono || ""
  );

  const [restaurando, setRestaurando] = useState(false);
  const [descargandoBackup, setDescargandoBackup] = useState(false);
  const fileInputRef = useRef(null);

  const [modalPlataformas, setModalPlataformas] = useState(false);
  const [modalProveedores, setModalProveedores] = useState(false);
  const [modalRevendedores, setModalRevendedores] = useState(false);
  const [modalSubAdmins, setModalSubAdmins] = useState(false);

  const [subAdminHistorialFie, setSubAdminHistorialFie] = useState(null);
  const [cuentaFieEditandoId, setCuentaFieEditandoId] = useState(null);
  const [nuevoCostoFieInput, setNuevoCostoFieInput] = useState("");
  const [diasExpandidosFie, setDiasExpandidosFie] = useState({});

  const [busquedaProv, setBusquedaProv] = useState("");
  const [busquedaRev, setBusquedaRev] = useState("");
  const [busquedaPlat, setBusquedaPlat] = useState("");

  const [propietarioRevFiltro, setPropietarioRevFiltro] = useState(adminKeyActual);

  const [nuevaPlatNombre, setNuevaPlatNombre] = useState("");
  const [esPorInvitacion, setEsPorInvitacion] = useState(false);
  const [nuevaPlatRenovable, setNuevaPlatRenovable] = useState(true);
  const [nuevaPlatCupos, setNuevaPlatCupos] = useState(5);
  const [nuevaPlatPrecioCli, setNuevaPlatPrecioCli] = useState(20);
  const [nuevaPlatPrecioRev, setNuevaPlatPrecioRev] = useState(10);
  const [nuevaPlatPrecioSubAdmin, setNuevaPlatPrecioSubAdmin] = useState(10);
  const [nuevaPlatPidePass, setNuevaPlatPidePass] = useState(true);
  const [nuevaPlatPidePerfil, setNuevaPlatPidePerfil] = useState(true);
  const [nuevaPlatPidePin, setNuevaPlatPidePin] = useState(false);

  const [platEditando, setPlatEditando] = useState(null);

  const [nombreProv, setNombreProv] = useState("");
  const [telProv, setTelProv] = useState("");
  const [editProv, setEditProv] = useState(null);

  const [nombreRev, setNombreRev] = useState("");
  const [telRev, setTelRev] = useState("");
  const [userRev, setUserRev] = useState("");
  const [pinRev, setPinRev] = useState("1234");
  const [stockPermRev, setStockPermRev] = useState(true);
  const [editRev, setEditRev] = useState(null);

  const [nombreSubAdm, setNombreSubAdm] = useState("");
  const [telSubAdm, setTelSubAdm] = useState("");
  const [userSubAdm, setUserSubAdm] = useState("");
  const [pinSubAdm, setPinSubAdm] = useState("1234");
  const [editSubAdm, setEditSubAdm] = useState(null);

  const obtenerEstadoRenovablePlat = (p) => {
    if (typeof p?.renovable === "boolean") return p.renovable;
    return !esNoRenovablePorDefecto(p?.nombre);
  };

  const esCuentaDeSubAdminVinculadaAMateus = (s) => {
    if ((s.admin_propietario || "admin") === "admin") return false;
    const provMoss = String(s.nombre_proveedor || "").toLowerCase().includes("moss");
    const matDeMateus =
      s.matriz_id &&
      (matrices.find((m) => m.id === s.matriz_id)?.admin_propietario || "admin") === "admin";
    return provMoss || Boolean(matDeMateus) || s.tipo_comprador === "subadmin";
  };

  const obtenerCuentasAlFieDeSubAdmin = (subAdminId) => {
    return suscripciones.filter(
      (s) =>
        !s.en_papelera &&
        s.admin_propietario === subAdminId &&
        esCuentaDeSubAdminVinculadaAMateus(s)
    );
  };

  const obtenerPagosFieDeSubAdmin = (subAdminId) => {
    return movimientosYolo.filter(
      (m) =>
        (m.admin_propietario || "admin") === "admin" &&
        (m.tipo === "Abono Fie Admin" || m.tipo === "Pago Fie Admin Liquidado") &&
        m.referencia_id === subAdminId
    );
  };

  const togglePagadoCuentaIndividualFie = async (cuenta) => {
    const nuevoPagado = cuenta.pagado_al_admin !== true;
    const montoCuenta = Math.abs(Number(cuenta.costo_proveedor || 0));

    await supabase
      .from("suscripciones")
      .update({ pagado_al_admin: nuevoPagado })
      .eq("id", cuenta.id);

    if (nuevoPagado && montoCuenta > 0) {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: "admin",
          tipo: "Abono Fie Admin",
          monto: montoCuenta,
          afecta_ganancia_neta: true,
          descripcion: `Pago cuenta al fíe (${cuenta.plataforma} - ${cuenta.nombre_cliente})`,
          referencia_id: cuenta.admin_propietario
        }
      ]);
      notificar(`✅ Cuenta ${cuenta.plataforma} marcada como Pagada (+Bs ${montoCuenta.toFixed(2)})`);
    } else {
      notificar(`⏳ Cuenta ${cuenta.plataforma} marcada como Pendiente`);
    }

    await recargarTodo();
  };

  const guardarNuevoCostoFieCuenta = async (subId) => {
    const num = Number(nuevoCostoFieInput || 0);
    await supabase
      .from("suscripciones")
      .update({ costo_proveedor: num })
      .eq("id", subId);
    setCuentaFieEditandoId(null);
    await recargarTodo();
    notificar("Precio de esta cuenta al fíe actualizado");
  };

  const cerarDeudaAlFieSubAdmin = async (sa) => {
    const todas = obtenerCuentasAlFieDeSubAdmin(sa.id);
    const pendientes = todas.filter((s) => s.pagado_al_admin !== true);
    const pagos = obtenerPagosFieDeSubAdmin(sa.id);
    const abonosActivos = pagos.filter((m) => m.tipo === "Abono Fie Admin");

    const brutoPend = pendientes.reduce((acc, s) => acc + Number(s.costo_proveedor || 0), 0);
    const totalAbon = abonosActivos.reduce((acc, m) => acc + Math.abs(Number(m.monto || 0)), 0);
    const restante = Math.max(0, brutoPend - totalAbon);

    if (pendientes.length === 0 && restante <= 0) {
      return notificar(`${sa.nombre} no tiene deuda al fíe pendiente.`);
    }

    if (pendientes.length > 0) {
      await supabase
        .from("suscripciones")
        .update({ pagado_al_admin: true })
        .in(
          "id",
          pendientes.map((s) => s.id)
        );
    }

    if (abonosActivos.length > 0) {
      await supabase
        .from("movimientos_yolo")
        .update({ tipo: "Pago Fie Admin Liquidado" })
        .in(
          "id",
          abonosActivos.map((m) => m.id)
        );
    }

    if (restante > 0) {
      await supabase.from("movimientos_yolo").insert([
        {
          admin_propietario: "admin",
          tipo: "Pago Fie Admin Liquidado",
          monto: Math.abs(restante),
          afecta_ganancia_neta: true,
          descripcion: `Liquidación total al fíe de ${sa.nombre} (${pendientes.length} ctas)`,
          referencia_id: sa.id
        }
      ]);
    }

    await recargarTodo();
    notificar(`✅ ¡Deuda al fíe de ${sa.nombre} cerada (+Bs ${restante.toFixed(2)} en tu banco)!`);
  };

  const guardarMiTelefonoSoporteSubAdmin = async () => {
    if (!miTelefonoSoporte.trim()) return notificar("Ingresa tu número de teléfono", "error");
    await supabase
      .from("sub_admins")
      .update({ telefono: miTelefonoSoporte.trim() })
      .eq("id", adminKeyActual);

    const guardada = localStorage.getItem("moss_sesion_v3");
    if (guardada) {
      try {
        const obj = JSON.parse(guardada);
        obj.telefono = miTelefonoSoporte.trim();
        localStorage.setItem("moss_sesion_v3", JSON.stringify(obj));
      } catch {}
    }
    await recargarTodo();
    notificar("📞 Tu número de soporte fue actualizado para tus entregas y revendedores");
  };

  const seleccionarModoInvitacionCrear = (modoInv) => {
    setEsPorInvitacion(modoInv);
    if (modoInv) {
      setNuevaPlatPidePass(false);
      setNuevaPlatPidePerfil(false);
      setNuevaPlatPidePin(false);
      setNuevaPlatCupos(1);
    } else {
      setNuevaPlatPidePass(true);
      setNuevaPlatPidePerfil(true);
      setNuevaPlatCupos(5);
    }
  };

  const agregarNuevaPlataforma = async (e) => {
    e.preventDefault();
    const limpio = nuevaPlatNombre.trim();
    if (!limpio) return notificar("Escribe el nombre de la app", "error");
    const siguienteOrden = plataformasList.length + 1;
    const { error } = await supabase.from("plataformas").upsert(
      [
        {
          nombre: limpio,
          orden: siguienteOrden,
          perfiles_default: esPorInvitacion ? 1 : Number(nuevaPlatCupos || 5),
          precio_cliente: Number(nuevaPlatPrecioCli || 20),
          precio_revendedor: Number(nuevaPlatPrecioRev || 10),
          precio_subadmin: Number(nuevaPlatPrecioSubAdmin || nuevaPlatPrecioRev || 10),
          tiene_extra_2020: limpio.toLowerCase().includes("netflix"),
          pide_pass: esPorInvitacion ? false : nuevaPlatPidePass,
          pide_perfil: esPorInvitacion ? false : nuevaPlatPidePerfil,
          pide_pin: esPorInvitacion ? false : nuevaPlatPidePin,
          renovable: Boolean(nuevaPlatRenovable)
        }
      ],
      { onConflict: "nombre" }
    );
    if (error) return notificar("Error: " + error.message, "error");
    setNuevaPlatNombre("");
    await recargarTodo();
    notificar(`App ${limpio} guardada`);
  };

  const iniciarEdicionPlataforma = (p, idx) => {
    setPlatEditando({
      nombreOriginal: p.nombre,
      nombre: p.nombre,
      orden: p.orden ?? idx + 1,
      perfilesDefault: p.perfilesDefault ?? 5,
      precioCliente: p.precioCliente ?? 20,
      precioRevendedor: p.precioRevendedor ?? 10,
      precioSubAdmin: p.precioSubAdmin ?? p.precioRevendedor ?? 10,
      pidePass: p.pidePass !== false,
      pidePerfil: p.pidePerfil !== false,
      pidePin: p.pidePin !== false,
      renovable: obtenerEstadoRenovablePlat(p)
    });
  };

  const guardarEdicionPlataforma = async () => {
    if (!platEditando) return;
    const payload = {
      nombre: platEditando.nombre.trim(),
      orden: Number(platEditando.orden || 1),
      perfiles_default: Number(platEditando.perfilesDefault || 1),
      tiene_extra_2020: platEditando.nombre.toLowerCase().includes("netflix"),
      precio_cliente: Number(platEditando.precioCliente || 0),
      precio_revendedor: Number(platEditando.precioRevendedor || 0),
      precio_subadmin: Number(platEditando.precioSubAdmin ?? platEditando.precioRevendedor ?? 0),
      pide_pass: Boolean(platEditando.pidePass),
      pide_perfil: platEditando.pidePass ? Boolean(platEditando.pidePerfil) : false,
      pide_pin: platEditando.pidePass ? Boolean(platEditando.pidePin) : false,
      renovable: Boolean(platEditando.renovable)
    };

    if (
      platEditando.nombreOriginal &&
      platEditando.nombreOriginal !== platEditando.nombre.trim()
    ) {
      await supabase.from("plataformas").delete().eq("nombre", platEditando.nombreOriginal);
    }

    const { error } = await supabase
      .from("plataformas")
      .upsert([payload], { onConflict: "nombre" });

    if (error) return notificar("Error al guardar: " + error.message, "error");
    setPlatEditando(null);
    await recargarTodo();
    notificar(`¡${payload.nombre} guardada!`);
  };

  const toggleRenovableDirectoEnLista = async (p, idx) => {
    const actual = obtenerEstadoRenovablePlat(p);
    const siguiente = !actual;
    const payload = {
      nombre: p.nombre,
      orden: Number(p.orden ?? idx + 1),
      perfiles_default: Number(p.perfilesDefault ?? 5),
      tiene_extra_2020: Boolean(p.tieneExtra2020),
      precio_cliente: Number(p.precioCliente ?? 20),
      precio_revendedor: Number(p.precioRevendedor ?? 10),
      precio_subadmin: Number(p.precioSubAdmin ?? p.precioRevendedor ?? 10),
      pide_pass: p.pidePass !== false,
      pide_perfil: p.pidePerfil !== false,
      pide_pin: p.pidePin !== false,
      renovable: siguiente
    };
    const { error } = await supabase.from("plataformas").upsert([payload], { onConflict: "nombre" });
    if (error) return notificar("Error: " + error.message, "error");
    await recargarTodo();
    notificar(
      siguiente
        ? `🔄 ${p.nombre} marcada como Renovable`
        : `🚫 ${p.nombre} marcada como No Renovable`
    );
  };

  const moverOrdenPlataforma = async (indexActual, direccion) => {
    const nuevoIndex = indexActual + direccion;
    if (nuevoIndex < 0 || nuevoIndex >= plataformasList.length) return;

    const copia = [...plataformasList];
    const [movida] = copia.splice(indexActual, 1);
    copia.splice(nuevoIndex, 0, movida);

    const payloads = copia.map((p, idx) => ({
      nombre: p.nombre,
      orden: idx + 1,
      perfiles_default: Number(p.perfilesDefault ?? 5),
      tiene_extra_2020: Boolean(p.tieneExtra2020),
      precio_cliente: Number(p.precioCliente ?? 20),
      precio_revendedor: Number(p.precioRevendedor ?? 10),
      precio_subadmin: Number(p.precioSubAdmin ?? p.precioRevendedor ?? 10),
      pide_pass: p.pidePass !== false,
      pide_perfil: p.pidePerfil !== false,
      pide_pin: p.pidePin !== false,
      renovable: obtenerEstadoRenovablePlat(p)
    }));

    await supabase.from("plataformas").upsert(payloads, { onConflict: "nombre" });
    await recargarTodo();
    notificar("Orden actualizado");
  };

  const eliminarPlataforma = async (nombrePlat) => {
    await supabase.from("plataformas").delete().eq("nombre", nombrePlat);
    await recargarTodo();
    notificar("Plataforma eliminada");
  };

  const agregarProveedor = async (e) => {
    e.preventDefault();
    if (!nombreProv.trim() || !telProv.trim()) return;
    await supabase.from("proveedores").insert([{ nombre: nombreProv.trim(), telefono: telProv.trim() }]);
    setNombreProv("");
    setTelProv("");
    await recargarTodo();
    notificar("Proveedor agregado y sincronizado");
  };

  const guardarEdicionProv = async () => {
    if (!editProv) return;
    await supabase
      .from("proveedores")
      .update({ nombre: editProv.nombre, telefono: editProv.telefono })
      .eq("id", editProv.id);
    setEditProv(null);
    await recargarTodo();
    notificar("Proveedor actualizado");
  };

  const agregarSubAdmin = async (e) => {
    e.preventDefault();
    if (!nombreSubAdm.trim() || !telSubAdm.trim()) {
      return notificar("Ingresa nombre y teléfono del Admin asociado", "error");
    }
    const usuarioFinal = userSubAdm.trim() || nombreSubAdm.trim().split(" ")[0].toLowerCase();
    const { error } = await supabase.from("sub_admins").insert([
      {
        nombre: nombreSubAdm.trim(),
        telefono: telSubAdm.trim(),
        usuario: usuarioFinal,
        pin: pinSubAdm.trim() || "1234",
        nombre_billetera: `Billetera ${nombreSubAdm.trim()}`,
        activo: true
      }
    ]);
    if (error) return notificar("Error: " + error.message, "error");
    setNombreSubAdm("");
    setTelSubAdm("");
    setUserSubAdm("");
    setPinSubAdm("1234");
    await recargarTodo();
    notificar(`Usuario Admin ${nombreSubAdm.trim()} creado`);
  };

  // No borra nada: solo deja de entrar y de aparecer en las pantallas
  const cambiarActivoSubAdmin = async (sa, activo) => {
    const { error } = await supabase.from("sub_admins").update({ activo }).eq("id", sa.id);
    if (error) return notificar("No se pudo cambiar: " + error.message, "error");
    await recargarTodo();
    notificar(activo ? `${sa.nombre} está activo otra vez` : `${sa.nombre} desactivado. Sus ventas y matrices siguen guardadas.`);
  };

  const guardarEdicionSubAdmin = async () => {
    if (!editSubAdm) return;
    await supabase
      .from("sub_admins")
      .update({
        nombre: editSubAdm.nombre,
        telefono: editSubAdm.telefono,
        usuario: editSubAdm.usuario,
        pin: editSubAdm.pin
      })
      .eq("id", editSubAdm.id);
    setEditSubAdm(null);
    await recargarTodo();
    notificar("Datos del Admin Asociado actualizados");
  };

  const agregarRevendedor = async (e) => {
    e.preventDefault();
    if (!nombreRev.trim() || !telRev.trim()) return notificar("Ingresa nombre y teléfono", "error");
    const usuarioFinal = userRev.trim() || nombreRev.trim().split(" ")[0].toLowerCase();
    const ownerFinal = esSuperAdmin ? propietarioRevFiltro : adminKeyActual;

    await supabase.from("revendedores").insert([
      {
        admin_propietario: ownerFinal,
        nombre: nombreRev.trim(),
        telefono: telRev.trim(),
        usuario: usuarioFinal,
        pin: pinRev.trim() || "1234",
        puede_ver_matrices: stockPermRev,
        activo: true
      }
    ]);
    setNombreRev("");
    setTelRev("");
    setUserRev("");
    setPinRev("1234");
    await recargarTodo();
    notificar(`Revendedor creado (Usuario: ${usuarioFinal})`);
  };

  const guardarEdicionRev = async () => {
    if (!editRev) return;
    await supabase
      .from("revendedores")
      .update({
        nombre: editRev.nombre,
        telefono: editRev.telefono,
        usuario: editRev.usuario,
        pin: editRev.pin,
        admin_propietario: editRev.admin_propietario || "admin",
        puede_ver_matrices: editRev.puede_ver_matrices
      })
      .eq("id", editRev.id);
    setEditRev(null);
    await recargarTodo();
    notificar("Datos actualizados");
  };

  const togglePermisoStockRevendedor = async (r) => {
    await supabase
      .from("revendedores")
      .update({ puede_ver_matrices: !r.puede_ver_matrices })
      .eq("id", r.id);
    await recargarTodo();
    notificar("Permiso actualizado");
  };

  const guardarAjusteEnSupabase = async (clave, valor) => {
    await supabase.from("ajustes_sistema").upsert([{ clave, valor }], { onConflict: "clave" });
  };

  const descargarBackup = async () => {
    if (descargandoBackup || restaurando) return;
    setDescargandoBackup(true);
    try {
      const backup = await prepararBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = `MOSS_Backup_${new Date().toISOString().split("T")[0]}.json`;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notificar("Backup completo descargado");
    } catch (error) {
      notificar(`No se descargó el respaldo. ${error.message}`, "error");
    } finally {
      setDescargandoBackup(false);
    }
  };

  const handleSubirBackup = async (e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file || restaurando || descargandoBackup) return;
    setRestaurando(true);
    try {
      const data = JSON.parse(await file.text());
      await restaurarBackup(data);
      notificar("Backup restaurado", "exito", false, true);
    } catch (error) {
      notificar(`No se completó la restauración. ${error.message}`, "error");
    } finally {
      input.value = "";
      setRestaurando(false);
      await recargarTodo();
    }
  };

  const revendedoresFiltradosModal = revendedores.filter((r) => {
    const owner = r.admin_propietario || "admin";
    const ownerFiltro = esSuperAdmin ? propietarioRevFiltro : adminKeyActual;
    if (owner !== ownerFiltro) return false;
    if (!busquedaRev.trim()) return true;
    return (
      r.nombre.toLowerCase().includes(busquedaRev.toLowerCase()) ||
      coincideBusquedaTelefono(r.telefono, busquedaRev)
    );
  });

  const pagosAgrupadosPorDia = useMemo(() => {
    if (!subAdminHistorialFie) return [];
    const pagos = obtenerPagosFieDeSubAdmin(subAdminHistorialFie.id);
    const mapa = {};
    pagos.forEach((m) => {
      const f = extraerFechaLocalISO(m.fecha) || "sin-fecha";
      if (!mapa[f]) mapa[f] = { fecha: f, totalDia: 0, items: [] };
      mapa[f].totalDia += Math.abs(Number(m.monto || 0));
      mapa[f].items.push(m);
    });
    return Object.values(mapa).sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [subAdminHistorialFie, movimientosYolo]);

  return (
    <div className="space-y-6">
      {!esSuperAdmin && (
        <div className="bg-panel border border-amber-400/70 rounded-2xl p-5 space-y-2">
          <h3 className="font-bold text-amber-300 text-xs flex items-center gap-2">
            <Phone className="w-4 h-4" /> Mi Número de Soporte (Sale en mis entregas y en las de mis revendedores)
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={miTelefonoSoporte}
              onChange={(e) => setMiTelefonoSoporte(e.target.value)}
              placeholder="Ej: 77635738"
              className="flex-1 bg-well border border-amber-400 rounded-xl p-2.5 text-white text-xs font-mono font-bold"
            />
            <button
              type="button"
              onClick={guardarMiTelefonoSoporteSubAdmin}
              className="px-4 py-2 bg-amber-400 text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              Guardar Número
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-panel border border-edge rounded-2xl p-5 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Tv className="w-4 h-4 text-accent" /> Catálogo ({plataformasList.length})
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">Precios y estado Renovable</p>
          </div>
          <button onClick={() => setModalPlataformas(true)} className="px-3.5 py-2 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer">
            Abrir
          </button>
        </div>

        <div className="bg-panel border border-edge rounded-2xl p-5 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Truck className="w-4 h-4 text-accent" /> Proveedores ({proveedores.length})
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">Sincronizados para todos</p>
          </div>
          <button onClick={() => setModalProveedores(true)} className="px-3.5 py-2 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer">
            Abrir
          </button>
        </div>

        <div className="bg-panel border border-edge rounded-2xl p-5 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-accent" /> Revendedores
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {esSuperAdmin && hayAdminsAsociados ? "Tuyos y de tus admins asociados" : "Tus agentes de reventa"}
            </p>
          </div>
          <button
            onClick={() => {
              setPropietarioRevFiltro(adminKeyActual);
              setModalRevendedores(true);
            }}
            className="px-3.5 py-2 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
          >
            Abrir
          </button>
        </div>

        {esSuperAdmin && (
          <div className="bg-panel border border-amber-400/70 rounded-2xl p-5 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-amber-300 text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400" /> Usuarios Admin ({subAdmins.length})
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                {subAdminsInactivos.length > 0 ? `Desactivados: ${subAdminsInactivos.length}` : "Cobrar Fíe e Historial"}
              </p>
            </div>
            <button
              onClick={() => setModalSubAdmins(true)}
              className="px-3.5 py-2 bg-amber-400 text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              Administrar
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-panel border border-edge-soft rounded-2xl p-5 space-y-2">
          <h3 className="font-bold text-accent text-xs flex items-center gap-2">
            <Link2 className="w-4 h-4" /> Link de Comunidad WhatsApp MOSS
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={linkWhatsappMoss}
              onChange={(e) => setLinkWhatsappMoss(e.target.value)}
              placeholder="https://chat.whatsapp.com/..."
              className="flex-1 bg-well border border-edge rounded-xl p-2.5 text-white text-xs"
            />
            <button
              onClick={async () => {
                await guardarAjusteEnSupabase("link_whatsapp_moss", linkWhatsappMoss);
                notificar("Link guardado");
              }}
              className="px-4 py-2 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              Guardar
            </button>
          </div>
        </div>

        <div className="bg-panel border border-edge-soft rounded-2xl p-5 space-y-2">
          <h3 className="font-bold text-accent text-xs flex items-center gap-2">
            <Wallet className="w-4 h-4" /> Nombre de Mi Billetera
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={nombreBilletera}
              onChange={(e) => setNombreBilletera(e.target.value)}
              className="flex-1 bg-well border border-edge rounded-xl p-2.5 text-white text-xs"
            />
            <button
              onClick={async () => {
                if (esSuperAdmin) {
                  await guardarAjusteEnSupabase("nombre_billetera", nombreBilletera);
                } else {
                  await supabase
                    .from("sub_admins")
                    .update({ nombre_billetera: nombreBilletera })
                    .eq("id", adminKeyActual);
                }
                await recargarTodo();
                notificar("Billetera guardada");
              }}
              className="px-4 py-2 bg-accent text-black font-bold rounded-xl text-xs cursor-pointer"
            >
              Guardar
            </button>
          </div>
        </div>
      </div>

      {esSuperAdmin && (
        <div className="bg-panel border border-edge-soft rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-accent flex items-center gap-2">
              <Settings className="w-4 h-4" /> Respaldo Total (Backup .JSON)
            </h2>
          </div>
          <div className="flex gap-2">
            <button disabled={descargandoBackup || restaurando} onClick={descargarBackup} className="px-4 py-2.5 bg-accent text-black font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
              <Download className="w-4 h-4" /> {descargandoBackup ? "Preparando respaldo..." : "Descargar Backup"}
            </button>
            <button disabled={descargandoBackup || restaurando} onClick={() => fileInputRef.current?.click()} className="px-4 py-2.5 bg-raised text-accent border border-accent/50 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4" /> {restaurando ? "Subiendo..." : "Restaurar Backup"}
            </button>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleSubirBackup} style={{ display: "none" }} />
          </div>
        </div>
      )}

      {/* MODAL USUARIOS ADMIN */}
      {modalSubAdmins && esSuperAdmin && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-amber-400 rounded-2xl p-6 max-w-3xl w-full space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-amber-400 text-base flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5" /> Usuarios Admin Asociados & Liquidación de Deuda al Fíe
                </h3>
              </div>
              <button onClick={() => setModalSubAdmins(false)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={agregarSubAdmin} className="bg-well border border-edge-soft rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold text-amber-300">+ Crear Nuevo Usuario Admin (Ej: Juan)</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  placeholder="Nombre (Ej: Juan) *"
                  value={nombreSubAdm}
                  onChange={(e) => setNombreSubAdm(e.target.value)}
                  className="bg-panel border border-edge rounded-xl p-2 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Teléfono WhatsApp *"
                  value={telSubAdm}
                  onChange={(e) => setTelSubAdm(e.target.value)}
                  className="bg-panel border border-edge rounded-xl p-2 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Usuario Login"
                  value={userSubAdm}
                  onChange={(e) => setUserSubAdm(e.target.value)}
                  className="bg-panel border border-amber-400/60 rounded-xl p-2 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="PIN / Contraseña"
                  value={pinSubAdm}
                  onChange={(e) => setPinSubAdm(e.target.value)}
                  className="bg-panel border border-amber-400/60 rounded-xl p-2 text-xs text-white font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-xl text-xs cursor-pointer"
              >
                + Guardar Usuario Admin
              </button>
            </form>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {subAdmins.map((sa) => {
                const todasAlFie = obtenerCuentasAlFieDeSubAdmin(sa.id);
                const pendientesAlFie = todasAlFie.filter((s) => s.pagado_al_admin !== true);
                const montoDeudaFie = pendientesAlFie.reduce(
                  (acc, s) => acc + Number(s.costo_proveedor || 0),
                  0
                );

                return (
                  <div key={sa.id} className="bg-well border border-amber-500/50 p-4 rounded-2xl space-y-3 text-xs">
                    {editSubAdm?.id === sa.id ? (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                        <input
                          type="text"
                          value={editSubAdm.nombre}
                          onChange={(e) => setEditSubAdm({ ...editSubAdm, nombre: e.target.value })}
                          className="bg-black border border-amber-400 rounded-lg p-1.5 text-white"
                        />
                        <input
                          type="text"
                          value={editSubAdm.telefono}
                          onChange={(e) => setEditSubAdm({ ...editSubAdm, telefono: e.target.value })}
                          className="bg-black border border-amber-400 rounded-lg p-1.5 text-white"
                        />
                        <input
                          type="text"
                          value={editSubAdm.usuario}
                          onChange={(e) => setEditSubAdm({ ...editSubAdm, usuario: e.target.value })}
                          className="bg-black border border-amber-400 rounded-lg p-1.5 text-white"
                        />
                        <input
                          type="text"
                          value={editSubAdm.pin}
                          onChange={(e) => setEditSubAdm({ ...editSubAdm, pin: e.target.value })}
                          className="bg-black border border-amber-400 rounded-lg p-1.5 text-white font-mono"
                        />
                        <button
                          onClick={guardarEdicionSubAdmin}
                          className="py-1.5 bg-amber-400 text-black font-bold rounded-lg cursor-pointer"
                        >
                          Guardar
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap justify-between items-center gap-3">
                        <div>
                          <p className="font-bold text-amber-300 text-base">
                            👑 {sa.nombre} · <span className="text-white font-mono text-xs">📞 {sa.telefono}</span>
                          </p>
                          <p className="text-gray-400 text-xs mt-0.5">
                            🔑 Usuario: <b className="text-white font-mono">{sa.usuario}</b> | PIN:{" "}
                            <b className="text-amber-300 font-mono">{sa.pin}</b>
                          </p>
                          <p className="mt-1.5 text-xs">
                            Deuda actual al fíe ({pendientesAlFie.length} ctas sin pagar):{" "}
                            <b className={montoDeudaFie > 0 ? "text-amber-400 text-sm font-bold" : "text-accent font-bold"}>
                              Bs {montoDeudaFie.toFixed(2)}
                            </b>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => cerarDeudaAlFieSubAdmin(sa)}
                            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer ${
                              montoDeudaFie > 0
                                ? "bg-accent text-black shadow-glow"
                                : "bg-green-950/50 text-green-300 border border-green-600/40"
                            }`}
                          >
                            <Check className="w-4 h-4" />
                            {montoDeudaFie > 0
                              ? `Marcar Todo Pagado (+Bs ${montoDeudaFie.toFixed(1)})`
                              : "✓ Deuda en 0"}
                          </button>

                          <button
                            type="button"
                            onClick={() => setSubAdminHistorialFie(sa)}
                            className="px-3 py-2 bg-amber-400 text-black font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-4 h-4" /> Cuentas y Pagos ({todasAlFie.length})
                          </button>

                          <button
                            onClick={() => {
                              setModalSubAdmins(false);
                              setPropietarioRevFiltro(sa.id);
                              setModalRevendedores(true);
                            }}
                            className="px-3 py-2 bg-purple-950 text-purple-200 border border-purple-500 rounded-xl font-bold cursor-pointer"
                          >
                            Revendedores ({revendedores.filter((r) => r.admin_propietario === sa.id).length})
                          </button>

                          <button
                            type="button"
                            onClick={() => cambiarActivoSubAdmin(sa, false)}
                            className="px-3 py-2 bg-gray-800 text-gray-200 border border-gray-600 rounded-xl font-bold cursor-pointer"
                          >
                            Desactivar
                          </button>

                          <button onClick={() => setEditSubAdm(sa)} className="p-1.5 text-gray-400 hover:text-amber-300">
                            <Edit3 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {subAdminsInactivos.map((sa) => (
                <div key={sa.id} className="bg-well border border-edge-soft p-4 rounded-2xl flex flex-wrap justify-between items-center gap-3 text-xs">
                  <div>
                    <p className="font-bold text-gray-300 text-sm">{sa.nombre} · Desactivado</p>
                    <p className="text-gray-400">No puede entrar ni aparece en tus pantallas. Sus ventas y matrices siguen guardadas.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => cambiarActivoSubAdmin(sa, true)}
                    className="px-3 py-2 bg-raised text-accent border border-accent/50 rounded-xl font-bold cursor-pointer"
                  >
                    Reactivar
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETALLE CUENTAS AL FÍE */}
      {subAdminHistorialFie && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center p-4 z-[60] overflow-y-auto">
          <div className="bg-panel border border-amber-400 rounded-2xl p-6 max-w-2xl w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-amber-400 text-base flex items-center gap-2">
                  <History className="w-5 h-5" /> Cuentas al Fíe y Pagos de {subAdminHistorialFie.nombre}
                </h3>
                <p className="text-xs text-gray-400">
                  Marca pagada o edita el precio en cada cuenta individual, y expande con la flecha ▼ los pagos de un mismo día.
                </p>
              </div>
              <button onClick={() => setSubAdminHistorialFie(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {obtenerCuentasAlFieDeSubAdmin(subAdminHistorialFie.id).length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-4">
                  Aún no hay cuentas registradas al fíe para {subAdminHistorialFie.nombre}.
                </p>
              ) : (
                obtenerCuentasAlFieDeSubAdmin(subAdminHistorialFie.id).map((s) => {
                  const editandoPrecioEsta = cuentaFieEditandoId === s.id;
                  const estaPagada = s.pagado_al_admin === true;

                  return (
                    <div
                      key={s.id}
                      className={`p-3 rounded-2xl border flex flex-wrap justify-between items-center gap-2 text-xs ${
                        estaPagada
                          ? "bg-well border-edge-soft opacity-80"
                          : "bg-amber-950/30 border-amber-400"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="px-2 py-0.5 rounded bg-amber-400 text-black font-bold text-[11px]">
                          {s.plataforma}
                        </span>
                        <span className="ml-2 text-gray-400 font-mono">{formatearFechaDMA(s.fecha_venta)}</span>
                        <p className="text-white font-bold mt-0.5 truncate">
                          {s.correo_cuenta} · Cliente: {s.nombre_cliente}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {editandoPrecioEsta ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.5"
                              value={nuevoCostoFieInput}
                              onChange={(e) => setNuevoCostoFieInput(e.target.value)}
                              className="w-20 bg-black border border-amber-400 rounded-lg p-1 text-center text-white font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => guardarNuevoCostoFieCuenta(s.id)}
                              className="px-2 py-1 bg-accent text-black font-bold rounded-lg cursor-pointer"
                            >
                              Guardar
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-bold text-amber-300 mr-1">
                              Bs {Number(s.costo_proveedor || 0).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCuentaFieEditandoId(s.id);
                                setNuevoCostoFieInput(String(s.costo_proveedor || 0));
                              }}
                              className="px-2 py-1 bg-raised text-accent border border-accent/40 rounded-lg font-bold cursor-pointer"
                            >
                              ✏️ Editar
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => togglePagadoCuentaIndividualFie(s)}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            estaPagada
                              ? "bg-green-900/50 text-green-300 border border-green-500/40"
                              : "bg-accent text-black"
                          }`}
                        >
                          {estaPagada ? "✓ Pagada" : "Marcar Pagada"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {pagosAgrupadosPorDia.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-edge-soft">
                <h4 className="text-xs font-bold uppercase text-cyan-300">
                  💵 Pagos / Abonos Recibidos por Día (Toca la flecha para expandir si hubo varios pagos)
                </h4>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {pagosAgrupadosPorDia.map((grupo) => {
                    const expandido = Boolean(diasExpandidosFie[grupo.fecha]);
                    return (
                      <div key={grupo.fecha} className="bg-well border border-edge-soft rounded-2xl p-3 text-xs space-y-2">
                        <div
                          onClick={() =>
                            setDiasExpandidosFie((prev) => ({ ...prev, [grupo.fecha]: !prev[grupo.fecha] }))
                          }
                          className="flex justify-between items-center cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            {expandido ? (
                              <ChevronUp className="w-4 h-4 text-cyan-300" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-cyan-300" />
                            )}
                            <span className="font-mono font-bold text-white">
                              {grupo.fecha === "sin-fecha" ? "Fecha" : formatearFechaDMA(grupo.fecha)}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              ({grupo.items.length} {grupo.items.length === 1 ? "pago" : "pagos"})
                            </span>
                          </div>
                          <span className="font-bold text-accent">
                            +Bs {grupo.totalDia.toFixed(2)}
                          </span>
                        </div>

                        {expandido && (
                          <div className="space-y-1.5 pl-6 pt-1 border-t border-raised">
                            {grupo.items.map((pago) => (
                              <div key={pago.id} className="flex justify-between items-center text-xs">
                                <span className="text-gray-300 truncate">{pago.descripcion}</span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-bold text-accent">
                                    +Bs {Math.abs(Number(pago.monto || 0)).toFixed(2)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await supabase.from("movimientos_yolo").delete().eq("id", pago.id);
                                      await recargarTodo();
                                    }}
                                    className="text-gray-500 hover:text-red-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL PLATAFORMAS (CON INTERRUPTOR RENOVABLE: SÍ / NO) */}
      {modalPlataformas && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-3xl w-full space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-edge-soft pb-3">
              <div>
                <h3 className="font-bold text-accent text-base">
                  Catálogo de Plataformas, Precios y Renovables ({plataformasList.length})
                </h3>
              </div>
              <button onClick={() => setModalPlataformas(false)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={agregarNuevaPlataforma} className="bg-well border border-edge-soft rounded-2xl p-3.5 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => seleccionarModoInvitacionCrear(false)}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    !esPorInvitacion ? "bg-accent text-black border-accent" : "bg-panel text-gray-300 border-edge"
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 inline mr-1" /> Con Clave
                </button>
                <button
                  type="button"
                  onClick={() => seleccionarModoInvitacionCrear(true)}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    esPorInvitacion ? "bg-accent text-black border-accent" : "bg-panel text-gray-300 border-edge"
                  }`}
                >
                  <MailCheck className="w-3.5 h-3.5 inline mr-1" /> Por Invitación
                </button>
                <button
                  type="button"
                  onClick={() => setNuevaPlatRenovable(!nuevaPlatRenovable)}
                  className={`col-span-2 sm:col-span-1 py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    nuevaPlatRenovable
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400"
                      : "bg-rose-950/60 text-rose-300 border-rose-500"
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {nuevaPlatRenovable ? "Renovable: SÍ" : "Renovable: NO"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <input
                  type="text"
                  placeholder="Nombre de la App *"
                  value={nuevaPlatNombre}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNuevaPlatNombre(val);
                    if (esNoRenovablePorDefecto(val)) {
                      setNuevaPlatRenovable(false);
                    }
                  }}
                  className="col-span-2 bg-panel border border-edge rounded-xl p-2 text-xs text-white"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Cupos"
                  value={nuevaPlatCupos}
                  onChange={(e) => setNuevaPlatCupos(e.target.value)}
                  className="bg-panel border border-edge rounded-xl p-2 text-xs text-white"
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Cliente Bs"
                  value={nuevaPlatPrecioCli}
                  onChange={(e) => setNuevaPlatPrecioCli(e.target.value)}
                  className="bg-panel border border-edge focus:border-accent/60 outline-none rounded-xl p-2 text-xs text-white font-bold"
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Rev. Bs"
                  value={nuevaPlatPrecioRev}
                  onChange={(e) => setNuevaPlatPrecioRev(e.target.value)}
                  className="bg-panel border border-purple-500 rounded-xl p-2 text-xs text-white font-bold"
                />
                {hayAdminsAsociados && (<input
                  type="number"
                  step="0.5"
                  placeholder="Admin Bs"
                  value={nuevaPlatPrecioSubAdmin}
                  onChange={(e) => setNuevaPlatPrecioSubAdmin(e.target.value)}
                  className="bg-panel border border-amber-400 rounded-xl p-2 text-xs text-amber-300 font-bold"
                />)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {!esPorInvitacion && (
                  <div className="flex flex-wrap gap-3 text-xs text-gray-200">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={nuevaPlatPidePass} onChange={(e) => setNuevaPlatPidePass(e.target.checked)} />
                      Pide Contraseña
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={nuevaPlatPidePerfil} onChange={(e) => setNuevaPlatPidePerfil(e.target.checked)} />
                      Pide Perfil
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={nuevaPlatPidePin} onChange={(e) => setNuevaPlatPidePin(e.target.checked)} />
                      Pide PIN
                    </label>
                  </div>
                )}

                <button
                  type="submit"
                  className="px-4 py-2 bg-accent text-black font-semibold rounded-xl text-xs cursor-pointer ml-auto"
                >
                  + Agregar Nueva App
                </button>
              </div>
            </form>

            <input
              type="text"
              placeholder="Buscar plataforma..."
              value={busquedaPlat}
              onChange={(e) => setBusquedaPlat(e.target.value)}
              className="w-full bg-well border border-edge rounded-xl p-2.5 text-xs text-white"
            />

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {plataformasList.map((p, idx) => {
                if (busquedaPlat.trim() && !p.nombre.toLowerCase().includes(busquedaPlat.toLowerCase())) {
                  return null;
                }
                const estaEditandoEsta = platEditando && platEditando.nombreOriginal === p.nombre;
                const esRenovableEsta = obtenerEstadoRenovablePlat(p);

                return (
                  <div
                    key={p.nombre}
                    className={`bg-well border rounded-2xl p-3.5 text-xs transition ${
                      estaEditandoEsta ? "border border-accent" : "border-edge-soft"
                    }`}
                  >
                    {estaEditandoEsta ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                          <div className="col-span-2">
                            <label className="text-[11px] text-gray-400">Nombre Plataforma</label>
                            <input
                              type="text"
                              value={platEditando.nombre}
                              onChange={(e) => setPlatEditando({ ...platEditando, nombre: e.target.value })}
                              className="w-full mt-0.5 bg-panel border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white font-bold"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-gray-400">Cupos Matriz</label>
                            <input
                              type="number"
                              min="1"
                              value={platEditando.perfilesDefault}
                              onChange={(e) => setPlatEditando({ ...platEditando, perfilesDefault: e.target.value })}
                              className="w-full mt-0.5 bg-panel border border-edge rounded-lg p-2 text-xs text-white text-center"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-accent font-bold">Cliente (Bs)</label>
                            <input
                              type="number"
                              step="0.5"
                              value={platEditando.precioCliente}
                              onChange={(e) => setPlatEditando({ ...platEditando, precioCliente: e.target.value })}
                              className="w-full mt-0.5 bg-panel border border-edge focus:border-accent/60 outline-none rounded-lg p-2 text-xs text-white font-bold text-center"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-purple-300 font-bold">Revendedor (Bs)</label>
                            <input
                              type="number"
                              step="0.5"
                              value={platEditando.precioRevendedor}
                              onChange={(e) => setPlatEditando({ ...platEditando, precioRevendedor: e.target.value })}
                              className="w-full mt-0.5 bg-panel border border-purple-500 rounded-lg p-2 text-xs text-white font-bold text-center"
                            />
                          </div>
                          {hayAdminsAsociados && (<div>
                            <label className="text-[11px] text-amber-300 font-bold">👑 Admin asociado (Bs)</label>
                            <input
                              type="number"
                              step="0.5"
                              value={platEditando.precioSubAdmin}
                              onChange={(e) => setPlatEditando({ ...platEditando, precioSubAdmin: e.target.value })}
                              className="w-full mt-0.5 bg-panel border border-amber-400 rounded-lg p-2 text-xs text-amber-300 font-bold text-center"
                            />
                          </div>)}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPlatEditando({ ...platEditando, renovable: !platEditando.renovable })
                            }
                            className={`px-3.5 py-1.5 rounded-xl font-bold border flex items-center gap-1.5 cursor-pointer ${
                              platEditando.renovable
                                ? "bg-emerald-500 text-black border-emerald-300"
                                : "bg-rose-950 text-rose-200 border-rose-500"
                            }`}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {platEditando.renovable ? "Renovable: SÍ" : "Renovable: NO"}
                          </button>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setPlatEditando(null)}
                              className="px-3.5 py-1.5 bg-gray-800 text-white rounded-xl font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={guardarEdicionPlataforma}
                              className="px-4 py-1.5 bg-accent text-black rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-4 h-4" /> Guardar Cambios
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moverOrdenPlataforma(idx, -1)}
                              className="p-0.5 bg-raised hover:bg-accent text-gray-300 hover:text-black rounded disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === plataformasList.length - 1}
                              onClick={() => moverOrdenPlataforma(idx, 1)}
                              className="p-0.5 bg-raised hover:bg-accent text-gray-300 hover:text-black rounded disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>

                          <p className="font-bold text-white text-sm">
                            #{idx + 1} {p.nombre}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleRenovableDirectoEnLista(p, idx)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                              esRenovableEsta
                                ? "bg-emerald-950/60 text-emerald-300 border-emerald-500/50"
                                : "bg-rose-950/70 text-rose-300 border-rose-500/60"
                            }`}
                          >
                            {esRenovableEsta ? "✓ Renovable" : "✕ No Renovable"}
                          </button>

                          <span className="px-2 py-1 rounded-lg bg-panel border border-accent/40 text-accent font-bold">
                            Cliente: Bs {p.precioCliente ?? 20}
                          </span>
                          <span className="px-2 py-1 rounded-lg bg-purple-950/50 border border-purple-500/40 text-purple-300 font-bold">
                            Rev: Bs {p.precioRevendedor ?? 10}
                          </span>
                          {hayAdminsAsociados && (<span className="px-2 py-1 rounded-lg bg-amber-950/50 border border-amber-400/50 text-amber-300 font-bold">
                            👑 Admin: Bs {p.precioSubAdmin ?? p.precioRevendedor ?? 10}
                          </span>)}

                          <button
                            type="button"
                            onClick={() => iniciarEdicionPlataforma(p, idx)}
                            className="px-3 py-1.5 bg-accent text-black font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => eliminarPlataforma(p.nombre)}
                            className="p-1.5 text-gray-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PROVEEDORES */}
      {modalProveedores && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-accent">Proveedores Compartidos ({proveedores.length})</h3>
              <button onClick={() => setModalProveedores(false)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={agregarProveedor} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="text" placeholder="Nombre" value={nombreProv} onChange={(e) => setNombreProv(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-xs text-white" />
              <input type="text" placeholder="Teléfono" value={telProv} onChange={(e) => setTelProv(e.target.value)} className="bg-well border border-edge rounded-xl p-2 text-xs text-white" />
              <button type="submit" className="bg-accent text-black font-semibold rounded-xl p-2 text-xs cursor-pointer">+ Agregar</button>
            </form>
            <input type="text" placeholder="Buscar proveedor..." value={busquedaProv} onChange={(e) => setBusquedaProv(e.target.value)} className="w-full bg-well border border-edge rounded-xl p-2 text-xs text-white" />
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {proveedores
                .filter((p) => !busquedaProv.trim() || p.nombre.toLowerCase().includes(busquedaProv.toLowerCase()) || coincideBusquedaTelefono(p.telefono, busquedaProv))
                .map((p) => (
                  <div key={p.id} className="bg-well border border-edge-soft p-2.5 rounded-xl flex justify-between items-center text-xs">
                    {editProv?.id === p.id ? (
                      <div className="flex gap-1.5 flex-1 mr-2">
                        <input type="text" value={editProv.nombre} onChange={(e) => setEditProv({ ...editProv, nombre: e.target.value })} className="bg-black border border-accent rounded px-2 py-1 text-xs text-white w-1/2" />
                        <input type="text" value={editProv.telefono} onChange={(e) => setEditProv({ ...editProv, telefono: e.target.value })} className="bg-black border border-accent rounded px-2 py-1 text-xs text-white w-1/2" />
                        <button onClick={guardarEdicionProv} className="text-accent"><Check className="w-4 h-4" /></button>
                      </div>
                    ) : (
                      <div>
                        <p className="font-bold text-white">{p.nombre}</p>
                        <p className="text-accent font-mono">📞 {p.telefono}</p>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button onClick={() => setEditProv(p)} className="text-gray-400 hover:text-accent"><Edit3 className="w-4 h-4" /></button>
                      <button onClick={async () => { await supabase.from("proveedores").delete().eq("id", p.id); await recargarTodo(); }} className="text-gray-500 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL REVENDEDORES */}
      {modalRevendedores && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-panel border border-edge rounded-2xl shadow-2xl shadow-black/50 p-6 max-w-2xl w-full space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-accent">Administrar Revendedores y Accesos</h3>
              <button onClick={() => setModalRevendedores(false)} className="text-gray-400"><X className="w-5 h-5" /></button>
            </div>

            {esSuperAdmin && (
              <div className="flex flex-wrap gap-2 bg-well p-2 rounded-2xl border border-edge-soft">
                <button
                  type="button"
                  onClick={() => setPropietarioRevFiltro("admin")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    propietarioRevFiltro === "admin" ? "bg-accent text-black" : "text-gray-300"
                  }`}
                >
                  👑 Mis Revendedores (Mateus) ({revendedores.filter((r) => (r.admin_propietario || "admin") === "admin").length})
                </button>
                {subAdmins.map((sa) => (
                  <button
                    key={sa.id}
                    type="button"
                    onClick={() => setPropietarioRevFiltro(sa.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                      propietarioRevFiltro === sa.id ? "bg-amber-400 text-black" : "text-amber-300"
                    }`}
                  >
                    🤝 Revendedores de {sa.nombre} ({revendedores.filter((r) => r.admin_propietario === sa.id).length})
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={agregarRevendedor} className="bg-well border border-edge-soft rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input type="text" placeholder="Nombre *" value={nombreRev} onChange={(e) => setNombreRev(e.target.value)} className="bg-panel border border-edge rounded-xl p-2 text-xs text-white" />
                <input type="text" placeholder="Teléfono *" value={telRev} onChange={(e) => setTelRev(e.target.value)} className="bg-panel border border-edge rounded-xl p-2 text-xs text-white" />
                <input type="text" placeholder="Usuario Login" value={userRev} onChange={(e) => setUserRev(e.target.value)} className="bg-panel border border-accent/60 rounded-xl p-2 text-xs text-white" />
                <input type="text" placeholder="PIN / Clave" value={pinRev} onChange={(e) => setPinRev(e.target.value)} className="bg-panel border border-accent/60 rounded-xl p-2 text-xs text-white font-mono" />
              </div>
              <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-gray-200 cursor-pointer">
                  <input type="checkbox" checked={stockPermRev} onChange={(e) => setStockPermRev(e.target.checked)} />
                  <span>📦 Habilitar apartado de Matrices</span>
                </label>
                <button type="submit" className="px-5 py-2 bg-accent text-black font-semibold rounded-xl text-xs cursor-pointer">
                  + Crear Revendedor
                </button>
              </div>
            </form>

            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {revendedoresFiltradosModal.map((r) => (
                <div key={r.id} className="bg-well border border-edge-soft p-3 rounded-2xl space-y-2 text-xs">
                  {editRev?.id === r.id ? (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                      <input type="text" value={editRev.nombre} onChange={(e) => setEditRev({ ...editRev, nombre: e.target.value })} className="bg-black border border-edge focus:border-accent/60 outline-none rounded-lg p-1.5 text-xs text-white" />
                      <input type="text" value={editRev.telefono} onChange={(e) => setEditRev({ ...editRev, telefono: e.target.value })} className="bg-black border border-edge focus:border-accent/60 outline-none rounded-lg p-1.5 text-xs text-white" />
                      <input type="text" value={editRev.usuario || ""} onChange={(e) => setEditRev({ ...editRev, usuario: e.target.value })} className="bg-black border border-edge focus:border-accent/60 outline-none rounded-lg p-1.5 text-xs text-white" />
                      <input type="text" value={editRev.pin || ""} onChange={(e) => setEditRev({ ...editRev, pin: e.target.value })} className="bg-black border border-edge focus:border-accent/60 outline-none rounded-lg p-1.5 text-xs text-white font-mono" />
                      <button onClick={guardarEdicionRev} className="py-1.5 bg-accent text-black font-bold rounded-lg text-xs cursor-pointer">
                        Guardar
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <p className="font-bold text-white text-sm">{r.nombre} · <span className="text-accent font-mono">📞 {r.telefono}</span></p>
                        <p className="text-gray-400 text-xs mt-0.5">
                          🔑 Usuario: <b className="text-white font-mono">{r.usuario || r.nombre.toLowerCase()}</b> | PIN: <b className="text-accent font-mono">{r.pin || "1234"}</b>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => togglePermisoStockRevendedor(r)}
                          className={`px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer ${
                            r.puede_ver_matrices ? "bg-accent/20 text-accent border-accent" : "bg-gray-900 text-gray-400 border-gray-700"
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          {r.puede_ver_matrices ? "✓ Acceso a Stock" : "Sin Stock"}
                        </button>
                        <button onClick={() => setEditRev({ ...r, usuario: r.usuario || r.nombre.toLowerCase(), pin: r.pin || "1234" })} className="p-1.5 text-gray-400 hover:text-accent">
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button onClick={async () => { await supabase.from("revendedores").delete().eq("id", r.id); await recargarTodo(); }} className="p-1.5 text-gray-500 hover:text-red-400">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { telefonoSinPrefijoBolivia } from "@/utils/telefonos";

export function perteneceAlRevendedor(cuenta, revendedor) {
  if (cuenta.tipo_comprador !== "revendedor" || !revendedor) return false;
  if (cuenta.revendedor_id != null && cuenta.revendedor_id !== "") {
    return String(cuenta.revendedor_id) === String(revendedor.id);
  }
  const telefono = telefonoSinPrefijoBolivia(revendedor.telefono);
  return Boolean(telefono) && telefonoSinPrefijoBolivia(cuenta.telefono_cliente) === telefono;
}

export function admiteCobroRevendedor(cuenta) {
  return Boolean(cuenta) && !cuenta.en_papelera && cuenta.tipo_comprador === "revendedor" &&
    cuenta.estado !== "Reembolsada";
}

export function esCobroPendienteRevendedor(cuenta) {
  return admiteCobroRevendedor(cuenta) && cuenta.pagado_al_admin === false && Number(cuenta.precio_venta) > 0;
}

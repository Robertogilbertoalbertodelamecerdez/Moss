// Explicación de cada botón y campo. La clave es el valor de data-ayuda en la pantalla.
export const AYUDA = {
  // Encabezado
  "marca": ["Tu marca", "Aquí van tu nombre y tu logo. Tócalo para cambiarlos: aparecen en todo el sistema y en los mensajes que reciben tus clientes."],
  "tema": ["Claro u oscuro", "Cambia los colores de la pantalla. El modo oscuro cansa menos la vista de noche."],
  "contacto": ["Quiero este CRM", "Escríbenos por WhatsApp para tener este sistema con tu marca y tus propios datos."],

  // Menú
  "tab-ventas": ["Ventas", "Aquí registras cada venta. Eliges la plataforma, pones los datos del cliente y el sistema le asigna un perfil libre."],
  "tab-estadisticas": ["Estadísticas", "Muestra cuánto cobraste, cuánto te costó y cuánto ganaste, sin hacer cuentas a mano."],
  "tab-stock": ["Stock", "Todas las cuentas que compraste (matrices), con sus perfiles libres y ocupados."],
  "tab-renovaciones": ["Renovaciones", "Los clientes que están por vencer o ya vencieron. El número te dice cuántos hay que atender."],
  "tab-directorio": ["Directorio", "La lista de todos tus clientes. Desde aquí das soporte: reenviar datos, corregir, reemplazar o sacar."],
  "tab-ajustes": ["Ajustes", "Cambia tu nombre, logo, colores, plataformas y precios."],

  // Ventas
  "ventas-plataforma": ["Elegir plataforma", "Toca la plataforma que vas a vender. Abajo del nombre ves cuántos cupos libres te quedan."],
  "ventas-cliente": ["Nombre del cliente", "Con quién hiciste la venta. Sale en el mensaje de entrega y sirve para buscarlo después."],
  "ventas-telefono": ["WhatsApp del cliente", "El número donde recibe su cuenta y los avisos de vencimiento."],
  "ventas-matriz": ["Cuenta a usar", "En Automático, el sistema toma el primer perfil libre. También puedes elegir tú de qué cuenta sale."],
  "ventas-dias": ["Días del plan", "Cuánto dura la venta. Con esto se calcula sola la fecha de vencimiento."],
  "ventas-precio": ["Precio cobrado", "Lo que te pagó el cliente. Viene con tu precio normal y puedes cambiarlo para esta venta."],
  "ventas-registrar": ["Registrar venta", "Guarda la venta, ocupa el perfil, suma el dinero a tus estadísticas y te arma el mensaje de entrega."],
  "ventas-ultimas": ["Reenviar mensaje", "Vuelve a abrir el mensaje de entrega de esa venta, por si el cliente perdió sus datos."],

  // Mensaje
  "msj-copiar": ["Copiar mensaje", "Copia el texto completo para pegarlo donde quieras."],
  "msj-whatsapp": ["Enviar por WhatsApp", "En tu CRM abre el chat del cliente con el mensaje ya escrito. En la demo no se envía nada."],

  // Estadísticas
  "est-periodo": ["Periodo", "Elige si quieres ver la última semana o los últimos 30 días."],
  "est-resumen": ["Resumen del dinero", "Cobrado es todo lo que entró. Costo es lo que pagaste por esos cupos. Ganancia es lo que te queda."],
  "est-grafica": ["Gráfica", "Cada punto es un día. Pasa el dedo o el mouse para ver el detalle. La línea punteada es la previsión de los próximos días."],
  "est-plataformas": ["Ganancia por plataforma", "Te dice qué plataforma te deja más, para saber en cuál invertir."],

  // Stock
  "stock-nueva": ["Nueva matriz", "Registra una cuenta que acabas de comprar: correo, contraseña, costo y cuántos perfiles tiene."],
  "stock-filtro": ["Filtrar", "Muestra solo las cuentas de una plataforma."],
  "stock-tarjeta": ["Datos de la matriz", "El correo, cuándo vence, cuánto te costó y cuánto ya recuperaste con tus ventas."],
  "stock-vender": ["Vender de esta cuenta", "Te lleva a Ventas con esta cuenta ya elegida."],
  "stock-renovar": ["Renovar matriz", "Cuando pagas otro mes a tu proveedor, suma los días y empieza un ciclo nuevo de costos."],
  "stock-clave": ["Cambiar contraseña", "Guarda la contraseña nueva. Los próximos mensajes a tus clientes ya salen con ella."],
  "stock-perfiles": ["Ver perfiles", "Abre la lista de perfiles: quién usa cada uno, cuándo vence y cuáles están libres."],
  "nm-plataforma": ["Plataforma", "De qué servicio es la cuenta que compraste."],
  "nm-correo": ["Correo de la cuenta", "El correo con el que se inicia sesión. Es el que recibirán tus clientes."],
  "nm-clave": ["Contraseña", "La contraseña de la cuenta. También va en el mensaje de entrega."],
  "nm-costo": ["Costo", "Lo que pagaste por la cuenta. Con esto se calcula tu ganancia."],
  "nm-cupos": ["Cupos", "Cuántos perfiles puedes vender de esa cuenta."],
  "nm-dias": ["Días que dura", "Por cuántos días pagaste la cuenta. El sistema te avisa cuando se acerca la fecha."],
  "nm-guardar": ["Guardar matriz", "Agrega la cuenta a tu stock y sus perfiles quedan listos para vender."],

  // Renovaciones
  "ren-filtro": ["Qué mostrar", "Separa los vencidos, los que vencen hoy y los que vencen en los próximos días."],
  "ren-avisar": ["Avisar", "Arma un recordatorio con el nombre, la fecha y el precio, listo para WhatsApp."],
  "ren-renovar": ["Renovar", "Cuando el cliente paga, suma los días a su plan y registra el dinero."],
  "ren-no": ["No renueva", "Libera el perfil para venderlo otra vez y pasa al cliente al historial."],
  "ren-dias": ["Días a sumar", "Se suman a la fecha que ya tenía. Si ya venció, cuentan desde hoy."],
  "ren-monto": ["Monto", "El dinero de esta renovación. Se suma a tus estadísticas."],
  "ren-guardar": ["Guardar renovación", "Confirma los días y el monto."],

  // Directorio
  "dir-buscar": ["Buscar", "Escribe un nombre, teléfono, correo o plataforma y encuentra al cliente al instante."],
  "dir-filtro": ["Filtrar clientes", "Mira solo los activos, los que tienen su cuenta caída o los que ya se fueron."],
  "dir-mensaje": ["Mensaje", "Vuelve a armar los datos de acceso del cliente para reenviarlos."],
  "dir-editar": ["Editar", "Corrige el nombre, el teléfono, el precio o la fecha de vencimiento."],
  "dir-caida": ["Marcar caída", "Úsalo cuando la cuenta del cliente falla. Queda en rojo hasta que le des solución."],
  "dir-reemplazo": ["Reemplazo", "Le da otro perfil de la misma plataforma, con su misma fecha de vencimiento y sin cobrarle."],
  "dir-sacar": ["Sacar cliente", "Libera su perfil y lo pasa al historial. No se borra: siempre puedes consultarlo."],
  "ed-cliente": ["Nombre", "Corrige el nombre del cliente."],
  "ed-telefono": ["WhatsApp", "Corrige el número del cliente."],
  "ed-precio": ["Precio", "El precio que se le cobrará en su próxima renovación."],
  "ed-corte": ["Vencimiento", "Corrige la fecha en que termina su plan."],
  "ed-guardar": ["Guardar cambios", "Guarda las correcciones de este cliente."],

  // Ajustes
  "aj-nombre": ["Nombre del negocio", "Aparece arriba, en la pestaña y en todos los mensajes a tus clientes."],
  "aj-logo": ["Subir logo", "Elige una imagen de tu equipo. En la demo no se sube ni se guarda: se borra al salir."],
  "aj-quitar-logo": ["Quitar logo", "Vuelve a mostrar la inicial de tu marca."],
  "aj-color": ["Color de marca", "Pinta los botones y el fondo con tu color. Se ajusta solo para que los textos siempre se lean."],
  "aj-color-libre": ["Otro color", "Elige cualquier color, por ejemplo el exacto de tu logo."],
  "aj-precio": ["Precio de venta", "Tu precio normal. Aparece ya puesto cuando registras una venta."],
  "aj-nueva-plataforma": ["Nombre de la plataforma", "Escribe un servicio que quieras vender y no esté en la lista."],
  "aj-agregar": ["Agregar plataforma", "La suma a tu lista. Después registra una matriz en Stock para tener cupos."],
  "aj-reiniciar": ["Reiniciar la demo", "Borra tus pruebas y vuelve a los datos de ejemplo. Tu nombre y logo se quedan hasta que cierres o recargues la página."],

  // General
  "cerrar": ["Cerrar", "Cierra esta ventana sin guardar cambios."]
};

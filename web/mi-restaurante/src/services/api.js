// src/services/api.js
import { getApiBaseUrl, encabezadosAuth, manejarNoAutorizado } from './sesion';

const API_URL = getApiBaseUrl();

// Toda petición lleva el JWT de la sesión; un 401 cierra la sesión vencida.
const fetchWithHeaders = async (url, options = {}) => {
  const headers = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': '69420', // evita la página de advertencia si la API está tras ngrok
    ...encabezadosAuth(),
    ...options.headers
  };

  const response = await fetch(url, {
    ...options,
    headers
  });
  if (!url.endsWith('/login')) manejarNoAutorizado(response.status);
  return response;
};

// La API responde { message }, un texto o un ProblemDetails; se devuelve un Error legible.
const errorDe = async (response, respaldo) => {
  const texto = await response.text().catch(() => '');
  try {
    const json = JSON.parse(texto);
    if (typeof json === 'string') return new Error(json);
    return new Error(json.message || Object.values(json.errors ?? {}).flat()[0] || json.title || respaldo);
  } catch {
    return new Error(texto || respaldo);
  }
};

// ==================== AUTENTICACIÓN ====================
export const login = async (usuario, clave) => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/usuarios/login`, {
      method: 'POST',
      body: JSON.stringify({ usuario, clave })
    });

    if (!response.ok) {
      // 429: cuenta bloqueada (trae su mensaje) o demasiados intentos desde esta red (sin cuerpo).
      const porDefecto = response.status === 429
        ? 'Demasiados intentos. Espera un minuto e inténtalo de nuevo'
        : 'Credenciales inválidas';
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || porDefecto);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Error en login:', error);
    throw error;
  }
};

// ==================== PLATILLOS ====================
/** La carta. Con todos=true el administrador recibe también los platillos ocultos. */
export const getPlatillos = async (todos = false) => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/platillos${todos ? '?todos=true' : ''}`);
    if (!response.ok) throw new Error('Error al obtener platillos');
    return await response.json();
  } catch (error) {
    console.error('Error en getPlatillos:', error);
    throw error;
  }
};

export const getPlatillo = async (id) => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/platillos/${id}`);
    if (!response.ok) throw new Error('Error al obtener platillo');
    return await response.json();
  } catch (error) {
    console.error('Error en getPlatillo:', error);
    throw error;
  }
};

export const createPlatillo = async (platilloData) => {
  const response = await fetchWithHeaders(`${API_URL}/platillos`, {
    method: 'POST',
    body: JSON.stringify(platilloData)
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo crear el platillo');
  return await response.json();
};

export const updatePlatillo = async (id, platilloData) => {
  const response = await fetchWithHeaders(`${API_URL}/platillos/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ id, ...platilloData })
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo actualizar el platillo');
  return { success: true };
};

export const cambiarActivoPlatillo = async (id, activo) => {
  const response = await fetchWithHeaders(`${API_URL}/platillos/${id}/activo`, {
    method: 'PUT',
    body: JSON.stringify({ activo })
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo cambiar el platillo');
  return { success: true };
};

export const deletePlatillo = async (id) => {
  const response = await fetchWithHeaders(`${API_URL}/platillos/${id}`, { method: 'DELETE' });
  if (!response.ok) throw await errorDe(response, 'No se pudo eliminar el platillo');
  return { success: true };
};

// ==================== MESAS ====================
export const getMesas = async () => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/mesas`);
    if (!response.ok) throw new Error('Error al obtener mesas');
    return await response.json();
  } catch (error) {
    console.error('Error en getMesas:', error);
    throw error;
  }
};

export const updateEstadoMesa = async (id, estado) => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/mesas/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ Id: id, Numero: 0, Estado: estado })
    });
    if (!response.ok) throw new Error('Error al actualizar mesa');
    return response;
  } catch (error) {
    console.error('Error en updateEstadoMesa:', error);
    throw error;
  }
};

/** Libera la mesa (cierra la visita). La API responde 409 con el motivo si aún debe algo. */
export const liberarMesa = async (id) => {
  const response = await fetchWithHeaders(`${API_URL}/mesas/${id}/estado`, {
    method: 'PUT',
    body: JSON.stringify({ estado: 'Disponible' })
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo liberar la mesa');
  return await response.json();
};

/** Llamadas vivas de los comensales: [{ id, mesaId, mesaNumero, fecha, estado, meseroId, meseroNombre }]. */
export const getLlamadas = async () => {
  const response = await fetchWithHeaders(`${API_URL}/llamadas`);
  if (!response.ok) throw await errorDe(response, 'No se pudieron cargar las llamadas');
  return await response.json();
};

/** Marca atendida la llamada de una mesa (idempotente). */
export const atenderLlamada = async (id) => {
  const response = await fetchWithHeaders(`${API_URL}/llamadas/${id}/atender`, { method: 'PUT' });
  if (!response.ok) throw await errorDe(response, 'No se pudo marcar la llamada');
  return await response.json();
};

/** Número de la mesa a partir del código de su QR (público); null si el código no existe. */
export const getMesaPorCodigo = async (codigo) => {
  const response = await fetchWithHeaders(`${API_URL}/mesas/qr/${encodeURIComponent(codigo)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw await errorDe(response, 'No se pudo leer el código de la mesa');
  return await response.json();
};

/** Cambia el código de todas las mesas: los QR impresos antes dejan de servir. */
export const regenerarCodigosMesas = async () => {
  const response = await fetchWithHeaders(`${API_URL}/mesas/codigos`, { method: 'POST' });
  if (!response.ok) throw await errorDe(response, 'No se pudieron cambiar los códigos');
  return await response.json();
};

/** Deja el salón con las mesas 1..cantidad y devuelve la lista resultante. */
export const fijarCantidadMesas = async (cantidad) => {
  const response = await fetchWithHeaders(`${API_URL}/mesas/cantidad`, {
    method: 'PUT',
    body: JSON.stringify({ cantidad })
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo cambiar el número de mesas');
  return await response.json();
};

// ==================== PEDIDOS ====================
export const getPedidos = async () => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/pedidos`);
    if (!response.ok) throw new Error('Error al obtener pedidos');
    return await response.json();
  } catch (error) {
    console.error('Error en getPedidos:', error);
    throw error;
  }
};

// Solo pedidos abiertos (EnProceso, Listo, Entregado): lo que cocina consulta en cada ciclo.
export const getPedidosActivos = async () => {
  const response = await fetchWithHeaders(`${API_URL}/pedidos/activos`);
  if (!response.ok) throw new Error('Error al obtener pedidos activos');
  return await response.json();
};

const detallesPedido = (items) => items.map((item) => ({
  platilloId: item.id,
  cantidad: item.cantidad,
  nota: item.nota || item.notas || '',
  ...(item.adiciones && { adiciones: item.adiciones, incluidas: item.incluidas, precioEsperado: item.precio })
}));

const enviarPedido = async (cuerpo, pedir = fetchWithHeaders) => {
  const response = await pedir(`${API_URL}/pedidos`, {
    method: 'POST',
    body: JSON.stringify(cuerpo)
  });
  if (!response.ok) {
    const error = await errorDe(response, 'No se pudo enviar el pedido');
    throw new Error(`Error al crear pedido: ${error.message}`);
  }
  return await response.json();
};

/** Pedido del personal (con sesión): la mesa va por su Id. */
export const createPedido = (mesaId, items) => enviarPedido({ mesaId, detalles: detallesPedido(items) });

/** Pedido del comensal: la mesa va por el código secreto de su QR; la API ignora cualquier Id. */
// Va sin el JWT aunque haya una sesión de personal en este navegador: con sesión la API lo trata
// como pedido del personal (busca la mesa por Id) y no entrega la llave de seguimiento.
export const createPedidoQR = (codigoMesa, items, claveEnvioQr, llaveVisita) => enviarPedido(
  { codigoMesa, detalles: detallesPedido(items), ...(claveEnvioQr && { claveEnvioQr }), ...(llaveVisita && { llaveVisita }) },
  (url, opciones) => fetch(url, { ...opciones, headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '69420' } })
);

/**
 * Actualiza el estado de un pedido
 * @param {number} id - ID del pedido
 * @param {string} estado - Nuevo estado (Pendiente, EnPreparacion, Listo, Entregado, Pagado, Cancelado)
 * @returns {Promise} - Resultado de la actualización
 */
export const updatePedido = async (id, estado) => {
  try {
    console.log('🔄 Actualizando estado del pedido:', { id, estado });

    const response = await fetchWithHeaders(`${API_URL}/pedidos/${id}/estado`, {
      method: 'PUT',
      body: JSON.stringify({ estado: estado })
    });

    console.log('📡 Response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Error del servidor:', errorText);
      throw new Error(`Error al actualizar pedido: ${errorText}`);
    }

    if (response.status === 204) {
      console.log('✅ Pedido actualizado exitosamente (204 No Content)');
      return { success: true };
    }

    const data = await response.json();
    console.log('✅ Pedido actualizado:', data);
    return data;
  } catch (error) {
    console.error('❌ Error en updatePedido:', error);
    throw error;
  }
};

/**
 * Actualiza el estado de un pedido (alias para compatibilidad)
 * @param {number} pedidoId - ID del pedido
 * @param {string} nuevoEstado - Nuevo estado del pedido
 * @returns {Promise} - Resultado de la actualización
 */
export const actualizarEstadoPedido = async (pedidoId, nuevoEstado) => {
  try {
    console.log(`🔄 Actualizando pedido ${pedidoId} → ${nuevoEstado}`);
    console.log(`📍 URL: ${API_URL}/pedidos/${pedidoId}/estado`);
    
    const response = await fetchWithHeaders(`${API_URL}/pedidos/${pedidoId}/estado`, {
      method: 'PUT',
      body: JSON.stringify({ estado: nuevoEstado })
    });

    console.log(`📡 Status: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`❌ Error del servidor: ${errorText}`);
      throw new Error(`Error al actualizar estado del pedido: ${errorText}`);
    }

    if (response.status === 204) {
      console.log('✅ Pedido actualizado exitosamente (204 No Content)');
      return { success: true };
    }

    const resultado = await response.json();
    console.log('✅ Pedido actualizado:', resultado);
    return resultado;
  } catch (error) {
    console.error('❌ Error en actualizarEstadoPedido:', error);
    throw error;
  }
};

/** Cocina empieza el pedido: desde ahí el mesero ya no lo edita ni lo cancela. */
export const prepararPedido = async (pedidoId) => {
  const response = await fetchWithHeaders(`${API_URL}/pedidos/${pedidoId}/preparar`, { method: 'PUT' });
  if (!response.ok) throw await errorDe(response, 'No se pudo empezar el pedido');
};

// ==================== PAGOS ====================
export const createPago = async (pedidoId, monto, metodoPago, montoPropina = 0) => {
  try {
    const pagoData = {
      pedidoId: pedidoId,
      monto: monto,
      montoPropina: montoPropina,
      metodoPago: metodoPago
    };

    console.log('💳 Enviando pago:', pagoData);

    const response = await fetchWithHeaders(`${API_URL}/pagos`, {
      method: 'POST',
      body: JSON.stringify(pagoData)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Error al crear pago: ${errorText}`);
    }

    const resultado = await response.json();
    console.log('✅ Pago creado:', resultado);
    return resultado;
  } catch (error) {
    console.error('❌ Error en createPago:', error);
    throw error;
  }
};

export const getPagos = async () => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/pagos`);
    if (!response.ok) throw new Error('Error al obtener pagos');
    return await response.json();
  } catch (error) {
    console.error('Error en getPagos:', error);
    throw error;
  }
};

// ==================== FACTURAS ====================
/** Facturas con su detalle; con fecha (yyyy-mm-dd), solo las de ese día en hora de Colombia. */
export const getFacturas = async (fecha) => {
  const response = await fetchWithHeaders(`${API_URL}/facturas${fecha ? `?fecha=${fecha}` : ''}`);
  if (!response.ok) throw await errorDe(response, 'No se pudieron cargar las facturas');
  return await response.json();
};

/**
 * Anula una factura. datos: { motivo, nuevoCliente?: { tipoId, nit, nombre, correo } }.
 * Con nuevoCliente la venta sigue y se factura de nuevo a ese nombre. Responde { anulada, reemplazo }.
 */
export const anularFactura = async (id, datos) => {
  const response = await fetchWithHeaders(`${API_URL}/facturas/${id}/anular`, { method: 'POST', body: JSON.stringify(datos) });
  if (!response.ok) throw await errorDe(response, 'No se pudo anular la factura');
  return await response.json();
};

/** Vuelve a enviar a la DIAN los documentos rechazados de la factura. */
export const reintentarFactura = async (id) => {
  const response = await fetchWithHeaders(`${API_URL}/facturas/${id}/reintentar`, { method: 'POST' });
  if (!response.ok) throw await errorDe(response, 'No se pudo reenviar el documento');
};

// ==================== CONFIGURACIÓN DEL RESTAURANTE ====================
/** Nombre, logo, colores y ajustes de operación. Pública: el ingreso y el menú QR la muestran. */
export const getConfiguracion = async () => {
  const response = await fetchWithHeaders(`${API_URL}/configuracion`);
  if (!response.ok) throw await errorDe(response, 'No se pudo cargar la configuración');
  return await response.json();
};

/** Solo el administrador. Devuelve lo guardado ya normalizado por la API. */
export const guardarConfiguracion = async (config) => {
  const response = await fetchWithHeaders(`${API_URL}/configuracion`, { method: 'PUT', body: JSON.stringify(config) });
  if (!response.ok) throw await errorDe(response, 'No se pudo guardar la configuración');
  return await response.json();
};

// ==================== DATOS FISCALES ====================
/** { config, numeraciones: [{ ..., vigente, restantes, aviso }], documentos: { pendientes, rechazados, enContingencia } }. */
export const getFiscal = async () => {
  const response = await fetchWithHeaders(`${API_URL}/fiscal`);
  if (!response.ok) throw await errorDe(response, 'No se pudieron cargar los datos fiscales');
  return await response.json();
};

export const guardarFiscal = async (config) => {
  const response = await fetchWithHeaders(`${API_URL}/fiscal`, { method: 'PUT', body: JSON.stringify(config) });
  if (!response.ok) throw await errorDe(response, 'No se pudieron guardar los datos fiscales');
};

/** Registra (id 0) o corrige una numeración autorizada por la DIAN. */
export const guardarNumeracion = async (numeracion) => {
  const response = await fetchWithHeaders(`${API_URL}/fiscal/numeraciones`, { method: 'POST', body: JSON.stringify(numeracion) });
  if (!response.ok) throw await errorDe(response, 'No se pudo guardar la numeración');
  return await response.json();
};

/**
 * Cobra la cuenta de una mesa con una sola factura.
 * cobro: { pedidoIds | lineas: [{ detalleId, cantidad }], propina,
 *          pagos: [{ metodoPago, monto, recibido?, avisoId? }], nitCliente?, nombreCliente? }
 * Responde { factura, recibido, cambio, cuentaSaldada, pendiente }.
 */
export const cobrarCuenta = async (cobro) => {
  const response = await fetchWithHeaders(`${API_URL}/pagos/cobro`, {
    method: 'POST',
    body: JSON.stringify(cobro)
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo registrar el cobro');
  return await response.json();
};

/**
 * Cuentas que pidió el mesero desde la app, con los pagos que avisó:
 * [{ id, mesaId, mesaNumero, meseroNombre, metodoPago, propina, pagos: [{ id, metodoPago, monto, tieneComprobante }],
 *    totalAvisado, porCobrar, cuadra }].
 */
export const getSolicitudesCuenta = async () => {
  const response = await fetchWithHeaders(`${API_URL}/cuentas/solicitudes`);
  if (!response.ok) throw await errorDe(response, 'No se pudieron cargar las cuentas pedidas');
  return await response.json();
};

/** Foto de la transferencia (data URI) que tomó el mesero (versión anterior: una por cuenta). */
export const getComprobanteCuenta = async (solicitudId) => {
  const response = await fetchWithHeaders(`${API_URL}/cuentas/solicitudes/${solicitudId}/comprobante`);
  if (!response.ok) throw await errorDe(response, 'No se pudo cargar el comprobante');
  return (await response.json()).comprobante;
};

/** Foto de una transferencia avisada por el mesero (cada pago trae la suya). */
export const getComprobantePagoAvisado = async (pagoId) => {
  const response = await fetchWithHeaders(`${API_URL}/cuentas/pagos/${pagoId}/comprobante`);
  if (!response.ok) throw await errorDe(response, 'No se pudo cargar el comprobante');
  return (await response.json()).comprobante;
};

// ==================== CIERRE Y REPORTES ====================
export const getCierreCaja = async (fecha) => {
  const response = await fetchWithHeaders(`${API_URL}/reportes/cierre${fecha ? `?fecha=${fecha}` : ''}`);
  if (!response.ok) throw await errorDe(response, 'No se pudo cargar el cierre de caja');
  return await response.json();
};

/** Abre la caja del día con la base (efectivo para dar cambio). */
export const abrirCaja = async (fecha, base) => {
  const response = await fetchWithHeaders(`${API_URL}/reportes/cierre/apertura`, { method: 'PUT', body: JSON.stringify({ fecha, base }) });
  if (!response.ok) throw await errorDe(response, 'No se pudo abrir la caja');
  return await response.json();
};

/** Cierra la caja con el arqueo: { fecha, efectivoContado, propinasPagadas, retiros, tarjetaDatafono?, transferenciasBanco?, observaciones? }. */
export const cerrarCaja = async (arqueo) => {
  const response = await fetchWithHeaders(`${API_URL}/reportes/cierre`, { method: 'POST', body: JSON.stringify(arqueo) });
  if (!response.ok) throw await errorDe(response, 'No se pudo cerrar la caja');
  return await response.json();
};

/** Solo el administrador: reabre la caja de un día cerrado. */
export const reabrirCaja = async (fecha) => {
  const response = await fetchWithHeaders(`${API_URL}/reportes/cierre?fecha=${fecha}`, { method: 'DELETE' });
  if (!response.ok) throw await errorDe(response, 'No se pudo reabrir la caja');
};

export const getReporteVentas = async (desde, hasta) => {
  const response = await fetchWithHeaders(`${API_URL}/reportes/ventas?desde=${desde}&hasta=${hasta}`);
  if (!response.ok) throw await errorDe(response, 'No se pudo cargar el reporte');
  return await response.json();
};

export const createFactura = async (pagoId, nitCliente = null, nombreCliente = null) => {
  try {
    const facturaData = {
      pagoId: pagoId,
      nitCliente: nitCliente,
      nombreCliente: nombreCliente
    };

    const response = await fetchWithHeaders(`${API_URL}/facturas`, {
      method: 'POST',
      body: JSON.stringify(facturaData)
    });

    if (!response.ok) throw new Error('Error al crear factura');
    return await response.json();
  } catch (error) {
    console.error('Error en createFactura:', error);
    throw error;
  }
};

// ==================== USUARIOS ====================
// Mismo orden que el enum RolUsuario de la API. Un rol desconocido se rechaza aquí:
// omitirlo haría que .NET lo lea como 0 = Administrador.
export const ROLES_USUARIO = {
  Administrador: 0,
  Mesero: 1,
  Cocina: 2,
  Caja: 3,
  Domiciliario: 4
};

const rolAEnum = (rol) => {
  const valor = ROLES_USUARIO[rol];
  if (valor === undefined) throw new Error(`Rol inválido: ${rol}`);
  return valor;
};

export const getUsuarios = async () => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/usuarios`);
    if (!response.ok) throw new Error('Error al obtener usuarios');
    return await response.json();
  } catch (error) {
    console.error('Error en getUsuarios:', error);
    throw error;
  }
};

export const getUsuario = async (id) => {
  try {
    const response = await fetchWithHeaders(`${API_URL}/usuarios/${id}`);
    if (!response.ok) throw new Error('Error al obtener usuario');
    return await response.json();
  } catch (error) {
    console.error('Error en getUsuario:', error);
    throw error;
  }
};

export const createUsuario = async (usuarioData) => {
  const response = await fetchWithHeaders(`${API_URL}/usuarios`, {
    method: 'POST',
    body: JSON.stringify({
      NombreUsuario: usuarioData.nombreUsuario,
      ClaveHash: usuarioData.clave,
      Nombre: usuarioData.nombre,
      Rol: rolAEnum(usuarioData.rol),
      Roles: (usuarioData.roles ?? [usuarioData.rol]).map(rolAEnum)
    })
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo crear el usuario');
  return await response.json();
};

export const updateUsuario = async (id, usuarioData) => {
  const dataBackend = {
    Id: id,
    NombreUsuario: usuarioData.nombreUsuario,
    Nombre: usuarioData.nombre,
    Rol: rolAEnum(usuarioData.rol),
      Roles: (usuarioData.roles ?? [usuarioData.rol]).map(rolAEnum)
  };
  if (usuarioData.clave) dataBackend.ClaveHash = usuarioData.clave;

  const response = await fetchWithHeaders(`${API_URL}/usuarios/${id}`, {
    method: 'PUT',
    body: JSON.stringify(dataBackend)
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo actualizar el usuario');
  return { success: true };
};

export const cambiarActivoUsuario = async (id, activo) => {
  const response = await fetchWithHeaders(`${API_URL}/usuarios/${id}/activo`, {
    method: 'PUT',
    body: JSON.stringify({ activo })
  });
  if (!response.ok) throw await errorDe(response, 'No se pudo cambiar el acceso del usuario');
  return { success: true };
};

export const deleteUsuario = async (id) => {
  const response = await fetchWithHeaders(`${API_URL}/usuarios/${id}`, { method: 'DELETE' });
  if (!response.ok) throw await errorDe(response, 'No se pudo eliminar el usuario');
  return { success: true };
};

const operacion = async (ruta, respaldo, opciones) => {
  const r = await fetchWithHeaders(`${API_URL}${ruta}`, opciones);
  if (!r.ok) throw await errorDe(r, respaldo);
  return r.status === 204 ? null : r.json();
};

export const getMesasOperacion = () => operacion('/mesas/operacion', 'No se pudieron cargar las mesas');
export const trasladarMesa = (origen, datos) => operacion(`/mesas/${origen}/traslados`, 'No se pudo trasladar la mesa', {
  method: 'POST', body: JSON.stringify(datos)
});
export const createPedidoPersonal = (mesa, items, claveEnvioQr) => enviarPedido({
  mesaId: mesa.id, ocupacionEsperadaId: mesa.ocupacionId, desdeWebPersonal: true, claveEnvioQr, detalles: detallesPedido(items)
});
export const getReporteOperacion = (filtros, signal) => {
  const params = new URLSearchParams(Object.entries(filtros).filter(([,valor]) => valor !== ''));
  return operacion(`/reportes/operacion?${params}`, 'No se pudo cargar el reporte', { signal });
};

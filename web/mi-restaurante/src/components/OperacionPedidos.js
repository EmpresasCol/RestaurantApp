import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '../services/api';
import * as entregas from '../services/domiciliosApi';
import { useCambios } from '../services/realtime';
import PersonalizarProducto from './menu/PersonalizarProducto';
import { admiteExtras, buscarTexto, cartaQr } from './menu/cartaQr';
import { topePorciones } from './menu/MenuQR';
import './OperacionPedidos.css';

export const pesosOperacion = (valor) => new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 2
}).format(valor ?? 0);

const campo = (e) => e.target.value;
const importe = (valor) => valor === '' || valor == null ? null : Number(valor);
const vacio = { tipo: 'Mesa', mesaId: '', canalId: '', referencia: '', nombre: '', telefono: '', direccion: '',
  metodoPago: 'Efectivo', pagadoAnticipado: false, envio: '', comision: '', costoEntrega: '', empaque: '', otro: '' };
const disponibles = (mesas) => mesas.filter((m) => m.estado === 'Disponible' && !m.ocupacionId && !m.pedidos.length);

function Campo({ titulo, value, onChange, ...props }) {
  return <label className="op-campo"><span>{titulo}</span><input value={value ?? ''} onChange={(e) => onChange(campo(e))} {...props} /></label>;
}

function Traslado({ mesa, mesas, recargar, cerrar, avisar }) {
  const [destino, setDestino] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const intento = useRef(null);
  const enviando = useRef(false);
  const mover = async (e) => {
    e.preventDefault();
    if (enviando.current || !destino) return;
    enviando.current = true;
    setOcupado(true);
    setError('');
    if (intento.current?.destinoId !== Number(destino)) intento.current = {
      destinoId: Number(destino), ocupacionId: mesa.ocupacionId, clave: window.crypto.randomUUID()
    };
    try {
      await api.trasladarMesa(mesa.id, intento.current);
      avisar(`Mesa ${mesa.numero} → Mesa ${mesas.find((m) => m.id === Number(destino))?.numero ?? destino}`);
      cerrar();
      await recargar();
    } catch (e) {
      setError(e.message);
      await recargar();
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  };
  return <form className="op-panel op-pila" onSubmit={mover}>
    <h2>Cambiar mesa {mesa.numero}</h2>
    <p>{mesa.pedidos.length} pedidos activos · {pesosOperacion(mesa.pedidos.reduce((s, p) => s + p.pendiente, 0))} pendientes</p>
    <label className="op-campo">Mesa de destino<select value={destino} onChange={(e) => setDestino(campo(e))} required>
      <option value="">Elegir mesa libre</option>
      {disponibles(mesas).map((m) => <option key={m.id} value={m.id}>Mesa {m.numero}</option>)}
    </select></label>
    <div className="op-acciones"><button className="op-primario" disabled={!destino || ocupado}>Confirmar cambio</button>
      <button type="button" disabled={ocupado} onClick={cerrar}>Volver</button></div>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function FormularioPedido({ platillos, mesas, canales, inicial, recargar, onCreado }) {
  const [datos, setDatos] = useState({ ...vacio, ...inicial });
  const [lineas, setLineas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [ficha, setFicha] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const intento = useRef(null);
  const ocupadoRef = useRef(false);
  const contacto = useRef(null);
  const mesaInicial = mesas.find((m) => m.id === Number(inicial?.mesaId));
  const [visitaElegida, setVisitaElegida] = useState(mesaInicial ? { id: mesaInicial.id, ocupacionId: mesaInicial.ocupacionId } : null);
  const contador = useRef(0);
  const { familias, extras } = useMemo(() => cartaQr(platillos), [platillos]);
  const producto = familias.find((p) => p.clave === ficha?.producto);
  const edicion = lineas.find((l) => l.clave === ficha?.linea);
  const canal = canales.find((c) => c.id === Number(datos.canalId));
  const mesa = mesas.find((m) => m.id === Number(datos.mesaId));
  const total = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const editar = (clave) => (valor) => setDatos((d) => ({ ...d, [clave]: valor }));
  const coinciden = familias.filter((p) => buscarTexto(`${p.nombre} ${p.descripcion ?? ''}`).includes(buscarTexto(busqueda.trim())));
  const guardar = (variante, seleccion) => {
    const nueva = { ...seleccion, id: variante.id, producto: producto.clave, clave: edicion?.clave ?? ++contador.current,
      nombre: producto.nombre, variante: variante.etiqueta };
    setLineas((l) => edicion ? l.map((p) => p.clave === edicion.clave ? nueva : p) : [...l, nueva]);
    setFicha(null);
  };

  const resolverContacto = async () => {
    if (canal.externo) return {};
    const firma = [datos.nombre.trim(), datos.telefono.trim(), datos.direccion.trim()].join('|');
    if (contacto.current?.firma === firma) return contacto.current.ids;
    const telefono = datos.telefono.trim();
    const direccionCompleta = datos.direccion.trim();
    const existente = await entregas.buscarClientePorTelefono(telefono);
    let ids;
    if (existente) {
      const direcciones = await entregas.getDireccionesCliente(existente.id);
      const direccion = direcciones.find((d) => buscarTexto(d.direccionCompleta.trim()) === buscarTexto(direccionCompleta))
        ?? await entregas.createDireccion(existente.id, { direccionCompleta });
      ids = { clienteId: existente.id, direccionId: direccion.id };
    } else {
      ids = await entregas.createClienteConDireccion({
        cliente: { nombre: datos.nombre.trim(), telefono }, direccion: { direccionCompleta }
      });
    }
    contacto.current = { firma, ids };
    return ids;
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (ocupadoRef.current || !lineas.length || (datos.tipo === 'Mesa' ? !mesa : !canal?.activo)) return;
    const firma = JSON.stringify([datos, lineas]);
    if (intento.current?.firma !== firma) intento.current = {
      firma, clave: window.crypto.randomUUID(), mesa: visitaElegida ?? mesa
    };
    ocupadoRef.current = true;
    setOcupado(true);
    setError('');
    try {
      const clave = intento.current.clave;
      const detalle = datos.tipo === 'Mesa'
        ? await api.createPedidoPersonal(intento.current.mesa, lineas, clave)
        : await entregas.createDomicilio({
          ...await resolverContacto(), canalId: canal.id, claveEnvio: clave,
          referenciaExterna: datos.referencia, notasInternas: datos.otro, metodoPago: datos.metodoPago,
          pagadoAnticipado: datos.pagadoAnticipado,
          costoEnvio: importe(datos.envio) ?? 0, comision: importe(datos.comision),
          costoEntrega: importe(datos.costoEntrega), costoEmpaque: importe(datos.empaque),
          detalles: lineas.map((l) => ({ platilloId: l.id, cantidad: l.cantidad, nota: l.nota,
            precioEsperado: l.precio, adiciones: l.adiciones, incluidas: l.incluidas }))
        });
      onCreado(`${datos.tipo === 'Mesa' ? 'Pedido' : 'Domicilio'} #${detalle.id} registrado y enviado a cocina.`);
    } catch (e) {
      setError(e.message);
      if (/visita.*camb/i.test(e.message)) {
        intento.current = null;
        setVisitaElegida(null);
        setDatos((d) => ({ ...d, mesaId: '' }));
      }
      await recargar();
    } finally {
      ocupadoRef.current = false;
      setOcupado(false);
    }
  };

  return <>
    <form className="op-formulario" onSubmit={enviar}>
      <div className="op-pila">
        <fieldset className="op-panel op-pila" disabled={ocupado}>
          <legend>Destino del pedido</legend>
          <label className="op-campo">Tipo de pedido<select value={datos.tipo} onChange={(e) => editar('tipo')(campo(e))}>
            <option>Mesa</option><option>Domicilio</option>
          </select></label>
          {datos.tipo === 'Mesa' ? <label className="op-campo">Mesa<select value={datos.mesaId} onChange={(e) => {
            const id = campo(e);
            const elegida = mesas.find((m) => m.id === Number(id));
            setVisitaElegida(elegida ? { id:elegida.id, ocupacionId:elegida.ocupacionId } : null);
            editar('mesaId')(id);
          }} required>
            <option value="">Asignar mesa</option>
            {mesas.map((m) => <option key={m.id} value={m.id}>Mesa {m.numero} · {m.estado}</option>)}
          </select></label> : <>
            <label className="op-campo">Canal de domicilio<select value={datos.canalId} onChange={(e) => editar('canalId')(campo(e))} required>
              <option value="">Elegir canal</option>
              {canales.filter((c) => c.activo).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select></label>
            {canal && <>
              <Campo titulo="Referencia del canal" value={datos.referencia} onChange={editar('referencia')} maxLength={100} />
              {!canal.externo && <>
                <Campo titulo="Nombre del cliente" value={datos.nombre} onChange={editar('nombre')} required />
                <Campo titulo="Teléfono" type="tel" value={datos.telefono} onChange={editar('telefono')} required />
                <Campo titulo="Dirección de entrega" value={datos.direccion} onChange={editar('direccion')} required />
                <label className="op-campo">Método de pago<select value={datos.metodoPago} onChange={(e) => editar('metodoPago')(campo(e))}>
                  <option>Efectivo</option><option>Transferencia</option><option>Tarjeta</option>
                </select></label>
                <label><input type="checkbox" checked={datos.pagadoAnticipado}
                  onChange={(e) => editar('pagadoAnticipado')(e.target.checked)} /> El cliente ya pagó</label>
              </>}
              <Campo titulo="Instrucciones de entrega o empaque" value={datos.otro} onChange={editar('otro')} maxLength={500} />
              <div className="op-rejilla">
                <Campo titulo="Envío cobrado" type="number" value={datos.envio} onChange={editar('envio')} min="0" step=".01" />
                {canal.externo && <Campo titulo="Comisión conocida" type="number" value={datos.comision} onChange={editar('comision')} min="0" step=".01" />}
                <Campo titulo="Costo real de entrega" type="number" value={datos.costoEntrega} onChange={editar('costoEntrega')} min="0" step=".01" />
                <Campo titulo="Costo de empaque" type="number" value={datos.empaque} onChange={editar('empaque')} min="0" step=".01" />
              </div>
            </>}
          </>}
        </fieldset>
        <section className="op-panel op-pila" aria-label="Carta">
          <Campo titulo="Buscar productos" type="search" value={busqueda} onChange={setBusqueda} />
          <div className="op-listado">
            {coinciden.length === 0 && <p>No hay productos para esa búsqueda.</p>}
            {coinciden.map((p) => <button key={p.clave} className="op-producto" type="button" disabled={ocupado || !p.disponible}
              onClick={() => setFicha({ producto: p.clave })}>
              <span><strong>{p.nombre}</strong><small>{p.marca ?? p.categoria}</small></span>
              <span className="tabular">{p.disponible ? pesosOperacion(p.precio) : 'Agotado'}</span>
            </button>)}
          </div>
        </section>
      </div>
      <section className="op-panel op-resumen op-pila" aria-label="Resumen del pedido">
        <h2>Tu pedido</h2>
        <p>{datos.tipo === 'Mesa' ? (mesa ? `Mesa ${mesa.numero}` : 'Elige la mesa') : (canal?.nombre ?? 'Elige el canal')}</p>
        {lineas.length === 0 && <p>Agrega productos desde la carta.</p>}
        <ul className="op-pila">
          {lineas.map((l) => <li key={l.clave} className="op-linea">
            <div><strong>{l.cantidad} × {l.nombre}</strong><p>{l.variante}</p>{l.etiquetas.map((t) => <small key={t}>{t}<br /></small>)}</div>
            <div className="tabular">{pesosOperacion(l.precio * l.cantidad)}</div>
            <div className="op-acciones"><button type="button" disabled={ocupado} onClick={() => setFicha({ producto: l.producto, linea: l.clave })}>Editar</button>
              <button type="button" disabled={ocupado} onClick={() => setLineas((ls) => ls.filter((x) => x.clave !== l.clave))}>Quitar</button></div>
          </li>)}
        </ul>
        <dl className="op-pila"><div><dt>Productos</dt><dd>{pesosOperacion(total)}</dd></div>
          {datos.tipo === 'Domicilio' && <div><dt>Envío</dt><dd>{pesosOperacion(importe(datos.envio))}</dd></div>}
          <div><dt>Total</dt><dd><strong>{pesosOperacion(total + (datos.tipo === 'Domicilio' ? importe(datos.envio) ?? 0 : 0))}</strong></dd></div>
        </dl>
        <button className="op-primario" disabled={ocupado || !lineas.length || (datos.tipo === 'Mesa' ? !mesa : !canal?.activo)}>
          {ocupado ? 'Enviando…' : 'Enviar a cocina'}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
    </form>
    {producto && <PersonalizarProducto producto={producto} inicial={edicion} opciones={extras[producto.marca] ?? []}
      permiteAdiciones={admiteExtras(producto)} permitePedir moneda={pesosOperacion}
      restantes={(id) => topePorciones(platillos.find((p) => p.id === id)) - lineas.filter((l) => l.id === id && l.clave !== edicion?.clave).reduce((s,l) => s + l.cantidad,0)}
      onCerrar={() => setFicha(null)} onGuardar={guardar} />}
  </>;
}

function GestionEntregas({ asignar }) {
  const [lista, setLista] = useState([]);
  const [personal, setPersonal] = useState([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [liquidacion, setLiquidacion] = useState(null);
  const [cancelacion, setCancelacion] = useState(null);
  const cargar = useCallback(() => entregas.getDomiciliosHoy().then(setLista).catch((e) => setError(e.message)), []);
  useEffect(() => { cargar(); if (asignar) entregas.getDomiciliarios().then(setPersonal).catch((e) => setError(e.message)); }, [cargar, asignar]);
  useCambios('domicilios', cargar);
  const ejecutar = async (fn) => {
    setOcupado(true);
    setError('');
    try { await fn(); await cargar(); } catch (e) { setError(e.message); } finally { setOcupado(false); }
  };
  const movimientos = {
    Listo: [['EnCamino', 'Marcar en camino'], ['Entregado', 'Marcar entregado']],
    Recogido: [['EnCamino', 'Marcar en camino'], ['Entregado', 'Marcar entregado']],
    EnCamino: [['Entregado', 'Marcar entregado']]
  };
  return <div className="op-pila">
    <h2>Domicilios de hoy y pendientes</h2>
    {error && <p role="alert">{error}</p>}
    {lista.length === 0 && <p>No hay domicilios para mostrar.</p>}
    {lista.map((d) => <article key={d.id} className="op-panel op-pila">
      <h3>#{d.id} · {d.canalNombre ?? 'Domicilio'} · {d.estado}</h3>
      <p>{d.referenciaExterna ? `Referencia ${d.referenciaExterna} · ` : ''}{pesosOperacion(d.total)}</p>
      {d.canalExterno && d.estado === 'Entregado' && <p>{d.fechaLiquidacion ? `Liquidado: ${pesosOperacion(d.montoLiquidado)}` : 'Pendiente de liquidación'}</p>}
      {!d.canalExterno && d.direccionCompleta && <p>{d.clienteNombre} · {d.direccionCompleta}</p>}
      <div className="op-acciones">
        {d.canalExterno && d.estado === 'Listo' && <button type="button" disabled={ocupado}
          onClick={() => ejecutar(() => entregas.actualizarEstadoDomicilio(d.id, 'Recogido'))}>Marcar recogido</button>}
        {(movimientos[d.estado] ?? []).map(([estado, texto]) => <button key={estado} type="button" disabled={ocupado}
          onClick={() => ejecutar(() => entregas.actualizarEstadoDomicilio(d.id, estado))}>{texto}</button>)}
        {!['Entregado','Cancelado'].includes(d.estado) && <button type="button" disabled={ocupado} onClick={() => setCancelacion({ id:d.id, motivo:'' })}>Cancelar domicilio</button>}
        {asignar && d.canalExterno && d.estado === 'Entregado' && <button type="button" onClick={() => setLiquidacion({ id:d.id, monto:d.montoLiquidado ?? '', comision:'' })}>Registrar liquidación</button>}
      </div>
      {asignar && !d.canalExterno && ['EnPreparacion','Listo'].includes(d.estado) && <label className="op-campo">Repartidor
        <select value={d.domiciliarioId ?? ''} disabled={ocupado} onChange={(e) => {
          const id = Number(campo(e)) || null;
          ejecutar(() => entregas.asignarDomiciliario(d.id, id));
        }}><option value="">Sin asignar</option>{personal.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
      {cancelacion?.id === d.id && <form className="op-pila" onSubmit={(e) => {
        e.preventDefault();
        ejecutar(async () => {
          await entregas.actualizarEstadoDomicilio(d.id, 'Cancelado', { motivo: cancelacion.motivo.trim() });
          setCancelacion(null);
        });
      }}>
        <Campo titulo="Motivo de cancelación" value={cancelacion.motivo} maxLength={200} required
          onChange={(motivo) => setCancelacion({ ...cancelacion,motivo })} />
        <div className="op-acciones"><button className="op-primario" disabled={ocupado || !cancelacion.motivo.trim()}>Confirmar cancelación</button>
          <button type="button" onClick={() => setCancelacion(null)}>Volver</button></div>
      </form>}
      {liquidacion?.id === d.id && <form className="op-pila" onSubmit={(e) => {
        e.preventDefault();
        ejecutar(async () => {
          await entregas.liquidarCanal(d.id, { monto: importe(liquidacion.monto), comision: importe(liquidacion.comision) });
          setLiquidacion(null);
        });
      }}>
        <Campo titulo="Monto liquidado" type="number" min="0" step=".01" required value={liquidacion.monto} onChange={(monto) => setLiquidacion({ ...liquidacion,monto })} />
        <Campo titulo="Comisión confirmada" type="number" min="0" step=".01" value={liquidacion.comision} onChange={(comision) => setLiquidacion({ ...liquidacion,comision })} />
        <button className="op-primario" disabled={ocupado}>Guardar liquidación</button>
      </form>}
    </article>)}
  </div>;
}

export default function OperacionPedidos({ platillos, roles, recargarCarta, trasladoInicial, alAbrirTraslado }) {
  const [vista, setVista] = useState('Mesas');
  const [mesas, setMesas] = useState([]);
  const [canales, setCanales] = useState([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [traslado, setTraslado] = useState(null);
  const [entregando, setEntregando] = useState(null);
  const [inicial, setInicial] = useState({});
  const [nuevo, setNuevo] = useState(0);
  const puedeMover = roles.includes('mesero') || roles.includes('administrador');
  const puedeAsignar = roles.includes('caja') || roles.includes('administrador');
  const cargar = useCallback(async () => {
    const [salon, entrega] = await Promise.allSettled([api.getMesasOperacion(), entregas.getCanales()]);
    if (salon.status === 'fulfilled') { setMesas(salon.value); setError(''); }
    else setError(salon.reason.message);
    if (entrega.status === 'fulfilled') setCanales(entrega.value);
  }, []);
  useEffect(() => { cargar(); const t = setInterval(cargar, 30000); return () => clearInterval(t); }, [cargar]);
  useEffect(() => {
    if (!trasladoInicial || !mesas.length || !puedeMover) return;
    const mesa = mesas.find((m) => m.id === trasladoInicial && m.ocupacionId && m.pedidos.length > 0);
    if (mesa) setTraslado(mesa);
    else setAviso('Esa mesa ya no tiene una visita activa para trasladar.');
    alAbrirTraslado?.();
  }, [trasladoInicial, mesas, puedeMover, alAbrirTraslado]);
  useCambios('mesas', cargar);
  useCambios('pedidos', cargar);
  useCambios('domicilios', cargar);
  const marcarServido = async (id) => {
    if (entregando != null) return;
    setEntregando(id);
    try {
      await api.actualizarEstadoPedido(id, 'Entregado');
      setAviso(`Pedido #${id} servido.`);
      await cargar();
    } catch (e) { setError(e.message); } finally { setEntregando(null); }
  };
  const abrirNuevo = (datos = {}) => { setInicial(datos); setNuevo((n) => n + 1); setVista('Nuevo pedido'); };
  return <main className="op-pagina">
    <h1>Pedidos</h1>
    <nav aria-label="Operación de pedidos" className="op-acciones">
      {['Mesas','Nuevo pedido','Domicilios'].map((t) => <button type="button" key={t} aria-pressed={vista === t} onClick={() => setVista(t)}>{t}</button>)}
    </nav>
    {error && <p role="alert">{error} <button type="button" onClick={cargar}>Reintentar</button></p>}
    {aviso && <p role="status" className="op-aviso">{aviso}</p>}
    <div hidden={vista !== 'Nuevo pedido'}>
      <FormularioPedido key={nuevo} platillos={platillos} mesas={mesas} canales={canales} inicial={inicial}
        recargar={async () => { await cargar(); await recargarCarta?.(); }} onCreado={(mensaje) => {
          setAviso(mensaje); setNuevo((n) => n + 1); setInicial({}); cargar();
        }} />
    </div>
    {vista === 'Mesas' && <>
      {traslado && <Traslado mesa={traslado} mesas={mesas} recargar={cargar} cerrar={() => setTraslado(null)} avisar={setAviso} />}
      <div className="op-rejilla">{mesas.map((m) => <article key={m.id} className="op-panel op-pila">
        <h2>Mesa {m.numero}</h2><p>{m.estado === 'EsperandoPago' ? 'Esperando pago' : m.estado}</p>
        {m.pedidos.length > 0 && <p>{m.pedidos.map((p) => `#${p.id}`).join(', ')} · {pesosOperacion(m.pedidos.reduce((s, p) => s + p.pendiente, 0))} pendientes</p>}
        {m.pedidos.filter((p) => p.estado === 'Listo').map((p) =>
          <button key={p.id} type="button" disabled={entregando != null} onClick={() => marcarServido(p.id)}>Marcar servido #{p.id}</button>)}
        <div className="op-acciones"><button type="button" onClick={() => abrirNuevo({mesaId:String(m.id)})}>Tomar pedido</button>
          {puedeMover && m.ocupacionId && m.pedidos.length > 0 &&
            <button type="button" onClick={() => setTraslado(m)}>Cambiar de mesa</button>}</div>
      </article>)}</div>
    </>}
    {vista === 'Domicilios' && <GestionEntregas asignar={puedeAsignar} />}
  </main>;
}

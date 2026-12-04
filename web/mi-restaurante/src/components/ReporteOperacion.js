import React, { useEffect, useMemo, useState } from 'react';
import { getReporteOperacion } from '../services/api';
import { getCanales } from '../services/domiciliosApi';
import { pesosOperacion as pesos } from './OperacionPedidos';
import './OperacionPedidos.css';

const estados = { EnProceso:'Recibido', EnPreparacion:'En preparación', Listo:'Listo', Recogido:'Recogido',
  EnCamino:'En camino', Entregado:'Entregado', Pagado:'Pagado', Cancelado:'Cancelado' };
const diaColombia = (fecha = Date.now()) => new Date(fecha - 5 * 3600000).toISOString().slice(0,10);
const hora = new Intl.DateTimeFormat('es-CO', {timeZone:'America/Bogota', dateStyle:'short', timeStyle:'short'});
const instante = (valor) => hora.format(new Date(/Z$|[+-]\d\d:\d\d$/.test(valor) ? valor : valor + 'Z'));
const sum = (filas, clave) => filas.reduce((total, f) => total + (f[clave] ?? 0), 0);
const importe = (valor) => valor == null ? 'Costo pendiente' : pesos(valor);
const inicial = () => ({desde:diaColombia(),hasta:diaColombia(),fecha:'Creacion',tipo:'',canalId:'',origen:'',estado:'',usuarioId:''});

export const csvOperacion = (filas) => {
  const escapar = (dato) => {
    const valor = dato == null ? '' : String(dato);
    const limpio = /^[\s]*[=+\-@]/.test(valor) && typeof dato !== 'number' ? "'" + valor : valor;
    return '"' + limpio.replaceAll('"','""') + '"';
  };
  const cabecera = ['Pedido','Tipo','Estado','Creación','Salida','Entrega','Mesa inicial','Mesa actual','Canal','Origen','Responsable',
    'Productos','Impuestos','Propinas','Envío','Cobrado','Pendiente de cobro','Liquidado','Pendiente de liquidación','Insumos',
    'Comisión','Costo entrega','Empaque','Reversado','Margen','Contribución','Métodos','Detalle'];
  return [cabecera, ...filas.map((f) => [f.id,f.tipo,f.estado,instante(f.creada),f.salida && instante(f.salida),
    f.entrega && instante(f.entrega),f.mesaOriginal,f.mesa,f.canal,f.origen,f.responsable,f.productos,f.impuestos,f.propina,
    f.envio,f.cobrado,f.pendiente,f.liquidado,f.pendienteLiquidacion,f.insumos,f.comision,f.costoEntrega,f.empaque,
    f.reversado,f.margen,f.contribucion,Object.entries(f.recaudoPorMetodo ?? {}).map(([metodo,monto]) => metodo + ' ' + monto).join(', '),
    f.lineas.map((l) => `${l.cantidad} × ${l.producto} (${l.precio})${l.nota ? ' · ' + l.nota : ''}`).join(' | ')])]
    .map((fila) => fila.map(escapar).join(',')).join('\r\n');
};

export default function ReporteOperacion() {
  const [filtros,setFiltros] = useState(inicial);
  const [filas,setFilas] = useState([]);
  const [canales,setCanales] = useState([]);
  const [ocupado,setOcupado] = useState(true);
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);
  const [vista,setVista] = useState('Operación');
  const [desglose,setDesglose] = useState('canal');
  const [segmento,setSegmento] = useState('');
  const [responsables,setResponsables] = useState([]);
  useEffect(() => { getCanales().then(setCanales).catch(() => {}); }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    setOcupado(true);
    setError('');
    getReporteOperacion(filtros, ctrl.signal).then((datos) => {
      if (ctrl.signal.aborted) return;
      setFilas(datos);
      setResponsables((previos) => [...new Map([...previos, ...datos.map((f) => [f.usuarioId,f.responsable])]).entries()]);
    }).catch((e) => { if (!ctrl.signal.aborted) { setFilas([]);setError(e.message); } })
      .finally(() => { if (!ctrl.signal.aborted) setOcupado(false); });
    return () => ctrl.abort();
  }, [filtros, revision]);
  const cambiar = (clave) => (e) => { setSegmento(''); setFiltros((f) => ({...f,[clave]:e.target.value})); };
  const rango = (desde) => { setSegmento(''); setFiltros((f) => ({...f,desde,hasta:diaColombia()})); };
  const grupos = useMemo(() => {
    const g = new Map();
    for (const f of filas) {
      const nombre = desglose === 'hora' ? new Intl.DateTimeFormat('es-CO',{timeZone:'America/Bogota',hour:'2-digit',hourCycle:'h23'}).format(new Date(f.creada + (/Z$/.test(f.creada) ? '' : 'Z'))) + ':00' :
        desglose === 'dia' ? diaColombia(Date.parse(f.creada)) : desglose === 'mesa' ? (f.mesa ? `Mesa ${f.mesa}` : 'Domicilio') : f[desglose];
      if (!g.has(nombre)) g.set(nombre,[]);
      g.get(nombre).push(f);
    }
    return g;
  }, [filas,desglose]);
  const visibles = segmento ? grupos.get(segmento) ?? [] : filas;
  const vigentes = visibles.filter((f) => f.estado !== 'Cancelado' && !f.reversado);
  const conCosto = vigentes.filter((f) => f.margen != null);
  const conAporte = vigentes.filter((f) => f.contribucion != null);
  const cobros = new Set(visibles.flatMap((f) => f.cobros)).size +
    visibles.filter((f) => f.tipo === 'Domicilio' && f.cobrado > 0).length;
  const porMetodo = new Map();
  for (const f of visibles) for (const [metodo, monto] of Object.entries(f.recaudoPorMetodo ?? {}))
    porMetodo.set(metodo, (porMetodo.get(metodo) ?? 0) + monto);
  const descargar = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF',csvOperacion(visibles)], {type:'text/csv;charset=utf-8'}));
    const enlace = document.createElement('a');
    enlace.href = url; enlace.download = `operacion-${filtros.desde}-${filtros.hasta}.csv`; enlace.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  return <section className="op-pagina" aria-label="Reporte de pedidos">
    <h1>Reporte de pedidos</h1>
    <div className="op-acciones">
      <button type="button" onClick={() => rango(diaColombia())}>Hoy</button>
      <button type="button" onClick={() => rango(diaColombia(Date.now() - 6*86400000))}>Últimos 7 días</button>
      <button type="button" onClick={() => rango(diaColombia().slice(0,7)+'-01')}>Mes actual</button>
    </div>
    <div className="op-fechas">
      <label className="op-campo">Desde<input type="date" value={filtros.desde} onChange={cambiar('desde')} /></label>
      <label className="op-campo">Hasta<input type="date" value={filtros.hasta} onChange={cambiar('hasta')} /></label>
    </div>
    <details className="op-panel op-filtros">
      <summary>Filtros de pedidos</summary>
      <div className="op-rejilla">
      <label className="op-campo">Fecha de<select value={filtros.fecha} onChange={cambiar('fecha')}>
        <option value="Creacion">Creación</option><option>Salida</option><option>Cobro</option><option value="Liquidacion">Liquidación</option>
      </select></label>
      <label className="op-campo">Tipo<select value={filtros.tipo} onChange={cambiar('tipo')}><option value="">Todos</option><option>Mesa</option><option>Domicilio</option></select></label>
      <label className="op-campo">Canal<select value={filtros.canalId} onChange={cambiar('canalId')}>
        <option value="">Todos</option>{canales.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
      <label className="op-campo">Origen<select value={filtros.origen} onChange={cambiar('origen')}>
        <option value="">Todos</option><option>QR</option><option value="Web">Personal web</option><option value="App">App del mesero</option>
        <option value="Admin">Registro anterior</option>
      </select></label>
      <label className="op-campo">Estado<select value={filtros.estado} onChange={cambiar('estado')}>
        <option value="">Todos</option>{Object.entries(estados).map(([codigo,etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}</select></label>
      <label className="op-campo">Responsable<select value={filtros.usuarioId} onChange={cambiar('usuarioId')}>
        <option value="">Todos</option>{responsables.map(([id,nombre]) => <option key={id} value={id}>{nombre}</option>)}</select></label>
      </div>
    </details>
    <nav className="op-acciones" aria-label="Vistas del reporte">
      {['Operación','Ventas y cobros','Costos y margen'].map((v) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}>{v}</button>)}
    </nav>
    {ocupado && <p role="status">Cargando pedidos…</p>}
    {error && <p role="alert">{error} <button type="button" onClick={() => setRevision((n) => n+1)}>Reintentar</button></p>}
    {!ocupado && !error && <>
      <p>Horario de Colombia. El rango usa la fecha seleccionada. El consumo y el margen reflejan el pedido completo. El cobro filtra los movimientos del período cuando eliges la fecha de cobro.</p>
      <div className="op-panel op-rejilla op-cifras">
        {vista === 'Operación' && <>
          <div>Pedidos únicos<strong>{visibles.length}</strong></div>
          <div>Unidades vigentes<strong>{vigentes.reduce((s,f) => s + sum(f.lineas,'cantidad'),0)}</strong></div>
          <div>Despachados<strong>{visibles.filter((f) => f.tipo === 'Domicilio' && f.salida).length}</strong></div>
          <div>Entregados o pagados<strong>{visibles.filter((f) => ['Entregado','Pagado'].includes(f.estado)).length}</strong></div>
          <div>Abiertos<strong>{visibles.filter((f) => !['Entregado','Pagado','Cancelado'].includes(f.estado)).length}</strong></div>
          <div>Cancelados<strong>{visibles.filter((f) => f.estado === 'Cancelado').length}</strong></div>
        </>}
        {vista === 'Ventas y cobros' && [
          ['Consumo registrado', pesos(sum(visibles,'productos'))], ['Cobrado', pesos(sum(visibles,'cobrado'))],['Cobros registrados',cobros],
          ['Pendiente de cobro',pesos(sum(visibles,'pendiente'))],['Liquidado',pesos(sum(visibles,'liquidado'))],
          ['Pendiente de liquidación',pesos(sum(visibles,'pendienteLiquidacion'))],['Impuestos',pesos(sum(visibles,'impuestos'))],
          ['Propinas',pesos(sum(visibles,'propina'))],['Envío cobrado',pesos(sum(visibles,'envio'))],
          ['Ventas reversadas',pesos(sum(visibles,'reversado'))],
          ...[...porMetodo].map(([metodo,monto]) => [metodo,pesos(monto)])
        ].map(([k,v]) => <div key={k}>{k}<strong>{v}</strong></div>)}
        {vista === 'Costos y margen' && <>
          <div>Cobertura de insumos<strong>{conCosto.length} de {vigentes.length} pedidos</strong></div>
          <div>Margen bruto registrado<strong>{conCosto.length ? pesos(sum(conCosto,'margen')) : 'Costo pendiente'}</strong></div>
          <div>Contribución registrada<strong>{conAporte.length ? pesos(sum(conAporte,'contribucion')) : 'Costo pendiente'}</strong></div>
          <div>Cobertura de contribución<strong>{conAporte.length} de {vigentes.length} pedidos</strong></div>
        </>}
      </div>
      <div className="op-acciones">
        <label className="op-campo">Desglosar por<select value={desglose} onChange={(e) => {setDesglose(e.target.value);setSegmento('');}}>
          <option value="canal">Canal</option><option value="tipo">Tipo</option><option value="mesa">Mesa</option><option value="origen">Origen</option>
          <option value="dia">Día del pedido</option><option value="hora">Hora del pedido</option>
        </select></label>
        <button type="button" aria-pressed={!segmento} onClick={() => setSegmento('')}>Ver todos</button>
        {[...grupos].map(([k,v]) => <button key={k} type="button" aria-pressed={segmento === k} onClick={() => setSegmento(k)}>{k} · {v.length}</button>)}
      </div>
      <div className="op-acciones"><h2>Detalle de pedidos</h2><button type="button" disabled={!visibles.length} onClick={descargar}>Descargar CSV</button></div>
      {!visibles.length && <p>No hay pedidos para los filtros elegidos.</p>}
      {visibles.length > 0 && <div className="op-tabla"><table>
        <thead><tr><th>Pedido</th><th>Canal</th><th>Estado</th><th>Productos</th><th>Cobrado</th><th>Margen</th></tr></thead>
        <tbody>{visibles.map((f) => <tr key={`${f.tipo}-${f.id}`}>
          <td><details><summary>{f.tipo} #{f.id}</summary>
            <p>Creado {instante(f.creada)} · {f.origen} · {f.responsable}</p>
            {f.mesa && <p>Mesa {f.mesaOriginal}{f.mesaOriginal !== f.mesa ? ` → ${f.mesa}` : ''}</p>}
            {f.salida && <p>Salida {instante(f.salida)}</p>}{f.entrega && <p>Entrega {instante(f.entrega)}</p>}
            <ul>{f.lineas.map((l,i) => <li key={i}>{l.cantidad} × {l.producto} · {pesos(l.precio)}{l.nota && <small> · {l.nota}</small>}</li>)}</ul>
            <p>Métodos: {f.metodos.join(', ') || 'Sin cobro registrado'}</p>
            <p>Insumos {importe(f.insumos)} · Comisión {importe(f.comision)} · Entrega {importe(f.costoEntrega)}</p>
          </details></td>
          <td>{f.canal}</td><td>{estados[f.estado] ?? f.estado}</td>
          <td className="tabular">{pesos(f.productos)}</td><td className="tabular">{pesos(f.cobrado)}</td><td className="tabular">{importe(f.margen)}</td>
        </tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
}

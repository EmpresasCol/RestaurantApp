import React, { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import HojaInferior from './HojaInferior';

const esSalsa = (p) => p.categoria === 'Salsas' && !['Chantilly', 'Adición de durazno'].includes(p.nombre);
const esTopping = (p) => !esSalsa(p) && p.nombre !== 'Adición de helado';
const disponible = (p) => p.disponible !== false;

function OpcionesIncluidas({ titulo, opciones, ids, maximo, onChange }) {
  if (!maximo) return null;
  return (
    <fieldset className="mf-config-grupo">
      <legend>{titulo} <span className="mf-incluido">Incluido · {ids.length}/{maximo}</span></legend>
      <div className="mf-opciones">
        {opciones.map((opcion) => {
          const elegido = ids.includes(opcion.id);
          return (
            <label key={opcion.id} className="mf-opcion">
              <input type={maximo === 1 ? 'radio' : 'checkbox'} name={titulo} checked={elegido}
                disabled={!elegido && (!disponible(opcion) || (maximo > 1 && ids.length >= maximo))}
                onChange={() => onChange(elegido ? ids.filter((id) => id !== opcion.id) : maximo === 1 ? [opcion.id] : [...ids, opcion.id])} />
              <span>{opcion.nombre}{!disponible(opcion) && ' · Agotado'}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Adicion({ opcion, activo, bloqueado, onChange, moneda, descripcion }) {
  const incluida = descripcion?.toLowerCase().includes(opcion.nombre.toLowerCase());
  return (
    <label className="mf-opcion mf-opcion-precio">
      <input type="checkbox" checked={activo} onChange={() => onChange(opcion.id)} disabled={bloqueado} />
      <span>{incluida ? 'Extra de ' + opcion.nombre : opcion.nombre}</span>
      <strong className="tabular">{disponible(opcion) ? '+' + moneda(opcion.precio) : 'Agotado'}</strong>
    </label>
  );
}

export default function PersonalizarProducto({ producto, opciones, permiteAdiciones, permitePedir, inicial, restantes, moneda, foto, onCerrar, onGuardar }) {
  const varianteInicial = producto.variantes.length === 1 ? producto.variantes[0].id : null;
  const [varianteId, setVarianteId] = useState(inicial?.id ?? varianteInicial);
  const [adiciones, setAdiciones] = useState(inicial?.adiciones ?? []);
  const [incluidas, setIncluidas] = useState(inicial?.incluidas ?? []);
  const [cantidad, setCantidad] = useState(inicial?.cantidad ?? 1);
  const [nota, setNota] = useState(inicial?.nota ?? '');
  const [verTodas, setVerTodas] = useState(false);
  const variante = producto.variantes.find((v) => v.id === varianteId);
  const salsas = opciones.filter(esSalsa);
  const toppings = opciones.filter(esTopping);
  const elegidas = opciones.filter((p) => adiciones.includes(p.id));
  const sinCosto = opciones.filter((p) => incluidas.includes(p.id));
  const salsasElegidas = sinCosto.filter(esSalsa).map((p) => p.id);
  const toppingsElegidos = sinCosto.filter(esTopping).map((p) => p.id);
  const tope = variante ? restantes(variante.id) : 0;
  const precio = (variante?.precio ?? 0) + elegidas.reduce((suma, p) => suma + p.precio, 0);
  const validar = variante && disponible(variante) && cantidad <= tope &&
    salsasElegidas.length === (variante.incluye.salsas ?? 0) &&
    toppingsElegidos.length === (variante.incluye.toppings ?? 0) &&
    elegidas.length === adiciones.length && sinCosto.length === incluidas.length &&
    [...elegidas, ...sinCosto].every(disponible);
  const sugeridas = ['Galleta Oreo', 'Arequipe', 'Brownie'].map((nombre) => opciones.find((p) => p.nombre === nombre && disponible(p))).filter(Boolean);
  const grupos = [...new Set(opciones.map((p) => p.categoria))];
  const cambiarVariante = (id) => {
    const siguiente = producto.variantes.find((p) => p.id === id);
    setVarianteId(id);
    setIncluidas([...salsasElegidas.slice(0, siguiente.incluye.salsas ?? 0), ...toppingsElegidos.slice(0, siguiente.incluye.toppings ?? 0)]);
    setCantidad(Math.max(1, Math.min(cantidad, restantes(id))));
  };
  const cambiarAdicion = (id) => setAdiciones((previas) => previas.includes(id) ? previas.filter((p) => p !== id) : [...previas, id]);
  const renderAdicion = (opcion) => (
    <Adicion key={opcion.id} opcion={opcion} activo={adiciones.includes(opcion.id)} onChange={cambiarAdicion}
      descripcion={producto.descripcion} moneda={moneda}
      bloqueado={!adiciones.includes(opcion.id) && !disponible(opcion)} />
  );
  const guardar = () => onGuardar(variante, {
    cantidad, nota: nota.trim(), precio, adiciones, incluidas,
    etiquetas: [...sinCosto.map((p) => `Incluye ${p.nombre}`), ...elegidas.map((p) => `Extra: ${p.nombre}`)]
  });

  return (
    <HojaInferior abierta titulo={producto.nombre} onCerrar={onCerrar} pie={permitePedir && (
      <>
        {variante && tope < cantidad && <p className="mf-config-aviso" role="status">No hay porciones disponibles para esta cantidad.</p>}
        <div className="mf-config-pie">
          <div className="mf-cantidad">
            <button type="button" disabled={cantidad <= 1} onClick={() => setCantidad(cantidad - 1)} aria-label="Quitar una unidad"><Minus size={18} /></button>
            <span className="tabular" aria-live="polite">{cantidad}</span>
            <button type="button" disabled={!variante || cantidad >= tope} onClick={() => setCantidad(cantidad + 1)} aria-label="Añadir una unidad"><Plus size={18} /></button>
          </div>
          <button type="button" disabled={!validar} onClick={guardar} className="mf-accion mf-agregar">
            {inicial ? 'Guardar cambios' : 'Agregar'}
            {variante && <span className="tabular" aria-live="polite">{moneda(precio * cantidad)}</span>}
          </button>
        </div>
      </>
    )}>
      <div className="mf-config" data-linea={producto.marca}>
        <div className="mf-ficha-titulo">
          <h2>{producto.nombre}</h2>
          <button type="button" onClick={onCerrar} className="mf-cerrar" aria-label="Cerrar"><X size={20} /></button>
        </div>
        {producto.descripcion && <p className="mf-descripcion">{producto.descripcion}</p>}
        {foto}
        {producto.variantes.length > 1 ? (
          <fieldset className="mf-config-grupo">
            <legend>{producto.variantes.some((p) => p.etiqueta.includes('onz')) ? 'Elige tu tamaño' : 'Elige tu preparación'}</legend>
            <div className="mf-variantes">
              {producto.variantes.map((opcion) => (
                <label key={opcion.id} className="mf-opcion">
                  <input type="radio" name="variante-menu" checked={opcion.id === varianteId} disabled={!disponible(opcion)}
                    onChange={() => cambiarVariante(opcion.id)} />
                  <span>{opcion.etiqueta.replace('onz', 'oz')}{opcion.helado && ' con helado'}</span>
                  <strong className="tabular">{disponible(opcion) ? moneda(opcion.precio) : 'Agotado'}</strong>
                </label>
              ))}
            </div>
          </fieldset>
        ) : variante && (
          <p className="mf-precio tabular">{variante.etiqueta && `${variante.etiqueta.replace('onz', 'oz')} · `}{moneda(variante.precio)}{!disponible(variante) && ' · Agotado'}</p>
        )}
        {variante && (
          <>
            <OpcionesIncluidas titulo="Elige tu salsa" opciones={salsas} ids={salsasElegidas} maximo={variante.incluye.salsas}
              onChange={(ids) => setIncluidas([...ids, ...toppingsElegidos])} />
            <OpcionesIncluidas titulo="Elige tus toppings" opciones={toppings} ids={toppingsElegidos} maximo={variante.incluye.toppings}
              onChange={(ids) => setIncluidas([...salsasElegidas, ...ids])} />
            {variante.helado && <p className="mf-config-aviso">Incluye un sabor de helado. Puedes indicar el sabor acordado con el mesero en la nota.</p>}
            {permiteAdiciones && opciones.length > 0 && (
              <fieldset className="mf-config-grupo">
                <legend>Añade algo más <span className="mf-incluido">Opcional</span></legend>
                {verTodas ? grupos.map((grupo) => (
                  <div key={grupo} className="mf-grupo-extras">
                    <h3>{grupo}</h3>
                    <div className="mf-opciones">{opciones.filter((p) => p.categoria === grupo).map(renderAdicion)}</div>
                  </div>
                )) : (
                  <div className="mf-opciones">{opciones.filter((p) => sugeridas.includes(p) || adiciones.includes(p.id)).map(renderAdicion)}</div>
                )}
                <button type="button" onClick={() => setVerTodas(!verTodas)} className="mf-enlace" aria-expanded={verTodas}>
                  {verTodas ? 'Ver menos adiciones' : 'Ver todas las adiciones'}
                </button>
              </fieldset>
            )}
            {permitePedir && <label className="mf-nota">
              Indicaciones para la cocina <span className="mf-incluido">Opcional</span>
              <textarea rows={2} maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)}
                placeholder={variante.helado ? 'Sabor de helado u otra indicación' : 'Ej. servilletas adicionales'} />
            </label>}
          </>
        )}
      </div>
    </HojaInferior>
  );
}

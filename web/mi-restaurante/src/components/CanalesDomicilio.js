import React, { useEffect, useState } from 'react';
import { getCanales, guardarCanal } from '../services/domiciliosApi';
import './OperacionPedidos.css';

const inicial = { nombre: '', externo: false, activo: true, orden: 0 };

export default function CanalesDomicilio() {
  const [lista,setLista] = useState([]);
  const [form,setForm] = useState(inicial);
  const [ocupado,setOcupado] = useState(false);
  const [error,setError] = useState('');
  const [aviso,setAviso] = useState('');
  useEffect(() => { getCanales().then(setLista).catch((e) => setError(e.message)); }, []);
  const guardar = async (e) => {
    e.preventDefault();
    setOcupado(true);
    setError('');
    try {
      const canal = await guardarCanal(form);
      setLista((previos) => [...previos.filter((p) => p.id !== canal.id), canal].sort((a,b) => a.orden - b.orden));
      setForm(inicial);
      setAviso('Canal guardado.');
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  };
  return <section className="op-pagina" aria-label="Canales de domicilio">
    <h2>Canales de domicilio</h2>
    {error && <p role="alert">{error}</p>}{aviso && <p role="status">{aviso}</p>}
    <div className="op-rejilla">
      {lista.map((c) => <article key={c.id} className="op-panel op-pila">
        <h3>{c.nombre}</h3><p>{c.externo ? 'Operador externo' : 'Entrega gestionada por el negocio'} · {c.activo ? 'Activo' : 'Inactivo'}</p>
        <button type="button" onClick={() => setForm(c)}>Editar {c.nombre}</button>
      </article>)}
    </div>
    <form className="op-panel op-pila" onSubmit={guardar}>
      <h3>{form.id ? `Editar ${form.nombre}` : 'Agregar canal'}</h3>
      <label className="op-campo">Nombre<input required maxLength={80} value={form.nombre} onChange={(e) => setForm({...form,nombre:e.target.value})} /></label>
      <label className="op-campo">Posición<input required type="number" value={form.orden} onChange={(e) => setForm({...form,orden:Number(e.target.value)})} /></label>
      <label><input type="checkbox" checked={form.externo} onChange={(e) => setForm({...form,externo:e.target.checked})} /> Operador externo</label>
      <label><input type="checkbox" checked={form.activo} onChange={(e) => setForm({...form,activo:e.target.checked})} /> Disponible para pedidos nuevos</label>
      <div className="op-acciones"><button className="op-primario" disabled={ocupado}>Guardar canal</button>
        {form.id && <button type="button" onClick={() => setForm(inicial)}>Volver a agregar</button>}</div>
    </form>
  </section>;
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, Clock, Instagram, MessageCircle, Minus, Plus, Search, ShoppingBag, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { useMarca } from '../../context/MarcaContext';
import { enlaceInstagram, enlaceWhatsapp } from '../../utils/marca';
import { urlFoto } from '../../utils/imagenes';
import HojaInferior from './HojaInferior';
import PersonalizarProducto from './PersonalizarProducto';
import { admiteExtras, buscarTexto, cartaQr, CHICHA, LINEAS } from './cartaQr';
import './MenuQR.css';
import { AvisoLlamada, BotonLlamar, BotonPedido, HojaMesa, ResumenMesa } from './MiMesa';
import {
  activarAvisos, guardarLlave, leerLlave, olvidarVisita, useLlamada, useSeguimiento
} from '../../services/clienteMesa';

const ease = [0.16, 1, 0.3, 1];

const formatear = (valor) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(valor);

// La API marca disponible=false cuando no hay ingredientes para una porción.
export const agotado = (platillo) => platillo?.disponible === false;
export const NO_DISPONIBLE = 'No disponible por el momento';
const MAX_POR_PLATO = 50;
// Porciones que se pueden pedir de un platillo (null en la API = sin control de inventario).
export const topePorciones = (platillo) =>
  agotado(platillo) ? 0 : Math.min(MAX_POR_PLATO, platillo?.porcionesDisponibles ?? MAX_POR_PLATO);

// Encuadres de las fotos dentro de la carta entregada; se usa la imagen original intacta.
const FOTOS_CARTA = {
  'Mr. Chocosa': '35 195 204 374', 'Mr. Fresa': '549 200 201 368',
  'Mr. Dulce': '35 595 204 377', 'Mr. Crocante': '549 602 201 370',
  'Mr. Cereal': '35 1002 204 384', 'Mr. Esponjosa': '549 1000 201 385',
};
const fotoCarta = (p) => FOTOS_CARTA[(p?.nombre ?? '').split(' · ')[0]];
const idCategoria = (nombre) => `cat-${nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

function FotoPlato({ platillo, className = '' }) {
  const [fallo, setFallo] = useState(false);
  const clipId = React.useId().replace(/:/g, '');
  const encuadre = fotoCarta(platillo);
  if (!platillo.imagenUrl && encuadre) {
    const [x, y, width, height] = encuadre.split(' ');
    return <svg viewBox={encuadre} className={`${className} bg-white`} role="img" aria-label={platillo.nombre}>
      <defs><clipPath id={clipId}><rect x={x} y={y} width={width} height={height} /></clipPath></defs>
      <image clipPath={`url(#${clipId})`} href={`${process.env.PUBLIC_URL || ''}/marca/carta-mrchicha.png`} width="1086" height="1448" />
    </svg>;
  }
  if (!platillo.imagenUrl || fallo) {
    return (
      <div className={`flex items-center justify-center bg-orange-50 ${className}`}>
        <UtensilsCrossed className="text-orange-300" size={36} strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={urlFoto(platillo.imagenUrl)}
      alt={platillo.nombre}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFallo(true)}
      className={`object-cover ${className}`}
    />
  );
}

/** Horario y redes del restaurante al pie de la carta (Configuración). */
function InfoRestaurante({ marca }) {
  const whatsapp = enlaceWhatsapp(marca.whatsapp);
  const instagram = enlaceInstagram(marca.instagram);
  if (!marca.horario && !whatsapp && !instagram) return null;
  const enlace = 'inline-flex h-11 items-center gap-2 rounded-full bg-gray-100 px-4 text-[14px] font-bold text-espresso transition-colors hover:bg-gray-200';
  return (
    <footer className="mx-4 mt-10 border-t border-gray-200 pt-6 text-center">
      <p className="text-[15px] font-extrabold">{marca.nombre}</p>
      {marca.horario && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-[14px] text-gray-500"><Clock size={15} aria-hidden="true" />{marca.horario}</p>
      )}
      {(whatsapp || instagram) && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={enlace}><MessageCircle size={17} aria-hidden="true" />WhatsApp</a>}
          {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" className={enlace}><Instagram size={17} aria-hidden="true" />@{marca.instagram}</a>}
        </div>
      )}
    </footer>
  );
}

function TarjetaPlato({ platillo, onAbrir, onAgregar, puedePedir }) {
  const muestraFoto = platillo.imagenUrl || fotoCarta(platillo);
  return (
    <article className={`mf-producto ${muestraFoto ? 'mf-producto-foto' : ''}`}>
      {muestraFoto && <FotoPlato platillo={platillo} className="mf-foto" />}
      <div className="mf-producto-texto">
        <h3>{platillo.nombre}</h3>
        {platillo.descripcion && <p>{platillo.descripcion}</p>}
        <p className="mf-precio tabular">
          {agotado(platillo) ? NO_DISPONIBLE :
            `${new Set(platillo.variantes.map((v) => v.precio)).size > 1 ? 'Desde ' : ''}${formatear(platillo.precio)}`}
        </p>
      </div>
      <div className="mf-producto-botones">
        <button type="button" onClick={onAbrir} className="mf-ver" aria-label={`Ver ${platillo.nombre}`}>
          {puedePedir && !agotado(platillo) ? 'Personalizar' : 'Ver detalle'} <ChevronRight size={16} aria-hidden="true" />
        </button>
        {puedePedir && !platillo.marca && !agotado(platillo) && (
          <button type="button" onClick={onAgregar} className="mf-rapido" aria-label={`Agregar ${platillo.nombre}`}><Plus size={18} /></button>
        )}
      </div>
    </article>
  );
}

export default function MenuQR({ platillos, cargando, errorCarta, mesaId, numeroMesa, aviso, onEnviarPedido, onRecargarCarta, offsetSuperior = 0 }) {
  const marca = useMarca();
  // El administrador puede pausar los pedidos por QR: la carta y "Llamar al mesero" siguen.
  const [carrito, setCarrito] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState(null);
  const [platoAbierto, setPlatoAbierto] = useState(null);
  const [linea, setLinea] = useState(CHICHA);
  const cabecera = useRef(null);
  const [altoCabecera, setAltoCabecera] = useState(246);
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [envio, setEnvio] = useState({ estado: 'idle', error: null, resumen: null });
  const enviando = useRef(false);
  const secuencia = useRef(0);
  const ultimoEnvio = useRef(null);

  // Seguimiento de la visita: el QR basta. La llave (para el tiempo real y los avisos) llega al
  // pedir o con el propio seguimiento, así también sigue el pedido quien no pidió desde aquí.
  const [llave, setLlave] = useState(() => leerLlave(mesaId));
  useEffect(() => setLlave(leerLlave(mesaId)), [mesaId]);
  const [seguimiento, recargarSeguimiento] = useSeguimiento(mesaId, llave);
  const trasladada = seguimiento.datos?.mesaTrasladada === true;
  const puedePedir = !!mesaId && marca.pedidosQR && !trasladada;
  const llamada = useLlamada(trasladada ? null : mesaId, seguimiento.datos?.llamada);
  const [hojaMesa, setHojaMesa] = useState(false);
  const [cierre, setCierre] = useState(null);
  const avisosRenovados = useRef(null);

  const cambiarLlave = (nueva) => {
    guardarLlave(mesaId, nueva);
    setLlave(nueva);
  };

  const [borradorTrasladado, setBorradorTrasladado] = useState(null);
  useEffect(() => {
    if (!trasladada || !llave || !carrito.length) return;
    try {
      localStorage.setItem('qpro:borrador-traslado', JSON.stringify({
        llave, destino: seguimiento.datos.mesaNumero, vence: Date.now() + 15 * 60 * 1000, carrito
      }));
    } catch { /* el almacenamiento puede estar deshabilitado */ }
  }, [trasladada, llave, carrito, seguimiento.datos?.mesaNumero]);

  useEffect(() => {
    if (trasladada || !llave || !numeroMesa) return;
    try {
      const borrador = JSON.parse(localStorage.getItem('qpro:borrador-traslado') ?? 'null');
      if (borrador?.vence > Date.now() && borrador.llave === llave && borrador.destino === numeroMesa)
        setBorradorTrasladado(borrador);
    } catch { /* el almacenamiento puede estar deshabilitado */ }
  }, [trasladada, llave, numeroMesa]);

  const recuperarBorrador = () => {
    if (!borradorTrasladado) return;
    setCarrito((actual) => [...actual, ...borradorTrasladado.carrito.map((i) => ({ ...i, clave: ++secuencia.current }))]);
    setBorradorTrasladado(null);
    try { localStorage.removeItem('qpro:borrador-traslado'); } catch { /* almacenamiento deshabilitado */ }
  };

  const llaveVisita = seguimiento.estado === 'activo' ? seguimiento.datos?.llave : null;
  useEffect(() => {
    if (!llaveVisita || llaveVisita === llave) return;
    guardarLlave(mesaId, llaveVisita);
    setLlave(llaveVisita);
  }, [llaveVisita, llave, mesaId]);

  // Visita cerrada (pagada o cancelada): se retira el seguimiento y se olvida la llave.
  useEffect(() => {
    if (seguimiento.estado !== 'cerrada') return;
    if (seguimiento.previo === 'activo') setCierre(seguimiento.mensaje);
    guardarLlave(mesaId, null);
    setLlave(null);
    setHojaMesa(false);
    olvidarVisita();
  }, [seguimiento.estado, seguimiento.previo, seguimiento.mensaje, mesaId]);

  // Quien ya aceptó los avisos los recibe también en su visita nueva, sin volver a preguntarle.
  useEffect(() => {
    if (seguimiento.estado !== 'activo' || !llave || avisosRenovados.current === llave) return;
    let activos = false;
    try { activos = localStorage.getItem('qpro:avisos') === '1'; } catch { /* sin almacenamiento */ }
    if (!activos || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    avisosRenovados.current = llave;
    activarAvisos(mesaId, llave, numeroMesa).catch(() => {});
  }, [seguimiento.estado, llave, mesaId, numeroMesa]);

  const { familias, extras } = useMemo(() => cartaQr(platillos), [platillos]);
  const dosLineas = familias.some((p) => p.marca);
  const categorias = useMemo(() => {
    const q = buscarTexto(busqueda.trim());
    const grupos = new Map();
    familias.filter((p) => (!p.marca || p.marca === linea) &&
      buscarTexto(`${p.nombre} ${p.descripcion ?? ''}`).includes(q)).forEach((p) => {
      if (!grupos.has(p.categoria)) grupos.set(p.categoria, []);
      grupos.get(p.categoria).push(p);
    });
    return [...grupos.entries()];
  }, [familias, busqueda, linea]);

  const productoEnFicha = familias.find((p) => p.clave === platoAbierto?.clave);
  const editando = carrito.find((i) => i.clave === platoAbierto?.edicion);
  const opcionesEnFicha = extras[productoEnFicha?.marca] ?? [];

  const porId = new Map(platillos.map((p) => [p.id, p]));
  const lineasParaRevisar = new Set(carrito.filter((item) => {
    const base = porId.get(item.id);
    const pagas = (item.adiciones ?? []).map((id) => porId.get(id));
    const incluidas = (item.incluidas ?? []).map((id) => porId.get(id));
    return !base || topePorciones(base) < item.cantidad ||
      [...pagas, ...incluidas].some((p) => !p || agotado(p)) ||
      item.precio !== base.precio + pagas.reduce((suma, p) => suma + (p?.precio ?? 0), 0);
  }).map((item) => item.clave));

  const totalUnidades = carrito.reduce((s, i) => s + i.cantidad, 0);
  const total = carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);

  useEffect(() => {
    if (!categorias.some(([cat]) => cat === categoriaActiva)) setCategoriaActiva(categorias[0]?.[0] ?? null);
  }, [categorias, categoriaActiva]);

  useEffect(() => {
    const elemento = cabecera.current;
    if (!elemento || typeof ResizeObserver === 'undefined') return undefined;
    const observar = new ResizeObserver(() => setAltoCabecera(elemento.offsetHeight));
    observar.observe(elemento);
    return () => observar.disconnect();
  }, []);

  // La pestaña activa sigue la sección visible al desplazarse.
  useEffect(() => {
    const secciones = categorias.map(([cat]) => document.getElementById(idCategoria(cat))).filter(Boolean);
    if (!secciones.length || typeof IntersectionObserver === 'undefined') return undefined;
    const obs = new IntersectionObserver(
      (entradas) => {
        const visible = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setCategoriaActiva(visible.target.dataset.categoria);
      },
      { rootMargin: `-${altoCabecera + offsetSuperior}px 0px -35% 0px` }
    );
    secciones.forEach((s) => obs.observe(s));
    return () => obs.disconnect();
  }, [altoCabecera, categorias, offsetSuperior]);

  // Las preparaciones con extras distintos se guardan como líneas independientes.
  const restantes = (actual, id, excepto) =>
    topePorciones(platillos.find((p) => p.id === id)) -
    actual.filter((i) => i.id === id && i.clave !== excepto).reduce((n, i) => n + i.cantidad, 0);

  const guardarProducto = (producto, variante, seleccion, anterior) => {
    const clave = anterior?.clave ?? ++secuencia.current;
    setCarrito((actual) => {
      if (seleccion.cantidad > restantes(actual, variante.id, anterior?.clave)) return actual;
      const item = {
        ...seleccion, clave, familia: producto.clave, id: variante.id,
        nombre: producto.nombre, variante: variante.etiqueta.replace('onz', 'oz') + (variante.helado ? ' con helado' : ''),
        imagenUrl: producto.imagenUrl
      };
      return anterior ? actual.map((i) => i.clave === clave ? item : i) : [...actual, item];
    });
  };

  const cambiarCantidad = (clave, delta) => {
    setCarrito((actual) => {
      const item = actual.find((i) => i.clave === clave);
      if (!item || (delta > 0 && restantes(actual, item.id) < delta)) return actual;
      return actual.map((i) => i === item ? { ...i, cantidad: i.cantidad + delta } : i).filter((i) => i.cantidad > 0);
    });
  };

  const cerrarFicha = () => {
    if (platoAbierto?.edicion) setCarritoAbierto(true);
    setPlatoAbierto(null);
  };

  const cambiarLinea = (siguiente) => {
    setLinea(siguiente);
    setCategoriaActiva(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const irACategoria = (cat) => {
    setCategoriaActiva(cat);
    document.getElementById(idCategoria(cat))?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  };

  const enviar = async () => {
    if (!puedePedir || !carrito.length || lineasParaRevisar.size || enviando.current) return;
    enviando.current = true;
    setEnvio({ estado: 'enviando', error: null, resumen: null });
    try {
      if (ultimoEnvio.current?.carrito !== carrito || ultimoEnvio.current?.mesaId !== mesaId) {
        const clave = window.crypto?.randomUUID?.();
        ultimoEnvio.current = { carrito, mesaId, clave };
      }
      const clave = ultimoEnvio.current.clave;
      const creado = llave
        ? await onEnviarPedido(mesaId, carrito, clave, llave)
        : clave ? await onEnviarPedido(mesaId, carrito, clave) : await onEnviarPedido(mesaId, carrito);
      setCierre(null);
      if (creado?.seguimiento) cambiarLlave(creado.seguimiento);
      else recargarSeguimiento();
      setEnvio({ estado: 'enviado', error: null, resumen: { unidades: totalUnidades, total } });
      setCarrito([]);
      ultimoEnvio.current = null;
    } catch (error) {
      setEnvio({ estado: 'error', error: error.message?.replace(/^Error al crear pedido:\s*/, '') || 'No se pudo enviar el pedido.', resumen: null });
      onRecargarCarta?.();
    } finally {
      enviando.current = false;
    }
  };

  const cerrarCarrito = () => {
    if (enviando.current) return;
    setCarritoAbierto(false);
    if (envio.estado !== 'enviando') setEnvio({ estado: 'idle', error: null, resumen: null });
  };

  return (
    <div className="mf-menu min-h-screen overflow-x-clip pb-32 text-espresso" data-linea={dosLineas ? linea : undefined}
      style={{ '--mf-alto-cabecera': `${altoCabecera + offsetSuperior + 8}px` }}>
      {/* Cabecera */}
      <header ref={cabecera} className="sticky z-30 border-b border-gray-200/80 bg-white" style={{ top: offsetSuperior }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-3">
            {/* En el celular el logo cede su espacio a los botones de la mesa; el nombre sigue visible. */}
            <img src={marca.logoSrc} alt="" className={`h-10 w-10 shrink-0 rounded-xl bg-white object-contain ring-1 ring-gray-200 ${mesaId ? 'hidden sm:block' : ''}`} />
            <div className="min-w-0">
              {/* Hasta dos líneas: un nombre largo no debe quedar en "La Fon…" junto a los botones de la mesa. */}
              <p className="line-clamp-2 break-words text-[15px] font-extrabold leading-tight tracking-[-0.01em] sm:text-[17px]">{marca.nombre}</p>
              <p className="truncate text-[13px] font-medium text-gray-500">
                {mesaId ? `Mesa ${numeroMesa}` : 'Vista previa del menú'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
          {mesaId && !trasladada && <BotonLlamar llamada={llamada} />}
          {mesaId && <BotonPedido seguimiento={seguimiento} onAbrir={() => setHojaMesa(true)} />}
          <button
            type="button"
            onClick={() => setCarritoAbierto(true)}
            className="relative grid h-11 w-11 place-items-center rounded-full bg-gray-100 text-espresso transition-colors hover:bg-gray-200"
            aria-label={`Ver pedido, ${totalUnidades} platos`}
          >
            <ShoppingBag size={20} />
            <AnimatePresence>
              {totalUnidades > 0 && (
                <motion.span
                  key={totalUnidades}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={{ duration: 0.3, ease }}
                  className="tabular absolute -right-1 -top-1 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-orange-500 px-1 text-[11px] font-extrabold text-espresso"
                >
                  {totalUnidades}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
          </div>
        </div>

        {dosLineas && <nav className="mf-lineas mx-auto max-w-6xl" aria-label="Líneas del menú">
          {LINEAS.map((opcion) => (
            <button key={opcion} type="button" data-linea={opcion} aria-pressed={linea === opcion}
              onClick={() => cambiarLinea(opcion)}>{opcion}</button>
          ))}
        </nav>}
        <div className="mx-auto max-w-6xl px-4 pb-3">
          <label className="flex h-11 items-center gap-2 rounded-2xl bg-gray-100 px-3.5 text-gray-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-orange-300">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar en la carta"
              aria-label="Buscar en la carta"
              className="h-full w-full bg-transparent text-[15px] text-espresso placeholder:text-gray-500 focus:outline-none"
            />
          </label>
        </div>

        {/* Pestañas de categoría con indicador deslizante */}
        {categorias.length > 1 && (
          <nav className="qp-rail mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2" aria-label="Categorías">
            {categorias.map(([cat]) => {
              const activa = cat === categoriaActiva;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => irACategoria(cat)}
                  className={`relative h-11 shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors ${activa ? 'text-white' : 'text-gray-600 hover:text-espresso'}`}
                  aria-current={activa ? 'true' : undefined}
                >
                  {activa && (
                    <motion.span layoutId="pestana-activa" className="absolute inset-0 rounded-full bg-espresso" transition={{ duration: 0.4, ease }} />
                  )}
                  <span className="relative">{cat}</span>
                </button>
              );
            })}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl">
        {trasladada && <p role="status" className="mx-4 mt-4 rounded-2xl bg-orange-50 px-4 py-3 font-semibold">
          Tu visita pasó a la mesa {seguimiento.datos.mesaNumero}. Escanea el QR de esa mesa para pedir algo más.
        </p>}
        {borradorTrasladado && (
          <div className="mx-4 mt-4 rounded-2xl bg-orange-50 px-4 py-3">
            <p>Tenías productos en el carrito antes de cambiar de mesa.</p>
            <button type="button" className="mf-enlace" onClick={recuperarBorrador}>Recuperar carrito en la mesa {numeroMesa}</button>
          </div>
        )}
        {mesaId && (
          <>
            <AvisoLlamada llamada={llamada} />
            <ResumenMesa
              seguimiento={seguimiento}
              cierre={cierre}
              onAbrir={() => setHojaMesa(true)}
              onCerrarCierre={() => setCierre(null)}
            />
          </>
        )}
        {!mesaId && (
          <p className="mx-4 mt-4 rounded-2xl bg-orange-50 px-4 py-3 text-[14px] font-medium text-orange-900">
            {aviso ?? 'Esta es una vista previa. Para enviar pedidos, abre el menú desde el QR de una mesa.'}
          </p>
        )}
        {mesaId && !marca.pedidosQR && (
          <p className="mx-4 mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-900" role="status">
            Por ahora los pedidos se hacen con el mesero. Mira la carta y toca «Llamar» cuando estés listo.
          </p>
        )}
        <div className="mf-presentacion">
          <h1>{dosLineas ? linea : 'La carta'}</h1>
          {dosLineas && <p>{linea === CHICHA ? 'Chichas sencillas y recetas especiales' : 'Fresas con crema, frappés y antojos'}</p>}
        </div>
        {cargando && <div className="mf-cargando" aria-busy="true" aria-label="Cargando la carta">
          {[1, 2, 3].map((n) => <div key={n} className="animate-pulse" />)}
        </div>}
        {errorCarta && <div className="mf-config-aviso mx-4" role="alert">
          No pudimos actualizar la carta. <button type="button" onClick={onRecargarCarta} className="mf-enlace">Reintentar</button>
        </div>}

        {!cargando && !errorCarta && categorias.length === 0 && (
          <div className="px-6 py-20 text-center">
            <UtensilsCrossed className="mx-auto text-gray-300" size={40} strokeWidth={1.5} />
            <p className="mt-4 text-[16px] font-bold">{busqueda ? `No encontramos «${busqueda}»` : 'La carta aún no tiene platos'}</p>
            {busqueda && (
              <button type="button" onClick={() => setBusqueda('')} className="mt-3 text-[14px] font-bold text-orange-700 underline underline-offset-4">
                Ver toda la carta
              </button>
            )}
          </div>
        )}

        {!cargando && categorias.map(([cat, items]) => (
          <section key={cat} id={idCategoria(cat)} data-categoria={cat} className="mf-seccion">
            <h2>{cat}</h2>
            <div className="mf-productos">
              {items.map((p) => (
                <TarjetaPlato key={p.clave} platillo={p} puedePedir={puedePedir}
                  onAbrir={() => setPlatoAbierto({ clave: p.clave })}
                  onAgregar={() => guardarProducto(p, p.variantes[0], { cantidad: 1, nota: '', precio: p.precio })} />
              ))}
            </div>
          </section>
        ))}
        {dosLineas && (<details className="mx-4 mt-4 rounded-2xl border border-gray-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-espresso">Ver las cartas originales</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {['carta-mrchicha', 'adiciones-mrchicha', 'carta-frecinea', 'toppings-frecinea'].map((carta) => (
              <a key={carta} href={`${process.env.PUBLIC_URL || ''}/marca/${carta}.png`} target="_blank" rel="noreferrer" aria-label={`Abrir ${carta.replaceAll('-', ' ')} completa`}>
                <img src={`${process.env.PUBLIC_URL || ''}/marca/${carta}.png`} alt={carta.replaceAll('-', ' ')} loading="lazy" className="h-auto w-full rounded-xl" />
              </a>
            ))}
          </div>
        </details>)}
        <InfoRestaurante marca={marca} />
      </main>

      {/* Barra flotante del pedido */}
      <AnimatePresence>
        {totalUnidades > 0 && !carritoAbierto && !platoAbierto && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ duration: 0.5, ease }}
            className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <button
              type="button"
              onClick={() => setCarritoAbierto(true)}
              className="mx-auto flex h-16 w-full max-w-lg items-center gap-3 rounded-[22px] bg-espresso pl-3 pr-5 text-white shadow-lift transition-transform active:scale-[0.99]"
            >
              <span className="tabular grid h-10 min-w-[2.5rem] place-items-center rounded-2xl bg-orange-500 px-2 text-[15px] font-extrabold text-espresso">
                {totalUnidades}
              </span>
              <span className="text-[15px] font-bold">Ver pedido</span>
              <span className="tabular ml-auto text-[16px] font-extrabold">
                {formatear(total)}
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {productoEnFicha && (
        <PersonalizarProducto key={editando?.clave ?? productoEnFicha.clave} producto={productoEnFicha}
          opciones={opcionesEnFicha} permiteAdiciones={admiteExtras(productoEnFicha)} permitePedir={puedePedir}
          inicial={editando} restantes={(id) => restantes(carrito, id, editando?.clave)} moneda={formatear}
          foto={(productoEnFicha.imagenUrl || fotoCarta(productoEnFicha)) &&
            <FotoPlato platillo={productoEnFicha} className="mf-ficha-foto" />}
          onCerrar={cerrarFicha} onGuardar={(variante, seleccion) => {
            guardarProducto(productoEnFicha, variante, seleccion, editando);
            cerrarFicha();
          }} />
      )}

      {/* Carrito */}
      <HojaInferior
        abierta={carritoAbierto}
        onCerrar={cerrarCarrito}
        titulo="Tu pedido"
        pie={
          envio.estado === 'enviado' ? (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => { cerrarCarrito(); setHojaMesa(true); }}
                className="h-14 flex-1 rounded-full border border-gray-300 text-[15px] font-bold text-espresso"
              >
                Seguir mi pedido
              </button>
              <button type="button" onClick={cerrarCarrito} className="h-14 flex-1 rounded-full bg-espresso text-[15px] font-bold text-white">
                Pedir algo más
              </button>
            </div>
          ) : carrito.length > 0 ? (
            <div>
              <div className="mb-3 flex items-baseline justify-between">
                <span className="text-[15px] font-semibold text-gray-600">Total · impuestos incluidos</span>
                <span className="tabular text-[22px] font-extrabold">{formatear(total)}</span>
              </div>
              <button
                type="button"
                onClick={enviar}
                disabled={!puedePedir || lineasParaRevisar.size > 0 || envio.estado === 'enviando'}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-espresso text-[15px] font-bold text-white transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600"
              >
                {envio.estado === 'enviando' ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                    Enviando a cocina…
                  </>
                ) : puedePedir ? (
                  'Enviar pedido a cocina'
                ) : mesaId ? (
                  'Pídelo al mesero'
                ) : (
                  'Disponible desde el QR de la mesa'
                )}
              </button>
            </div>
          ) : null
        }
      >
        {envio.estado === 'enviado' ? (
          <div className="px-6 py-12 text-center">
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, ease }}
              className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-green-600 text-white"
            >
              <Check size={40} strokeWidth={3} />
            </motion.div>
            <h2 className="mt-6 text-2xl font-extrabold tracking-[-0.02em]">¡Pedido enviado!</h2>
            <p className="mx-auto mt-2 max-w-xs text-[15px] leading-relaxed text-gray-600">
              La cocina recibió {envio.resumen?.unidades} productos de la mesa {numeroMesa} por {formatear(envio.resumen?.total ?? 0)}.
            </p>
          </div>
        ) : (
          <div className="px-5 pb-4 pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold tracking-[-0.02em]">Tu pedido</h2>
              <button type="button" onClick={cerrarCarrito} className="grid h-10 w-10 place-items-center rounded-full bg-gray-100" aria-label="Cerrar">
                <X size={20} />
              </button>
            </div>
            {mesaId && <p className="mt-1 text-[14px] font-medium text-gray-500">Mesa {numeroMesa}</p>}

            {envio.estado === 'error' && (
              <p role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-800">
                {envio.error} Revisa tu pedido e intenta de nuevo.
              </p>
            )}

            {carrito.length === 0 ? (
              <div className="py-14 text-center">
                <ShoppingBag className="mx-auto text-gray-300" size={40} strokeWidth={1.5} />
                <p className="mt-4 text-[16px] font-bold">Aún no has agregado platos</p>
                <p className="mt-1 text-[14px] text-gray-500">Elige un producto de la carta para empezar.</p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-gray-200">
                <AnimatePresence initial={false}>
                  {carrito.map((item) => (
                    <motion.li
                      key={item.clave}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3, ease }}
                      className="overflow-hidden"
                    >
                      <div className="flex gap-3 py-4">
                        <FotoPlato platillo={item} className="h-16 w-16 shrink-0 rounded-2xl" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-bold leading-snug">{item.nombre}</p>
                          {lineasParaRevisar.has(item.clave) && (
                            <p role="status" className="text-sm font-bold text-red-800">Cambió el precio o la disponibilidad. Edita o retira este producto.</p>
                          )}
                          {item.variante && <p className="mf-resumen-variante">{item.variante}</p>}
                          {item.etiquetas?.map((etiqueta, i) => <p key={i} className="mf-resumen-variante">{etiqueta}</p>)}
                          {familias.some((p) => p.clave === item.familia) && (
                            <button type="button" disabled={envio.estado === 'enviando'} className="mf-enlace"
                              onClick={() => {
                                setCarritoAbierto(false);
                                setPlatoAbierto({ clave: item.familia, edicion: item.clave });
                              }}>Editar</button>
                          )}
                          {item.nota && <p className="mt-0.5 text-[13px] text-gray-500">{item.nota}</p>}
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="flex h-11 items-center rounded-full border border-gray-200">
                              <button type="button" disabled={envio.estado === 'enviando'} className="grid h-11 w-11 place-items-center" onClick={() => cambiarCantidad(item.clave, -1)} aria-label={`Quitar un ${item.nombre}`}>
                                <Minus size={16} strokeWidth={2.5} />
                              </button>
                              <span className="tabular w-6 text-center text-[14px] font-extrabold">{item.cantidad}</span>
                              <button type="button" disabled={envio.estado === 'enviando'} className="grid h-11 w-11 place-items-center" onClick={() => cambiarCantidad(item.clave, 1)} aria-label={`Agregar un ${item.nombre}`}>
                                <Plus size={16} strokeWidth={2.5} />
                              </button>
                            </div>
                            <span className="tabular text-[15px] font-extrabold">{formatear(item.precio * item.cantidad)}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={envio.estado === 'enviando'}
                          onClick={() => cambiarCantidad(item.clave, -item.cantidad)}
                          className="ml-2 grid h-9 w-9 shrink-0 place-items-center self-start rounded-full text-gray-400 transition-colors hover:bg-red-50 hover:text-red-700"
                          aria-label={`Eliminar ${item.nombre} del pedido`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>
        )}
      </HojaInferior>

      {mesaId && (
        <HojaMesa
          abierta={hojaMesa}
          onCerrar={() => setHojaMesa(false)}
          codigo={mesaId}
          llave={llave}
          numeroMesa={numeroMesa}
          seguimiento={seguimiento}
        />
      )}
    </div>
  );
}

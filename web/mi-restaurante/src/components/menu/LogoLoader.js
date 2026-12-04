import React, { useEffect, useId, useRef, useState } from 'react';
import contornos from './logo-contornos.json';
import './LogoLoader.css';

export const DURACION_LOGO = 4500;
export const curvaLogo = (v) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, v)));

// Una entrada al menú por visita. El ciclo sigue el reloj activo, nunca el tiempo en segundo plano.
export default function LogoLoader({ onComplete }) {
  const ref = useRef(null);
  const finalizar = useRef(onComplete);
  finalizar.current = onComplete;
  const [errorImagen, setErrorImagen] = useState(false);
  const id = useId().replace(/:/g, '');
  const src = `${process.env.PUBLIC_URL || ''}/marca/logo-original.png`;

  useEffect(() => {
    const nodo = ref.current;
    const trazos = [...nodo.querySelectorAll('[data-contorno]')];
    const largos = trazos.map((p) => p.getTotalLength());
    const dibujo = nodo.querySelector('[data-dibujo]');
    const relleno = nodo.querySelector('[data-relleno]');
    const conjunto = nodo.querySelector('[data-logo]');
    const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf, ultimo = null, visible = true, lista = false, fallo = false, cancelado = false;
    let reduced = preferencia.matches;
    let tiempo = 0;
    const cambiar = () => { reduced = preferencia.matches; ultimo = null; };
    const suspender = () => { ultimo = null; };
    const obs = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => { visible = e.isIntersecting; ultimo = null; });
    obs?.observe(nodo);
    preferencia.addEventListener('change', cambiar);
    document.addEventListener('visibilitychange', suspender);
    window.addEventListener('pagehide', suspender);
    window.addEventListener('pageshow', suspender);
    const imagen = new Image();
    imagen.src = src;
    const preparada = () => { if (!cancelado) { lista = true; ultimo = null; } };
    const fallida = () => { if (!cancelado) { fallo = true; setErrorImagen(true); preparada(); } };
    imagen.decode().then(preparada, fallida);
    // Una imagen que nunca responde no deja al comensal bloqueado.
    const limite = setTimeout(() => { if (!lista) fallida(); }, 3000);
    const pintar = (ahora) => {
      if (cancelado) return;
      const activo = lista && visible && !document.hidden;
      if (activo && ultimo != null) tiempo += Math.max(0, ahora - ultimo);
      ultimo = activo ? ahora : null;
      const t = tiempo;
      const fill = reduced ? 1 : curvaLogo((t - 2800) / 650);
      trazos.forEach((p, i) => {
        p.style.strokeDasharray = largos[i];
        p.style.strokeDashoffset = largos[i] * (1 - (reduced || fallo ? 1 : curvaLogo((t - (i % 5) * 90) / 2400)));
      });
      dibujo.style.opacity = fallo ? 1 : 1 - fill;
      relleno.style.opacity = fallo ? 0 : fill;
      conjunto.style.opacity = reduced ? 1 : 1 - curvaLogo((t - 4000) / 500);
      if (lista && t >= (reduced ? 600 : DURACION_LOGO)) { finalizar.current(); return; }
      raf = requestAnimationFrame(pintar);
    };
    raf = requestAnimationFrame(pintar);
    return () => {
      cancelado = true; cancelAnimationFrame(raf); clearTimeout(limite); obs?.disconnect();
      preferencia.removeEventListener('change', cambiar);
      document.removeEventListener('visibilitychange', suspender);
      window.removeEventListener('pagehide', suspender);
      window.removeEventListener('pageshow', suspender);
    };
  }, [src]);

  return (
    <section ref={ref} className="mf-loader" aria-label="Bienvenido a Mrchicha & Frecinea">
      <svg viewBox="178 240 920 420" role="img" aria-labelledby={`${id}-titulo`}>
        <title id={`${id}-titulo`}>Logo de Frecinea y Mr. Chicha</title>
        <g data-logo>
          <g data-dibujo fill="none" stroke="#78002C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            {contornos.map((d, i) => <path key={i} d={d} data-contorno />)}
          </g>
          <g data-relleno opacity="0"><image href={src} x="0" y="0" width="1280" height="1054" /></g>
        </g>
      </svg>
      {errorImagen && <span className="sr-only">No se pudo cargar la imagen; se muestra su contorno.</span>}
    </section>
  );
}

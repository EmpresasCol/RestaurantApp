export const CHICHA = 'Mr. Chicha';
export const FRECINEA = 'Frecinea';
export const LINEAS = [CHICHA, FRECINEA];
const ORDEN = ['Chichas sencillas', 'Chichas especiales', 'Fresas con crema', 'Especiales de Frecinea',
  'Para compartir', 'Frappés', 'Pinchos de fresa', 'Obleas'];

export const buscarTexto = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function cartaQr(platillos) {
  const extras = { [CHICHA]: [], [FRECINEA]: [] };
  const productos = new Map();

  for (const platillo of platillos) {
    const { nombre, categoria } = platillo;
    const marcaExtra = LINEAS.find((linea) => nombre.endsWith(` · ${linea}`));
    if (marcaExtra) {
      const etiqueta = nombre.slice(0, -(marcaExtra.length + 3));
      // La carta de Mr. Chicha imprime el mismo extra dos veces, con el mismo importe.
      if (marcaExtra === CHICHA && etiqueta === 'Helado' && platillos.some((p) => p.nombre === 'Adición de helado · Mr. Chicha')) continue;
      extras[marcaExtra].push({ ...platillo, nombre: etiqueta });
      continue;
    }

    let marca = null;
    let grupo = categoria || 'Otros';
    let titulo = nombre;
    let etiqueta = '';
    let incluye = {};
    let helado = false;

    switch (categoria) {
      case 'Tamaños':
      case CHICHA:
        marca = CHICHA;
        grupo = categoria === 'Tamaños' ? 'Chichas sencillas' : 'Chichas especiales';
        [titulo, etiqueta] = nombre.split(' · ');
        if (categoria === 'Tamaños') titulo = 'Chicha sencilla';
        break;
      case 'Fresas':
      case 'Las especiales':
        marca = FRECINEA;
        grupo = categoria === 'Fresas' ? 'Fresas con crema' : 'Especiales de Frecinea';
        [titulo, etiqueta] = nombre.split(' · ');
        if (categoria === 'Fresas') {
          helado = titulo.startsWith('Tradicional +');
          titulo = 'Tradicional';
        }
        break;
      case 'La Frecinea':
        marca = FRECINEA;
        grupo = 'Fresas con crema';
        incluye = { salsas: 1 };
        helado = true;
        break;
      case 'La de compartir':
        marca = FRECINEA;
        grupo = 'Para compartir';
        [titulo, etiqueta] = nombre.split(' · ');
        incluye = { salsas: 1, toppings: 2 };
        break;
      case 'Frappe':
        marca = FRECINEA;
        grupo = 'Frappés';
        [titulo, etiqueta] = nombre.split(' · ');
        break;
      case 'Pinchos de fresa':
        marca = FRECINEA;
        break;
      case 'Obleas':
        marca = FRECINEA;
        titulo = 'Oblea tradicional';
        etiqueta = nombre.includes('topping') ? 'Salsa y topping' : 'Una salsa';
        incluye = { salsas: 1, toppings: nombre.includes('topping') ? 1 : 0 };
        break;
      default:
        break;
    }

    const clave = marca ? `${marca}/${grupo}/${titulo}` : platillo.id;
    if (!productos.has(clave)) productos.set(clave, { ...platillo, clave, nombre: titulo, marca, categoria: grupo, variantes: [] });
    productos.get(clave).variantes.push({ ...platillo, etiqueta: etiqueta || '', incluye, helado });
  }

  const familias = [...productos.values()].map((p) => {
    const variantes = p.variantes.sort((a, b) => a.precio - b.precio);
    const disponibles = variantes.filter((v) => v.disponible !== false);
    return { ...p, variantes, disponible: disponibles.length > 0, precio: (disponibles[0] || variantes[0]).precio };
  }).sort((a, b) => ORDEN.indexOf(a.categoria) - ORDEN.indexOf(b.categoria));

  return { familias, extras };
}

export function admiteExtras(producto) {
  return producto.marca === CHICHA || (producto.marca === FRECINEA &&
    ['Fresas con crema', 'Especiales de Frecinea', 'Para compartir', 'Obleas'].includes(producto.categoria));
}

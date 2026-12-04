# Mrchicha & Frecinea

Perfil del primer cliente, transcrito de las cuatro cartas y el logo entregados el 1 de diciembre de 2026. Importes en COP.

## Datos cargados

- Nombre: Mrchicha & Frecinea.
- Horario: 3:30 p. m. a 10:30 p. m. No se inventaron días de apertura.
- WhatsApp: https://wa.me/573106654262. Instagram vacío.
- 13 mesas, numeradas del 1 al 13, cada una con un código QR aleatorio.
- Propina sugerida del 5 %, voluntaria y sin seleccionar por defecto.
- Pagos: efectivo y QR, también combinables en una cuenta.
- 131 opciones con precio: tamaños, productos y adicionales de ambas cartas. `carta.json` conserva la imagen de origen de cada opción. El menú QR agrupa tamaños en una sola ficha. El pedido conserva el ID de la variante y registra las adiciones y el precio de la preparación.
- Las descripciones solo reproducen ingredientes expresos de la carta. Los campos sin descripción permanecen vacíos. El único texto nuevo es la bienvenida autorizada.
- Las fotos de seis bebidas se muestran como encuadres de la carta original. Los demás productos no tienen fotos inventadas. Las cuatro imágenes completas están disponibles en «Ver las cartas originales».
- Sin inventario, recetas, proveedores, ventas ni clientes ficticios. No se conoce el inventario real ni las cantidades de cada receta, por lo que no se cargaron.
- Domicilios, proveedores y órdenes de compra están fuera de la navegación y sus rutas API están deshabilitadas. Se conserva el control de insumos, ajustes, movimientos, conteo y vencimientos.

## Personal y cargos

La instalación inicial solo crea `admin` (Administrador). Por la solicitud posterior de dejar la demo con usuarios listos, la instalación local tiene además `grize`, `ana` y `ehylin`, con **Mesero + Cocina + Caja**. Sus contraseñas aleatorias y la nueva clave del administrador están en `privado/accesos-mrchicha-frecinea.md`, excluido de Git. La semilla pública sigue creando únicamente el administrador; las cuentas reales se transfieren mediante un respaldo privado, no mediante contraseñas en el repositorio.

La misma cuenta entra a la app móvil para las mesas y a la web para cocina y caja. Los cargos se guardan en la base y se emiten como claims separados del JWT. Cambiar cargos revoca las sesiones previas. Ninguno de esos tres cargos concede administración.

El primer pedido anónimo por QR crea internamente `cliente_qr`, necesario para registrar su origen. No puede iniciar sesión y no aparece en la gestión del personal; no es una cuenta predeterminada del restaurante.

Se cambió la credencial administrativa local por una clave aleatoria. La semilla genérica de una base nueva aún trae una clave provisional; nunca exponer una instalación nueva sin cambiarla. La entrega privada conserva las claves ya configuradas.

## Instalación

En una instalación Docker con volumen nuevo, `docker-compose.yml` ejecuta primero `restaurantebd.sql` y luego `instalar.sql`. El primer archivo recrea la base: **no ejecutarlo sobre una instalación con historial que se deba conservar**.

En una base existente:

1. Guardar un respaldo.
2. Aplicar una sola vez `migraciones/2026-12-01_roles_multiples.sql` antes de arrancar la API nueva.
3. Aplicar `datos/mrchicha-frecinea/instalar.sql`.
4. Compilar y arrancar la API y la web nuevas.

`instalar.sql` no elimina productos, usuarios ni ventas existentes. Añade productos por nombre y mesas por número solo si faltan, y configura la identidad de este cliente. No cambia precios de productos que ya existan con el mismo nombre. En una migración con datos previos hay que revisarlos expresamente; no se debe mezclar este perfil con `escenario-de-ejemplo.sql`.

En este equipo la base estaba vacía (cero pedidos y cero productos). Se cargó el perfil y se conservó el respaldo local `respaldos/antes-mrchicha-frecinea-2026-12-01.sql`. Las cuentas temporales de verificación fueron eliminadas.

## Identidad y animación

Los cinco PNG de `web/mi-restaurante/public/marca/` son copias de los archivos aportados; no se generaron logos ni fotografías. `scripts/generar-contornos-logo.mjs` deriva los contornos de los píxeles del logo sin modificar el PNG. Se ejecuta con Node si cambia el archivo fuente.

Al abrir el menú por QR se reproduce una entrada de 4500 ms. Se suspende en segundo plano y termina abriendo la carta automáticamente. Con reducción de movimiento se muestra el logo estático 600 ms. Si el PNG falla, sus contornos permiten mostrar la marca y continuar.

En instalaciones existentes, aplicar `migraciones/2026-12-04_adiciones_pedido.sql` antes de arrancar la API con personalización. La migración agrega columnas opcionales y un índice de idempotencia para reintentos del QR. La base de una instalación nueva ya incluye estos campos.

Se adaptó el mecanismo del TXT al logo real. No se incorporaron The Prompts Factory, su fondo azul ni recursos de su biblioteca privada.

## Datos pendientes

- Instagram, si el negocio tiene cuenta.
- Datos fiscales reales: razón social, NIT, dirección y régimen/tarifa aplicable. No fueron aportados ni precargados. La facturación conserva el comportamiento fiscal previo del software; debe validarse en **Caja → Datos fiscales** antes de emitir documentos para el cliente.
- Existencias/recetas, cuando el administrador decida registrarlas.
- Publicación en Render/TiDB y DNS de Name.com: consultar `PUBLICACION.md`. El subdominio acordado es `mrchichayfrecinea.qpro.software`; todavía no está activo.

## Verificación

- API: 342 pruebas correctas, incluidos tres cargos, login web/móvil y rechazo de tarjeta.
- Web: 199 pruebas correctas; compilación de producción comprobada.
- Flutter: 65 pruebas correctas en el SDK del contenedor disponible (Flutter 3.44). El contenedor resolvió temporalmente dependencias compatibles; se restauró el `pubspec.lock` original, que requiere Flutter 3.47. No se generó ni firmó un APK/IPA nuevo.
- Navegador: menú móvil y escritorio sin desbordamiento; selección múltiple de cargos; acceso autorizado a cocina/caja y rechazo de administración; revocación del JWT al cambiar cargos; pausa, reproducción, reinicio, reducción de movimiento y respaldo del logo ante errores de imagen.
- Revisión visual de la secuencia del logo: aprobada. No se midieron FPS ni rendimiento en dispositivos físicos.

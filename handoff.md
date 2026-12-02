# Entrega pendiente: Mrchicha & Frecinea

Actualizado: 2 de diciembre de 2026, Colombia. Este archivo corresponde a la adaptación del primer cliente; `HANDOFF.md` en mayúsculas conserva el contexto histórico del proyecto.

## Estado real

**No está publicada todavía la versión del restaurante.** El código adaptado y los datos están en este equipo. No se hizo commit ni push de estos cambios. No anunciar producción lista hasta completar la migración y comprobar el dominio definitivo.

Dominio definitivo pedido por el usuario: **mrchichayfrecinea.qpro.software**. Reutilizar Render/TiDB existentes, por instrucción del usuario. No crear servicios de pago sin autorización.

## Próxima acción

1. DNS completado: Name.com muestra CNAME `mrchichayfrecinea` → `qpro-web.onrender.com`, TTL 300. Ya no aparece `mrchicha`. No tocar raíz, www ni app.
2. Render completó la verificación de `mrchichayfrecinea.qpro.software`; al último control el certificado estaba en emisión (Certificate Pending). Comprobar HTTPS antes de entregar.
3. Credenciales completadas por el usuario en `privado/tidb.env`; conexión TLS verificada. No imprimir ni enviar las claves por chat.
4. Migración TERMINADA: respaldo consistente con Dumpling v8.5.3 en privado/tidb-anterior-*.tar.gz; base nueva `mrchicha_frecinea` con 46 tablas y recuentos verificados 4 usuarios / 131 productos / 13 mesas / 0 pedidos / 0 pagos. NO volver a ejecutar la importación. `restaurantebd` se conserva.
5. Render API: guardado con Save only el cambio de Database a `mrchicha_frecinea` y la adición del dominio definitivo a Cors__Origenes. Pendiente desplegar el código nuevo.
6. Revisar y guardar los cambios de esta adaptación, publicar en la rama de despliegue y vigilar ambos builds. No desplegar la API antes de tener la nueva base: requiere `Usuarios.RolesAsignados`.
7. Verificar cuentas, permisos, carta, imágenes, QR, cocina y cobro en el dominio definitivo. Generar los QR desde ese dominio y compilar/firmar la app móvil para la API publicada. Aún no se produjo APK/IPA nuevo.

## Infraestructura

- Repositorio: https://github.com/EmpresasCol/RestaurantApp, rama local y desplegada `RestaurantApp/AppMovil`, último commit publicado observado `ce9774325707c7a6723631c4aa80d57e782c0c93`.
- Render web: `srv-dbemaonavr4c73bcojc0`, raíz `web/mi-restaurante/`, Docker. https://dashboard.render.com/web/srv-dbemaonavr4c73bcojc0/settings
- Render API: `srv-dbem2i0m7kps73eb24r0`, https://qpro-api-oi8l.onrender.com.
- Web anterior: https://qpro-web.onrender.com y https://app.qpro.software. Estos alias sirven la misma web; al reutilizar el servicio también mostrarán el restaurante. La raíz https://qpro.software es la landing en GitHub Pages y no se debe cambiar.
- TiDB Cloud: clúster Qpro, ID `10067555138431713069`, organización `1372813089209377623`, AWS Tokyo, TiDB 8.5.3.
- Se consultó `restaurantebd`: 45 pedidos, 40 pagos, 11 usuarios, 12 productos. La base anterior permanece intacta y respaldada; ya se importó la base exclusiva del cliente.
- Render Free puede suspenderse por inactividad. No se contrató plan adicional.

## Datos y accesos locales

- Demo local: http://localhost:3001. En la red local se usó http://192.168.1.53:3001; comprobar IP si cambió.
- Docker Compose: `restaurant-db`, `restaurant-api`, `restaurant-web`; base 127.0.0.1:3307, API 127.0.0.1:5000, web 0.0.0.0:3001.
- `privado/accesos-mrchicha-frecinea.md`: claves individuales de admin, grize, ana y ehylin. `privado/accesos-mrchicha.json`: mismas claves en formato para comprobaciones. Directorio 700, archivos 600, excluidos de Git. Admin ya no usa la clave provisional.
- Grize, Ana y Ehylin tienen Mesero + Cocina + Caja. No son administradoras. Web: cocina y caja; móvil: mesero.
- `privado/mrchicha-frecinea.sql`: volcado completo de la instalación del cliente, con hashes, QR y logo original. Se restauró correctamente en la base LOCAL `mrchicha_validacion_20261202`, recuentos 4/131/13/0/0. No contiene DROP DATABASE. No subirlo a Git ni compartirlo públicamente.
- `datos/mrchicha-frecinea/carta.json`: 131 opciones con precios, categoría, descripción y fuente. `instalar.sql` es la semilla del cliente; solo inserta productos faltantes y no reemplaza precios ya existentes. No usarla para mezclar con el catálogo anterior.
- `restaurantebd.sql` incluye DROP DATABASE: **no ejecutarlo contra la base remota existente**.

## Implementación terminada localmente

- Nombre, logo original, horario 3:30 p. m.–10:30 p. m., WhatsApp 573106654262. Sin Instagram inventado.
- 13 mesas, efectivo/QR, propina voluntaria 5 % sin seleccionar por defecto. Sin ventas, recetas, inventario ni clientes ficticios.
- Domicilios y proveedores fuera de navegación y rutas deshabilitadas. Control de insumos conservado.
- Múltiples roles en base, JWT, API, web y móvil; cambio de roles invalida sesiones anteriores; último administrador protegido.
- Logo de entrada: trazado/relleno/pausa/salida 5600 ms, pausa/repetición, reducción de movimiento 600 ms, pausa en segundo plano, respaldo por contornos.
- Cinco originales PNG en `web/mi-restaurante/public/marca`. Seis bebidas usan encuadres SVG de la carta; no se generaron fotografías. Los demás productos no tienen fotos inventadas.
- Se corrigió un error real de permisos: los adjuntos 600 daban HTTP 403 en Nginx. Dockerfile web ahora ejecuta `chmod -R a+rX /usr/share/nginx/html`. Se verificó HTTP 200 y SHA-256 idéntico al original en los cinco PNG.
- CORS predeterminado corregido al dominio definitivo. Este último ajuste compiló correctamente en Docker y se aplicó a la API local; falta publicarlo en Render.

## Comprobaciones y límites

- Corrida anterior: API 342 pruebas, web 199, Flutter 65 correctas. Builds de API/web y controles de roles/menú correctos localmente.
- Flutter se probó en contenedor SDK 3.44 con resolución temporal de dependencias; se restauró pubspec.lock original (requiere 3.47). No afirmar que hay un binario móvil final verificado.
- Reconciliación reciente: 131 productos publicados localmente coinciden en precio, categoría y descripción con carta.json; cinco PNG íntegros; restauración local correcta.
- Los artefactos de pruebas en /tmp se perdieron al reiniciar el equipo. Repetir capturas finales; no depender de esos archivos.
- No se ha completado un recorrido real end-to-end en el despliegue nuevo porque todavía no está publicado. Evitar crear ventas ficticias en la base final; usar una copia de ensayo.
- No se proporcionaron datos fiscales (razón social, NIT, dirección, régimen/tarifa). El comportamiento fiscal previo incluye impoconsumo; validar configuración antes de facturar al cliente. No afirmar facturación DIAN habilitada.

## Precauciones para continuar

- Ya había cambios del usuario en `restaurantebd.sql`, `tests/PLAN_PRUEBAS_MOVIL.md`, `escenario-de-ejemplo.sql` y `tests/carga/`. Preservarlos; no hacer git add indiscriminado ni reset.
- No añadir trailers ni atribución de IA a commits, PRs o comentarios.
- Si Docker falla por `docker-credential-desktop`, usar un DOCKER_CONFIG temporal con `{ "auths": {} }`; no cambiar permanentemente la configuración del usuario.
- CUA: en Render la sección Custom Domains carga al hacer scroll hasta ella; no basta con esperar el árbol accesible inicial. En TiDB SQL Editor, `setValue` puede cambiar solo el DOM sin actualizar la consulta interna: usar seleccionar todo + escribir/pegar y comprobar la consulta ejecutada en el log. Se detectó y corrigió esto en las lecturas, sin escrituras remotas.
- No hay lectura disponible del saldo del límite de cinco horas. Este handoff se creó preventivamente; no implica que el límite se haya agotado.

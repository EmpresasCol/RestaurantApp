# Publicación de Mrchicha & Frecinea

Estado comprobado el 2 de diciembre de 2026:

- Name.com: CNAME `mrchichayfrecinea` → `qpro-web.onrender.com`, TTL 300. Nombre anterior retirado.
- Render: se retiró `mrchicha.qpro.software` y se añadió `mrchichayfrecinea.qpro.software`. Dominio definitivo verificado; certificado en emisión al último control.
- El subdominio todavía sirve el despliegue anterior. No se ha publicado el código adaptado.
- TiDB: `restaurantebd` contiene 45 pedidos, 40 pagos, 11 usuarios y 12 productos anteriores. No se modificó.
- La instalación local tiene 4 usuarios, 131 productos, 13 mesas y cero pedidos/pagos.
- El volcado local completo está en `privado/mrchicha-frecinea.sql`. Incluye contraseñas cifradas, códigos de mesas y logo original; no debe entrar a Git.

## Migración preparada

Completar `privado/tidb.env` con DB_HOST, DB_PORT, DB_USER y MYSQL_PWD de la conexión existente. El archivo tiene permisos privados y está excluido de Git. Ejecutar desde la raíz:

```sh
python3 scripts/publicar-base-mrchicha.py
```

El script exige TLS con verificación de identidad, respalda `restaurantebd` en un archivo privado comprimido y crea `mrchicha_frecinea`. Se detiene si el destino ya existe. Importa el volcado y exige los recuentos 4/131/13/0/0. No borra ni modifica la base anterior. Una ejecución interrumpida requiere revisar el destino antes de reintentar.

## Después de la importación

1. En Render, API `qpro-api`, conservar la conexión existente y cambiar únicamente la base a `mrchicha_frecinea`.
2. Incluir `https://mrchichayfrecinea.qpro.software` en `Cors__Origenes` si está definida. El código ya lo incluye en su lista predeterminada.
3. Publicar los cambios comprobados del cliente en la rama configurada de ambos servicios. No desplegar antes de tener el esquema nuevo.
4. Verificar `/health`, acceso de las cuatro cuentas, carta completa, imágenes y permisos en el subdominio.
5. Generar los QR desde el subdominio definitivo y compilar la app móvil contra la API publicada.

Se reutilizan los servicios anteriores por indicación del usuario. `app.qpro.software` y el subdominio de Render apuntan al mismo servicio y mostrarán también este restaurante cuando se publique. La landing de `qpro.software` permanece en GitHub Pages.

## Operación real

Los datos fiscales del restaurante siguen pendientes: no se aportaron razón social, NIT, dirección ni régimen/tarifa. Deben configurarse antes de emitir documentos reales. La demo no equivale a facturación electrónica habilitada.

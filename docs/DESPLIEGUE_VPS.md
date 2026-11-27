# Despliegue de Qpro en una VPS

Guía para poner Qpro en producción en un servidor propio (probado con Ubuntu 24.04, 2 vCPU y
8 GB de RAM; con 4 GB también alcanza). Todo corre con Docker Compose:

| Contenedor | Función | Expuesto |
|---|---|---|
| `restaurant-caddy` | HTTPS (Let's Encrypt) y entrada pública | 80, 443 |
| `restaurant-web` | Web React + Nginx, proxy de `/api` y SignalR | solo `127.0.0.1:3001` |
| `restaurant-api` | API .NET 8 | solo `127.0.0.1:5000` |
| `restaurant-db` | MySQL 8 | solo `127.0.0.1:3307` |

Consumo medido en reposo: ~220 MB de RAM entre los tres servicios de la aplicación.

## 1. Preparar el servidor (una vez)

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw enable
```

Docker publica puertos por encima de UFW: un puerto publicado como `"3001:80"` queda abierto a
internet aunque UFW lo bloquee. Por eso en el servidor `WEB_BIND`, `API_BIND` y el puerto de
MySQL van siempre en `127.0.0.1`. Nunca uses `API_BIND=0.0.0.0` en la VPS.

Apunta el dominio (registro `A`) a la IP del servidor **antes** de arrancar Caddy, o no podrá
sacar el certificado.

## 2. Instalar Qpro

```bash
git clone <repo> /opt/qpro && cd /opt/qpro
cp .env.example .env
```

En `.env`, como mínimo:

```env
ENVIRONMENT=Production
ENABLE_SWAGGER=false
JWT_KEY=<openssl rand -base64 48>
DB_ROOT_PASSWORD=<openssl rand -base64 24>
DB_PASSWORD=<openssl rand -base64 24>
WEB_BIND=127.0.0.1
API_BIND=127.0.0.1
DOMINIO=qpro.mirestaurante.com
CORS_ORIGENES=https://qpro.mirestaurante.com
REACT_APP_API_URL=/api
```

Arranque:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose ps    # los cuatro en "healthy"/"running"
```

La base se crea sola desde `restaurantebd.sql` (ya trae todas las migraciones de `migraciones/`).
Entra con los usuarios de la semilla y **cambia sus claves** desde Administración → Usuarios: el
log de la API avisa mientras sigan en texto plano.

## 3. App móvil

La app apunta por defecto a la API de Render. Para este servidor se compila con su dominio:

```bash
flutter build apk --release --dart-define=API_BASE_URL=https://qpro.mirestaurante.com
```

## 4. Respaldos (obligatorio)

`scripts/respaldo-servidor.sh` respalda la base y las fotos de la carta. Programarlo cada noche:

```bash
crontab -e
# 30 3 * * * cd /opt/qpro && scripts/respaldo-servidor.sh >> respaldos/cron.log 2>&1
```

Un respaldo que solo vive en la VPS se pierde con ella. Configura un destino externo con
`rclone config` (Backblaze B2, Google Drive, otro servidor) y define `RCLONE_DESTINO` en la línea
del cron, por ejemplo `RCLONE_DESTINO=b2:qpro-respaldos scripts/respaldo-servidor.sh`.

Prueba la restauración una vez al mes con `scripts/probar-restauracion.sh`.

## 5. Actualizar a una versión nueva

1. Respaldo antes de tocar nada: `scripts/respaldo-servidor.sh`
2. `git pull`
3. Si llegaron archivos nuevos a `migraciones/`, aplicarlos en orden de fecha:
   ```bash
   docker exec -i restaurant-db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" restaurantebd' < migraciones/<archivo>.sql
   ```
   (no aplicar `local_quitar_triggers_mysql.sql` en el servidor; es solo para equipos locales).
4. `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`
5. Revisar `docker compose ps` y abrir la web.

Anota en una bitácora qué migraciones se aplicaron y cuándo.

## 6. Fotos de la carta

Las fotos de los platillos se guardan como archivos en el volumen `restaurant_imagenes_data` y
se sirven en `/api/imagenes/…` con caché de un año. Las fotos que estaban en la base como
Base64 pasan a archivos solas la primera vez que arranca la API (queda en el log:
"foto(s) de la carta pasaron de la base"). Sin la variable `Imagenes__Carpeta` (Render) siguen
guardándose en la base como antes.

## 7. Diagnóstico rápido

```bash
docker compose logs -f restaurant-api      # errores de la API
docker compose logs caddy | grep -i error  # problemas con el certificado
docker stats --no-stream                   # memoria y CPU
df -h                                      # disco
```

Los logs de Docker rotan solos (3 archivos de 10 MB por contenedor).

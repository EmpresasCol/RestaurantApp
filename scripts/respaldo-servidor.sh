#!/usr/bin/env bash
# Respaldo diario del servidor: base de datos (scripts/respaldo-bd.sh) + fotos de la carta (volumen
# restaurant_imagenes_data) y, si RCLONE_DESTINO está definido, copia fuera del servidor con rclone.
# Pensado para cron, desde la carpeta del proyecto (lee DB_USER, DB_PASSWORD y DB_NAME del .env):
#   30 3 * * * cd /opt/qpro && scripts/respaldo-servidor.sh >> respaldos/cron.log 2>&1
#
# Variables opcionales:
#   DESTINO         carpeta local (por defecto ./respaldos)
#   RETENER_DIAS    días que se guardan en local (por defecto 14)
#   RCLONE_DESTINO  remoto de rclone ya configurado, ej. "b2:qpro-respaldos" o "gdrive:qpro"
set -euo pipefail
cd "$(dirname "$0")/.."

leer_env() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"; }

export DESTINO="${DESTINO:-./respaldos}"
export RETENER_DIAS="${RETENER_DIAS:-14}"
export DB_USER="${DB_USER:-$(leer_env DB_USER)}"
export DB_NAME="${DB_NAME:-$(leer_env DB_NAME)}"
export MYSQL_PWD="${MYSQL_PWD:-$(leer_env DB_PASSWORD)}"
export DB_USER="${DB_USER:-restaurant_user}" DB_NAME="${DB_NAME:-restaurantebd}"
# Directo al contenedor por la red interna: no hace falta publicar el puerto de MySQL.
export DB_HOST=restaurant-db DB_PORT=3306 RED_DOCKER=restaurant-network

scripts/respaldo-bd.sh

fotos="$DESTINO/qpro-fotos-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
docker run --rm -v restaurant_imagenes_data:/fotos:ro alpine tar -czf - -C /fotos . > "$fotos"
sha256sum "$fotos" > "$fotos.sha256"
echo "Fotos respaldadas: $fotos ($(du -h "$fotos" | cut -f1))"
if [[ "$RETENER_DIAS" -gt 0 ]]; then
  find "$DESTINO" -name 'qpro-fotos-*' -type f -mtime +"$RETENER_DIAS" -delete
fi

# Una copia que solo vive en este servidor se pierde con él.
if [[ -n "${RCLONE_DESTINO:-}" ]]; then
  rclone copy "$DESTINO" "$RCLONE_DESTINO" --include 'qpro-*' --max-age 2d
  echo "Copiado a $RCLONE_DESTINO"
else
  echo "AVISO: RCLONE_DESTINO no está definido; el respaldo solo quedó en este servidor." >&2
fi

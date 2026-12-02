#!/usr/bin/env python3
"""Respalda TiDB y carga el cliente en una base nueva. No modifica restaurantebd.

Lee privado/tidb.env; nunca imprime claves. Requiere Docker y el volcado privado
mrchicha-frecinea.sql, exportado de la instalación local verificada.
"""
import tarfile
import hashlib
import os
from pathlib import Path
import subprocess
import sys
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / 'privado'
TARGET = 'mrchicha_frecinea'

def main():
    settings = {}
    for line in (PRIVATE / 'tidb.env').read_text().splitlines():
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        key, value = line.split('=', 1)
        settings[key.strip()] = value.strip().strip('\"').strip("'")
    for key in ('DB_HOST', 'DB_PORT', 'DB_USER', 'MYSQL_PWD'):
        if not settings.get(key):
            raise ValueError('Falta ' + key + ' en privado/tidb.env')
    os.chmod(PRIVATE / 'tidb.env', 0o600)
    env = dict(os.environ, MYSQL_PWD=settings['MYSQL_PWD'])
    docker = ['docker', 'run', '--rm', '-i', '--network', 'host', '-e', 'MYSQL_PWD',
              '-v', '/etc/ssl/certs/ca-certificates.crt:/tmp/tidb-ca.crt:ro', 'mysql:8.0']
    opts = ['--host=' + settings['DB_HOST'], '--port=' + settings['DB_PORT'],
            '--user=' + settings['DB_USER'], '--ssl-mode=VERIFY_IDENTITY',
            '--ssl-ca=/tmp/tidb-ca.crt', '--default-character-set=utf8mb4']

    def run(program, args, data=None):
        result = subprocess.run(docker + [program] + opts + args, input=data,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env)
        if result.returncode:
            # No devolver comandos ni entornos que puedan contener credenciales.
            raise RuntimeError(result.stderr.decode(errors='replace'))
        return result.stdout

    def sql(query):
        return run('mysql', ['--batch', '--skip-column-names'], query.encode()).decode().strip()

    if sql("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='" + TARGET + "';") != '0':
        raise RuntimeError('La base destino ya existe. Se detuvo la carga para no sobrescribirla.')
    dump = (PRIVATE / 'mrchicha-frecinea.sql').read_bytes()
    if b'-- Dump completed' not in dump or b'DROP DATABASE' in dump:
        raise RuntimeError('Volcado incompleto o no apto para una base nueva.')
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    backup_dir = PRIVATE / ('tidb-anterior-' + stamp)
    backup_dir.mkdir(mode=0o700)
    backup_env = dict(env, TIDB_HOST=settings['DB_HOST'], TIDB_PORT=settings['DB_PORT'],
                      TIDB_USER=settings['DB_USER'])
    command = ['docker', 'run', '--rm', '--network', 'host',
               '-e', 'MYSQL_PWD', '-e', 'TIDB_HOST', '-e', 'TIDB_PORT', '-e', 'TIDB_USER',
               '-v', str(backup_dir) + ':/backup',
               '-v', '/etc/ssl/certs/ca-certificates.crt:/tmp/tidb-ca.crt:ro',
               'pingcap/dumpling:v8.5.3', 'sh', '-c',
               'exec /dumpling -h "$TIDB_HOST" -P "$TIDB_PORT" -u "$TIDB_USER" '
               '-p "$MYSQL_PWD" --ca /tmp/tidb-ca.crt --consistency snapshot '
               '-B restaurantebd -o /backup -t 2']
    with (PRIVATE / 'respaldo-tidb.log').open('wb') as log:
        result = subprocess.run(command, env=backup_env, stdout=log, stderr=log)
    os.chmod(PRIVATE / 'respaldo-tidb.log', 0o600)
    if result.returncode or not (backup_dir / 'metadata').exists():
        raise RuntimeError('Dumpling no terminó; revisar privado/respaldo-tidb.log. No se importó nada.')
    name = PRIVATE / (backup_dir.name + '.tar.gz')
    with tarfile.open(name, 'w:gz') as archive:
        archive.add(backup_dir, arcname=backup_dir.name)
    os.chmod(name, 0o600)
    name.with_suffix(name.suffix + '.sha256').write_text(hashlib.sha256(name.read_bytes()).hexdigest() + '\n')
    print('Respaldo consistente de TiDB guardado en privado/.', flush=True)
    sql('CREATE DATABASE ' + TARGET + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;')
    run('mysql', [TARGET], dump)
    counts = sql('SELECT (SELECT COUNT(*) FROM ' + TARGET + '.Usuarios), '
                 '(SELECT COUNT(*) FROM ' + TARGET + '.Platillos), '
                 '(SELECT COUNT(*) FROM ' + TARGET + '.Mesas), '
                 '(SELECT COUNT(*) FROM ' + TARGET + '.Pedidos), '
                 '(SELECT COUNT(*) FROM ' + TARGET + '.Pagos);')
    if counts != '4\t131\t13\t0\t0':
        raise RuntimeError('La verificación de la base nueva no coincide: ' + counts)
    print('Base nueva verificada: 4 usuarios, 131 productos, 13 mesas, sin pedidos ni pagos.')
    print('La base restaurantebd se conservó. Cambiar solo Database en la conexión de Render a ' + TARGET + '.')

if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)

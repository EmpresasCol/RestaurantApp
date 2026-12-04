-- Aplicar antes de desplegar la API que sirve el menú QR con adiciones.
SET @agregar_adiciones = IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'PedidoDetalles' AND COLUMN_NAME = 'AdicionesJson'),
  'SELECT 1',
  'ALTER TABLE PedidoDetalles ADD COLUMN AdicionesJson TEXT NULL'
);
PREPARE migracion_adiciones FROM @agregar_adiciones;
EXECUTE migracion_adiciones;
DEALLOCATE PREPARE migracion_adiciones;

SET @agregar_clave_envio = IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND COLUMN_NAME = 'ClaveEnvioQr'),
  'SELECT 1',
  'ALTER TABLE Pedidos ADD COLUMN ClaveEnvioQr VARCHAR(36) NULL'
);
PREPARE migracion_envio FROM @agregar_clave_envio;
EXECUTE migracion_envio;
DEALLOCATE PREPARE migracion_envio;

SET @agregar_indice_envio = IF(
  EXISTS(SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND INDEX_NAME = 'idx_pedido_envio_qr'),
  'SELECT 1',
  'ALTER TABLE Pedidos ADD UNIQUE INDEX idx_pedido_envio_qr (MesaId, ClaveEnvioQr)'
);
PREPARE migracion_indice FROM @agregar_indice_envio;
EXECUTE migracion_indice;
DEALLOCATE PREPARE migracion_indice;

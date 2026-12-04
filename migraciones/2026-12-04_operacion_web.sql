-- Aplicar en la base del restaurante antes de desplegar la API nueva.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS TrasladosMesa (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Clave VARCHAR(36) NOT NULL,
    OcupacionId INT NOT NULL,
    MesaOrigenId INT NOT NULL,
    MesaDestinoId INT NOT NULL,
    UsuarioId INT NOT NULL,
    Fecha DATETIME NOT NULL,
    UNIQUE INDEX idx_traslado_clave (UsuarioId, Clave),
    INDEX idx_traslado_visita (OcupacionId, MesaOrigenId)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS CanalesDomicilio (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Nombre VARCHAR(80) NOT NULL,
    Externo BOOLEAN NOT NULL DEFAULT FALSE,
    Activo BOOLEAN NOT NULL DEFAULT TRUE,
    Orden INT NOT NULL DEFAULT 0,
    UNIQUE INDEX idx_canal_nombre (Nombre)
) ENGINE=InnoDB;

INSERT IGNORE INTO CanalesDomicilio (Id, Nombre, Externo, Activo, Orden) VALUES
    (1, 'Rappi', TRUE, TRUE, 10),
    (2, 'Déjamelo a mí', TRUE, TRUE, 20),
    (3, 'Domiciliario interno', FALSE, TRUE, 30),
    (4, 'Otro', TRUE, TRUE, 40);

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND COLUMN_NAME = 'MesaOrigenEnvioId'), 'SELECT 1', 'ALTER TABLE Pedidos ADD COLUMN MesaOrigenEnvioId INT NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND COLUMN_NAME = 'OrigenPedido'), 'SELECT 1', 'ALTER TABLE Pedidos ADD COLUMN OrigenPedido VARCHAR(12) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND COLUMN_NAME = 'FechaEntrega'), 'SELECT 1', 'ALTER TABLE Pedidos ADD COLUMN FechaEntrega DATETIME NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND COLUMN_NAME = 'CostoInsumos'), 'SELECT 1', 'ALTER TABLE Pedidos ADD COLUMN CostoInsumos DECIMAL(12,2) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Facturas' AND COLUMN_NAME = 'MesaNumeroEmision'), 'SELECT 1', 'ALTER TABLE Facturas ADD COLUMN MesaNumeroEmision INT NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'CanalId'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN CanalId INT NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'CanalNombre'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN CanalNombre VARCHAR(80) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'CanalExterno'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN CanalExterno BOOLEAN NOT NULL DEFAULT FALSE');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'ReferenciaExterna'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN ReferenciaExterna VARCHAR(100) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'ClaveEnvio'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN ClaveEnvio VARCHAR(36) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'Comision'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN Comision DECIMAL(12,2) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'CostoEntrega'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN CostoEntrega DECIMAL(12,2) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'CostoEmpaque'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN CostoEmpaque DECIMAL(12,2) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'MontoLiquidado'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN MontoLiquidado DECIMAL(12,2) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'CostoInsumos'), 'SELECT 1', 'ALTER TABLE Domicilios ADD COLUMN CostoInsumos DECIMAL(12,2) NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'DomicilioDetalles' AND COLUMN_NAME = 'AdicionesJson'), 'SELECT 1', 'ALTER TABLE DomicilioDetalles ADD COLUMN AdicionesJson TEXT NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'ClienteId' AND IS_NULLABLE = 'YES'), 'SELECT 1', 'ALTER TABLE Domicilios MODIFY COLUMN ClienteId INT NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'DireccionId' AND IS_NULLABLE = 'YES'), 'SELECT 1', 'ALTER TABLE Domicilios MODIFY COLUMN DireccionId INT NULL');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND COLUMN_NAME = 'OrigenPedido' AND DATA_TYPE = 'varchar'), 'SELECT 1', 'ALTER TABLE Domicilios MODIFY COLUMN OrigenPedido VARCHAR(20) NOT NULL DEFAULT ''Admin''');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedidos' AND INDEX_NAME = 'idx_pedido_envio_origen'), 'SELECT 1', 'ALTER TABLE Pedidos ADD INDEX idx_pedido_envio_origen (MesaOrigenEnvioId, ClaveEnvioQr)');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND INDEX_NAME = 'idx_domicilio_reintento'), 'SELECT 1', 'ALTER TABLE Domicilios ADD UNIQUE INDEX idx_domicilio_reintento (UsuarioCreadorId, ClaveEnvio)');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

SET @qpro_sql = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Domicilios' AND INDEX_NAME = 'idx_domicilio_referencia'), 'SELECT 1', 'ALTER TABLE Domicilios ADD UNIQUE INDEX idx_domicilio_referencia (CanalId, ReferenciaExterna)');
PREPARE qpro_op FROM @qpro_sql;
EXECUTE qpro_op;
DEALLOCATE PREPARE qpro_op;

UPDATE Pedidos SET MesaOrigenEnvioId = MesaId WHERE MesaOrigenEnvioId IS NULL;
UPDATE Facturas f
JOIN Pagos p ON p.Id = f.PagoId
JOIN Pedidos pe ON pe.Id = p.PedidoId
JOIN Mesas m ON m.Id = pe.MesaId
SET f.MesaNumeroEmision = m.Numero
WHERE f.MesaNumeroEmision IS NULL AND f.DomicilioId IS NULL;

-- AlterTable: Adiciona campos de monitoramento automático (12h) e failover de vídeo/pagamentos em SystemSettings
ALTER TABLE `SystemSettings`
  ADD COLUMN `autoHealthMonitorEnabled` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `autoHealthCheckIntervalHours` INTEGER NOT NULL DEFAULT 12,
  ADD COLUMN `autoHealthLastRunAt` DATETIME(3) NULL,
  ADD COLUMN `autoHealthLastStatus` VARCHAR(255) NULL,
  ADD COLUMN `autoHealthLastSummary` TEXT NULL,
  ADD COLUMN `preferredVideoProvider` VARCHAR(255) NULL;

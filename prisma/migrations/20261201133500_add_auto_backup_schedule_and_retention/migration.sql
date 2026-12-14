-- AlterTable: Adiciona campos de agendamento automático de backup (diário, semanal, mensal) e retenção máxima em SystemSettings
ALTER TABLE `SystemSettings`
  ADD COLUMN `autoBackupEnabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `autoBackupFrequency` VARCHAR(32) NOT NULL DEFAULT 'WEEKLY',
  ADD COLUMN `maxBackupsRetained` INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN `autoBackupLastRunAt` DATETIME(3) NULL;

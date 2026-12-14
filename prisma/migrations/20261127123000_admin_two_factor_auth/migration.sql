-- AlterTable: Autenticação em Dois Fatores (2FA TOTP) para a conta AdminAccount
ALTER TABLE `AdminAccount`
  ADD COLUMN `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `twoFactorSecret` TEXT NULL,
  ADD COLUMN `twoFactorRecoveryCodes` TEXT NULL,
  ADD COLUMN `twoFactorEnabledAt` DATETIME(3) NULL;

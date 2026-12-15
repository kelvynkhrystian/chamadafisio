ALTER TABLE `Patient` DROP INDEX `Patient_email_key`, MODIFY `email` VARCHAR(512) NULL;
ALTER TABLE `Appointment` ADD COLUMN `publicRequest` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `Payment` ADD COLUMN `adminCheckout` BOOLEAN NOT NULL DEFAULT false;

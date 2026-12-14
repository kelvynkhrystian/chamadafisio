CREATE TABLE `PatientRegistrationChallenge` (
    `emailKey` VARCHAR(64) NOT NULL,
    `challengeId` VARCHAR(36) NOT NULL,
    `codeHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `lastSentAt` DATETIME(3) NOT NULL,
    `sendWindowStart` DATETIME(3) NOT NULL,
    `sendCount` INTEGER NOT NULL,
    `failedAttempts` INTEGER NOT NULL DEFAULT 0,
    `blockedUntil` DATETIME(3) NULL,
    `purgeAfter` DATETIME(3) NOT NULL,

    INDEX `PatientRegistrationChallenge_purgeAfter_idx`(`purgeAfter`),
    PRIMARY KEY (`emailKey`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PatientRegistrationQuota` (
    `key` VARCHAR(64) NOT NULL,
    `count` INTEGER NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `PatientRegistrationQuota_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

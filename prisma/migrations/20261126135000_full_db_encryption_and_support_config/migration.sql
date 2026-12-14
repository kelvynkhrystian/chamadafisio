-- AlterTable
ALTER TABLE `AdminAccount` MODIFY `name` TEXT NOT NULL,
    MODIFY `email` VARCHAR(512) NOT NULL,
    MODIFY `passwordHash` TEXT NOT NULL,
    MODIFY `phone` TEXT NOT NULL,
    MODIFY `crpCrm` TEXT NULL;

-- AlterTable
ALTER TABLE `AnamnesisTemplate` MODIFY `title` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `Appointment` MODIFY `cancelledBy` TEXT NULL,
    MODIFY `meetingUrlSnapshot` TEXT NULL;

-- AlterTable
ALTER TABLE `AppointmentHold` MODIFY `holdToken` VARCHAR(512) NOT NULL,
    MODIFY `ownerSession` VARCHAR(255) NULL,
    MODIFY `reason` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `AppointmentPackage` MODIFY `title` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `AuditLog` MODIFY `userRole` TEXT NULL,
    MODIFY `action` VARCHAR(255) NOT NULL,
    MODIFY `resource` TEXT NOT NULL,
    MODIFY `resourceId` TEXT NULL,
    MODIFY `ipAddress` TEXT NULL;

-- AlterTable
ALTER TABLE `AvailabilityException` MODIFY `startTime` TEXT NULL,
    MODIFY `endTime` TEXT NULL,
    MODIFY `reason` TEXT NULL;

-- AlterTable
ALTER TABLE `BackupJob` MODIFY `filename` TEXT NOT NULL,
    MODIFY `checksumSha256` TEXT NOT NULL,
    MODIFY `status` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `ClinicalRecordRevision` MODIFY `revisedBy` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `ConsentAcceptance` MODIFY `policyType` VARCHAR(255) NOT NULL,
    MODIFY `policyVersion` VARCHAR(255) NOT NULL,
    MODIFY `ipAddress` TEXT NULL,
    MODIFY `userAgent` TEXT NULL,
    MODIFY `context` TEXT NULL;

-- AlterTable
ALTER TABLE `FormQuestion` MODIFY `placeholder` TEXT NULL;

-- AlterTable
ALTER TABLE `FormTemplate` MODIFY `title` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `GatewayConfiguration` MODIFY `providerKey` VARCHAR(255) NOT NULL,
    MODIFY `name` TEXT NOT NULL,
    MODIFY `environment` VARCHAR(255) NOT NULL DEFAULT 'SANDBOX',
    MODIFY `healthStatus` VARCHAR(255) NOT NULL DEFAULT 'NOT_CONFIGURED',
    MODIFY `webhookUrl` TEXT NULL;

-- AlterTable
ALTER TABLE `Guardian` MODIFY `fullName` TEXT NOT NULL,
    MODIFY `cpf` TEXT NOT NULL,
    MODIFY `phone` TEXT NOT NULL,
    MODIFY `email` TEXT NOT NULL,
    MODIFY `relationship` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `LegalPage` MODIFY `title` TEXT NOT NULL,
    MODIFY `version` VARCHAR(255) NOT NULL DEFAULT '1.0';

-- AlterTable
ALTER TABLE `Notification` MODIFY `recipientRole` VARCHAR(255) NOT NULL,
    MODIFY `eventType` VARCHAR(255) NOT NULL,
    MODIFY `title` TEXT NOT NULL,
    MODIFY `targetUrl` TEXT NULL,
    MODIFY `relatedEntityType` VARCHAR(255) NULL,
    MODIFY `relatedEntityId` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `NotificationDelivery` MODIFY `recipient` TEXT NOT NULL,
    MODIFY `status` VARCHAR(255) NOT NULL,
    MODIFY `idempotencyKey` VARCHAR(512) NULL,
    MODIFY `errorCode` TEXT NULL,
    MODIFY `maskedRecipient` TEXT NULL,
    MODIFY `messageType` TEXT NULL,
    MODIFY `provider` VARCHAR(255) NULL DEFAULT 'SYSTEM',
    MODIFY `providerMessageId` TEXT NULL,
    MODIFY `recipientReference` TEXT NULL,
    MODIFY `subjectOrCategory` TEXT NULL;

-- AlterTable
ALTER TABLE `NotificationTemplate` MODIFY `subject` TEXT NULL;

-- AlterTable
ALTER TABLE `PasswordResetToken` MODIFY `email` VARCHAR(512) NOT NULL,
    MODIFY `tokenHash` VARCHAR(512) NOT NULL,
    MODIFY `ipAddress` TEXT NULL;

-- AlterTable
ALTER TABLE `Patient` MODIFY `fullName` TEXT NOT NULL,
    MODIFY `email` VARCHAR(512) NOT NULL,
    MODIFY `passwordHash` TEXT NULL,
    MODIFY `phone` TEXT NOT NULL,
    MODIFY `cpf` TEXT NULL,
    MODIFY `gender` TEXT NULL,
    MODIFY `address` TEXT NULL,
    MODIFY `emergencyContact` TEXT NULL;

-- AlterTable
ALTER TABLE `PatientEmailChangeToken` MODIFY `oldEmail` TEXT NOT NULL,
    MODIFY `newEmail` TEXT NOT NULL,
    MODIFY `tokenHash` VARCHAR(512) NOT NULL,
    MODIFY `ipAddress` TEXT NULL;

-- AlterTable
ALTER TABLE `PatientFormAssignment` MODIFY `pdfPath` TEXT NULL;

-- AlterTable
ALTER TABLE `PatientProfileChangeRequest` MODIFY `field` VARCHAR(255) NOT NULL,
    MODIFY `oldValue` TEXT NULL,
    MODIFY `newValue` TEXT NOT NULL,
    MODIFY `status` VARCHAR(255) NOT NULL DEFAULT 'PENDING',
    MODIFY `reviewedBy` TEXT NULL;

-- AlterTable
ALTER TABLE `Payment` MODIFY `externalReference` TEXT NULL,
    MODIFY `idempotencyKey` VARCHAR(512) NULL,
    MODIFY `confirmedBy` TEXT NULL,
    MODIFY `gatewayPaymentId` VARCHAR(512) NULL,
    MODIFY `gatewayProvider` VARCHAR(255) NULL,
    MODIFY `gatewayStatus` TEXT NULL;

-- AlterTable
ALTER TABLE `PaymentAttempt` MODIFY `rawStatus` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `PaymentWebhookEvent` MODIFY `provider` VARCHAR(255) NOT NULL,
    MODIFY `eventId` VARCHAR(255) NOT NULL,
    MODIFY `eventType` TEXT NOT NULL,
    MODIFY `processedStatus` VARCHAR(255) NOT NULL DEFAULT 'PROCESSED';

-- AlterTable
ALTER TABLE `ProfessionalProfile` MODIFY `fullName` VARCHAR(512) NOT NULL DEFAULT 'Dr(a). Profissional PSI',
    MODIFY `title` VARCHAR(512) NOT NULL DEFAULT 'Psicólogo(a) Clínico(a)',
    MODIFY `crpCrm` VARCHAR(512) NOT NULL DEFAULT 'CRP 06/123456',
    MODIFY `avatarUrl` TEXT NULL,
    MODIFY `displayName` TEXT NULL;

-- AlterTable
ALTER TABLE `Refund` MODIFY `reason` TEXT NULL,
    MODIFY `refundedBy` TEXT NOT NULL,
    MODIFY `gatewayRefundId` TEXT NULL,
    MODIFY `gatewayStatus` TEXT NULL;

-- AlterTable
ALTER TABLE `Service` MODIFY `name` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `Session` MODIFY `token` VARCHAR(512) NOT NULL,
    MODIFY `ipAddress` TEXT NULL,
    MODIFY `userAgent` TEXT NULL;

-- AlterTable
ALTER TABLE `SharedNotificationTemplate` MODIFY `eventType` VARCHAR(255) NOT NULL,
    MODIFY `title` TEXT NOT NULL,
    MODIFY `deliveryMode` VARCHAR(255) NOT NULL DEFAULT 'APP_ONLY';

-- AlterTable
ALTER TABLE `SiteSettings` MODIFY `clinicName` VARCHAR(512) NOT NULL DEFAULT 'Consultório de Psicologia & Psiquiatria',
    MODIFY `tagline` VARCHAR(512) NOT NULL DEFAULT 'Atendimento ético, acolhedor e humanizado.',
    MODIFY `heroTitle` VARCHAR(512) NOT NULL DEFAULT 'Cuidando da sua saúde mental com excelência',
    MODIFY `heroSubtitle` VARCHAR(512) NOT NULL DEFAULT 'Agende sua consulta presencial ou online com praticidade e total sigilo.',
    MODIFY `logoUrl` TEXT NULL,
    MODIFY `primaryColor` VARCHAR(255) NOT NULL DEFAULT '#0d9488',
    MODIFY `address` TEXT NULL,
    MODIFY `phone` TEXT NULL,
    MODIFY `whatsappNumber` TEXT NULL,
    MODIFY `email` TEXT NULL,
    MODIFY `instagram` TEXT NULL,
    MODIFY `accentColor` VARCHAR(255) NULL DEFAULT '#f59e0b',
    MODIFY `buttonColor` VARCHAR(255) NULL DEFAULT '#0d9488',
    MODIFY `faviconUrl` TEXT NULL,
    MODIFY `logoHorizontalUrl` TEXT NULL,
    MODIFY `secondaryColor` VARCHAR(255) NOT NULL DEFAULT '#0f766e',
    MODIFY `backgroundColor` VARCHAR(255) NULL DEFAULT '#f8fafc',
    MODIFY `textColor` VARCHAR(255) NULL DEFAULT '#0f172a',
    MODIFY `themeName` VARCHAR(255) NOT NULL DEFAULT 'VERDE',
    MODIFY `aboutMediaType` VARCHAR(255) NOT NULL DEFAULT 'IMAGE',
    MODIFY `aboutPlaybackDirection` VARCHAR(255) NOT NULL DEFAULT 'FORWARD',
    MODIFY `aboutPlaybackMode` VARCHAR(255) NOT NULL DEFAULT 'AUTOMATIC',
    MODIFY `aboutPositioning` VARCHAR(255) NOT NULL DEFAULT 'center',
    MODIFY `heroMediaType` VARCHAR(255) NOT NULL DEFAULT 'IMAGE',
    MODIFY `heroPlaybackDirection` VARCHAR(255) NOT NULL DEFAULT 'FORWARD',
    MODIFY `heroPlaybackMode` VARCHAR(255) NOT NULL DEFAULT 'AUTOMATIC',
    MODIFY `heroPositioning` VARCHAR(255) NOT NULL DEFAULT 'center',
    MODIFY `addressCity` TEXT NULL,
    MODIFY `addressComplement` TEXT NULL,
    MODIFY `addressNeighborhood` TEXT NULL,
    MODIFY `addressNumber` TEXT NULL,
    MODIFY `addressPostalCode` TEXT NULL,
    MODIFY `addressState` TEXT NULL,
    MODIFY `heroBgCustomColor` TEXT NULL,
    MODIFY `heroBgDetectedColor` TEXT NULL,
    MODIFY `heroBgMode` VARCHAR(255) NOT NULL DEFAULT 'AUTO',
    MODIFY `heroBgStatus` VARCHAR(255) NOT NULL DEFAULT 'IDLE',
    MODIFY `heroMobileBgDetectedColor` TEXT NULL,
    MODIFY `heroMobileBgStatus` VARCHAR(255) NOT NULL DEFAULT 'IDLE',
    MODIFY `heroMobileMediaType` VARCHAR(255) NOT NULL DEFAULT 'IMAGE',
    MODIFY `heroMobilePlaybackDirection` VARCHAR(255) NOT NULL DEFAULT 'FORWARD',
    MODIFY `heroMobilePlaybackMode` VARCHAR(255) NOT NULL DEFAULT 'AUTOMATIC',
    MODIFY `heroMobilePositioning` VARCHAR(255) NOT NULL DEFAULT 'center';

-- AlterTable
ALTER TABLE `StoredFile` MODIFY `originalName` TEXT NOT NULL,
    MODIFY `storedFileName` VARCHAR(512) NOT NULL,
    MODIFY `mimeType` TEXT NOT NULL,
    MODIFY `category` VARCHAR(255) NOT NULL,
    MODIFY `uploadedBy` TEXT NOT NULL,
    MODIFY `title` TEXT NULL;

-- AlterTable
ALTER TABLE `SystemSettings` MODIFY `timezone` VARCHAR(255) NOT NULL DEFAULT 'America/Sao_Paulo',
    MODIFY `activeVideoProvider` VARCHAR(255) NOT NULL DEFAULT 'PEERJS',
    MODIFY `jitsiDomain` VARCHAR(255) NOT NULL DEFAULT 'meet.jit.si',
    MODIFY `smtpHost` TEXT NULL,
    MODIFY `smtpUser` TEXT NULL,
    MODIFY `smtpFrom` TEXT NULL,
    MODIFY `whatsappApiUrl` TEXT NULL,
    MODIFY `googleMeetClientId` TEXT NULL,
    MODIFY `peerJsServerHost` TEXT NULL,
    MODIFY `smtpEncryption` VARCHAR(255) NOT NULL DEFAULT 'TLS',
    MODIFY `smtpSenderName` TEXT NULL,
    MODIFY `whatsappInstanceId` TEXT NULL,
    MODIFY `whatsappProvider` VARCHAR(255) NOT NULL DEFAULT 'GENERIC',
    MODIFY `whatsappSenderNumber` TEXT NULL,
    MODIFY `peerJsPath` VARCHAR(255) NULL DEFAULT '/peerjs',
    MODIFY `peerJsStunServer` TEXT NULL,
    MODIFY `peerJsTestStatus` TEXT NULL,
    MODIFY `peerJsTurnSecret` TEXT NULL,
    MODIFY `peerJsTurnServer` TEXT NULL,
    MODIFY `peerJsTurnUser` TEXT NULL,
    MODIFY `googleMeetAccountEmail` TEXT NULL,
    MODIFY `googleMeetClientSecret` TEXT NULL,
    MODIFY `googleMeetStatus` TEXT NULL,
    MODIFY `emailDisabledRecoveryStrategy` VARCHAR(255) NOT NULL DEFAULT 'ADMIN_ASSISTED',
    MODIFY `emailHealthStatus` VARCHAR(255) NOT NULL DEFAULT 'NOT_CONFIGURED',
    MODIFY `emailMode` VARCHAR(255) NOT NULL DEFAULT 'DEFAULT',
    MODIFY `openWaApiUrl` TEXT NULL,
    MODIFY `openWaConnectedNumber` TEXT NULL,
    MODIFY `openWaSessionId` VARCHAR(255) NULL DEFAULT 'default',
    MODIFY `smsHealthStatus` VARCHAR(255) NOT NULL DEFAULT 'NOT_CONFIGURED',
    MODIFY `smsProvider` VARCHAR(255) NOT NULL DEFAULT 'TEXTBEE',
    MODIFY `smtpReplyTo` TEXT NULL,
    MODIFY `textbeeApiUrl` TEXT NULL,
    MODIFY `textbeeDeviceId` TEXT NULL,
    MODIFY `textbeeHostingMode` VARCHAR(255) NOT NULL DEFAULT 'CLOUD',
    MODIFY `whatsappHealthStatus` VARCHAR(255) NOT NULL DEFAULT 'NOT_CONFIGURED',
    MODIFY `whatsappMetaPhoneNumberId` TEXT NULL,
    MODIFY `whatsappMetaTemplateLanguage` VARCHAR(255) NOT NULL DEFAULT 'pt_BR',
    MODIFY `whatsappMetaTemplateName` TEXT NULL,
    MODIFY `whatsappMetaVerifyToken` TEXT NULL,
    MODIFY `whatsappMetaWabaId` TEXT NULL;

-- AlterTable
ALTER TABLE `TechnicalAccessLog` MODIFY `endpoint` TEXT NOT NULL,
    MODIFY `ipAddress` TEXT NULL,
    MODIFY `userAgent` TEXT NULL;

-- AlterTable
ALTER TABLE `VideoMeeting` MODIFY `provider` VARCHAR(255) NOT NULL DEFAULT 'JITSI',
    MODIFY `roomName` VARCHAR(512) NOT NULL,
    MODIFY `psiEntryToken` VARCHAR(512) NOT NULL,
    MODIFY `calendarEventId` TEXT NULL;

-- AlterTable
ALTER TABLE `WeeklyAvailability` MODIFY `startTime` TEXT NOT NULL,
    MODIFY `endTime` TEXT NOT NULL;

-- CreateTable
CREATE TABLE `SupportMonitoringConfig` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `contactName` VARCHAR(191) NOT NULL DEFAULT '',
    `contactPhone` VARCHAR(64) NOT NULL DEFAULT '',
    `contactEmail` VARCHAR(191) NOT NULL DEFAULT '',
    `apiPasswordHash` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;


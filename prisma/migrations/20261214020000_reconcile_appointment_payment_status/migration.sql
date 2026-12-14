START TRANSACTION;

INSERT INTO `AuditLog` (`id`, `userRole`, `action`, `resource`, `resourceId`)
SELECT CONCAT('payment-status-sync-', a.`id`), 'SYSTEM', 'APPOINTMENT_PAYMENT_STATUS_RECONCILED', 'Appointment', a.`id`
FROM `Appointment` a
INNER JOIN `Payment` p ON p.`appointmentId` = a.`id`
WHERE a.`status` = 'CONFIRMED' AND p.`amountCents` > 0 AND p.`status` <> 'APPROVED';

UPDATE `Appointment` a
INNER JOIN `Payment` p ON p.`appointmentId` = a.`id`
SET a.`status` = 'PENDING_CONFIRMATION', a.`updatedAt` = CURRENT_TIMESTAMP(3)
WHERE a.`status` = 'CONFIRMED' AND p.`amountCents` > 0 AND p.`status` <> 'APPROVED';

COMMIT;

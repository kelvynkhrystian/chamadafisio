import { confirmAppointmentAfterPayment } from "../appointment-payment";
import { prisma } from "../prisma";
import { PaymentStatus } from "@prisma/client";
import { PaymentProviderKey, WebhookEventResult } from "./types";
import { getPaymentProvider, getDecryptedGatewayCredentials } from "./registry";
import { dispatchNotification } from "../notifications";

export async function processPaymentWebhook(
  providerKey: PaymentProviderKey,
  rawBody: string,
  headers: Headers | Record<string, string | string[] | undefined>
): Promise<{ success: boolean; duplicate?: boolean; message: string; details?: any }> {
  const provider = getPaymentProvider(providerKey);
  const gatewayData = await getDecryptedGatewayCredentials(providerKey);

  if (!gatewayData) {
    return { success: false, message: `Gateway ${providerKey} não encontrado no sistema.` };
  }

  // 1. Verificação e extração dos dados do webhook pelo provedor específico
  const eventResult: WebhookEventResult = await provider.verifyWebhook(
    rawBody,
    headers,
    gatewayData.credentials
  );

  if (!eventResult.handled) {
    return { success: true, message: eventResult.message || "Evento ignorado pelo provedor." };
  }

  const { eventId, eventType, gatewayPaymentId, paymentId, newStatus, rawPayload } = eventResult;

  // 2. Prevenção de duplicidade e Idempotência: verifica se o evento já foi processado
  const existingEvent = await prisma.paymentWebhookEvent.findUnique({
    where: {
      provider_eventId: {
        provider: providerKey,
        eventId,
      },
    },
  });

  if (existingEvent && existingEvent.processedStatus === "PROCESSED") {
    return {
      success: true,
      duplicate: true,
      message: `Webhook ${eventId} (${eventType}) já foi processado anteriormente.`,
    };
  }

  // 3. Localização da transação de pagamento no banco de dados do consultório
  // Procura por ID direto, gatewayPaymentId (determinístico) ou externalReference (descriptografado em memória)
  let payment = null;

  if (paymentId) {
    payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { appointment: { include: { service: true } }, patient: true, refunds: true },
    });
  }

  if (!payment && gatewayPaymentId) {
    payment = await prisma.payment.findFirst({
      where: { gatewayPaymentId },
      include: { appointment: { include: { service: true } }, patient: true, refunds: true },
    });
  }

  if (!payment && (paymentId || gatewayPaymentId)) {
    const candidates = await prisma.payment.findMany({
      where: { externalReference: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 250,
      include: { appointment: { include: { service: true } }, patient: true, refunds: true },
    });
    payment =
      candidates.find(
        (p) =>
          (paymentId && p.externalReference === paymentId) ||
          (gatewayPaymentId && p.externalReference === gatewayPaymentId)
      ) ?? null;
  }

  // Se a cobrança ainda não tem gatewayPaymentId, ou recebeu o ID definitivo da transação
  // (ex: CHAR_ do PagBank substituindo CHEC_/ORDE_, ou ID numérico do Mercado Pago substituindo Preference ID), atualiza agora
  const shouldUpgradePagBankChargeId =
    providerKey === "PAGBANK" &&
    Boolean(gatewayPaymentId?.startsWith("CHAR_")) &&
    Boolean(
      !payment?.gatewayPaymentId ||
        payment.gatewayPaymentId.startsWith("CHEC_") ||
        payment.gatewayPaymentId.startsWith("ORDE_")
    );

  const shouldUpgradeMercadoPagoPaymentId =
    providerKey === "MERCADO_PAGO" &&
    Boolean(gatewayPaymentId && /^\d+$/.test(gatewayPaymentId)) &&
    Boolean(!payment?.gatewayPaymentId || !/^\d+$/.test(payment.gatewayPaymentId));

  if (
    payment &&
    gatewayPaymentId &&
    (!payment.gatewayPaymentId || shouldUpgradePagBankChargeId || shouldUpgradeMercadoPagoPaymentId)
  ) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        gatewayPaymentId,
        gatewayProvider: providerKey,
      },
    });
  }

  // 4. Atualização de status e conciliação financeira
  let updatedPayment = payment;
  let appointmentAutoCancelled = false;

  if (payment && newStatus) {
    const isNowApproved = newStatus === "APPROVED";
    const isNowRefunded = newStatus === "REFUNDED";
    const isNowCancelled = newStatus === "CANCELLED";
    const wasUnpaidBefore = payment.status === "PENDING" || payment.status === "REJECTED";

    // Transição atômica
    await prisma.$transaction(async (tx) => {
      // Atualiza pagamento
      updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: newStatus,
          gatewayStatus: eventType,
          isSimulated: false, // Pagamento processado via gateway real
          confirmedAt: isNowApproved ? payment.confirmedAt || new Date() : payment.confirmedAt,
          confirmedBy: isNowApproved
            ? payment.confirmedBy || `WEBHOOK_${providerKey}`
            : payment.confirmedBy,
        },
        include: { appointment: { include: { service: true } }, patient: true, refunds: true },
      });

      // Registra tentativa no log técnico
      await tx.paymentAttempt.create({
        data: {
          paymentId: payment.id,
          amountCents: payment.amountCents,
          rawStatus: eventType,
          rawResponse: typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload),
        },
      });

      // Se estornado, cria registro na tabela Refund se ainda não existir
      if (isNowRefunded && payment.refunds.length === 0) {
        await tx.refund.create({
          data: {
            paymentId: payment.id,
            amountCents: payment.amountCents,
            reason: `Estorno conciliado via webhook (${providerKey}: ${eventType})`,
            gatewayRefundId: eventId,
            gatewayStatus: "approved",
            refundedBy: `WEBHOOK_${providerKey}`,
          },
        });
      }

      // Se pagamento aprovado e vinculado a agendamento, confirma o agendamento
      if (isNowApproved && payment.appointmentId) {
        await confirmAppointmentAfterPayment(tx, payment.appointmentId);
      }

      // Se pagamento cancelado/expirado no gateway antes de ser pago, libera o horário na agenda
      if (isNowCancelled && wasUnpaidBefore && payment.appointmentId) {
        const currentApt = await tx.appointment.findUnique({
          where: { id: payment.appointmentId },
        });

        if (
          currentApt &&
          (currentApt.status === "PENDING_CONFIRMATION" || currentApt.status === "CONFIRMED")
        ) {
          await tx.appointment.update({
            where: { id: payment.appointmentId },
            data: {
              status: "CANCELLED",
              cancelledAt: new Date(),
              cancelledBy: "SYSTEM",
              cancellationReason: `Pagamento cancelado ou expirado no gateway (${providerKey}: ${eventType})`,
            },
          });
          appointmentAutoCancelled = true;
        }
      }
    });

    // 5. Notificações de confirmação, cancelamento ou estorno via webhook
    if (isNowApproved && payment.patient && payment.appointment) {
      dispatchNotification({
        recipientId: payment.patient.id,
        recipientRole: "PATIENT",
        eventType: "PAYMENT_APPROVED",
        relatedEntityType: "APPOINTMENT",
        relatedEntityId: payment.appointment.id,
        targetUrl: "/paciente/financeiro",
        vars: {
          patientName: payment.patient.fullName,
          valueCents: payment.amountCents,
          date: payment.appointment.startAt,
        },
        idempotencyKey: `pay-approved-${payment.id}`,
      }).catch((e) => console.warn("[Webhook] Falha ao enviar notificação de pagamento:", e));
    } else if (isNowCancelled && appointmentAutoCancelled && payment.patient && payment.appointment) {
      dispatchNotification({
        recipientId: payment.patient.id,
        recipientRole: "PATIENT",
        eventType: "APPOINTMENT_CANCELLED",
        relatedEntityType: "APPOINTMENT",
        relatedEntityId: payment.appointment.id,
        targetUrl: "/paciente/financeiro",
        vars: {
          patientName: payment.patient.fullName,
          serviceName: payment.appointment.service.name,
          date: payment.appointment.startAt,
          time: payment.appointment.startAt,
        },
        idempotencyKey: `pay-cancelled-patient-${payment.id}`,
      }).catch((e) => console.warn("[Webhook] Falha ao notificar cancelamento ao paciente:", e));

      prisma.adminAccount
        .findFirst()
        .then((admin) => {
          if (!admin || !payment.appointment || !payment.patient) return;
          return dispatchNotification({
            recipientId: admin.id,
            recipientRole: "ADMIN",
            eventType: "ADMIN_APPOINTMENT_CANCELLED",
            relatedEntityType: "APPOINTMENT",
            relatedEntityId: payment.appointment.id,
            targetUrl: "/admin/agenda",
            vars: {
              patientName: payment.patient.fullName,
              serviceName: payment.appointment.service.name,
              date: payment.appointment.startAt,
              time: payment.appointment.startAt,
            },
            idempotencyKey: `pay-cancelled-admin-${payment.id}`,
          });
        })
        .catch((e) => console.warn("[Webhook] Falha ao notificar cancelamento ao admin:", e));
    } else if (isNowRefunded && payment.patient) {
      dispatchNotification({
        recipientId: payment.patient.id,
        recipientRole: "PATIENT",
        eventType: "PAYMENT_REFUNDED",
        relatedEntityType: "Payment",
        relatedEntityId: payment.id,
        targetUrl: "/paciente/financeiro",
        vars: {
          patientName: payment.patient.fullName,
          valueCents: payment.amountCents,
        },
        idempotencyKey: `pay-refunded-${payment.id}`,
      }).catch((e) => console.warn("[Webhook] Falha ao notificar estorno ao paciente:", e));
    }
  }

  // 6. Persistência do evento de webhook para garantir idempotência futura
  await prisma.paymentWebhookEvent.upsert({
    where: {
      provider_eventId: {
        provider: providerKey,
        eventId,
      },
    },
    create: {
      provider: providerKey,
      eventId,
      eventType,
      paymentId: payment?.id || null,
      payloadJson: typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload),
      processedStatus: "PROCESSED",
      receivedAt: new Date(),
    },
    update: {
      eventType,
      paymentId: payment?.id || null,
      processedStatus: "PROCESSED",
    },
  });

  // 7. Atualiza timestamp de último webhook recebido no GatewayConfiguration
  await prisma.gatewayConfiguration.update({
    where: { providerKey },
    data: {
      lastWebhookReceivedAt: new Date(),
      healthStatus: "CONNECTED",
    },
  });

  // 8. Registro de auditoria
  await prisma.auditLog.create({
    data: {
      userRole: "SYSTEM",
      action: "PAYMENT_WEBHOOK_PROCESSED",
      resource: "Payment",
      resourceId: payment?.id || null,
      details: `Webhook do provedor ${providerKey} processado. Evento: ${eventType}. Novo status: ${newStatus || "inalterado"}`,
    },
  });

  return {
    success: true,
    message: `Webhook ${eventId} do ${providerKey} processado com sucesso.`,
    details: { paymentId: payment?.id, status: newStatus },
  };
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { z } from "zod";
import { formatFriendlyProviderName, isFakeOrSimulatedDeliveryLog, parseDeliveryMetadata } from "@/lib/message-logs-filter";

const messageIdSchema = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;

    const log = await prisma.notificationDelivery.findUnique({
      where: { id },
    });

    if (!log || log.historyHiddenAt) {
      return NextResponse.json({ error: "Registro de mensagem não encontrado." }, { status: 404 });
    }

    // Busca dados não clínicos da consulta vinculada, se houver
    let relatedAppointment = null;
    if (log.relatedAppointmentId) {
      const appt = await prisma.appointment.findUnique({
        where: { id: log.relatedAppointmentId },
        select: {
          id: true,
          startAt: true,
          endAt: true,
          status: true,
          modality: true,
          service: { select: { name: true } },
          patient: { select: { fullName: true } },
        },
      });
      if (appt) {
        relatedAppointment = {
          id: appt.id,
          startAt: appt.startAt,
          endAt: appt.endAt,
          status: appt.status,
          modality: appt.modality,
          serviceName: appt.service?.name,
          patientName: appt.patient?.fullName,
        };
      }
    }

    // Parse seguro de metadados se houver
    const parsedMeta = parseDeliveryMetadata(log.metadataJson);

    return NextResponse.json({
      success: true,
      log: {
        id: log.id,
        recipient: log.recipient,
        maskedRecipient: log.maskedRecipient || log.recipient,
        channel: log.channel,
        templateType: log.templateType,
        messageType: log.messageType || log.templateType,
        subjectOrCategory: parsedMeta.subject || log.subjectOrCategory || `Notificação ${log.templateType}`,
        status: log.status,
        simulated: log.simulated,
        provider: formatFriendlyProviderName(log.provider, parsedMeta.providerName),
        rawProvider: log.provider || (log.simulated ? "SIMULATED" : "SYSTEM"),
        providerMessageId: log.providerMessageId,
        attemptCount: log.attemptCount || 1,
        sentAt: log.sentAt,
        createdAt: log.createdAt,
        attemptedAt: log.attemptedAt || log.sentAt,
        acceptedAt: log.acceptedAt,
        deliveredAt: log.deliveredAt,
        failedAt: log.failedAt,
        errorCode: log.errorCode,
        errorDetails: log.sanitizedErrorMessage || log.errorDetails,
        idempotencyKey: log.idempotencyKey,
        relatedAppointment,
        bodyPreview: parsedMeta.body,
        titlePreview: parsedMeta.subject || log.subjectOrCategory || null,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao obter detalhes da mensagem:", error);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const parsed = messageIdSchema.safeParse((await context.params).id);
    if (!parsed.success) return NextResponse.json({ error: "Registro inválido." }, { status: 400 });
    const id = parsed.data;
    const log = await prisma.notificationDelivery.findUnique({ where: { id } });
    if (!log || log.channel !== "EMAIL" || isFakeOrSimulatedDeliveryLog(log)) {
      return NextResponse.json({ error: "Registro de e-mail não encontrado." }, { status: 404 });
    }

    await prisma.$transaction(async (db) => {
      const changed = await db.notificationDelivery.updateMany({
        where: { id, channel: "EMAIL", simulated: false, historyHiddenAt: null },
        data: { historyHiddenAt: new Date() },
      });
      if (changed.count === 0) return;
      await db.auditLog.create({
        data: {
          userId: admin.userId,
          userRole: "ADMIN",
          action: "EMAIL_LOG_REMOVED_FROM_HISTORY",
          resource: "NotificationDelivery",
          resourceId: id,
        },
      });
    });
    return NextResponse.json({ success: true, message: "E-mail removido do histórico." });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao remover e-mail do histórico:", error);
    return NextResponse.json({ error: "Não foi possível remover o e-mail do histórico." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getClinicEmailIdentity } from "@/lib/clinic-email";
import { sendEmailMessage } from "@/lib/integrations-email";
import { maskRecipient } from "@/lib/notifications";
import { isFakeOrSimulatedDeliveryLog } from "@/lib/message-logs-filter";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const emailSchema = z.string().trim().email();
const sendSchema = z.object({
  batchId: z.string().uuid(),
  patientIds: z.array(z.string().min(1).max(64)).min(1).max(3),
  subject: z.string().trim().min(1).max(160).refine((value) => !/[\r\n]/.test(value)),
  message: z.string().trim().min(1).max(6000),
});

const patientSelect = { id: true, fullName: true, email: true } as const;

function eligible(email: string | null): email is string {
  return email !== null && emailSchema.safeParse(email).success && !isFakeOrSimulatedDeliveryLog({ recipient: email });
}

function handleError(error: unknown) {
  if (error instanceof Error && ["UNAUTHORIZED", "FORBIDDEN"].includes(error.message)) {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }
  console.error("Falha no processamento de um envio de e-mails.");
  return NextResponse.json({ error: "Não foi possível processar o envio agora." }, { status: 500 });
}

export async function GET() {
  try {
    await requireAdmin();
    const [patients, identity] = await Promise.all([
      prisma.patient.findMany({ where: { isActive: true }, select: patientSelect }),
      getClinicEmailIdentity(),
    ]);
    const recipients = patients.filter((patient) => eligible(patient.email))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));
    return NextResponse.json({ recipients, ...identity }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (await isRestoreInProgress()) return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });

    const input = sendSchema.safeParse(await req.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: "Confira os destinatários, o assunto e a mensagem." }, { status: 400 });
    const { batchId, subject, message } = input.data;
    const ids = [...new Set(input.data.patientIds)];
    const [patients, settings, identity] = await Promise.all([
      prisma.patient.findMany({ where: { id: { in: ids }, isActive: true }, select: patientSelect }),
      prisma.systemSettings.findFirst(),
      getClinicEmailIdentity(),
    ]);
    const byId = new Map(patients.map((patient) => [patient.id, patient]));
    const results: Array<{ id: string; status: string; message?: string }> = [];

    for (const id of ids) {
      const patient = byId.get(id);
      if (!patient || !eligible(patient.email)) {
        results.push({ id, status: "SKIPPED", message: "Paciente inativo ou sem e-mail válido." });
        continue;
      }

      const personalize = (text: string) => text.replace(/\{(nome_paciente|nome_profissional|nome_consultorio)\}/g, (_, key: string) => ({
        nome_paciente: patient.fullName,
        nome_profissional: identity.professionalName,
        nome_consultorio: identity.clinicName,
      })[key] ?? "");
      const personalizedSubject = personalize(subject).replace(/[\r\n]+/g, " ");
      const personalizedMessage = personalize(message);
      const idempotencyKey = `bulk-email:${admin.userId}:${batchId}:${id}`;
      let log;
      try {
        log = await prisma.notificationDelivery.create({ data: {
          recipient: patient.email.trim(), maskedRecipient: maskRecipient(patient.email, "EMAIL"), recipientReference: id,
          channel: "EMAIL", templateType: "BULK_EMAIL", messageType: "BULK_EMAIL", status: "PROCESSING", simulated: false,
          subjectOrCategory: personalizedSubject, attemptedAt: new Date(), idempotencyKey,
          metadataJson: JSON.stringify({ subject: personalizedSubject, message: personalizedMessage }),
        } });
      } catch (error) {
        if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2002") throw error;
        const previous = await prisma.notificationDelivery.findUnique({ where: { idempotencyKey }, select: { status: true, sanitizedErrorMessage: true } });
        results.push({ id, status: previous?.status ?? "PROCESSING", message: previous?.sanitizedErrorMessage ?? undefined });
        continue;
      }

      const delivery = await sendEmailMessage(settings, {
        to: patient.email.trim(), subject: personalizedSubject, text: personalizedMessage,
        allowSandbox: false, senderName: identity.senderName,
      });
      const delivered = delivery.ok && !delivery.isSandboxRelay;
      const status = delivered ? "ACCEPTED" : "FAILED";
      const failure = delivered ? null : delivery.sanitizedErrorMessage || "O provedor não aceitou o envio.";
      const now = new Date();
      await prisma.$transaction([
        prisma.notificationDelivery.update({ where: { id: log.id }, data: {
          status, provider: delivery.provider, providerMessageId: delivery.providerMessageId,
          acceptedAt: delivered ? now : null, failedAt: delivered ? null : now,
          errorCode: delivered ? null : delivery.errorCode || "EMAIL_SEND_FAILED", sanitizedErrorMessage: failure,
        } }),
        prisma.auditLog.create({ data: {
          userId: admin.userId, userRole: "ADMIN", action: "BULK_EMAIL_SEND", resource: "NotificationDelivery", resourceId: log.id,
          details: JSON.stringify({ batchId, status }),
        } }),
      ]);
      results.push({ id, status, message: failure ?? undefined });
    }

    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

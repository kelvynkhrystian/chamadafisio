import { meetingInvitePath } from "@/lib/meeting-invite";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession, requireAuth } from "@/lib/auth";
import { createAtomicAppointment } from "@/lib/schedule";
import { allowsAutomaticConfirmation, isAppointmentPaymentOutstanding } from "@/lib/appointment-payment";
import type { PaymentMethod } from "@prisma/client";
import { dispatchNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { resolveAbsoluteMeetingUrl, resolveMeetingEntryHref } from "@/lib/utils";

const createAppointmentSchema = z.object({
  patientId: z.string().min(1, "Paciente é obrigatório"),
  serviceId: z.string().min(1, "Serviço é obrigatório"),
  packageId: z.string().optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  modality: z.enum(["PRESENTIAL", "ONLINE", "BOTH"]),
  status: z.enum(["PENDING_CONFIRMATION", "CONFIRMED"]).default("CONFIRMED"),
  isAdminOverride: z.boolean().default(false),
  holdToken: z.string().optional(),
  isFreeOneOff: z.boolean().default(false),
  paymentStatusChoice: z.enum(["PENDING", "PAID", "WAITING", "FREE"]).optional(),
  paymentMethod: z.string().optional().default("IN_PERSON"),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(req.url);

    const startDateStr = searchParams.get("startDate");
    const endDateStr = searchParams.get("endDate");
    const status = searchParams.get("status");
    const patientId = searchParams.get("patientId");

    const whereClause: Record<string, unknown> = {};

    // Se for paciente, restringe aos próprios agendamentos
    if (session.role === "PATIENT") {
      whereClause.patientId = session.userId;
    } else if (patientId) {
      whereClause.patientId = patientId;
    }

    if (startDateStr || endDateStr) {
      whereClause.startAt = {};
      if (startDateStr) {
        (whereClause.startAt as Record<string, Date>).gte = new Date(startDateStr);
      }
      if (endDateStr) {
        (whereClause.startAt as Record<string, Date>).lte = new Date(endDateStr);
      }
    }

    if (status) {
      whereClause.status = status === "PENDING_CONFIRMATION" ? { in: ["PENDING_CONFIRMATION", "CONFIRMED"] } : status;
    }

    const [appointments, site, profile] = await Promise.all([
      prisma.appointment.findMany({
        where: whereClause,
        include: {
          patient: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              email: true,
              isMinor: true,
            },
          },
          service: true,
          payment: true,
          videoMeeting: true,
        },
        orderBy: { startAt: "asc" },
      }),
      prisma.siteSettings.findUnique({ where: { id: "default" } }),
      prisma.professionalProfile.findUnique({ where: { id: "default" } }),
    ]);

    const rescheduleLogs =
      session.role === "ADMIN" && appointments.length > 0
        ? await prisma.auditLog.findMany({
            where: {
              resource: "Appointment",
              action: "APPOINTMENT_RESCHEDULED",
              resourceId: { in: appointments.map((a) => a.id) },
            },
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              resourceId: true,
              details: true,
              createdAt: true,
            },
          })
        : [];

    const rescheduleHistoryMap = new Map<
      string,
      Array<{
        id: string;
        createdAt: string;
        previousStartAt: string | null;
        previousEndAt: string | null;
        newStartAt: string | null;
        newEndAt: string | null;
        reason: string | null;
      }>
    >();

    for (const log of rescheduleLogs) {
      if (!log.resourceId) continue;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = log.details ? JSON.parse(log.details) : {};
      } catch {
        parsed = {};
      }
      const list = rescheduleHistoryMap.get(log.resourceId) || [];
      list.push({
        id: log.id,
        createdAt: log.createdAt.toISOString(),
        previousStartAt: typeof parsed.previousStartAt === "string" ? parsed.previousStartAt : null,
        previousEndAt: typeof parsed.previousEndAt === "string" ? parsed.previousEndAt : null,
        newStartAt: typeof parsed.newStartAt === "string" ? parsed.newStartAt : null,
        newEndAt: typeof parsed.newEndAt === "string" ? parsed.newEndAt : null,
        reason: typeof parsed.reason === "string" ? parsed.reason : null,
      });
      rescheduleHistoryMap.set(log.resourceId, list);
    }

    const enriched = await Promise.all(appointments.map(async (appt) => ({
      ...appt,
      status: !appt.publicRequest && appt.status === "CONFIRMED" && isAppointmentPaymentOutstanding(appt.payment)
        ? "PENDING_CONFIRMATION" : appt.status,
      // TASK 3: Para agendamentos presenciais, NUNCA expõe link de sala virtual
      meetingUrlSnapshot:
        appt.modality === "PRESENTIAL"
          ? null
          : resolveMeetingEntryHref(appt.meetingUrlSnapshot, appt.videoMeeting?.psiEntryToken),
      ...(session.role === "ADMIN"
        ? {
            rescheduleHistory: rescheduleHistoryMap.get(appt.id) || [],
            guestMeetingPath: appt.status === "CONFIRMED" && appt.modality === "ONLINE" && appt.videoMeeting?.psiEntryToken
              ? await meetingInvitePath(appt.videoMeeting.psiEntryToken)
              : null,
          }
        : {}),
      establishment: {
        name: site?.clinicName || "Chamada PSI",
        address: site?.address || null,
        professionalName: profile?.fullName || "Dr(a). Profissional PSI",
      },
    })));

    return NextResponse.json(status ? enriched.filter((appt) => appt.status === status) : enriched);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    console.error("Erro ao listar agendamentos:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const body = await req.json();
    const result = createAppointmentSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = result.data;

    // Se for paciente agendando diretamente, só pode agendar para si mesmo
    if (session.role === "PATIENT" && (data.patientId !== session.userId || data.isFreeOneOff ||
      data.paymentStatusChoice === "PAID" || data.paymentStatusChoice === "FREE" || data.packageId)) {
      return NextResponse.json({ error: "Operação não permitida." }, { status: 403 });
    }

    const startAt = new Date(data.startAt);
    const endAt = new Date(data.endAt);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || startAt >= endAt) {
      return NextResponse.json(
        { error: "Horário de início e término inválidos para o agendamento." },
        { status: 400 }
      );
    }

    const [service, patient, site, profile] = await Promise.all([
      prisma.service.findUnique({ where: { id: data.serviceId } }),
      prisma.patient.findUnique({ where: { id: data.patientId } }),
      prisma.siteSettings.findUnique({ where: { id: "default" } }),
      prisma.professionalProfile.findUnique({ where: { id: "default" } }),
    ]);
    if (!service || !patient) {
      return NextResponse.json({ error: "Serviço ou paciente não encontrado." }, { status: 404 });
    }

    const isFree = data.isFreeOneOff || data.paymentStatusChoice === "FREE" || service.isFree || service.priceCents === 0;
    const paymentChoice = isFree ? "FREE" : data.paymentStatusChoice ?? "PENDING";
    const amountCents = isFree ? 0 : service.priceCents;
    const paymentStatus = paymentChoice === "PAID" || isFree ? "APPROVED" : "PENDING";
    const methods: PaymentMethod[] = [
      "IN_PERSON", "PIX", "CREDIT_CARD", "WHATSAPP_ARRANGED", "MERCADO_PAGO", "PAGBANK", "INFINITEPAY", "ONLINE_SIMULATED",
    ];
    const method = paymentChoice === "WAITING" ? "WHATSAPP_ARRANGED" :
      paymentChoice === "PAID" ? methods.find((candidate) => candidate === data.paymentMethod) ?? "IN_PERSON" : "IN_PERSON";
    const status = isAppointmentPaymentOutstanding({ amountCents, status: paymentStatus }) ||
      (session.role === "PATIENT" && !allowsAutomaticConfirmation(service.confirmationPolicy))
      ? "PENDING_CONFIRMATION" : data.status;

    const appointment = await createAtomicAppointment({
      patientId: data.patientId,
      serviceId: data.serviceId,
      packageId: data.packageId,
      startAt,
      endAt,
      modality: data.modality,
      status,
      isAdminOverride: false,
      holdToken: data.holdToken,
      payment: {
        amountCents,
        status: paymentStatus,
        method,
        isSimulated: false,
        confirmedAt: paymentStatus === "APPROVED" ? new Date() : null,
        confirmedBy: paymentStatus === "APPROVED" ? session.userId : null,
      },
    });

    // Dispara notificações automáticas
    const patientName = patient?.fullName || "Paciente";
    const professionalName = profile?.fullName || "Profissional";
    const location =
      data.modality === "PRESENTIAL"
        ? site?.address || "Consultório Presencial"
        : "Sala de Teleconsulta Virtual";

    if (patient) {
      await dispatchNotification({
        recipientId: patient.id,
        recipientRole: "PATIENT",
        eventType: appointment.status === "CONFIRMED" ? "APPOINTMENT_CONFIRMED" : "APPOINTMENT_REGISTERED",
        targetUrl: "/paciente",
        relatedEntityType: "Appointment",
        relatedEntityId: appointment.id,
        vars: {
          patientName,
          professionalName,
          serviceName: service?.name || "Consulta",
          date: startAt,
          time: startAt,
          valueCents: service?.priceCents || 0,
          location,
          meetingLink:
            data.modality === "PRESENTIAL"
              ? ""
              : resolveAbsoluteMeetingUrl(appointment.meetingUrlSnapshot),
        },
        idempotencyKey: `appt-patient-${appointment.id}-${appointment.status}`,
      });
    }

    // Notificação ao Admin se agendado por paciente
    if (session.role === "PATIENT") {
      const admin = await prisma.adminAccount.findFirst();
      if (admin) {
        await dispatchNotification({
          recipientId: admin.id,
          recipientRole: "ADMIN",
          eventType: "ADMIN_NEW_APPOINTMENT",
          targetUrl: "/admin/agenda",
          relatedEntityType: "Appointment",
          relatedEntityId: appointment.id,
          vars: {
            patientName,
            serviceName: service?.name || "Consulta",
            date: startAt,
            time: startAt,
            valueCents: service?.priceCents || 0,
          },
          idempotencyKey: `appt-admin-${appointment.id}`,
        });
      }
    }

    const createdPayment = appointment.payment;
    if (createdPayment && paymentChoice === "PAID") {
      await dispatchNotification({
        recipientId: patient.id,
        recipientRole: "PATIENT",
        eventType: "PAYMENT_APPROVED",
        targetUrl: "/paciente/financeiro",
        relatedEntityType: "Payment",
        relatedEntityId: createdPayment.id,
        vars: {
          patientName,
          valueCents: amountCents,
        },
        idempotencyKey: `payment-approved-${createdPayment.id}`,
      });
    }

    return NextResponse.json(appointment, { status: 201 });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message.includes("CONFLITO_AGENDA") || error.message.includes("HORARIO_JA_OCUPADO"))
    ) {
      return NextResponse.json(
        { error: "Este horário já está ocupado ou reservado na agenda. Escolha outro horário disponível." },
        { status: 409 }
      );
    }
    console.error("Erro ao criar agendamento:", error);
    return NextResponse.json({ error: "Erro interno ao criar agendamento." }, { status: 500 });
  }
}

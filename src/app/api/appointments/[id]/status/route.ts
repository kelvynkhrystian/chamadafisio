import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { provisionVideoMeeting } from "@/lib/video-provider";
import { dispatchNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { isAppointmentPaymentOutstanding } from "@/lib/appointment-payment";

const unpaidAppointmentMessage = "Registre o recebimento no Financeiro antes de confirmar a consulta.";

const statusTransitionSchema = z.object({
  status: z.enum([
    "PENDING_CONFIRMATION",
    "CONFIRMED",
    "COMPLETED",
    "CANCELLED",
    "LATE_CANCELLED",
    "NO_SHOW",
  ]),
  reason: z.string().optional(),
  refundAction: z.enum(["RETAIN", "REFUND_FULL", "NONE"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const { id } = await params;
    const body = await req.json();
    const result = statusTransitionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { status: targetStatus, reason, refundAction } = result.data;

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        service: true,
        payment: true,
        patient: true,
        videoMeeting: true,
      },
    });

    if (!appointment) {
      return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
    }

    // Validação de permissões
    if (session.role === "PATIENT") {
      if (appointment.patientId !== session.userId) {
        return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
      }
      if (targetStatus !== "CANCELLED" && targetStatus !== "LATE_CANCELLED") {
        return NextResponse.json(
          { error: "Pacientes só possuem permissão para cancelar consultas." },
          { status: 403 }
        );
      }
    }
    if (targetStatus === "CONFIRMED" && !appointment.publicRequest && isAppointmentPaymentOutstanding(appointment.payment)) {
      return NextResponse.json({ error: unpaidAppointmentMessage }, { status: 409 });
    }

    const awaitingReview = appointment.publicRequest && appointment.status === "PENDING_CONFIRMATION";
    if (awaitingReview && !["CONFIRMED", "CANCELLED", "PENDING_CONFIRMATION"].includes(targetStatus)) {
      return NextResponse.json({ error: "Aceite ou recuse a solicitação antes de atualizar a consulta." }, { status: 409 });
    }

    const now = new Date();
    const cancellationNoticeDays = appointment.service.cancellationNoticeDays ?? 3;
    const noticeLimitMs = cancellationNoticeDays * 24 * 60 * 60 * 1000;
    const msUntilAppointment = appointment.startAt.getTime() - now.getTime();

    let finalStatus = targetStatus;
    let isLate = false;

    // Se o pedido for de cancelamento, calcula se é tardio
    if (targetStatus === "CANCELLED" || targetStatus === "LATE_CANCELLED") {
      if (!awaitingReview && msUntilAppointment < noticeLimitMs) {
        finalStatus = "LATE_CANCELLED";
        isLate = true;
      } else {
        finalStatus = "CANCELLED";
        isLate = false;
      }
    }

    // Atualiza o agendamento
    const updated = await prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.update({
        where: {
          id,
          status: appointment.status,
          ...(finalStatus === "CONFIRMED" && !appointment.publicRequest ? {
            OR: [
              { payment: { is: null } },
              { payment: { is: { status: "APPROVED" } } },
              { payment: { is: { amountCents: { lte: 0 } } } },
            ],
          } : {}),
        },
        data: {
          status: finalStatus,
          isLateCancellation: isLate,
          cancellationReason: reason || null,
          cancelledAt: finalStatus.includes("CANCELLED") ? now : null,
          cancelledBy: finalStatus.includes("CANCELLED") ? session.role : null,
          noShowRecordedAt: finalStatus === "NO_SHOW" ? now : null,
          noShowHandled: finalStatus === "NO_SHOW" ? true : false,
        },
      });

      if (appointment.publicRequest && appointment.status === "PENDING_CONFIRMATION" && finalStatus === "CONFIRMED" && appointment.modality === "ONLINE" && !appointment.meetingUrlSnapshot) {
        await provisionVideoMeeting({
          tx, appointmentId: id, patientName: appointment.patient.fullName,
          serviceName: appointment.service.name, startAt: appointment.startAt, endAt: appointment.endAt,
        });
      }

      // Se for cancelamento e houver ação de estorno (exclusivo para ADMIN em pagamento aprovado)
      if (
        session.role === "ADMIN" &&
        appointment.payment &&
        appointment.payment.status === "APPROVED" &&
        refundAction === "REFUND_FULL"
      ) {
        await tx.refund.create({
          data: {
            paymentId: appointment.payment.id,
            amountCents: appointment.payment.amountCents,
            reason: reason || "Estorno por cancelamento da consulta",
            refundedBy: session.role,
          },
        });

        await tx.payment.update({
          where: { id: appointment.payment.id },
          data: { status: "REFUNDED" },
        });
      } else if (
        finalStatus.includes("CANCELLED") &&
        appointment.payment &&
        appointment.payment.status === "PENDING"
      ) {
        // Se a consulta foi cancelada e a fatura ainda estava pendente, cancela a fatura automaticamente
        await tx.payment.update({
          where: { id: appointment.payment.id },
          data: { status: "CANCELLED", gatewayStatus: "CANCELLED" },
        });
      }

      // Registro de Auditoria
      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action: `APPOINTMENT_STATUS_CHANGED_TO_${finalStatus}`,
          resource: "Appointment",
          resourceId: id,
          details: JSON.stringify({
            previousStatus: appointment.status,
            newStatus: finalStatus,
            isLate,
            reason,
            refundAction,
          }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });

      return appt;
    });

    // Dispara notificações de eventos
    const patientName = appointment.patient.fullName;
    const serviceName = appointment.service.name;

    if (finalStatus.includes("CANCELLED")) {
      // Se a consulta possui evento associado no Google Calendar, remove-o
      if (appointment.videoMeeting?.calendarEventId) {
        try {
          const { deleteGoogleMeetConference } = await import("@/lib/google-calendar");
          await deleteGoogleMeetConference(appointment.videoMeeting.calendarEventId);
        } catch (calErr) {
          console.warn("[Google Calendar] Aviso ao remover evento cancelado da agenda:", calErr);
        }
      }

      // 1. Notifica o paciente
      await dispatchNotification({
        recipientId: appointment.patientId,
        recipientRole: "PATIENT",
        eventType: "APPOINTMENT_CANCELLED",
        targetUrl: "/paciente",
        relatedEntityType: "Appointment",
        relatedEntityId: appointment.id,
        vars: {
          patientName,
          serviceName,
          date: appointment.startAt,
          time: appointment.startAt,
        },
      });

      // 2. Se cancelado pelo paciente, notifica o profissional
      if (session.role === "PATIENT") {
        const admin = await prisma.adminAccount.findFirst();
        if (admin) {
          await dispatchNotification({
            recipientId: admin.id,
            recipientRole: "ADMIN",
            eventType: isLate ? "ADMIN_LATE_CANCELLATION" : "ADMIN_APPOINTMENT_CANCELLED",
            targetUrl: "/admin/agenda",
            relatedEntityType: "Appointment",
            relatedEntityId: appointment.id,
            vars: {
              patientName,
              serviceName,
              date: appointment.startAt,
              time: appointment.startAt,
            },
          });
        }
      }
    } else if (finalStatus === "CONFIRMED") {
      await dispatchNotification({
        recipientId: appointment.patientId,
        recipientRole: "PATIENT",
        eventType: "APPOINTMENT_CONFIRMED",
        targetUrl: "/paciente",
        relatedEntityType: "Appointment",
        relatedEntityId: appointment.id,
        vars: {
          patientName,
          serviceName,
          date: appointment.startAt,
          time: appointment.startAt,
          valueCents: appointment.service.priceCents,
        },
      });
    }

    if (refundAction === "REFUND_FULL") {
      await dispatchNotification({
        recipientId: appointment.patientId,
        recipientRole: "PATIENT",
        eventType: "PAYMENT_REFUNDED",
        targetUrl: "/paciente/financeiro",
        relatedEntityType: "Payment",
        relatedEntityId: appointment.payment?.id,
        vars: {
          patientName,
          valueCents: appointment.payment?.amountCents || 0,
        },
      });
    }

    return NextResponse.json({
      success: true,
      appointment: updated,
      isLateCancellation: isLate,
      noticeDaysRequired: cancellationNoticeDays,
    });
  } catch (error: unknown) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return NextResponse.json({ error: "A consulta ou o pagamento mudou. Atualize a agenda e tente novamente." }, { status: 409 });
    }
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }
    console.error("Erro na transição de status:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { dispatchNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const cancelInvoiceSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const { id } = await params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = cancelInvoiceSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para cancelamento.", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        patient: true,
        appointment: {
          include: {
            service: true,
            videoMeeting: true,
          },
        },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "Fatura não encontrada." }, { status: 404 });
    }

    if (session.role === "PATIENT" && payment.patientId !== session.userId) {
      return NextResponse.json({ error: "Acesso não autorizado a esta fatura." }, { status: 403 });
    }

    if (payment.status !== "PENDING") {
      return NextResponse.json(
        {
          error:
            "Apenas faturas em aberto podem ser canceladas. Pagamentos já confirmados devem ser estornados pelo profissional.",
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const reasonText =
      parsed.data.reason ||
      (session.role === "PATIENT"
        ? "Cancelado pelo paciente a partir das faturas em aberto"
        : "Cancelado pelo profissional no painel financeiro");

    const canCancelAppointment =
      Boolean(payment.appointment) &&
      (payment.appointment!.status === "PENDING_CONFIRMATION" ||
        payment.appointment!.status === "CONFIRMED");

    let isLateCancellation = false;
    let finalAppointmentStatus: "CANCELLED" | "LATE_CANCELLED" | null = null;

    if (canCancelAppointment && payment.appointment) {
      const noticeDays = payment.appointment.service.cancellationNoticeDays ?? 3;
      const noticeLimitMs = noticeDays * 24 * 60 * 60 * 1000;
      const msUntilAppointment = payment.appointment.startAt.getTime() - now.getTime();
      if (msUntilAppointment < noticeLimitMs) {
        isLateCancellation = true;
        finalAppointmentStatus = "LATE_CANCELLED";
      } else {
        finalAppointmentStatus = "CANCELLED";
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "CANCELLED",
          gatewayStatus: "CANCELLED",
        },
      });

      if (canCancelAppointment && payment.appointment && finalAppointmentStatus) {
        await tx.appointment.update({
          where: { id: payment.appointment.id },
          data: {
            status: finalAppointmentStatus,
            isLateCancellation,
            cancellationReason: reasonText,
            cancelledAt: now,
            cancelledBy: session.role,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action:
            session.role === "PATIENT"
              ? "PAYMENT_CANCELLED_BY_PATIENT"
              : "PAYMENT_CANCELLED_BY_ADMIN",
          resource: "Payment",
          resourceId: payment.id,
          details: JSON.stringify({
            appointmentId: payment.appointmentId,
            appointmentCancelled: canCancelAppointment,
            finalAppointmentStatus,
            reason: reasonText,
          }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });
    });

    if (canCancelAppointment && payment.appointment) {
      if (payment.appointment.videoMeeting?.calendarEventId) {
        try {
          const { deleteGoogleMeetConference } = await import("@/lib/google-calendar");
          await deleteGoogleMeetConference(payment.appointment.videoMeeting.calendarEventId);
        } catch (calErr) {
          console.warn("[Google Calendar] Aviso ao remover evento de fatura cancelada:", calErr);
        }
      }

      const patientName = payment.patient.fullName;
      const serviceName = payment.appointment.service.name;

      await dispatchNotification({
        recipientId: payment.patientId,
        recipientRole: "PATIENT",
        eventType: "APPOINTMENT_CANCELLED",
        targetUrl: "/paciente/financeiro",
        relatedEntityType: "Appointment",
        relatedEntityId: payment.appointment.id,
        vars: {
          patientName,
          serviceName,
          date: payment.appointment.startAt,
          time: payment.appointment.startAt,
        },
      });

      if (session.role === "PATIENT") {
        const admin = await prisma.adminAccount.findFirst();
        if (admin) {
          await dispatchNotification({
            recipientId: admin.id,
            recipientRole: "ADMIN",
            eventType: isLateCancellation
              ? "ADMIN_LATE_CANCELLATION"
              : "ADMIN_APPOINTMENT_CANCELLED",
            targetUrl: "/admin/agenda",
            relatedEntityType: "Appointment",
            relatedEntityId: payment.appointment.id,
            vars: {
              patientName,
              serviceName,
              date: payment.appointment.startAt,
              time: payment.appointment.startAt,
            },
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      paymentId: payment.id,
      appointmentCancelled: canCancelAppointment,
      isLateCancellation,
      message: canCancelAppointment
        ? "Fatura e agendamento cancelados com sucesso. O horário foi liberado na agenda."
        : "Fatura cancelada com sucesso.",
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });
    }
    console.error("Erro ao cancelar fatura:", error);
    return NextResponse.json(
      { error: "Erro interno ao cancelar fatura." },
      { status: 500 }
    );
  }
}

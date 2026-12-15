import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createAtomicAppointment } from "@/lib/schedule";
import { dispatchNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { patientContactFields } from "@/lib/patient-contact";

const bookingRequestSchema = z.object({
  holdToken: z.string().min(8).max(128),
  modality: z.enum(["PRESENTIAL", "ONLINE"]),
  fullName: z.string().trim().min(1, "Informe o nome do paciente.").max(160),
  ...patientContactFields,
  guardian: z.object({
    fullName: z.string().trim().min(3).max(160),
    cpf: z.string().max(18).transform((value) => value.replace(/\D/g, "")).pipe(z.string().length(11)),
    phone: z.string().trim().min(8).max(32),
  }).optional(),
});

export async function POST(req: NextRequest) {
  try {
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const result = bookingRequestSchema.safeParse(await req.json().catch(() => null));
    if (!result.success) {
      return NextResponse.json({ error: "Revise os dados do paciente e do responsável, se informado." }, { status: 400 });
    }
    const { holdToken, modality, fullName, email, phone, guardian } = result.data;
    const hold = await prisma.appointmentHold.findFirst({
      where: {
        holdToken, reason: "BOOKING_DRAFT", packageId: null, patientId: null,
        expiresAt: { gt: new Date() }, startAt: { gt: new Date() },
      },
      include: { service: true },
    });
    if (!hold) {
      return NextResponse.json({ error: "A reserva expirou. Escolha o horário novamente." }, { status: 410 });
    }
    if (!hold.service.isActive || (hold.service.modality !== "BOTH" && hold.service.modality !== modality)) {
      return NextResponse.json({ error: "O serviço ou a modalidade selecionada ficou indisponível." }, { status: 409 });
    }

    const appointment = await createAtomicAppointment({
      guest: {
        fullName,
        email: email || null,
        phone: phone || "",
        isMinor: Boolean(guardian),
        guardians: guardian ? { create: { ...guardian, email: "", relationship: "Responsável legal" } } : undefined,
      },
      serviceId: hold.serviceId,
      startAt: hold.startAt,
      endAt: hold.endAt,
      modality,
      status: "PENDING_CONFIRMATION",
      holdToken,
    });

    const admin = await prisma.adminAccount.findFirst({ select: { id: true } }).catch(() => null);
    if (admin) {
      await dispatchNotification({
        recipientId: admin.id,
        recipientRole: "ADMIN",
        eventType: "ADMIN_NEW_APPOINTMENT",
        targetUrl: "/admin/agenda",
        relatedEntityType: "Appointment",
        relatedEntityId: appointment.id,
        vars: { patientName: fullName, serviceName: hold.service.name, date: hold.startAt, time: hold.startAt },
        idempotencyKey: `booking-admin-${appointment.id}`,
      }).catch(() => {});
    }
    return NextResponse.json({ success: true, reference: appointment.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "RESERVA_EXPIRADA") {
      return NextResponse.json({ error: "A reserva expirou. Escolha o horário novamente." }, { status: 410 });
    }
    if (error instanceof Error && (error.message === "HORARIO_JA_OCUPADO" || ("code" in error && error.code === "P2034"))) {
      return NextResponse.json({ error: "O horário ficou indisponível. Escolha outro horário." }, { status: 409 });
    }
    console.error("Erro ao registrar solicitação de agendamento:", error);
    return NextResponse.json({ error: "Não foi possível enviar a solicitação. Tente novamente." }, { status: 500 });
  }
}

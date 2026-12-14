import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { provisionVideoMeeting } from "@/lib/video-provider";
import { dispatchNotification } from "@/lib/notifications";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const pkg = await prisma.appointmentPackage.findUnique({
      where: { id },
      include: {
        holds: { include: { service: true } },
        payment: true,
        patient: true,
      },
    });

    if (!pkg) {
      return NextResponse.json({ error: "Pacote não encontrado." }, { status: 404 });
    }

    if (session.role === "PATIENT" && pkg.patientId !== session.userId) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }

    if (pkg.status !== "PROPOSED") {
      return NextResponse.json(
        { error: `Este pacote já se encontra com status '${pkg.status}'.` },
        { status: 400 }
      );
    }

    if (pkg.expiresAt && pkg.expiresAt < new Date()) {
      await prisma.appointmentPackage.update({
        where: { id },
        data: { status: "EXPIRED" },
      });
      // Libera holds
      await prisma.appointmentHold.deleteMany({ where: { packageId: id } });
      return NextResponse.json(
        { error: "A proposta deste pacote expirou. Entre em contato com o consultório." },
        { status: 410 }
      );
    }

    // Transação atômica "tudo ou nada" com trava otimista contra duplo clique
    await prisma.$transaction(async (tx) => {
      const claim = await tx.appointmentPackage.updateMany({
        where: { id, status: "PROPOSED" },
        data: {
          status: "ACCEPTED",
          acceptedAt: new Date(),
        },
      });
      if (claim.count !== 1) {
        throw new Error("PACKAGE_ALREADY_PROCESSED");
      }

      // 1. Converte cada hold em consulta confirmada
      for (const hold of pkg.holds) {
        const appt = await tx.appointment.create({
          data: {
            patientId: pkg.patientId,
            serviceId: hold.serviceId,
            packageId: pkg.id,
            startAt: hold.startAt,
            endAt: hold.endAt,
            modality: hold.service.modality,
            status: "CONFIRMED",
          },
        });

        // Se for online, gera sala de teleconsulta com o provedor ativo exclusivo
        if (hold.service.modality === "ONLINE" || hold.service.modality === "BOTH") {
          const patient = await tx.patient.findUnique({ where: { id: appt.patientId } });
          await provisionVideoMeeting({
            tx,
            appointmentId: appt.id,
            patientName: patient?.fullName || "Paciente",
            serviceName: hold.service.name || "Consulta de Pacote",
            startAt: appt.startAt,
            endAt: appt.endAt,
          });
        }
      }

      // 2. Atualiza pagamento para APPROVED (simulador online)
      if (pkg.payment) {
        await tx.payment.update({
          where: { id: pkg.payment.id },
          data: {
            status: "APPROVED",
            confirmedAt: new Date(),
            confirmedBy: "SIMULATOR_PACKAGE_ACCEPT",
          },
        });
      }

      // 3. Remove holds vinculados
      await tx.appointmentHold.deleteMany({
        where: { packageId: id },
      });

      // Auditoria
      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action: "PACKAGE_ACCEPTED",
          resource: "AppointmentPackage",
          resourceId: id,
          details: JSON.stringify({ slotsConfirmed: pkg.holds.length }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });
    });

    // Notificações
    const patientName = pkg.patient.fullName;

    // 1. Paciente
    await dispatchNotification({
      recipientId: pkg.patientId,
      recipientRole: "PATIENT",
      eventType: "PACKAGE_CONFIRMED",
      targetUrl: "/paciente",
      relatedEntityType: "AppointmentPackage",
      relatedEntityId: pkg.id,
      vars: {
        patientName,
        valueCents: pkg.totalPriceCents,
      },
    });

    // 2. Administrador
    const admin = await prisma.adminAccount.findFirst();
    if (admin) {
      await dispatchNotification({
        recipientId: admin.id,
        recipientRole: "ADMIN",
        eventType: "ADMIN_PACKAGE_ACCEPTED",
        targetUrl: "/admin/pacotes",
        relatedEntityType: "AppointmentPackage",
        relatedEntityId: pkg.id,
        vars: {
          patientName,
          valueCents: pkg.totalPriceCents,
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: "Proposta de pacote aceita com sucesso! Todas as sessões foram confirmadas na agenda.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    if (error instanceof Error && error.message === "PACKAGE_ALREADY_PROCESSED") {
      return NextResponse.json(
        { error: "Esta proposta de pacote já foi processada anteriormente." },
        { status: 409 }
      );
    }
    console.error("Erro ao aceitar pacote:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

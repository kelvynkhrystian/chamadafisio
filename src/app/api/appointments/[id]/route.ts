import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;

    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "ID do agendamento inválido." }, { status: 400 });
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        payment: true,
        clinicalRecord: { select: { id: true } },
        patient: { select: { id: true, fullName: true } },
        service: { select: { name: true } },
      },
    });

    if (!appointment) {
      return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // Preserva prontuário clínico por exigência ética/CFP (apenas desvincula)
      if (appointment.clinicalRecord) {
        await tx.clinicalRecord.update({
          where: { id: appointment.clinicalRecord.id },
          data: { appointmentId: null },
        });
      }

      // Pagamento vinculado: remove cobranças pendentes/canceladas avulsas; preserva histórico pago/estornado
      if (appointment.payment) {
        const isRemovableUnpaid =
          !appointment.payment.packageId &&
          ["PENDING", "CANCELLED", "EXPIRED", "FAILED"].includes(appointment.payment.status);

        if (isRemovableUnpaid) {
          await tx.payment.delete({ where: { id: appointment.payment.id } });
        } else {
          await tx.payment.update({
            where: { id: appointment.payment.id },
            data: { appointmentId: null },
          });
        }
      }

      // Exclui o agendamento (VideoMeeting é removido em cascata)
      await tx.appointment.delete({ where: { id: appointment.id } });

      // Auditoria obrigatória da exclusão administrativa
      await tx.auditLog.create({
        data: {
          userId: admin.userId,
          userRole: "ADMIN",
          action: "APPOINTMENT_DELETED",
          resource: "Appointment",
          resourceId: appointment.id,
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
          details: JSON.stringify({
            patientId: appointment.patientId,
            serviceName: appointment.service?.name || null,
            startAt: appointment.startAt.toISOString(),
            previousStatus: appointment.status,
            hadPaidPaymentPreserved:
              Boolean(appointment.payment) &&
              !["PENDING", "CANCELLED", "EXPIRED", "FAILED"].includes(
                appointment.payment?.status || ""
              ),
          }),
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Agendamento apagado com sucesso.",
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json(
        { error: "Acesso restrito ao administrador." },
        { status: 403 }
      );
    }
    console.error("Erro ao apagar agendamento:", error);
    return NextResponse.json(
      { error: "Erro interno ao apagar o agendamento." },
      { status: 500 }
    );
  }
}

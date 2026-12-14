import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const deletePackageSchema = z.object({
  cancelFutureAppointments: z.boolean().optional().default(false),
});

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await requireAdmin();

    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const { id } = await params;
    if (!id || id.trim().length === 0) {
      return NextResponse.json({ error: "Identificador do pacote inválido." }, { status: 400 });
    }

    let rawBody: unknown = {};
    try {
      const text = await req.text();
      if (text.trim()) {
        rawBody = JSON.parse(text);
      }
    } catch {
      return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
    }

    const parsed = deletePackageSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetros inválidos para exclusão do pacote." },
        { status: 400 }
      );
    }

    const { cancelFutureAppointments } = parsed.data;
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    const existing = await prisma.appointmentPackage.findUnique({
      where: { id },
      include: {
        holds: { select: { id: true } },
        appointments: {
          select: { id: true, startAt: true, status: true },
        },
        payment: { select: { id: true, status: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Pacote não encontrado." }, { status: 404 });
    }

    const now = new Date();
    const futureActiveAppointmentIds = existing.appointments
      .filter(
        (a) =>
          new Date(a.startAt) > now &&
          a.status !== "CANCELLED" &&
          a.status !== "LATE_CANCELLED" &&
          a.status !== "COMPLETED"
      )
      .map((a) => a.id);

    const summary = await prisma.$transaction(async (tx) => {
      // 1. Libera imediatamente todas as reservas temporárias vinculadas ao pacote
      const freedHoldsRes = await tx.appointmentHold.deleteMany({
        where: { packageId: id },
      });

      // 2. Opcionalmente cancela agendamentos futuros ativos; caso contrário apenas desvincula do pacote
      let cancelledAppointments = 0;
      if (cancelFutureAppointments && futureActiveAppointmentIds.length > 0) {
        const cancelledRes = await tx.appointment.updateMany({
          where: { id: { in: futureActiveAppointmentIds } },
          data: {
            status: "CANCELLED",
            cancelledAt: now,
            cancelledBy: "ADMIN",
            cancellationReason: "Pacote excluído pela administração",
            packageId: null,
          },
        });
        cancelledAppointments = cancelledRes.count;
      }

      await tx.appointment.updateMany({
        where: { packageId: id },
        data: { packageId: null },
      });

      // 3. Cancela cobrança pendente vinculada e preserva histórico financeiro já aprovado
      if (existing.payment) {
        await tx.payment.update({
          where: { id: existing.payment.id },
          data: {
            packageId: null,
            ...(existing.payment.status === "PENDING" ? { status: "CANCELLED" } : {}),
          },
        });
      }

      // 4. Exclui o registro do pacote
      await tx.appointmentPackage.delete({
        where: { id },
      });

      // 5. Registra auditoria administrativa
      await tx.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: "ADMIN",
          action: "PACKAGE_DELETED",
          resource: "AppointmentPackage",
          resourceId: id,
          details: JSON.stringify({
            previousStatus: existing.status,
            freedHolds: freedHoldsRes.count,
            cancelledFutureAppointments: cancelledAppointments,
          }),
          ipAddress: clientIp,
        },
      });

      return {
        freedHolds: freedHoldsRes.count,
        cancelledAppointments,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Pacote excluído com sucesso.",
      ...summary,
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      if (error.message === "UNAUTHORIZED") {
        return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
      }
      if (error.message === "FORBIDDEN") {
        return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
      }
    }
    console.error("Erro ao excluir pacote:", error);
    return NextResponse.json(
      { error: "Erro interno ao excluir o pacote." },
      { status: 500 }
    );
  }
}

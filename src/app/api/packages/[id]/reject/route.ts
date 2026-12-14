import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const pkg = await prisma.appointmentPackage.findUnique({
      where: { id },
    });

    if (!pkg) {
      return NextResponse.json({ error: "Pacote não encontrado." }, { status: 404 });
    }

    if (session.role === "PATIENT" && pkg.patientId !== session.userId) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }

    if (pkg.status !== "PROPOSED") {
      return NextResponse.json(
        { error: "Apenas propostas de pacote pendentes podem ser recusadas." },
        { status: 409 }
      );
    }

    // Transação atômica para rejeitar (com trava otimista) e liberar holds
    await prisma.$transaction(async (tx) => {
      const claim = await tx.appointmentPackage.updateMany({
        where: { id, status: "PROPOSED" },
        data: {
          status: "REJECTED",
          rejectedAt: new Date(),
        },
      });
      if (claim.count !== 1) {
        throw new Error("PACKAGE_ALREADY_PROCESSED");
      }

      // Libera horários imediatamente
      await tx.appointmentHold.deleteMany({
        where: { packageId: id },
      });

      // Cancela pagamento pendente
      await tx.payment.updateMany({
        where: { packageId: id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });

      // Auditoria
      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action: "PACKAGE_REJECTED",
          resource: "AppointmentPackage",
          resourceId: id,
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Proposta de pacote recusada. Os horários foram liberados na agenda.",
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
    console.error("Erro ao recusar pacote:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

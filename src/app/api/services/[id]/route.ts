import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const serviceUpdateSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  priceCents: z.number().int().min(0).optional(),
  isFree: z.boolean().optional(),
  durationMinutes: z.number().int().min(15).optional(),
  bufferMinutes: z.number().int().min(0).optional(),
  modality: z.enum(["PRESENTIAL", "ONLINE", "BOTH"]).optional(),
  confirmationPolicy: z.enum(["AUTOMATIC", "UPON_PAYMENT", "MANUAL_ADMIN", "PAYMENT_AND_ADMIN"]).optional(),
  cancellationNoticeDays: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const service = await prisma.service.findUnique({
      where: { id },
    });

    if (!service) {
      return NextResponse.json({ error: "Serviço não encontrado." }, { status: 404 });
    }

    return NextResponse.json(service);
  } catch (error) {
    console.error("Erro ao buscar serviço:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const result = serviceUpdateSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await prisma.service.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Serviço não encontrado." }, { status: 404 });
    }

    const data = result.data;
    if (data.isFree) {
      data.priceCents = 0;
    }

    const updated = await prisma.service.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao atualizar serviço:", error);
    return NextResponse.json({ error: "Erro ao atualizar serviço." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const { id } = await params;
    const mode = req.nextUrl.searchParams.get("mode");

    const existing = await prisma.service.findUnique({
      where: { id },
      include: {
        _count: {
          select: { appointments: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Serviço não encontrado." }, { status: 404 });
    }

    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    if (mode === "deactivate") {
      const deactivated = await prisma.service.update({
        where: { id },
        data: { isActive: false },
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.userId,
          userRole: "ADMIN",
          action: "DEACTIVATE_SERVICE",
          resource: "Service",
          resourceId: id,
          ipAddress: clientIp,
          details: JSON.stringify({ name: existing.name }),
        },
      });

      return NextResponse.json({ success: true, mode: "deactivated", service: deactivated });
    }

    if (existing._count.appointments > 0) {
      const count = existing._count.appointments;
      return NextResponse.json(
        {
          error: `Este serviço possui ${count} ${
            count === 1 ? "agendamento vinculado" : "agendamentos vinculados"
          } no histórico e não pode ser apagado permanentemente para preservar registros clínicos e financeiros. Desative-o para ocultá-lo do site.`,
          canDelete: false,
          appointmentsCount: count,
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.appointmentHold.deleteMany({ where: { serviceId: id } });
      await tx.service.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          userId: admin.userId,
          userRole: "ADMIN",
          action: "DELETE_SERVICE",
          resource: "Service",
          resourceId: id,
          ipAddress: clientIp,
          details: JSON.stringify({ name: existing.name }),
        },
      });
    });

    return NextResponse.json({ success: true, mode: "deleted", deletedId: id });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao excluir serviço:", error);
    return NextResponse.json({ error: "Erro ao excluir serviço." }, { status: 500 });
  }
}

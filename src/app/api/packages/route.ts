import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireAdmin } from "@/lib/auth";
import { intervalsOverlap } from "@/lib/schedule";
import { dispatchNotification } from "@/lib/notifications";

const createPackageSchema = z.object({
  patientId: z.string().min(1, "Paciente é obrigatório"),
  title: z.string().min(2, "Título do pacote é obrigatório"),
  description: z.string().optional(),
  totalPriceCents: z.number().int().min(0),
  serviceId: z.string().min(1, "Serviço base é obrigatório"),
  expiresInDays: z.number().int().min(1).default(2), // expira proposta em 48h por padrão
  slots: z
    .array(
      z.object({
        startAt: z.string().datetime(),
        endAt: z.string().datetime(),
        modality: z.enum(["PRESENTIAL", "ONLINE", "BOTH"]).default("ONLINE"),
      })
    )
    .min(1, "O pacote deve conter no mínimo 1 horário pré-definido"),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const where: Record<string, unknown> = {};

    if (session.role === "PATIENT") {
      where.patientId = session.userId;
    }

    const packages = await prisma.appointmentPackage.findMany({
      where,
      include: {
        patient: { select: { fullName: true, email: true, phone: true } },
        appointments: {
          include: { service: true },
          orderBy: { startAt: "asc" },
        },
        holds: true,
        payment: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(packages);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    console.error("Erro ao buscar pacotes:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    const body = await req.json();
    const result = createPackageSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = result.data;
    const expiresAt = new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000);

    // Validação e criação atômica em transação
    const createdPackage = await prisma.$transaction(async (tx) => {
      // 1. Verifica sobreposição interna entre horários do próprio pacote e conflitos na agenda
      const parsedIntervals = data.slots.map((slot) => ({
        rawStartAt: slot.startAt,
        start: new Date(slot.startAt),
        end: new Date(slot.endAt),
      }));

      for (let i = 0; i < parsedIntervals.length; i++) {
        for (let j = i + 1; j < parsedIntervals.length; j++) {
          if (
            intervalsOverlap(
              parsedIntervals[i].start,
              parsedIntervals[i].end,
              parsedIntervals[j].start,
              parsedIntervals[j].end
            )
          ) {
            throw new Error(`HORARIO_DUPLICADO_${parsedIntervals[j].rawStartAt}`);
          }
        }
      }

      const now = new Date();
      for (const item of parsedIntervals) {
        const conflictingAppt = await tx.appointment.findFirst({
          where: {
            status: { notIn: ["CANCELLED", "LATE_CANCELLED"] },
            startAt: { lt: item.end },
            endAt: { gt: item.start },
          },
        });

        if (conflictingAppt) {
          throw new Error(`HORARIO_COLIDE_${item.rawStartAt}`);
        }

        const conflictingHold = await tx.appointmentHold.findFirst({
          where: {
            expiresAt: { gt: now },
            startAt: { lt: item.end },
            endAt: { gt: item.start },
          },
        });

        if (conflictingHold) {
          throw new Error(`HORARIO_COLIDE_${item.rawStartAt}`);
        }
      }

      // 2. Cria o registro do pacote
      const pkg = await tx.appointmentPackage.create({
        data: {
          patientId: data.patientId,
          title: data.title,
          description: data.description,
          totalPriceCents: data.totalPriceCents,
          status: "PROPOSED",
          expiresAt,
        },
      });

      // 3. Cria holds temporários vinculados ao pacote para proteger a agenda
      for (const slot of data.slots) {
        const token = crypto.randomBytes(16).toString("hex");
        await tx.appointmentHold.create({
          data: {
            holdToken: token,
            patientId: data.patientId,
            serviceId: data.serviceId,
            packageId: pkg.id,
            startAt: new Date(slot.startAt),
            endAt: new Date(slot.endAt),
            expiresAt,
            reason: "PACKAGE_PROPOSAL",
          },
        });
      }

      // 4. Cria registro de pagamento pendente
      await tx.payment.create({
        data: {
          packageId: pkg.id,
          patientId: data.patientId,
          amountCents: data.totalPriceCents,
          status: "PENDING",
          method: "ONLINE_SIMULATED",
          isSimulated: true,
        },
      });

      // Auditoria
      await tx.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: "ADMIN",
          action: "PACKAGE_PROPOSED",
          resource: "AppointmentPackage",
          resourceId: pkg.id,
          details: JSON.stringify({
            title: pkg.title,
            slotsCount: data.slots.length,
            totalPriceCents: pkg.totalPriceCents,
          }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });

      return pkg;
    });

    const patient = await prisma.patient.findUnique({ where: { id: data.patientId } });
    if (patient) {
      await dispatchNotification({
        recipientId: patient.id,
        recipientRole: "PATIENT",
        eventType: "PACKAGE_AWAITING_ACCEPTANCE",
        targetUrl: "/paciente/financeiro",
        relatedEntityType: "AppointmentPackage",
        relatedEntityId: createdPackage.id,
        vars: {
          patientName: patient.fullName,
          valueCents: data.totalPriceCents,
        },
        idempotencyKey: `pkg-proposed-${createdPackage.id}`,
      });
    }

    return NextResponse.json(createdPackage, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    if (error instanceof Error && error.message.startsWith("HORARIO_DUPLICADO")) {
      return NextResponse.json(
        { error: "Há horários duplicados ou sobrepostos dentro do mesmo pacote. Escolha horários distintos." },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message.startsWith("HORARIO_COLIDE")) {
      return NextResponse.json(
        { error: "Um ou mais horários selecionados já estão ocupados ou reservados na agenda." },
        { status: 409 }
      );
    }
    console.error("Erro ao criar pacote:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

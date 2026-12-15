import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { toLocalDateString } from "@/lib/utils";
import { createAtomicHold, getAvailableSlotsForDate } from "@/lib/schedule";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { checkRateLimit } from "@/lib/rate-limit";

const draftHoldSchema = z.object({
  serviceId: z.string().min(1),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  holdToken: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "127.0.0.1";

    // Rate Limiting anti-slot-hoarding: máximo de 15 reservas preliminares por 10 minutos por IP
    const rateCheck = checkRateLimit("booking-hold", clientIp, { windowMs: 10 * 60 * 1000, max: 15 });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Limite de reservas preliminares excedido temporariamente. Aguarde alguns minutos." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds) } }
      );
    }

    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const body = await req.json().catch(() => null);
    const result = draftHoldSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { serviceId, startAt, endAt, holdToken } = result.data;

    const start = new Date(startAt);
    const end = new Date(endAt);
    const settings = await prisma.systemSettings.findUnique({ where: { id: "default" }, select: { timezone: true } });
    const timezone = settings?.timezone || "America/Sao_Paulo";
    const slots = await getAvailableSlotsForDate({
      dateStr: toLocalDateString(start, timezone), serviceId, timezone, excludeHoldToken: holdToken,
    });
    if (!slots.some((slot) => slot.available && slot.startAt === start.toISOString() && slot.endAt === end.toISOString())) {
      return NextResponse.json({ error: "Este horário não está mais disponível. Escolha outro horário." }, { status: 409 });
    }

    const hold = await createAtomicHold({
      serviceId,
      startAt: start,
      endAt: end,
      holdToken,
      holdExpiryMinutes: 15,
      reason: "BOOKING_DRAFT",
    });

    return NextResponse.json({
      success: true,
      holdToken: hold.holdToken,
      expiresAt: hold.expiresAt,
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      if (error.message === "HORARIO_INVALIDO" || error.message === "SERVICO_INATIVO_OU_INEXISTENTE") {
        return NextResponse.json({ error: "Este horário ou serviço não está mais disponível. Escolha outro horário." }, { status: 409 });
      }
      if (error.message === "RESERVA_DE_OUTRO_PACIENTE") {
        return NextResponse.json({ error: "Esta reserva pertence a outra conta. Escolha o horário novamente." }, { status: 403 });
      }
      if (error.message === "HORARIO_JA_OCUPADO") {
        return NextResponse.json(
          { error: "Este horário acabou de ser agendado por outro paciente." },
          { status: 409 }
        );
      }
      if (error.message === "HORARIO_EM_RESERVA") {
        return NextResponse.json(
          { error: "Este horário está em processo de reserva por outro paciente no momento." },
          { status: 409 }
        );
      }
    }
    console.error("Erro ao criar hold de agendamento:", error);
    const retryable = error && typeof error === "object" && "code" in error && ["P2034", "P2002", "P2028"].includes(String(error.code));
    return NextResponse.json(
      { error: "Não conseguimos reservar este horário agora. Tente de novo ou escolha outro horário." },
      { status: retryable ? 503 : 500 }
    );
  }
}

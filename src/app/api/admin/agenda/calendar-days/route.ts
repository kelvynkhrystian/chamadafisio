import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession as getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toLocalDateString, zonedTimeToUtc } from "@/lib/utils";

const calendarRangeSchema = z.object({
  start: z.string().date(),
  end: z.string().date(),
}).refine(({ start, end }) => {
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  return days > 0 && days <= 42;
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (user?.role !== "ADMIN") {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: user ? 403 : 401 });
    }

    const range = calendarRangeSchema.safeParse({
      start: req.nextUrl.searchParams.get("start"),
      end: req.nextUrl.searchParams.get("end"),
    });
    if (!range.success) {
      return NextResponse.json({ error: "Intervalo de datas inválido para o calendário." }, { status: 400 });
    }

    const settings = await prisma.systemSettings.findUnique({
      where: { id: "default" },
      select: { timezone: true },
    });
    const timezone = settings?.timezone ?? "America/Sao_Paulo";
    const appointments = await prisma.appointment.findMany({
      where: {
        startAt: {
          gte: zonedTimeToUtc(range.data.start, "00:00", timezone),
          lt: zonedTimeToUtc(range.data.end, "00:00", timezone),
        },
        status: { not: "CANCELLED" },
      },
      select: { startAt: true },
    });

    const days = [...new Set(appointments.map(({ startAt }) => toLocalDateString(startAt, timezone)))];
    return NextResponse.json({ days }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Erro ao consultar os dias com agendamentos:", error);
    return NextResponse.json({ error: "Não foi possível carregar os dias com agendamentos." }, { status: 500 });
  }
}

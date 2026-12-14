import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { NotificationChannel } from "@prisma/client";
import {
  formatFriendlyProviderName,
  isFakeOrSimulatedDeliveryLog,
  parseDeliveryMetadata,
} from "@/lib/message-logs-filter";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const pageSize = Math.min(100, Math.max(5, parseInt(searchParams.get("pageSize") || "15", 10)));
    const channelParam = searchParams.get("channel") || "ALL";
    const statusParam = searchParams.get("status") || "ALL";
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");
    const search = (searchParams.get("search") || "").trim();

    const where: Record<string, unknown> = {
      simulated: false,
      historyHiddenAt: null,
    };

    // 1. Filtro por Canal
    if (channelParam === "EMAIL" || channelParam === "WHATSAPP" || channelParam === "SMS") {
      where.channel = channelParam as NotificationChannel;
    }

    // 2. Filtro por Status
    if (statusParam !== "ALL") {
      if (statusParam === "PENDING" || statusParam === "QUEUED") {
        where.status = { in: ["PENDING", "QUEUED", "PROCESSING"] };
      } else {
        where.status = statusParam;
      }
    }

    // 3. Filtro por Intervalo de Datas
    if (startDateParam || endDateParam) {
      const sentAtRange: Record<string, Date> = {};
      if (startDateParam) {
        const start = new Date(startDateParam);
        start.setHours(0, 0, 0, 0);
        sentAtRange.gte = start;
      }
      if (endDateParam) {
        const end = new Date(endDateParam);
        end.setHours(23, 59, 59, 999);
        sentAtRange.lte = end;
      }
      where.sentAt = sentAtRange;
    }

    // 4. Carrega registros reais (excluindo simulados, Ethereal/KAGENDA_DEFAULT e domínios de teste)
    const allMatching = await prisma.notificationDelivery.findMany({
      where,
      orderBy: { sentAt: "desc" },
    });

    let realLogs = allMatching.filter((log) => !isFakeOrSimulatedDeliveryLog(log));

    if (search) {
      const q = search.toLowerCase();
      realLogs = realLogs.filter((log) => {
        const meta = parseDeliveryMetadata(log.metadataJson);
        return (
          (log.recipient || "").toLowerCase().includes(q) ||
          (log.maskedRecipient || "").toLowerCase().includes(q) ||
          (log.subjectOrCategory || "").toLowerCase().includes(q) ||
          (log.messageType || "").toLowerCase().includes(q) ||
          (log.provider || "").toLowerCase().includes(q) ||
          (meta.subject || "").toLowerCase().includes(q) ||
          (meta.body || "").toLowerCase().includes(q) ||
          (log.errorDetails || "").toLowerCase().includes(q) ||
          (log.sanitizedErrorMessage || "").toLowerCase().includes(q)
        );
      });
    }

    const totalRecords = realLogs.length;
    const pagedLogs = realLogs.slice((page - 1) * pageSize, page * pageSize);

    // 5. Estatísticas consolidadas dos últimos 7 dias (apenas disparos reais originais)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const recentRows = await prisma.notificationDelivery.findMany({
      where: {
        sentAt: { gte: sevenDaysAgo },
        simulated: false,
        ...(where.channel ? { channel: where.channel } : {}),
      },
      select: {
        status: true,
        simulated: true,
        provider: true,
        recipient: true,
        maskedRecipient: true,
      },
    });

    const realRecent = recentRows.filter((r) => !isFakeOrSimulatedDeliveryLog(r));

    const total7Days = realRecent.length;
    const accepted7Days = realRecent.filter((r) => r.status === "ACCEPTED").length;
    const delivered7Days = realRecent.filter((r) => r.status === "DELIVERED").length;
    const failed7Days = realRecent.filter((r) => r.status === "FAILED").length;
    const pending7Days = realRecent.filter((r) =>
      ["PENDING", "QUEUED", "PROCESSING"].includes(r.status)
    ).length;

    return NextResponse.json({
      success: true,
      logs: pagedLogs.map((log) => {
        const meta = parseDeliveryMetadata(log.metadataJson);
        return {
          id: log.id,
          recipient: log.recipient,
          maskedRecipient: log.maskedRecipient || log.recipient,
          channel: log.channel,
          templateType: log.templateType,
          messageType: log.messageType || log.templateType,
          subjectOrCategory: meta.subject || log.subjectOrCategory || `Notificação ${log.templateType}`,
          status: log.status,
          simulated: log.simulated,
          provider: formatFriendlyProviderName(log.provider, meta.providerName),
          rawProvider: log.provider || "SYSTEM",
          attemptCount: log.attemptCount || 1,
          sentAt: log.sentAt,
          attemptedAt: log.attemptedAt || log.sentAt,
          acceptedAt: log.acceptedAt,
          deliveredAt: log.deliveredAt,
          failedAt: log.failedAt,
          errorCode: log.errorCode,
          errorDetails: log.sanitizedErrorMessage || log.errorDetails,
          relatedAppointmentId: log.relatedAppointmentId,
          titlePreview: meta.subject || log.subjectOrCategory || null,
          bodyPreview: meta.body || null,
        };
      }),
      pagination: {
        page,
        pageSize,
        totalRecords,
        totalPages: Math.ceil(totalRecords / pageSize) || 1,
      },
      summaryLast7Days: {
        totalAttempts: total7Days,
        accepted: accepted7Days,
        delivered: delivered7Days,
        failed: failed7Days,
        pending: pending7Days,
        simulated: 0,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao listar logs de mensageria:", error);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}

/**
 * Remove permanentemente registros falsos/simulados/de teste (Ethereal, @localhost.test, SIMULATED) do banco.
 */
export async function DELETE() {
  try {
    const admin = await requireAdmin();

    const all = await prisma.notificationDelivery.findMany({
      select: {
        id: true,
        simulated: true,
        status: true,
        provider: true,
        recipient: true,
        maskedRecipient: true,
      },
    });

    const fakeIds = all.filter((r) => isFakeOrSimulatedDeliveryLog(r)).map((r) => r.id);

    if (fakeIds.length > 0) {
      await prisma.notificationDelivery.deleteMany({
        where: { id: { in: fakeIds } },
      });

      await prisma.auditLog
        .create({
          data: {
            userId: admin.userId,
            userRole: "ADMIN",
            action: "MESSAGE_LOGS_FAKE_PURGED",
            resource: "NotificationDelivery",
            resourceId: "cleanup",
            details: JSON.stringify({ deletedCount: fakeIds.length }),
          },
        })
        .catch(() => undefined);
    }

    return NextResponse.json({
      success: true,
      deletedCount: fakeIds.length,
      message:
        fakeIds.length > 0
          ? `${fakeIds.length} registro(s) simulado(s)/de teste removidos com sucesso.`
          : "Nenhum registro simulado ou de teste encontrado.",
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao limpar logs simulados:", error);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}

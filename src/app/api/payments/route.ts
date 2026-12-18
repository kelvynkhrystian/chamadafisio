import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { buildRevenueSeries, getDatePartsInTz, resolveSafeTz } from "@/lib/analytics-series";
import { OVERVIEW_PERIOD_OPTIONS } from "@/lib/admin-overview-period";
import { getActivePaymentOptions } from "@/lib/payments/registry";
import {
  expireStaleOnlinePayments,
  getOnlinePaymentExpiresAt,
  isOnlineCheckoutMethod,
} from "@/lib/payments/expiration";

const periodSchema = z.enum(OVERVIEW_PERIOD_OPTIONS).nullable();

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(req.url);

    const status = searchParams.get("status");
    const method = searchParams.get("method");
    const patientId = searchParams.get("patientId");
    const period = periodSchema.safeParse(searchParams.get("period"));
    if (!period.success) {
      return NextResponse.json({ error: "Período inválido." }, { status: 400 });
    }

    const where: Record<string, unknown> = {};

    if (session.role === "PATIENT") {
      where.patientId = session.userId;
    } else if (patientId) {
      where.patientId = patientId;
    }

    if (status) where.status = status;
    if (method) where.method = method;

    // Expira faturas online não pagas após 30 minutos e libera horários na agenda
    await expireStaleOnlinePayments().catch((err) =>
      console.warn("[Payments] Aviso ao expirar faturas online pendentes:", err)
    );

    const [allPayments, systemSettings, activePaymentOptions] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          patient: { select: { fullName: true, email: true, phone: true } },
          appointment: {
            select: {
              id: true,
              startAt: true,
              status: true,
              service: { select: { name: true } },
            },
          },
          package: { select: { title: true } },
          refunds: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.systemSettings.findFirst({ select: { timezone: true } }),
      getActivePaymentOptions(),
    ]);

    const onlineGateways = activePaymentOptions.filter(
      (opt) => opt.provider !== "IN_PERSON"
    );

    const tz = resolveSafeTz(systemSettings?.timezone);
    const now = new Date();
    const { year, month, day, dayKey } = getDatePartsInTz(now, tz);
    const selectedPeriod = period.data;
    const startDay = selectedPeriod === "6m"
      ? new Date(Date.UTC(year, month - 6, 1))
      : new Date(Date.UTC(year, month - 1, day - (selectedPeriod === "30d" ? 29 : selectedPeriod === "7d" ? 6 : 0)));
    const startKey = startDay.toISOString().slice(0, 10);
    const payments = selectedPeriod
      ? allPayments.filter((payment) => {
        const paymentDay = getDatePartsInTz(payment.confirmedAt ?? payment.createdAt, tz).dayKey;
        return paymentDay >= startKey && paymentDay <= dayKey;
      })
      : allPayments;

    // Calcula agregados com distinção rigorosa de real vs simulado
    let totalRealApprovedCents = 0;
    let totalSimulatedApprovedCents = 0;
    let totalPendingCents = 0;
    let totalRefundedCents = 0;
    let rejectedCancelledCents = 0;
    let approvedCount = 0;
    let pendingCount = 0;
    let refundedCount = 0;

    const methodCounters: Record<
      string,
      {
        method: string;
        label: string;
        totalCents: number;
        realApprovedCents: number;
        simulatedApprovedCents: number;
        pendingCents: number;
        count: number;
      }
    > = {
      IN_PERSON: {
        method: "IN_PERSON",
        label: "Presencial",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      MERCADO_PAGO: {
        method: "MERCADO_PAGO",
        label: "Mercado Pago",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      ASAAS: {
        method: "ASAAS",
        label: "Asaas",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      PAGBANK: {
        method: "PAGBANK",
        label: "PagBank / PagSeguro",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      INFINITEPAY: {
        method: "INFINITEPAY",
        label: "InfinitePay",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      PIX_DIRECT: {
        method: "PIX_DIRECT",
        label: "Pix Direto (Taxa 0%)",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      WHATSAPP_ARRANGED: {
        method: "WHATSAPP_ARRANGED",
        label: "Combinado WhatsApp",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
      ONLINE_SIMULATED: {
        method: "ONLINE_SIMULATED",
        label: "Online Simulado",
        totalCents: 0,
        realApprovedCents: 0,
        simulatedApprovedCents: 0,
        pendingCents: 0,
        count: 0,
      },
    };

    const statusCounters = {
      APPROVED: { status: "APPROVED", label: "Confirmados", totalCents: 0, count: 0 },
      PENDING: { status: "PENDING", label: "Pendentes", totalCents: 0, count: 0 },
      REFUNDED: { status: "REFUNDED", label: "Estornados", totalCents: 0, count: 0 },
      OTHER: { status: "OTHER", label: "Cancelados / Rejeitados", totalCents: 0, count: 0 },
    };

    for (const p of payments) {
      const mc =
        p.method in methodCounters
          ? methodCounters[p.method as keyof typeof methodCounters]
          : null;
      if (mc) {
        mc.count += 1;
      }

      if (p.status === "APPROVED") {
        approvedCount++;
        statusCounters.APPROVED.count++;
        statusCounters.APPROVED.totalCents += p.amountCents;

        if (p.isSimulated) {
          totalSimulatedApprovedCents += p.amountCents;
          if (mc) {
            mc.simulatedApprovedCents += p.amountCents;
            mc.totalCents += p.amountCents;
          }
        } else {
          totalRealApprovedCents += p.amountCents;
          if (mc) {
            mc.realApprovedCents += p.amountCents;
            mc.totalCents += p.amountCents;
          }
        }
      } else if (p.status === "PENDING") {
        pendingCount++;
        totalPendingCents += p.amountCents;
        statusCounters.PENDING.count++;
        statusCounters.PENDING.totalCents += p.amountCents;

        if (mc) {
          mc.pendingCents += p.amountCents;
          mc.totalCents += p.amountCents;
        }
      } else if (p.status === "REFUNDED") {
        refundedCount++;
        const refundSum =
          p.refunds.length > 0
            ? p.refunds.reduce((acc, r) => acc + r.amountCents, 0)
            : p.amountCents;
        totalRefundedCents += refundSum;
        statusCounters.REFUNDED.count++;
        statusCounters.REFUNDED.totalCents += refundSum;
      } else {
        rejectedCancelledCents += p.amountCents;
        statusCounters.OTHER.count++;
        statusCounters.OTHER.totalCents += p.amountCents;
      }
    }

    const totalCount = payments.length;
    const approvalRate =
      totalCount > 0 ? Math.round((approvedCount / totalCount) * 100) : 0;

    const series = buildRevenueSeries({
      payments: payments.filter((payment) => payment.status !== "PENDING" || !payment.isSimulated),
      timezone: tz,
      referenceDate: now,
    });

    const enrichedPayments = payments.map((p) => ({
      ...p,
      paymentExpiresAt:
        (p.status === "PENDING" || p.status === "REJECTED") &&
        isOnlineCheckoutMethod(p.method)
          ? getOnlinePaymentExpiresAt(p.createdAt).toISOString()
          : null,
    }));

    return NextResponse.json({
      timezone: tz,
      payments: enrichedPayments,
      onlineGateways,
      totals: {
        realApprovedCents: totalRealApprovedCents,
        simulatedApprovedCents: totalSimulatedApprovedCents,
        pendingCents: totalPendingCents,
      },
      analytics: {
        refundedCents: totalRefundedCents,
        rejectedCancelledCents,
        totalCount,
        approvedCount,
        pendingCount,
        refundedCount,
        approvalRate,
        byMethod: Object.values(methodCounters),
        byStatus: Object.values(statusCounters),
        series,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    console.error("Erro ao listar pagamentos:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

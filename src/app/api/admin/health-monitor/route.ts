import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { getActivePaymentOptions } from "@/lib/payments/registry";
import { PAYMENT_OUTAGE_MESSAGE, type HealthMonitorReport } from "@/lib/health-monitor";

const updateMonitorSchema = z.object({
  enabled: z.boolean().optional(),
  intervalHours: z.number().int().min(1).max(168).optional(),
});

export async function GET() {
  try {
    await requireAdmin();

    const [sys, activePaymentOptions] = await Promise.all([
      prisma.systemSettings.upsert({
        where: { id: "default" },
        update: {},
        create: { id: "default" },
      }),
      getActivePaymentOptions(),
    ]);

    let lastReport: HealthMonitorReport | null = null;
    if (sys.autoHealthLastSummary) {
      try {
        lastReport = JSON.parse(sys.autoHealthLastSummary) as HealthMonitorReport;
      } catch {
        lastReport = null;
      }
    }

    const intervalHours = sys.autoHealthCheckIntervalHours || 12;
    const nextRunAt =
      sys.autoHealthMonitorEnabled && sys.autoHealthLastRunAt
        ? new Date(sys.autoHealthLastRunAt.getTime() + intervalHours * 3600_000).toISOString()
        : null;

    return NextResponse.json({
      success: true,
      config: {
        enabled: sys.autoHealthMonitorEnabled,
        intervalHours,
        lastRunAt: sys.autoHealthLastRunAt ? sys.autoHealthLastRunAt.toISOString() : null,
        nextRunAt,
        lastStatus: sys.autoHealthLastStatus || null,
        activeVideoProvider: sys.activeVideoProvider || "PEERJS",
        preferredVideoProvider: sys.preferredVideoProvider || sys.activeVideoProvider || "PEERJS",
        activePaymentCount: activePaymentOptions.length,
        allPaymentsOffline: activePaymentOptions.length === 0,
        outageMessage: activePaymentOptions.length === 0 ? PAYMENT_OUTAGE_MESSAGE : null,
      },
      lastReport,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao consultar monitor automático:", error);
    return NextResponse.json({ error: "Erro interno ao consultar monitor." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const body = await req.json();
    const parsed = updateMonitorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetros inválidos.", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.enabled !== undefined) {
      updateData.autoHealthMonitorEnabled = parsed.data.enabled;
    }
    if (parsed.data.intervalHours !== undefined) {
      updateData.autoHealthCheckIntervalHours = parsed.data.intervalHours;
    }

    const updated = await prisma.systemSettings.upsert({
      where: { id: "default" },
      update: updateData,
      create: {
        id: "default",
        autoHealthMonitorEnabled: parsed.data.enabled ?? true,
        autoHealthCheckIntervalHours: parsed.data.intervalHours ?? 12,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.userId,
        userRole: "ADMIN",
        action: "HEALTH_MONITOR_CONFIG_UPDATED",
        resource: "SystemSettings",
        resourceId: "default",
        details: JSON.stringify({
          enabled: updated.autoHealthMonitorEnabled,
          intervalHours: updated.autoHealthCheckIntervalHours,
        }),
        ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1",
      },
    });

    return NextResponse.json({
      success: true,
      message: updated.autoHealthMonitorEnabled
        ? `Verificação automática ativada a cada ${updated.autoHealthCheckIntervalHours} hora(s).`
        : "Verificação automática pausada.",
      config: {
        enabled: updated.autoHealthMonitorEnabled,
        intervalHours: updated.autoHealthCheckIntervalHours,
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao salvar configurações do monitor automático:", error);
    return NextResponse.json({ error: "Erro interno ao salvar monitor." }, { status: 500 });
  }
}

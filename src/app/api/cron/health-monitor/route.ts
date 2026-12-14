import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { runHealthMonitorCheck } from "@/lib/health-monitor";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const configuredToken = (
      process.env.CRON_SECRET ||
      process.env.TECHNICAL_STATUS_BEARER_TOKEN ||
      ""
    ).trim();

    let isAuthorized = false;
    if (configuredToken && authHeader && authHeader.trim() === `Bearer ${configuredToken}`) {
      isAuthorized = true;
    } else {
      try {
        const session = await getSession();
        if (session && session.role === "ADMIN") {
          isAuthorized = true;
        }
      } catch {
        isAuthorized = false;
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Não autorizado. Token de cron ausente ou inválido." },
        { status: 401 }
      );
    }

    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const report = await runHealthMonitorCheck({ trigger: "CRON" });
    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error: unknown) {
    console.error("Erro no endpoint cron do monitor de disponibilidade:", error);
    return NextResponse.json(
      { error: "Erro interno ao executar rotina periódica de disponibilidade." },
      { status: 500 }
    );
  }
}

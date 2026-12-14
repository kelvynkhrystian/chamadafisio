import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { runScheduledBackupIfDue } from "@/lib/auto-backup";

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

    const result = await runScheduledBackupIfDue({ trigger: "CRON" });
    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error: unknown) {
    console.error("Erro no endpoint cron de backup automático:", error);
    return NextResponse.json(
      { error: "Erro interno ao executar rotina de backup automático." },
      { status: 500 }
    );
  }
}

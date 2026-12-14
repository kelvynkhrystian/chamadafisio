import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { runHealthMonitorCheck } from "@/lib/health-monitor";

export async function POST() {
  try {
    await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const report = await runHealthMonitorCheck({ trigger: "MANUAL" });
    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao executar verificação manual do monitor:", error);
    return NextResponse.json(
      { error: "Não foi possível concluir a verificação de disponibilidade." },
      { status: 500 }
    );
  }
}

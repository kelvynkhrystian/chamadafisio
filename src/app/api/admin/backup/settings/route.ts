import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import {
  enforceBackupRetentionPolicy,
  getDefaultStorageRoots,
  isBackupJobActive,
  isRestoreInProgress,
} from "@/lib/backup";
import { getBackupScheduleConfig } from "@/lib/auto-backup";

const backupSettingsSchema = z.object({
  autoBackupEnabled: z.boolean(),
  autoBackupFrequency: z.enum(["DAILY", "WEEKLY", "MONTHLY"]),
  maxBackupsRetained: z
    .number()
    .int("Informe um número inteiro de backups.")
    .min(1, "A quantidade máxima deve ser de pelo menos 1 backup.")
    .max(100, "A quantidade máxima permitida é de até 100 backups."),
});

export async function GET() {
  try {
    await requireAdmin();
    const config = await getBackupScheduleConfig(prisma);
    return NextResponse.json({ success: true, config }, { headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao consultar configurações de backup:", error);
    return NextResponse.json({ error: "Erro interno ao carregar configurações de backup." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    const body = await req.json().catch(() => null);
    const parsed = backupSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados de configuração de backup inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { autoBackupEnabled, autoBackupFrequency, maxBackupsRetained } = parsed.data;
    const ipAddress = req.headers.get("x-forwarded-for") || "127.0.0.1";

    await prisma.systemSettings.upsert({
      where: { id: "default" },
      update: {
        autoBackupEnabled,
        autoBackupFrequency,
        maxBackupsRetained,
      },
      create: {
        id: "default",
        autoBackupEnabled,
        autoBackupFrequency,
        maxBackupsRetained,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: adminSession.userId,
        userRole: "ADMIN",
        action: "BACKUP_SETTINGS_UPDATED",
        resource: "SystemSettings",
        resourceId: "default",
        details: JSON.stringify({
          autoBackupEnabled,
          autoBackupFrequency,
          maxBackupsRetained,
        }),
        ipAddress,
      },
    });

    // Aplica imediatamente a política de retenção se nenhuma restauração ou backup estiver em andamento
    let retentionResult = { maxRetained: maxBackupsRetained, removedCount: 0, removedFilenames: [] as string[] };
    const roots = getDefaultStorageRoots();
    const busy = (await isRestoreInProgress(roots)) || (await isBackupJobActive(roots));
    if (!busy) {
      retentionResult = await enforceBackupRetentionPolicy({
        db: prisma,
        roots,
        maxBackupsRetained,
        adminUserId: adminSession.userId,
        ipAddress,
      });
    }

    const config = await getBackupScheduleConfig(prisma);
    const freqLabel =
      autoBackupFrequency === "DAILY"
        ? "Diário"
        : autoBackupFrequency === "MONTHLY"
        ? "Mensal"
        : "Semanal";

    const prunedMsg =
      retentionResult.removedCount > 0
        ? ` ${retentionResult.removedCount} backup(s) antigo(s) removido(s) conforme o limite.`
        : "";

    return NextResponse.json({
      success: true,
      config,
      retention: retentionResult,
      message: autoBackupEnabled
        ? `Backup automático (${freqLabel}) salvo com limite de até ${maxBackupsRetained} backup(s).${prunedMsg}`
        : `Backup automático desativado. Limite de retenção salvo para até ${maxBackupsRetained} backup(s).${prunedMsg}`,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao salvar configurações de backup:", error);
    return NextResponse.json({ error: "Erro interno ao salvar configurações de backup." }, { status: 500 });
  }
}

import { prisma as defaultPrisma } from "@/lib/prisma";
import type { PrismaClient } from "@prisma/client";
import {
  createFullBackupArchive,
  enforceBackupRetentionPolicy,
  getDefaultStorageRoots,
  isBackupJobActive,
  isRestoreInProgress,
  type BackupStorageRoots,
} from "@/lib/backup";
import { isMediaCleanupInProgress } from "@/lib/site-media-cleanup";

export type AutoBackupFrequency = "DAILY" | "WEEKLY" | "MONTHLY";

export const AUTO_BACKUP_FREQUENCIES: AutoBackupFrequency[] = ["DAILY", "WEEKLY", "MONTHLY"];

export const AUTO_BACKUP_INTERVAL_MS: Record<AutoBackupFrequency, number> = {
  DAILY: 24 * 60 * 60 * 1000,
  WEEKLY: 7 * 24 * 60 * 60 * 1000,
  MONTHLY: 30 * 24 * 60 * 60 * 1000,
};

export interface BackupScheduleConfigDTO {
  autoBackupEnabled: boolean;
  autoBackupFrequency: AutoBackupFrequency;
  maxBackupsRetained: number;
  autoBackupLastRunAt: string | null;
  nextBackupAt: string | null;
}

export function normalizeAutoBackupFrequency(raw?: string | null): AutoBackupFrequency {
  const upper = (raw || "").trim().toUpperCase();
  if (upper === "DAILY" || upper === "WEEKLY" || upper === "MONTHLY") {
    return upper;
  }
  return "WEEKLY";
}

export function normalizeMaxBackupsRetained(raw?: number | null): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 10;
  return Math.max(1, Math.min(100, Math.floor(raw)));
}

export function computeNextAutoBackupAt(
  enabled: boolean,
  frequency: AutoBackupFrequency,
  lastRunAt: Date | string | null
): string | null {
  if (!enabled) return null;
  const intervalMs = AUTO_BACKUP_INTERVAL_MS[frequency] ?? AUTO_BACKUP_INTERVAL_MS.WEEKLY;
  const baseMs = lastRunAt ? new Date(lastRunAt).getTime() : Date.now();
  if (!Number.isFinite(baseMs)) return null;
  return new Date(baseMs + intervalMs).toISOString();
}

export async function getBackupScheduleConfig(
  db: PrismaClient = defaultPrisma
): Promise<BackupScheduleConfigDTO> {
  const sys = await db.systemSettings
    .findUnique({
      where: { id: "default" },
      select: {
        autoBackupEnabled: true,
        autoBackupFrequency: true,
        maxBackupsRetained: true,
        autoBackupLastRunAt: true,
      },
    })
    .catch(() => null);

  const autoBackupEnabled = Boolean(sys?.autoBackupEnabled ?? false);
  const autoBackupFrequency = normalizeAutoBackupFrequency(sys?.autoBackupFrequency);
  const maxBackupsRetained = normalizeMaxBackupsRetained(sys?.maxBackupsRetained ?? 10);
  const lastRunDate = sys?.autoBackupLastRunAt ?? null;

  return {
    autoBackupEnabled,
    autoBackupFrequency,
    maxBackupsRetained,
    autoBackupLastRunAt: lastRunDate ? lastRunDate.toISOString() : null,
    nextBackupAt: computeNextAutoBackupAt(autoBackupEnabled, autoBackupFrequency, lastRunDate),
  };
}

const globalBackupScheduler = globalThis as typeof globalThis & {
  __psiAutoBackupTimer?: ReturnType<typeof setInterval>;
  __psiAutoBackupRunning?: boolean;
};

export async function runScheduledBackupIfDue({
  db = defaultPrisma,
  roots = getDefaultStorageRoots(),
  trigger = "SCHEDULER",
  force = false,
}: {
  db?: PrismaClient;
  roots?: BackupStorageRoots;
  trigger?: "SCHEDULER" | "CRON" | "MANUAL";
  force?: boolean;
} = {}): Promise<{
  ran: boolean;
  reason?: string;
  filename?: string;
  removedCount?: number;
}> {
  if (globalBackupScheduler.__psiAutoBackupRunning) {
    return { ran: false, reason: "ALREADY_RUNNING" };
  }

  globalBackupScheduler.__psiAutoBackupRunning = true;
  try {
    const config = await getBackupScheduleConfig(db);
    if (!config.autoBackupEnabled && !force) {
      return { ran: false, reason: "DISABLED" };
    }

    if (await isRestoreInProgress(roots)) {
      return { ran: false, reason: "RESTORE_IN_PROGRESS" };
    }
    if (await isBackupJobActive(roots)) {
      return { ran: false, reason: "BACKUP_IN_PROGRESS" };
    }
    if (await isMediaCleanupInProgress({ backupDir: roots.backupDir, lockFilePath: roots.lockFilePath })) {
      return { ran: false, reason: "MEDIA_CLEANUP_IN_PROGRESS" };
    }

    const intervalMs = AUTO_BACKUP_INTERVAL_MS[config.autoBackupFrequency];
    const nowMs = Date.now();

    if (!force) {
      let referenceMs = config.autoBackupLastRunAt ? new Date(config.autoBackupLastRunAt).getTime() : 0;
      if (!referenceMs) {
        const latestJob = await db.backupJob
          .findFirst({
            where: { status: "COMPLETED" },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
          })
          .catch(() => null);
        referenceMs = latestJob ? latestJob.createdAt.getTime() : 0;
      }

      if (referenceMs && nowMs - referenceMs < intervalMs) {
        return { ran: false, reason: "NOT_DUE_YET" };
      }
    }

    const created = await createFullBackupArchive({
      db,
      roots,
      backupType: "AUTOMATIC",
    });

    await db.systemSettings
      .upsert({
        where: { id: "default" },
        update: { autoBackupLastRunAt: new Date() },
        create: {
          id: "default",
          autoBackupEnabled: config.autoBackupEnabled,
          autoBackupFrequency: config.autoBackupFrequency,
          maxBackupsRetained: config.maxBackupsRetained,
          autoBackupLastRunAt: new Date(),
        },
      })
      .catch(() => {});

    const retention = await enforceBackupRetentionPolicy({
      db,
      roots,
      maxBackupsRetained: config.maxBackupsRetained,
    });

    await db.auditLog
      .create({
        data: {
          userId: null,
          userRole: "SYSTEM",
          action: "BACKUP_AUTO_GENERATED",
          resource: "BackupJob",
          resourceId: created.backupJob.id,
          details: JSON.stringify({
            trigger,
            frequency: config.autoBackupFrequency,
            filename: created.backupJob.filename,
            sizeBytes: created.realSizeBytes,
            maxBackupsRetained: config.maxBackupsRetained,
            removedOldCount: retention.removedCount,
          }),
          ipAddress: "127.0.0.1",
        },
      })
      .catch(() => {});

    return {
      ran: true,
      filename: created.backupJob.filename,
      removedCount: retention.removedCount,
    };
  } catch (err) {
    console.warn("[AutoBackup] Erro ao executar backup agendado:", err);
    return { ran: false, reason: "ERROR" };
  } finally {
    globalBackupScheduler.__psiAutoBackupRunning = false;
  }
}

/**
 * Inicia o agendador interno de backups automáticos (chamado pelo src/instrumentation.ts).
 * Verifica periodicamente (a cada 30 minutos) se o intervalo diário, semanal ou mensal já venceu.
 */
export function startAutoBackupScheduler() {
  if (globalBackupScheduler.__psiAutoBackupTimer) {
    return;
  }

  const startupTimer = setTimeout(() => {
    void runScheduledBackupIfDue({ trigger: "SCHEDULER" });
  }, 60_000);
  if (typeof startupTimer.unref === "function") {
    startupTimer.unref();
  }

  const interval = setInterval(() => {
    void runScheduledBackupIfDue({ trigger: "SCHEDULER" });
  }, 30 * 60 * 1000);

  if (typeof interval.unref === "function") {
    interval.unref();
  }

  globalBackupScheduler.__psiAutoBackupTimer = interval;
}

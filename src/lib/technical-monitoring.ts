import { promises as fs } from "node:fs";
import path from "node:path";
import { collectStorageFileUsage, getDefaultStorageRoots, listClassifiedBackups } from "./backup";
import { evaluateProviderReadiness, getEffectiveSentToday } from "./email/registry";
import { EMAIL_PROVIDERS_META, EMAIL_PROVIDER_ORDER, type EmailProviderKey } from "./email/types";
import { getDefaultEnvSmtpConfig, type EmailCapability } from "./integrations-email";
import { formatFriendlyProviderName, isFakeOrSimulatedDeliveryLog } from "./message-logs-filter";
import { prisma } from "./prisma";

const DAY_MS = 24 * 60 * 60 * 1000;
const CACHE_MS = 30_000;

export function getSafeEmailProvider(raw?: string | null) {
  const provider = raw?.trim().toUpperCase();
  if (!provider) return null;
  if (provider === "SMTP_CUSTOM" || provider === "SMTP_DEFAULT" ||
      EMAIL_PROVIDER_ORDER.some((key) => provider === `EMAIL_${key}`)) {
    return { key: provider, name: formatFriendlyProviderName(provider) };
  }
  return null;
}

export async function collectTechnicalEmailProviders(capability: EmailCapability) {
  const providers = await prisma.emailProviderConfig.findMany({
    orderBy: [{ priority: "asc" }, { slotNumber: "asc" }],
  });
  const configuredProviders = providers.flatMap((provider) => {
    const metadata = EMAIL_PROVIDERS_META[provider.providerKey as EmailProviderKey];
    if (!metadata || !evaluateProviderReadiness(provider).isConfigured) return [];
    return [{
      key: provider.providerKey,
      name: metadata.name,
      enabled: provider.isEnabled,
      healthStatus: provider.healthStatus,
      sentToday: getEffectiveSentToday(provider),
      dailyLimit: provider.enforceDailyLimit ? provider.dailyLimit : null,
    }];
  });
  const defaultSmtpHost = (process.env.PSI_DEFAULT_SMTP_HOST || process.env.SMTP_HOST || "").trim();
  const smtpConfigured = capability.mode === "CUSTOM"
    ? capability.configured
    : Boolean(defaultSmtpHost && defaultSmtpHost.toLowerCase() !== "smtp.ethereal.email" && getDefaultEnvSmtpConfig().configured);
  return {
    configuredProviders,
    smtpFallback: smtpConfigured ? getSafeEmailProvider(capability.mode === "CUSTOM" ? "SMTP_CUSTOM" : "SMTP_DEFAULT") : null,
    usesSandboxFallback: process.env.NODE_ENV !== "production" && capability.mode === "DEFAULT" && capability.host?.toLowerCase() === "smtp.ethereal.email",
  };
}

async function collectEmailDeliveryMetrics(now: Date) {
  const totals = { sent: 0, delivered: 0, failed: 0 };
  const last24Hours = { ...totals };
  let lastSentAt: Date | null = null;
  let lastFailureAt: Date | null = null;
  let lastSentProvider: ReturnType<typeof getSafeEmailProvider> = null;
  let cursor: string | undefined;
  const cutoff = new Date(now.getTime() - DAY_MS);
  do {
    const rows = await prisma.notificationDelivery.findMany({
      where: { channel: "EMAIL", simulated: false, status: { in: ["ACCEPTED", "DELIVERED", "FAILED"] } },
      orderBy: { id: "asc" },
      take: 500,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, status: true, provider: true, sentAt: true, acceptedAt: true, failedAt: true },
    });
    for (const row of rows) {
      if (isFakeOrSimulatedDeliveryLog(row)) continue;
      if (row.status === "FAILED") {
        const date = row.failedAt ?? row.sentAt;
        totals.failed++;
        if (date >= cutoff) last24Hours.failed++;
        if (!lastFailureAt || date > lastFailureAt) lastFailureAt = date;
        continue;
      }
      const date = row.acceptedAt ?? row.sentAt;
      totals.sent++;
      if (date >= cutoff) last24Hours.sent++;
      if (row.status === "DELIVERED") {
        totals.delivered++;
        if (date >= cutoff) last24Hours.delivered++;
      }
      if (!lastSentAt || date > lastSentAt) {
        lastSentAt = date;
        lastSentProvider = getSafeEmailProvider(row.provider);
      }
    }
    cursor = rows.length === 500 ? rows[rows.length - 1].id : undefined;
  } while (cursor);

  return { totals, last24Hours, lastSentAt, lastFailureAt, lastSentProvider };
}

async function collectTechnicalMetrics() {
  const now = new Date();
  const roots = getDefaultStorageRoots();
  const [usage, jobs, email, disk] = await Promise.all([
    collectStorageFileUsage(roots),
    listClassifiedBackups(prisma, roots),
    collectEmailDeliveryMetrics(now),
    fs.statfs(roots.privateUploadsDir).catch(() => fs.statfs(path.dirname(roots.privateUploadsDir))).catch(() => null),
  ]);
  const availableDiskSpaceBytes = disk ? disk.bavail * disk.bsize : null;
  const storageStatus = availableDiskSpaceBytes === null ? "UNAVAILABLE" :
    availableDiskSpaceBytes < 100 * 1024 * 1024 ? "LOW_DISK_SPACE" : "OPERATIONAL";
  const availableBackups = jobs.filter((job) => job.fileExists && job.status === "COMPLETED" && job.restorable);
  const latestJob = jobs[0];

  return {
    checkedAt: now,
    storage: {
      status: storageStatus,
      availableDiskSpaceBytes,
      usedBytes: usage.totalBytes + usage.breakdown.backups.bytes,
      usedByAreaBytes: {
        privateUploads: usage.breakdown.privateUploads.bytes,
        minisiteMedia: usage.breakdown.minisiteMedia.bytes,
        publicUploads: usage.breakdown.publicUploads.bytes,
        backups: usage.breakdown.backups.bytes,
      },
    },
    backups: {
      availableCount: availableBackups.length,
      lastAvailableAt: availableBackups[0]?.createdAt ?? null,
      lastJobAt: latestJob?.createdAt ?? null,
      lastJobStatus: latestJob?.status ?? null,
      missingCount: jobs.filter((job) => job.status === "COMPLETED" && !job.isLegacy && !job.fileExists).length,
    },
    email,
  };
}

let cachedMetrics: { expiresAt: number; data: ReturnType<typeof collectTechnicalMetrics> } | undefined;

export function getTechnicalMetrics() {
  if (!cachedMetrics || cachedMetrics.expiresAt <= Date.now()) {
    const data = collectTechnicalMetrics().catch((error: unknown) => {
      if (cachedMetrics?.data === data) cachedMetrics = undefined;
      throw error;
    });
    cachedMetrics = { expiresAt: Date.now() + CACHE_MS, data };
  }
  return cachedMetrics.data;
}

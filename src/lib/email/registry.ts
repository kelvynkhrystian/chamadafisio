import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret, maskSecret, sanitizeErrorMessage } from "@/lib/secrets";
import type { IntegrationHealthStatus } from "@/lib/integrations-health";
import {
  EMAIL_PROVIDERS_META,
  EMAIL_PROVIDER_KEY_TO_SLUG,
  EMAIL_PROVIDER_ORDER,
  type EmailProviderDTO,
  type EmailProviderKey,
  type EmailRouterSummaryDTO,
  type SmtpEncryptionType,
} from "./types";

export interface EmailProviderRecordLike {
  id: string;
  slotNumber: number;
  providerKey: string;
  name: string;
  isEnabled: boolean;
  enforceDailyLimit: boolean;
  dailyLimit: number;
  sentTodayCount: number;
  sentTodayDate: string | null;
  priority: number;
  smtpHost: string | null;
  smtpPort: number | null;
  smtpEncryption: string;
  smtpUser: string | null;
  smtpPassEncrypted: string | null;
  senderEmail: string | null;
  senderName: string | null;
  replyTo: string | null;
  healthStatus: string;
  healthMessage: string | null;
  lastCheckedAt: Date | null;
  lastTestedAt: Date | null;
  lastSentAt: Date | null;
  updatedAt: Date;
}

export function getSaoPauloDateKey(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    // Fallback ISO UTC-3
    const adjusted = new Date(date.getTime() - 3 * 60 * 60 * 1000);
    return adjusted.toISOString().slice(0, 10);
  }
}

export function parseSmtpEncryption(raw?: string | null): SmtpEncryptionType {
  const upper = (raw || "TLS").trim().toUpperCase();
  if (upper === "SSL" || upper === "SMTPS") return "SSL";
  if (upper === "NONE" || upper === "PLAIN") return "NONE";
  return "TLS";
}

export function getEffectiveSentToday(
  record: { sentTodayCount: number; sentTodayDate?: string | null },
  todayKey: string = getSaoPauloDateKey()
): number {
  if (!record.sentTodayDate || record.sentTodayDate !== todayKey) {
    return 0;
  }
  return Math.max(0, Number(record.sentTodayCount || 0));
}

export function evaluateProviderReadiness(record: {
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpPassEncrypted?: string | null;
  senderEmail?: string | null;
}): { isConfigured: boolean; missingFields: string[] } {
  const host = (record.smtpHost || "").trim();
  const port = Number(record.smtpPort || 0);
  const user = (record.smtpUser || "").trim();
  const decryptedPass = decryptSecret(record.smtpPassEncrypted);
  const senderEmail = (record.senderEmail || user || "").trim();

  const missingFields: string[] = [];
  if (!host) missingFields.push("Host SMTP");
  if (!Number.isInteger(port) || port <= 0 || port > 65535) missingFields.push("Porta SMTP");
  if (!senderEmail) missingFields.push("E-mail remetente");
  if (!user) missingFields.push("Usuário SMTP");
  if (!decryptedPass) missingFields.push("Senha / API Key");

  return {
    isConfigured: missingFields.length === 0,
    missingFields,
  };
}

export function selectOrderedRoutingCandidates<T extends EmailProviderRecordLike>(
  records: T[],
  todayKey: string = getSaoPauloDateKey()
): {
  activeConfigured: T[];
  eligible: T[];
  limitExhausted: T[];
} {
  const sorted = [...records].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.slotNumber - b.slotNumber;
  });

  const activeConfigured: T[] = [];
  const eligible: T[] = [];
  const limitExhausted: T[] = [];

  for (const record of sorted) {
    if (!record.isEnabled) continue;
    const { isConfigured } = evaluateProviderReadiness(record);
    if (!isConfigured) continue;

    activeConfigured.push(record);
    const sentToday = getEffectiveSentToday(record, todayKey);
    const limit = Math.max(1, Number(record.dailyLimit || 1));

    if (record.enforceDailyLimit && sentToday >= limit) {
      limitExhausted.push(record);
    } else {
      eligible.push(record);
    }
  }

  return { activeConfigured, eligible, limitExhausted };
}

function buildProviderTransport(params: {
  host: string;
  port: number;
  encryption: SmtpEncryptionType;
  user?: string | null;
  pass?: string | null;
}) {
  const isLocalhost =
    params.host === "127.0.0.1" ||
    params.host.toLowerCase() === "localhost" ||
    params.host === "::1";

  const transportOptions: SMTPTransport.Options = {
    host: params.host,
    port: params.port,
    secure: params.encryption === "SSL",
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  };

  if (params.encryption === "NONE") {
    transportOptions.ignoreTLS = true;
  } else if (params.encryption === "TLS") {
    transportOptions.requireTLS = !isLocalhost && params.port === 587;
    if (isLocalhost) {
      transportOptions.tls = { rejectUnauthorized: false };
    }
  }

  if (params.user && params.pass) {
    transportOptions.auth = {
      user: params.user,
      pass: params.pass,
    };
  }

  return nodemailer.createTransport(transportOptions);
}

function classifyProviderSmtpError(
  err: unknown,
  secretToScrub?: string | null
): {
  healthStatus: IntegrationHealthStatus;
  errorCode: string;
  message: string;
} {
  const errObj = err as { code?: string; responseCode?: number; message?: string } | null;
  const code = String(errObj?.code || "").toUpperCase();
  const responseCode = Number(errObj?.responseCode || 0);
  const sanitized = sanitizeErrorMessage(err, [secretToScrub]);

  if (code === "EAUTH" || responseCode === 535 || responseCode === 534 || responseCode === 530) {
    return {
      healthStatus: "INVALID_AUTH",
      errorCode: code || `SMTP_${responseCode || "AUTH"}`,
      message: "Credenciais SMTP recusadas pelo provedor. Verifique usuário e senha/API Key.",
    };
  }

  if (
    code === "ETIMEDOUT" ||
    code === "ESOCKETTIMEDOUT" ||
    code === "ENOTFOUND" ||
    code === "ECONNREFUSED"
  ) {
    return {
      healthStatus: "SERVICE_UNAVAILABLE",
      errorCode: code,
      message: `Servidor SMTP inacessível (${code}): ${sanitized}`,
    };
  }

  return {
    healthStatus: "CONNECTION_FAILED",
    errorCode: code || (responseCode ? `SMTP_${responseCode}` : "SMTP_ERROR"),
    message: `Falha no envio/conexão SMTP: ${sanitized}`,
  };
}

export function mapRecordToEmailProviderDTO(
  record: EmailProviderRecordLike,
  todayKey: string = getSaoPauloDateKey()
): EmailProviderDTO {
  const key = (EMAIL_PROVIDER_ORDER.includes(record.providerKey as EmailProviderKey)
    ? record.providerKey
    : "CUSTOM_SMTP") as EmailProviderKey;
  const meta = EMAIL_PROVIDERS_META[key];
  const decryptedPass = decryptSecret(record.smtpPassEncrypted);
  const { isConfigured, missingFields } = evaluateProviderReadiness(record);
  const sentTodayCount = getEffectiveSentToday(record, todayKey);
  const dailyLimit = Math.max(1, Number(record.dailyLimit || meta.defaultDailyLimit));
  const remainingToday = record.enforceDailyLimit
    ? Math.max(0, dailyLimit - sentTodayCount)
    : null;
  const limitReached = record.enforceDailyLimit && sentTodayCount >= dailyLimit;

  return {
    id: record.id,
    slotNumber: record.slotNumber,
    providerKey: key,
    slug: EMAIL_PROVIDER_KEY_TO_SLUG[key],
    name: record.name || meta.name,
    isEnabled: record.isEnabled,
    enforceDailyLimit: record.enforceDailyLimit,
    dailyLimit,
    sentTodayCount,
    sentTodayDate: record.sentTodayDate === todayKey ? todayKey : null,
    remainingToday,
    limitReached,
    priority: record.priority,
    smtpHost: (record.smtpHost || meta.defaultSmtpHost).trim(),
    smtpPort: Number(record.smtpPort || meta.defaultSmtpPort),
    smtpEncryption: parseSmtpEncryption(record.smtpEncryption || meta.defaultSmtpEncryption),
    smtpUser: (record.smtpUser || (key === "RESEND" ? "resend" : "")).trim(),
    hasPassword: Boolean(decryptedPass),
    maskedPassword: decryptedPass ? maskSecret(decryptedPass) : null,
    senderEmail: (record.senderEmail || "").trim(),
    senderName: (record.senderName || "").trim(),
    replyTo: (record.replyTo || "").trim(),
    isConfigured,
    missingFields,
    healthStatus: !isConfigured ? "NOT_CONFIGURED" : record.healthStatus || "UNKNOWN",
    healthMessage: record.healthMessage || null,
    lastCheckedAt: record.lastCheckedAt ? record.lastCheckedAt.toISOString() : null,
    lastTestedAt: record.lastTestedAt ? record.lastTestedAt.toISOString() : null,
    lastSentAt: record.lastSentAt ? record.lastSentAt.toISOString() : null,
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function buildEmailRouterSummary(
  providers: EmailProviderDTO[],
  todayKey: string = getSaoPauloDateKey()
): EmailRouterSummaryDTO {
  let activeCount = 0;
  let configuredCount = 0;
  let readyToSendCount = 0;
  let totalDailyLimit = 0;
  let totalSentToday = 0;
  let totalRemainingToday = 0;
  let hasUnlimitedActive = false;

  for (const p of providers) {
    totalSentToday += p.sentTodayCount;
    if (p.isConfigured) configuredCount += 1;
    if (p.isEnabled) activeCount += 1;

    if (p.isEnabled && p.isConfigured) {
      if (p.enforceDailyLimit) {
        totalDailyLimit += p.dailyLimit;
        const rem = Math.max(0, p.dailyLimit - p.sentTodayCount);
        totalRemainingToday += rem;
        if (rem > 0) readyToSendCount += 1;
      } else {
        hasUnlimitedActive = true;
        readyToSendCount += 1;
      }
    }
  }

  const freePoolPotentialDaily = EMAIL_PROVIDER_ORDER.reduce((acc, key) => {
    const meta = EMAIL_PROVIDERS_META[key];
    return meta.isFreePool ? acc + meta.defaultDailyLimit : acc;
  }, 0);

  return {
    todayDate: todayKey,
    totalProviders: providers.length,
    activeCount,
    configuredCount,
    readyToSendCount,
    totalDailyLimit,
    totalSentToday,
    totalRemainingToday,
    hasUnlimitedActive,
    freePoolPotentialDaily,
  };
}

async function ensureEmailProviderTableExists(): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`EmailProviderConfig\` (
        \`id\` VARCHAR(191) NOT NULL,
        \`slotNumber\` INTEGER NOT NULL,
        \`providerKey\` VARCHAR(255) NOT NULL,
        \`name\` TEXT NOT NULL,
        \`isEnabled\` BOOLEAN NOT NULL DEFAULT false,
        \`enforceDailyLimit\` BOOLEAN NOT NULL DEFAULT true,
        \`dailyLimit\` INTEGER NOT NULL DEFAULT 100,
        \`sentTodayCount\` INTEGER NOT NULL DEFAULT 0,
        \`sentTodayDate\` VARCHAR(255) NULL,
        \`priority\` INTEGER NOT NULL DEFAULT 10,
        \`smtpHost\` TEXT NULL,
        \`smtpPort\` INTEGER NULL,
        \`smtpEncryption\` VARCHAR(255) NOT NULL DEFAULT 'TLS',
        \`smtpUser\` TEXT NULL,
        \`smtpPassEncrypted\` TEXT NULL,
        \`senderEmail\` TEXT NULL,
        \`senderName\` TEXT NULL,
        \`replyTo\` TEXT NULL,
        \`healthStatus\` VARCHAR(255) NOT NULL DEFAULT 'NOT_CONFIGURED',
        \`healthMessage\` TEXT NULL,
        \`lastCheckedAt\` DATETIME(3) NULL,
        \`lastTestedAt\` DATETIME(3) NULL,
        \`lastSentAt\` DATETIME(3) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL,
        UNIQUE INDEX \`EmailProviderConfig_slotNumber_key\`(\`slotNumber\`),
        UNIQUE INDEX \`EmailProviderConfig_providerKey_key\`(\`providerKey\`),
        PRIMARY KEY (\`id\`)
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    `);
  } catch {
    // Se falhar (ex: permissão restrita em produção), a migration oficial do Prisma já cria a tabela
  }
}

export async function initializeDefaultEmailProviders(): Promise<void> {
  let existing: Array<{ providerKey: string; slotNumber: number }> = [];
  try {
    existing = await prisma.emailProviderConfig.findMany({
      select: { providerKey: true, slotNumber: true },
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2021" || String(err).includes("doesn't exist")) {
      await ensureEmailProviderTableExists();
      existing = await prisma.emailProviderConfig.findMany({
        select: { providerKey: true, slotNumber: true },
      });
    } else {
      throw err;
    }
  }
  const existingKeys = new Set(existing.map((e) => e.providerKey));

  for (const key of EMAIL_PROVIDER_ORDER) {
    if (existingKeys.has(key)) continue;
    const meta = EMAIL_PROVIDERS_META[key];
    try {
      await prisma.emailProviderConfig.create({
        data: {
          slotNumber: meta.slotNumber,
          providerKey: meta.key,
          name: meta.name,
          isEnabled: false,
          enforceDailyLimit: true,
          dailyLimit: meta.defaultDailyLimit,
          sentTodayCount: 0,
          sentTodayDate: null,
          priority: meta.defaultPriority,
          smtpHost: meta.defaultSmtpHost,
          smtpPort: meta.defaultSmtpPort,
          smtpEncryption: meta.defaultSmtpEncryption,
          smtpUser: key === "RESEND" ? "resend" : null,
          smtpPassEncrypted: null,
          senderEmail: null,
          senderName: null,
          replyTo: null,
          healthStatus: "NOT_CONFIGURED",
          healthMessage: null,
        },
      });
    } catch {
      // Corrida concorrente benigna em inicialização paralela
    }
  }
}

export async function getEmailProviderConfigs(): Promise<{
  providers: EmailProviderDTO[];
  summary: EmailRouterSummaryDTO;
}> {
  await initializeDefaultEmailProviders();
  const todayKey = getSaoPauloDateKey();

  const records = await prisma.emailProviderConfig.findMany({
    orderBy: [{ slotNumber: "asc" }],
  });

  // Reset silencioso de contadores de dias anteriores
  const staleIds = records
    .filter((r) => r.sentTodayCount > 0 && r.sentTodayDate && r.sentTodayDate !== todayKey)
    .map((r) => r.id);

  if (staleIds.length > 0) {
    await prisma.emailProviderConfig.updateMany({
      where: { id: { in: staleIds } },
      data: { sentTodayCount: 0, sentTodayDate: todayKey },
    });
    for (const r of records) {
      if (staleIds.includes(r.id)) {
        r.sentTodayCount = 0;
        r.sentTodayDate = todayKey;
      }
    }
  }

  const providers = records.map((r) => mapRecordToEmailProviderDTO(r, todayKey));
  const summary = buildEmailRouterSummary(providers, todayKey);
  return { providers, summary };
}

export async function getEmailProviderByKey(
  providerKey: EmailProviderKey
): Promise<EmailProviderDTO | null> {
  await initializeDefaultEmailProviders();
  const todayKey = getSaoPauloDateKey();
  const record = await prisma.emailProviderConfig.findUnique({
    where: { providerKey },
  });
  if (!record) return null;
  return mapRecordToEmailProviderDTO(record, todayKey);
}

export async function updateEmailProviderConfig(input: {
  providerKey: EmailProviderKey;
  isEnabled?: boolean;
  enforceDailyLimit?: boolean;
  dailyLimit?: number;
  priority?: number;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpEncryption?: SmtpEncryptionType;
  smtpUser?: string | null;
  smtpPass?: string | null;
  clearPassword?: boolean;
  senderEmail?: string | null;
  senderName?: string | null;
  replyTo?: string | null;
  resetTodayCounter?: boolean;
}): Promise<EmailProviderDTO> {
  await initializeDefaultEmailProviders();
  const todayKey = getSaoPauloDateKey();
  const meta = EMAIL_PROVIDERS_META[input.providerKey];

  const current = await prisma.emailProviderConfig.findUnique({
    where: { providerKey: input.providerKey },
  });
  if (!current) {
    throw new Error(`Provedor de e-mail '${input.providerKey}' não encontrado.`);
  }

  const nextSmtpHost =
    input.smtpHost !== undefined
      ? input.smtpHost?.trim() || meta.defaultSmtpHost
      : current.smtpHost || meta.defaultSmtpHost;
  const nextSmtpPort =
    input.smtpPort !== undefined
      ? input.smtpPort || meta.defaultSmtpPort
      : current.smtpPort || meta.defaultSmtpPort;
  const nextEncryption =
    input.smtpEncryption !== undefined
      ? parseSmtpEncryption(input.smtpEncryption)
      : parseSmtpEncryption(current.smtpEncryption);
  const nextSmtpUser =
    input.smtpUser !== undefined ? input.smtpUser?.trim() || null : current.smtpUser;

  let nextPassEncrypted = current.smtpPassEncrypted;
  let credentialsChanged = false;

  if (input.clearPassword) {
    nextPassEncrypted = null;
    credentialsChanged = true;
  } else if (typeof input.smtpPass === "string" && input.smtpPass.trim().length > 0) {
    nextPassEncrypted = encryptSecret(input.smtpPass.trim());
    credentialsChanged = true;
  }

  if (
    (input.smtpHost !== undefined && nextSmtpHost !== current.smtpHost) ||
    (input.smtpPort !== undefined && nextSmtpPort !== current.smtpPort) ||
    (input.smtpUser !== undefined && nextSmtpUser !== current.smtpUser)
  ) {
    credentialsChanged = true;
  }

  const nextSenderEmail =
    input.senderEmail !== undefined
      ? input.senderEmail?.trim() || null
      : current.senderEmail;
  const nextSenderName =
    input.senderName !== undefined
      ? input.senderName?.trim() || null
      : current.senderName;
  const nextReplyTo =
    input.replyTo !== undefined ? input.replyTo?.trim() || null : current.replyTo;

  const readiness = evaluateProviderReadiness({
    smtpHost: nextSmtpHost,
    smtpPort: nextSmtpPort,
    smtpUser: nextSmtpUser,
    smtpPassEncrypted: nextPassEncrypted,
    senderEmail: nextSenderEmail,
  });

  let nextHealthStatus = current.healthStatus;
  let nextHealthMessage = current.healthMessage;

  if (!readiness.isConfigured) {
    nextHealthStatus = "NOT_CONFIGURED";
    nextHealthMessage = `Campos pendentes: ${readiness.missingFields.join(", ")}.`;
  } else if (credentialsChanged) {
    nextHealthStatus = "UNKNOWN";
    nextHealthMessage = "Credenciais atualizadas. Clique em Testar Conexão para validar.";
  }

  const updated = await prisma.emailProviderConfig.update({
    where: { providerKey: input.providerKey },
    data: {
      ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
      ...(input.enforceDailyLimit !== undefined
        ? { enforceDailyLimit: input.enforceDailyLimit }
        : {}),
      ...(input.dailyLimit !== undefined
        ? { dailyLimit: Math.max(1, Math.min(100000, Math.round(input.dailyLimit))) }
        : {}),
      ...(input.priority !== undefined
        ? { priority: Math.max(1, Math.min(999, Math.round(input.priority))) }
        : {}),
      smtpHost: nextSmtpHost,
      smtpPort: nextSmtpPort,
      smtpEncryption: nextEncryption,
      smtpUser: nextSmtpUser,
      smtpPassEncrypted: nextPassEncrypted,
      senderEmail: nextSenderEmail,
      senderName: nextSenderName,
      replyTo: nextReplyTo,
      healthStatus: nextHealthStatus,
      healthMessage: nextHealthMessage,
      ...(input.resetTodayCounter
        ? { sentTodayCount: 0, sentTodayDate: todayKey }
        : {}),
    },
  });

  return mapRecordToEmailProviderDTO(updated, todayKey);
}

export async function verifyOrTestEmailProvider(
  providerKey: EmailProviderKey,
  options?: {
    smtpHost?: string | null;
    smtpPort?: number | null;
    smtpEncryption?: SmtpEncryptionType;
    smtpUser?: string | null;
    smtpPass?: string | null;
    senderEmail?: string | null;
    senderName?: string | null;
    replyTo?: string | null;
    recipientEmail?: string | null;
  }
): Promise<{
  ok: boolean;
  healthStatus: IntegrationHealthStatus;
  message: string;
  errorCode?: string;
  providerMessageId?: string | null;
  latencyMs: number;
}> {
  await initializeDefaultEmailProviders();
  const startedAt = Date.now();
  const todayKey = getSaoPauloDateKey();
  const meta = EMAIL_PROVIDERS_META[providerKey];

  const record = await prisma.emailProviderConfig.findUnique({
    where: { providerKey },
  });
  if (!record) {
    return {
      ok: false,
      healthStatus: "NOT_CONFIGURED",
      message: "Provedor de e-mail não encontrado.",
      latencyMs: Date.now() - startedAt,
    };
  }

  const host = (options?.smtpHost?.trim() || record.smtpHost || meta.defaultSmtpHost).trim();
  const encryption = parseSmtpEncryption(
    options?.smtpEncryption || record.smtpEncryption || meta.defaultSmtpEncryption
  );
  const port = Number(options?.smtpPort || record.smtpPort || meta.defaultSmtpPort);
  const user = (options?.smtpUser?.trim() || record.smtpUser || "").trim();
  const pass =
    options?.smtpPass && options.smtpPass.trim().length > 0
      ? options.smtpPass.trim()
      : decryptSecret(record.smtpPassEncrypted);
  const senderEmail = (options?.senderEmail?.trim() || record.senderEmail || user || "").trim();
  const senderName = (
    options?.senderName?.trim() ||
    record.senderName ||
    "Consultório PSI"
  )
    .replace(/["\r\n]/g, "")
    .trim();
  const replyTo = (options?.replyTo?.trim() || record.replyTo || "").trim() || undefined;

  const missing: string[] = [];
  if (!host) missing.push("Host SMTP");
  if (!port || port <= 0 || port > 65535) missing.push("Porta SMTP");
  if (!user) missing.push("Usuário SMTP");
  if (!pass) missing.push("Senha / API Key");
  if (!senderEmail) missing.push("E-mail remetente");

  if (missing.length > 0) {
    const msg = `Preencha os campos obrigatórios antes de testar: ${missing.join(", ")}.`;
    await prisma.emailProviderConfig.update({
      where: { providerKey },
      data: {
        healthStatus: "NOT_CONFIGURED",
        healthMessage: msg,
        lastCheckedAt: new Date(),
        lastTestedAt: new Date(),
      },
    });
    return {
      ok: false,
      healthStatus: "NOT_CONFIGURED",
      message: msg,
      latencyMs: Date.now() - startedAt,
    };
  }

  try {
    const transporter = buildProviderTransport({
      host,
      port,
      encryption,
      user,
      pass,
    });

    await transporter.verify();

    const recipientEmail = options?.recipientEmail?.trim();
    if (recipientEmail) {
      const fromHeader = senderName ? `"${senderName}" <${senderEmail}>` : senderEmail;
      const info = (await transporter.sendMail({
        from: fromHeader,
        to: recipientEmail,
        replyTo,
        subject: `[Teste de Integração] ${meta.name} conectado com sucesso`,
        text: `Olá!\n\nEste é um e-mail de teste disparado pelo roteador multi-provedor do Chamada PSI utilizando ${meta.name} (${host}:${port}).\n\nSe você recebeu esta mensagem, o provedor está pronto para uso em produção.`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="margin:0 0 12px;color:#111827;">${meta.name} conectado com sucesso</h2>
          <p style="margin:0 0 12px;color:#374151;line-height:1.5;">
            Este é um disparo de teste do roteador multi-provedor de e-mails do seu sistema.
          </p>
          <p style="margin:0;color:#6b7280;font-size:13px;">
            Servidor validado: <strong>${host}:${port} (${encryption})</strong>
          </p>
        </div>`,
      })) as { messageId?: string } | undefined;

      const currentSent = getEffectiveSentToday(record, todayKey);
      await prisma.emailProviderConfig.update({
        where: { providerKey },
        data: {
          healthStatus: "CONNECTED",
          healthMessage: `E-mail de teste entregue via ${meta.name} para ${recipientEmail}.`,
          lastCheckedAt: new Date(),
          lastTestedAt: new Date(),
          lastSentAt: new Date(),
          sentTodayDate: todayKey,
          sentTodayCount: currentSent + 1,
        },
      });

      return {
        ok: true,
        healthStatus: "CONNECTED",
        message: `E-mail de teste enviado com sucesso via ${meta.name} para ${recipientEmail}!`,
        providerMessageId: info?.messageId || null,
        latencyMs: Date.now() - startedAt,
      };
    }

    const okMsg = `Conexão SMTP com ${meta.name} verificada com sucesso (${host}:${port}).`;
    await prisma.emailProviderConfig.update({
      where: { providerKey },
      data: {
        healthStatus: "CONNECTED",
        healthMessage: okMsg,
        lastCheckedAt: new Date(),
        lastTestedAt: new Date(),
      },
    });

    return {
      ok: true,
      healthStatus: "CONNECTED",
      message: okMsg,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err: unknown) {
    const classified = classifyProviderSmtpError(err, pass);
    await prisma.emailProviderConfig.update({
      where: { providerKey },
      data: {
        healthStatus: classified.healthStatus,
        healthMessage: classified.message,
        lastCheckedAt: new Date(),
        lastTestedAt: new Date(),
      },
    });
    return {
      ok: false,
      healthStatus: classified.healthStatus,
      message: classified.message,
      errorCode: classified.errorCode,
      latencyMs: Date.now() - startedAt,
    };
  }
}

export interface MultiProviderSendResult {
  ok: boolean;
  provider: string;
  providerKey?: EmailProviderKey;
  providerName?: string;
  providerMessageId?: string | null;
  healthStatus: IntegrationHealthStatus;
  errorCode?: string;
  sanitizedErrorMessage?: string;
}

/**
 * Roteador Multi-Provedor de E-mail:
 * - Retorna `null` se nenhum provedor do pool estiver ativo e configurado (permitindo fallback limpo para SystemSettings).
 * - Caso exista 1+ provedor ativo e configurado, distribui na ordem de prioridade respeitando `enforceDailyLimit`
 *   e aplicando failover automático caso um provedor falhe no envio SMTP.
 */
export async function sendEmailViaProviderRouter(
  payload: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    replyTo?: string | null;
    senderName?: string;
    allowSandbox?: boolean;
  },
  fallbackDefaults?: {
    senderName?: string | null;
    replyTo?: string | null;
  }
): Promise<MultiProviderSendResult | null> {
  const records = await prisma.emailProviderConfig.findMany({
    orderBy: [{ priority: "asc" }, { slotNumber: "asc" }],
  });

  if (records.length === 0) return null;

  const todayKey = getSaoPauloDateKey();
  const { activeConfigured, eligible, limitExhausted } = selectOrderedRoutingCandidates(
    records,
    todayKey
  );

  // Nenhum provedor ativado e configurado no pool multi-provedor -> delega ao legado/padrão
  if (activeConfigured.length === 0) {
    return null;
  }

  if (eligible.length === 0 && limitExhausted.length > 0) {
    return {
      ok: false,
      provider: "EMAIL_ROUTER",
      healthStatus: "SERVICE_UNAVAILABLE",
      errorCode: "EMAIL_DAILY_LIMIT_REACHED",
      sanitizedErrorMessage:
        "Todos os provedores de e-mail ativos atingiram o limite diário configurado para hoje. Ative outro provedor gratuito ou desative a trava de limite.",
    };
  }

  let lastFailure: MultiProviderSendResult | null = null;

  for (const record of eligible) {
    const key = (EMAIL_PROVIDER_ORDER.includes(record.providerKey as EmailProviderKey)
      ? record.providerKey
      : "CUSTOM_SMTP") as EmailProviderKey;
    const meta = EMAIL_PROVIDERS_META[key];
    const host = (record.smtpHost || meta.defaultSmtpHost).trim();
    const port = Number(record.smtpPort || meta.defaultSmtpPort);
    const encryption = parseSmtpEncryption(record.smtpEncryption || meta.defaultSmtpEncryption);
    const user = (record.smtpUser || "").trim();
    const pass = decryptSecret(record.smtpPassEncrypted);
    const senderEmail = (record.senderEmail || user).trim();
    if ((process.env.NODE_ENV === "production" || payload.allowSandbox === false) && host.toLowerCase() === "smtp.ethereal.email") {
      lastFailure = { ok: false, provider: `EMAIL_${key}`, healthStatus: "NOT_CONFIGURED", errorCode: "EMAIL_REAL_PROVIDER_REQUIRED", sanitizedErrorMessage: "Configure um provedor de e-mail para entregas reais." };
      continue;
    }
    const safeSenderName = (
      payload.senderName || record.senderName ||
      fallbackDefaults?.senderName ||
      "Consultório PSI"
    )
      .replace(/["\r\n]/g, "")
      .trim();
    const fromHeader = safeSenderName ? `"${safeSenderName}" <${senderEmail}>` : senderEmail;
    const replyTo = payload.replyTo || record.replyTo || fallbackDefaults?.replyTo || undefined;

    try {
      const transporter = buildProviderTransport({
        host,
        port,
        encryption,
        user,
        pass,
      });

      const info = (await transporter.sendMail({
        from: fromHeader,
        to: payload.to,
        replyTo,
        subject: payload.subject,
        text: payload.text,
        html: payload.html || undefined,
      })) as { messageId?: string } | undefined;

      const effectiveSent = getEffectiveSentToday(record, todayKey);
      const nextCount = effectiveSent + 1;

      await prisma.emailProviderConfig
        .update({
          where: { id: record.id },
          data: {
            sentTodayDate: todayKey,
            sentTodayCount: nextCount,
            lastSentAt: new Date(),
            lastCheckedAt: new Date(),
            healthStatus: "CONNECTED",
            healthMessage: `Último envio concluído com sucesso (${nextCount}/${record.dailyLimit} hoje).`,
          },
        })
        .catch(() => undefined);

      return {
        ok: true,
        provider: `EMAIL_${key}`,
        providerKey: key,
        providerName: record.name || meta.name,
        providerMessageId: info?.messageId || null,
        healthStatus: "CONNECTED",
      };
    } catch (err: unknown) {
      const classified = classifyProviderSmtpError(err, pass);

      await prisma.emailProviderConfig
        .update({
          where: { id: record.id },
          data: {
            healthStatus: classified.healthStatus,
            healthMessage: classified.message,
            lastCheckedAt: new Date(),
          },
        })
        .catch(() => undefined);

      lastFailure = {
        ok: false,
        provider: `EMAIL_${key}`,
        providerKey: key,
        providerName: record.name || meta.name,
        healthStatus: classified.healthStatus,
        errorCode: classified.errorCode,
        sanitizedErrorMessage: `[${record.name || meta.name}] ${classified.message}`,
      };
      // Failover automático para o próximo provedor elegível
    }
  }

  return (
    lastFailure || {
      ok: false,
      provider: "EMAIL_ROUTER",
      healthStatus: "CONNECTION_FAILED",
      errorCode: "EMAIL_ROUTER_FAILED",
      sanitizedErrorMessage: "Nenhum provedor de e-mail ativo conseguiu completar o envio.",
    }
  );
}

/**
 * Verifica a conexão do primeiro provedor ativo/configurado do roteador multi-provedor.
 * Retorna `null` se nenhum provedor do pool estiver ativo/configurado (delegando ao fallback padrão).
 */
export async function verifyActiveEmailRouterConnection(): Promise<{
  ok: boolean;
  healthStatus: IntegrationHealthStatus;
  message: string;
  errorCode?: string;
  latencyMs: number;
  providerName?: string;
} | null> {
  const startedAt = Date.now();
  let records: EmailProviderRecordLike[] = [];
  try {
    records = await prisma.emailProviderConfig.findMany({
      orderBy: [{ priority: "asc" }, { slotNumber: "asc" }],
    });
  } catch {
    return null;
  }

  if (records.length === 0) return null;

  const todayKey = getSaoPauloDateKey();
  const { activeConfigured, eligible } = selectOrderedRoutingCandidates(records, todayKey);
  if (activeConfigured.length === 0) return null;

  const target = eligible[0] || activeConfigured[0];
  const key = (EMAIL_PROVIDER_ORDER.includes(target.providerKey as EmailProviderKey)
    ? target.providerKey
    : "CUSTOM_SMTP") as EmailProviderKey;
  const meta = EMAIL_PROVIDERS_META[key];

  const verified = await verifyOrTestEmailProvider(key);
  return {
    ok: verified.ok,
    healthStatus: verified.healthStatus,
    message: verified.ok
      ? `${verified.message} (${eligible.length} de ${activeConfigured.length} provedor(es) ativo(s) disponível(is) hoje)`
      : `[${meta.name}] ${verified.message}`,
    errorCode: verified.errorCode,
    latencyMs: Date.now() - startedAt,
    providerName: meta.name,
  };
}

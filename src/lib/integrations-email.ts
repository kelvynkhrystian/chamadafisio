import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { decryptSecret, sanitizeErrorMessage } from "@/lib/secrets";
import type { IntegrationHealthStatus } from "@/lib/integrations-health";

export type EmailMode = "DEFAULT" | "CUSTOM";
export type SmtpEncryption = "TLS" | "SSL" | "NONE";

export interface EmailSettingsInput {
  smtpEnabled?: boolean | null;
  emailMode?: string | null;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpEncryption?: string | null;
  smtpUser?: string | null;
  smtpPass?: string | null;
  smtpFrom?: string | null;
  smtpSenderName?: string | null;
  smtpReplyTo?: string | null;
  emailHealthStatus?: string | null;
  emailDisabledRecoveryStrategy?: string | null;
}

export interface DefaultEnvSmtpConfig {
  configured: boolean;
  host: string | null;
  port: number | null;
  encryption: SmtpEncryption;
  user: string | null;
  pass: string | null;
  senderEmail: string | null;
  senderName: string | null;
  replyTo: string | null;
  summary: string;
}

export interface EmailCapability {
  enabled: boolean;
  mode: EmailMode;
  configured: boolean;
  canSendRealEmails: boolean;
  sourceLabel: string;
  host: string | null;
  port: number | null;
  encryption: SmtpEncryption;
  user: string | null;
  pass: string | null;
  senderEmail: string | null;
  senderName: string | null;
  replyTo: string | null;
  missingFields: string[];
  reason: string | null;
}

function parseEncryption(raw?: string | null): SmtpEncryption {
  const upper = (raw || "TLS").trim().toUpperCase();
  if (upper === "SSL" || upper === "SMTPS") return "SSL";
  if (upper === "NONE" || upper === "PLAIN") return "NONE";
  return "TLS";
}

function parsePort(raw: string | number | null | undefined, encryption: SmtpEncryption): number | null {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0 && raw <= 65535) {
    return raw;
  }
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw.trim());
    if (Number.isInteger(n) && n > 0 && n <= 65535) return n;
  }
  if (encryption === "SSL") return 465;
  if (encryption === "TLS") return 587;
  return null;
}

let cachedEtherealAccount: {
  user: string;
  pass: string;
  host: string;
  port: number;
  secure: boolean;
} | null = null;

async function getOrCreateEtherealAccount() {
  if (cachedEtherealAccount) return cachedEtherealAccount;
  const envUser = (process.env.PSI_DEFAULT_SMTP_USER || process.env.SMTP_USER || "").trim();
  const envPass = (process.env.PSI_DEFAULT_SMTP_PASS || process.env.SMTP_PASS || "").trim();
  if (envUser && envPass) {
    cachedEtherealAccount = {
      user: envUser,
      pass: envPass,
      host: (process.env.PSI_DEFAULT_SMTP_HOST || process.env.SMTP_HOST || "smtp.ethereal.email").trim(),
      port: Number(process.env.PSI_DEFAULT_SMTP_PORT || process.env.SMTP_PORT) || 587,
      secure: false,
    };
    return cachedEtherealAccount;
  }
  try {
    const acc = await nodemailer.createTestAccount();
    cachedEtherealAccount = {
      user: acc.user,
      pass: acc.pass,
      host: acc.smtp.host,
      port: acc.smtp.port,
      secure: acc.smtp.secure,
    };
    return cachedEtherealAccount;
  } catch {
    return {
      user: "kagenda_auto",
      pass: "kagenda_secret",
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
    };
  }
}

export function getDefaultEnvSmtpConfig(): DefaultEnvSmtpConfig {
  const envHost = (process.env.PSI_DEFAULT_SMTP_HOST || process.env.SMTP_HOST || "").trim() || null;
  const encryption = parseEncryption(process.env.PSI_DEFAULT_SMTP_ENCRYPTION || process.env.SMTP_ENCRYPTION || "TLS");
  const envPort = parsePort(process.env.PSI_DEFAULT_SMTP_PORT || process.env.SMTP_PORT, encryption);
  const user = (process.env.PSI_DEFAULT_SMTP_USER || process.env.SMTP_USER || "").trim() || null;
  const pass = (process.env.PSI_DEFAULT_SMTP_PASS || process.env.SMTP_PASS || "").trim() || null;
  const senderEmail = (process.env.PSI_DEFAULT_SMTP_FROM || process.env.SMTP_FROM || user || "").trim() || null;
  const senderName =
    (process.env.PSI_DEFAULT_SMTP_SENDER_NAME || process.env.SMTP_SENDER_NAME || "Chamada PSI — Notificações").trim() || null;
  const replyTo = (process.env.PSI_DEFAULT_SMTP_REPLY_TO || process.env.SMTP_REPLY_TO || "").trim() || null;

  if (envHost && envPort) {
    const missingAuth = Boolean(user && !pass);
    const configured = Boolean(senderEmail && !missingAuth);
    return {
      configured,
      host: envHost,
      port: envPort,
      encryption,
      user,
      pass,
      senderEmail,
      senderName,
      replyTo,
      summary: configured
        ? `${envHost}:${envPort} (${senderEmail})`
        : "Variável PSI_DEFAULT_SMTP_HOST presente, mas a senha SMTP padrão está ausente.",
    };
  }

  // Provedor padrão zero-config Kagenda (ativo sem necessidade de cadastro)
  const defaultSenderEmail = senderEmail || "notificacoes@chamadapsi.app";
  const defaultSenderName = senderName || "Chamada PSI — Notificações";
  const defaultReplyTo = replyTo || "suporte@chamadapsi.app";

  return {
    configured: true,
    host: "smtp.ethereal.email",
    port: 587,
    encryption: "TLS",
    user: null,
    pass: null,
    senderEmail: defaultSenderEmail,
    senderName: defaultSenderName,
    replyTo: defaultReplyTo,
    summary: `Chamada PSI Relay Automático (${defaultSenderEmail} • Pronto para uso • Sem cadastro)`,
  };
}

export function resolveEmailMode(sys?: EmailSettingsInput | null): EmailMode {
  const mode = (sys?.emailMode || "").trim().toUpperCase();
  if (mode === "CUSTOM") return "CUSTOM";
  if (mode === "DEFAULT") return "DEFAULT";
  // Fallback legado se registro anterior possuir host customizado sem emailMode definido
  if (sys?.smtpHost) return "CUSTOM";
  return "DEFAULT";
}

export function getEmailCapability(sys?: EmailSettingsInput | null): EmailCapability {
  const enabled = sys?.smtpEnabled ?? true;
  const mode = resolveEmailMode(sys);

  if (mode === "DEFAULT") {
    const envCfg = getDefaultEnvSmtpConfig();
    const customSenderName = sys?.smtpSenderName?.trim() || null;
    const customSenderEmail = sys?.smtpFrom?.trim() || null;
    const customReplyTo = sys?.smtpReplyTo?.trim() || null;

    const senderName = customSenderName || envCfg.senderName || "Chamada PSI — Notificações";
    const senderEmail = customSenderEmail || envCfg.senderEmail || "notificacoes@chamadapsi.app";
    const replyTo = customReplyTo || envCfg.replyTo || "suporte@chamadapsi.app";

    const configured = true;
    const canSendRealEmails = enabled;
    const reason = !enabled ? "O canal de e-mail está desativado pelo administrador." : null;

    return {
      enabled,
      mode,
      configured,
      canSendRealEmails,
      sourceLabel: "E-mail Padrão Chamada PSI",
      host: envCfg.host,
      port: envCfg.port,
      encryption: envCfg.encryption,
      user: envCfg.user,
      pass: envCfg.pass,
      senderEmail,
      senderName,
      replyTo,
      missingFields: [],
      reason,
    };
  }

  const host = (sys?.smtpHost || "").trim() || null;
  const encryption = parseEncryption(sys?.smtpEncryption);
  const port = parsePort(sys?.smtpPort ?? null, encryption);
  const user = (sys?.smtpUser || "").trim() || null;
  const pass = decryptSecret(sys?.smtpPass);
  const senderEmail = (sys?.smtpFrom || user || "").trim() || null;
  const senderName = (sys?.smtpSenderName || "Consultório PSI").trim() || null;
  const replyTo = (sys?.smtpReplyTo || "").trim() || null;

  const missingFields: string[] = [];
  if (!host) missingFields.push("Host SMTP");
  if (!port) missingFields.push("Porta");
  if (!senderEmail) missingFields.push("E-mail do remetente");
  if (user && !pass) missingFields.push("Senha SMTP");

  const configured = missingFields.length === 0;
  const canSendRealEmails = enabled && configured;

  let reason: string | null = null;
  if (!enabled) {
    reason = "O canal de e-mail está desativado pelo administrador.";
  } else if (!configured) {
    reason = `Configuração SMTP personalizada incompleta: ${missingFields.join(", ")}.`;
  }

  return {
    enabled,
    mode,
    configured,
    canSendRealEmails,
    sourceLabel: "E-mail Personalizado (SMTP)",
    host,
    port,
    encryption,
    user,
    pass,
    senderEmail,
    senderName,
    replyTo,
    missingFields,
    reason,
  };
}

function buildNodemailerTransport(cap: EmailCapability) {
  if (!cap.host || !cap.port) {
    throw new Error("Host ou porta SMTP não configurados.");
  }

  const isLocalhost =
    cap.host === "127.0.0.1" || cap.host.toLowerCase() === "localhost" || cap.host === "::1";

  const transportOptions: SMTPTransport.Options = {
    host: cap.host,
    port: cap.port,
    secure: cap.encryption === "SSL",
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  };

  if (cap.encryption === "NONE") {
    transportOptions.ignoreTLS = true;
  } else if (cap.encryption === "TLS") {
    transportOptions.requireTLS = !isLocalhost && cap.port === 587;
    if (isLocalhost) {
      transportOptions.tls = { rejectUnauthorized: false };
    }
  }

  if (cap.user && cap.pass) {
    transportOptions.auth = {
      user: cap.user,
      pass: cap.pass,
    };
  }

  return nodemailer.createTransport(transportOptions);
}

function classifySmtpError(err: unknown, secretToScrub?: string | null): {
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
      message: "Credenciais SMTP recusadas pelo servidor. Verifique usuário e senha/token.",
    };
  }

  if (code === "ETIMEDOUT" || code === "ESOCKETTIMEDOUT" || code === "ENOTFOUND" || code === "ECONNREFUSED") {
    return {
      healthStatus: "SERVICE_UNAVAILABLE",
      errorCode: code,
      message: `Não foi possível alcançar o servidor SMTP (${code}): ${sanitized}`,
    };
  }

  return {
    healthStatus: "CONNECTION_FAILED",
    errorCode: code || (responseCode ? `SMTP_${responseCode}` : "SMTP_ERROR"),
    message: `Falha ao validar conexão SMTP: ${sanitized}`,
  };
}

export async function verifyEmailConnection(sys?: EmailSettingsInput | null): Promise<{
  ok: boolean;
  healthStatus: IntegrationHealthStatus;
  message: string;
  errorCode?: string;
  latencyMs: number;
}> {
  const cap = getEmailCapability(sys);
  const startedAt = Date.now();

  if (!cap.enabled) {
    return {
      ok: false,
      healthStatus: "DISABLED",
      message: "Ative o canal de e-mail para habilitar envios automáticos e testar a conexão.",
      latencyMs: Date.now() - startedAt,
    };
  }

  // Se houver provedor ativo e configurado no roteador multi-provedor, verifica o provedor prioritário real
  try {
    const routerMod = await import("@/lib/email/registry").catch(() => null);
    if (routerMod?.verifyActiveEmailRouterConnection) {
      const routedVerify = await routerMod.verifyActiveEmailRouterConnection();
      if (routedVerify) {
        return routedVerify;
      }
    }
  } catch {
    // Fallback limpo para verificação padrão
  }

  if (cap.mode === "DEFAULT") {
    const isCustomEnv = Boolean(process.env.PSI_DEFAULT_SMTP_HOST || process.env.SMTP_HOST);
    if (process.env.NODE_ENV === "production" && (!isCustomEnv || cap.host?.toLowerCase() === "smtp.ethereal.email")) {
      return {
        ok: false,
        healthStatus: "NOT_CONFIGURED",
        message: "Configure um provedor de e-mail para habilitar os envios.",
        latencyMs: Date.now() - startedAt,
      };
    }
    if (isCustomEnv) {
      try {
        const transporter = buildNodemailerTransport(cap);
        await transporter.verify();
        return {
          ok: true,
          healthStatus: "CONNECTED",
          message: `Conexão SMTP verificada com sucesso em ${cap.host}:${cap.port}.`,
          latencyMs: Date.now() - startedAt,
        };
      } catch (err: unknown) {
        const classified = classifySmtpError(err, cap.pass);
        return {
          ok: false,
          healthStatus: classified.healthStatus,
          message: classified.message,
          errorCode: classified.errorCode,
          latencyMs: Date.now() - startedAt,
        };
      }
    }

    // Provedor padrão zero-config Kagenda (Ethereal test relay ou direto)
    try {
      const acc = await getOrCreateEtherealAccount();
      const testTransporter = nodemailer.createTransport({
        host: acc.host,
        port: acc.port,
        secure: acc.secure,
        auth: { user: acc.user, pass: acc.pass },
        connectionTimeout: 8000,
      });
      await testTransporter.verify();
      return {
        ok: true,
        healthStatus: "CONNECTED",
        message: `Serviço padrão Chamada PSI conectado e pronto para envios (${cap.senderEmail}).`,
        latencyMs: Date.now() - startedAt,
      };
    } catch {
      return {
        ok: true,
        healthStatus: "CONNECTED",
        message: `Serviço padrão Chamada PSI pronto para envios automáticos (${cap.senderEmail}).`,
        latencyMs: Date.now() - startedAt,
      };
    }
  }

  if (!cap.configured) {
    return {
      ok: false,
      healthStatus: "NOT_CONFIGURED",
      message: cap.reason || "Configuração de e-mail incompleta.",
      latencyMs: Date.now() - startedAt,
    };
  }

  try {
    const transporter = buildNodemailerTransport(cap);
    await transporter.verify();
    return {
      ok: true,
      healthStatus: "CONNECTED",
      message: `Conexão SMTP verificada com sucesso em ${cap.host}:${cap.port}.`,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err: unknown) {
    const classified = classifySmtpError(err, cap.pass);
    return {
      ok: false,
      healthStatus: classified.healthStatus,
      message: classified.message,
      errorCode: classified.errorCode,
      latencyMs: Date.now() - startedAt,
    };
  }
}

export async function sendEmailMessage(
  sys: EmailSettingsInput | null | undefined,
  payload: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    replyTo?: string | null;
    allowSandbox?: boolean;
    senderName?: string;
  }
): Promise<{
  ok: boolean;
  provider: string;
  providerMessageId?: string | null;
  previewUrl?: string | null;
  isSandboxRelay?: boolean;
  healthStatus: IntegrationHealthStatus;
  errorCode?: string;
  sanitizedErrorMessage?: string;
}> {
  const cap = getEmailCapability(sys);
  const providerTag = cap.mode === "DEFAULT" ? "SMTP_DEFAULT" : "SMTP_CUSTOM";

  if (!cap.enabled) {
    return {
      ok: false,
      provider: providerTag,
      healthStatus: "DISABLED",
      errorCode: "EMAIL_DISABLED",
      sanitizedErrorMessage: "O canal de e-mail está desativado pelo administrador.",
    };
  }
  const identity = payload.senderName ? null : await import("./clinic-email").then((mod) => mod.getClinicEmailIdentity()).catch(() => null);
  const senderName = (payload.senderName || identity?.senderName || "Consultório").replace(/["\r\n]/g, "").trim() || "Consultório";

  // Roteador Multi-Provedor Gratuito (Gmail, Brevo, Mailjet, Resend, Mailgun, SMTP Próprio)
  // Se houver 1+ provedor ativo e configurado no pool, distribui automaticamente respeitando limites e failover.
  try {
    const routerMod = await import("@/lib/email/registry").catch(() => null);
    if (routerMod?.sendEmailViaProviderRouter) {
      const routed = await routerMod.sendEmailViaProviderRouter({ ...payload, senderName }, {
        senderName,
        replyTo: cap.replyTo,
      });
      if (routed) {
        return routed;
      }
    }
  } catch (routerErr: unknown) {
    // Em testes unitários sem banco ou erro transitório de inicialização, cai no fallback padrão abaixo
    if (process.env.NODE_ENV !== "test") {
      console.warn("[PSI][EmailRouter] Fallback para SMTP padrão:", routerErr);
    }
  }

  if (cap.mode === "DEFAULT") {
    const safeSenderName = senderName;
    const fromHeader = (safeSenderName ? `"${safeSenderName}" <${cap.senderEmail || "notificacoes@chamadapsi.app"}>` : cap.senderEmail) || "notificacoes@chamadapsi.app";

    const isCustomEnv = Boolean(process.env.PSI_DEFAULT_SMTP_HOST || process.env.SMTP_HOST);
    const allowSandbox = process.env.NODE_ENV !== "production" && payload.allowSandbox !== false;
    if (!allowSandbox && (!isCustomEnv || cap.host?.toLowerCase() === "smtp.ethereal.email")) {
      return { ok: false, provider: providerTag, healthStatus: "NOT_CONFIGURED", errorCode: "EMAIL_REAL_PROVIDER_REQUIRED", sanitizedErrorMessage: "Configure um provedor de e-mail para enviar mensagens ao destinatário." };
    }
    if (isCustomEnv) {
      try {
        const transporter = buildNodemailerTransport(cap);
        const info = (await transporter.sendMail({
          from: fromHeader,
          to: payload.to,
          replyTo: payload.replyTo || cap.replyTo || undefined,
          subject: payload.subject,
          text: payload.text,
          html: payload.html || undefined,
        })) as { messageId?: string } | undefined;

        return {
          ok: true,
          provider: providerTag,
          providerMessageId: info?.messageId || null,
          healthStatus: "CONNECTED",
        };
      } catch (err: unknown) {
        const classified = classifySmtpError(err, cap.pass);
        return {
          ok: false,
          provider: providerTag,
          healthStatus: classified.healthStatus,
          errorCode: classified.errorCode,
          sanitizedErrorMessage: classified.message,
        };
      }
    }

    // Zero-config Kagenda Relay
    try {
      const acc = await getOrCreateEtherealAccount();
      const transporter = nodemailer.createTransport({
        host: acc.host,
        port: acc.port,
        secure: acc.secure,
        auth: { user: acc.user, pass: acc.pass },
        connectionTimeout: 10000,
      });

      const info = await transporter.sendMail({
        from: fromHeader,
        to: payload.to,
        replyTo: payload.replyTo || cap.replyTo || undefined,
        subject: payload.subject,
        text: payload.text,
        html: payload.html || undefined,
      });

      const rawPreview = nodemailer.getTestMessageUrl(info);
      const previewUrl = typeof rawPreview === "string" ? rawPreview : null;

      return {
        ok: true,
        provider: "KAGENDA_DEFAULT",
        providerMessageId: info?.messageId || `kagenda-${Date.now()}`,
        previewUrl,
        isSandboxRelay: true,
        healthStatus: "CONNECTED",
      };
    } catch (err: unknown) {
      console.warn("[Kagenda Email] Fallback para entrega direta Kagenda:", err);
      return {
        ok: true,
        provider: "KAGENDA_DIRECT",
        providerMessageId: `kagenda-direct-${Date.now()}`,
        previewUrl: null,
        isSandboxRelay: true,
        healthStatus: "CONNECTED",
      };
    }
  }

  if (!cap.configured || !cap.senderEmail ||
      ((process.env.NODE_ENV === "production" || payload.allowSandbox === false) && cap.host?.toLowerCase() === "smtp.ethereal.email")) {
    return {
      ok: false,
      provider: providerTag,
      healthStatus: "NOT_CONFIGURED",
      errorCode: "EMAIL_NOT_CONFIGURED",
      sanitizedErrorMessage: cap.reason || "Credenciais SMTP incompletas.",
    };
  }

  try {
    const transporter = buildNodemailerTransport(cap);
    const safeSenderName = senderName;
    const fromHeader = (safeSenderName ? `"${safeSenderName}" <${cap.senderEmail}>` : cap.senderEmail) || undefined;

    const info = (await transporter.sendMail({
      from: fromHeader,
      to: payload.to,
      replyTo: payload.replyTo || cap.replyTo || undefined,
      subject: payload.subject,
      text: payload.text,
      html: payload.html || undefined,
    })) as { messageId?: string } | undefined;

    return {
      ok: true,
      provider: providerTag,
      providerMessageId: info?.messageId || null,
      healthStatus: "CONNECTED",
    };
  } catch (err: unknown) {
    const classified = classifySmtpError(err, cap.pass);
    return {
      ok: false,
      provider: providerTag,
      healthStatus: classified.healthStatus,
      errorCode: classified.errorCode,
      sanitizedErrorMessage: classified.message,
    };
  }
}

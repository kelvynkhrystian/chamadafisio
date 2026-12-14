import { prisma } from "@/lib/prisma";
import { getValidGoogleAccessToken } from "@/lib/google-calendar";
import {
  getDecryptedGatewayCredentials,
  getPaymentProvider,
  initializeDefaultGateways,
} from "@/lib/payments/registry";
import type { PaymentProviderKey } from "@/lib/payments/types";
import type { SupportedVideoProvider } from "@/lib/video-provider";

export const PAYMENT_OUTAGE_MESSAGE =
  "Estamos com problemas no pagamento no momento. Entre em contato pelo WhatsApp do consultório para concluir seu agendamento.";

export interface VideoProbeResult {
  provider: SupportedVideoProvider;
  ok: boolean;
  status: "OK" | "ERROR" | "NOT_CONFIGURED";
  message: string;
}

export interface VideoFailoverDecision {
  previousProvider: SupportedVideoProvider;
  nextProvider: SupportedVideoProvider;
  failoverApplied: boolean;
  reason: string;
}

export interface PaymentProbeItem {
  providerKey: PaymentProviderKey;
  name: string;
  wasEnabled: boolean;
  isEnabledAfter: boolean;
  ok: boolean;
  autoDisabled: boolean;
  message: string;
}

export interface HealthMonitorReport {
  checkedAt: string;
  trigger: "AUTOMATIC_12H" | "MANUAL" | "CRON" | "LAZY_CHECK";
  overallStatus: "OK" | "FALLBACK_APPLIED" | "DEGRADED" | "PAYMENT_OUTAGE";
  video: {
    previousProvider: SupportedVideoProvider;
    activeProvider: SupportedVideoProvider;
    preferredProvider: SupportedVideoProvider;
    failoverApplied: boolean;
    failoverReason: string;
    probes: Record<SupportedVideoProvider, VideoProbeResult>;
  };
  payments: {
    checkedCount: number;
    activeCount: number;
    disabledNow: PaymentProbeItem[];
    items: PaymentProbeItem[];
    allPaymentsOffline: boolean;
    outageMessage: string | null;
  };
}

/**
 * Regra determinística de failover de vídeo em cascata:
 * GOOGLE_MEET -> JITSI -> PEERJS (padrão interno do site).
 */
export function resolveVideoFailover(
  currentActive: SupportedVideoProvider,
  probes: Record<SupportedVideoProvider, VideoProbeResult>
): VideoFailoverDecision {
  if (currentActive === "GOOGLE_MEET") {
    if (probes.GOOGLE_MEET.ok) {
      return {
        previousProvider: "GOOGLE_MEET",
        nextProvider: "GOOGLE_MEET",
        failoverApplied: false,
        reason: "Google Meet operacional.",
      };
    }
    if (probes.JITSI.ok) {
      return {
        previousProvider: "GOOGLE_MEET",
        nextProvider: "JITSI",
        failoverApplied: true,
        reason: `Google Meet indisponível (${probes.GOOGLE_MEET.message}). Alternado automaticamente para Jitsi Meet.`,
      };
    }
    return {
      previousProvider: "GOOGLE_MEET",
      nextProvider: "PEERJS",
      failoverApplied: true,
      reason: `Google Meet e Jitsi Meet indisponíveis. Alternado automaticamente para PSI Teleconsulta (sala interna do site).`,
    };
  }

  if (currentActive === "JITSI") {
    if (probes.JITSI.ok) {
      return {
        previousProvider: "JITSI",
        nextProvider: "JITSI",
        failoverApplied: false,
        reason: "Jitsi Meet operacional.",
      };
    }
    return {
      previousProvider: "JITSI",
      nextProvider: "PEERJS",
      failoverApplied: true,
      reason: `Jitsi Meet indisponível (${probes.JITSI.message}). Alternado automaticamente para PSI Teleconsulta (sala interna do site).`,
    };
  }

  // PEERJS é o provedor nativo interno do site (última linha de contingência)
  return {
    previousProvider: "PEERJS",
    nextProvider: "PEERJS",
    failoverApplied: false,
    reason: probes.PEERJS.ok
      ? "PSI Teleconsulta (interno) operacional."
      : `PSI Teleconsulta mantido como contingência interna (${probes.PEERJS.message}).`,
  };
}

/**
 * Avalia o resultado consolidado dos meios de pagamento após o probe.
 */
export function evaluatePaymentHealthSummary(items: PaymentProbeItem[]) {
  const activeItems = items.filter((item) => item.isEnabledAfter);
  const disabledNow = items.filter((item) => item.autoDisabled);
  const allPaymentsOffline = activeItems.length === 0;

  return {
    checkedCount: items.filter((i) => i.wasEnabled).length,
    activeCount: activeItems.length,
    disabledNow,
    items,
    allPaymentsOffline,
    outageMessage: allPaymentsOffline ? PAYMENT_OUTAGE_MESSAGE : null,
  };
}

export async function probeGoogleMeetLive(sys: {
  googleMeetClientId?: string | null;
  googleMeetClientSecret?: string | null;
  googleMeetRefreshToken?: string | null;
  googleMeetStatus?: string | null;
} | null): Promise<VideoProbeResult> {
  const clientId = sys?.googleMeetClientId || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = sys?.googleMeetClientSecret || process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret || !sys?.googleMeetRefreshToken || sys?.googleMeetStatus !== "CONNECTED") {
    return {
      provider: "GOOGLE_MEET",
      ok: false,
      status: "NOT_CONFIGURED",
      message: "Conta Google Meet não conectada via OAuth.",
    };
  }

  try {
    const accessToken = await getValidGoogleAccessToken();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const res = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary?fields=id",
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: controller.signal,
        }
      );
      clearTimeout(timeout);

      if (res.ok) {
        return {
          provider: "GOOGLE_MEET",
          ok: true,
          status: "OK",
          message: "Google Meet / Calendar API operacional.",
        };
      }

      return {
        provider: "GOOGLE_MEET",
        ok: false,
        status: "ERROR",
        message: `Google Calendar API respondeu com HTTP ${res.status}.`,
      };
    } catch (fetchErr: unknown) {
      clearTimeout(timeout);
      const msg = fetchErr instanceof Error ? fetchErr.message : "Tempo limite excedido";
      return {
        provider: "GOOGLE_MEET",
        ok: false,
        status: "ERROR",
        message: `Falha de rede ao consultar Google Calendar API (${msg}).`,
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Falha na autenticação Google OAuth.";
    return {
      provider: "GOOGLE_MEET",
      ok: false,
      status: "ERROR",
      message: msg,
    };
  }
}

export async function probeJitsiLive(rawDomain?: string | null): Promise<VideoProbeResult> {
  const cleanDomain = (rawDomain || process.env.JITSI_DOMAIN || "meet.jit.si")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .toLowerCase();

  // Anti-SSRF: bloqueia hosts locais ou IPs privados
  if (
    !cleanDomain ||
    !/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/i.test(cleanDomain) ||
    /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/i.test(
      cleanDomain
    )
  ) {
    return {
      provider: "JITSI",
      ok: false,
      status: "ERROR",
      message: "Domínio Jitsi inválido ou privado.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`https://${cleanDomain}`, {
      method: "GET",
      signal: controller.signal,
      headers: { "User-Agent": "PSI-HealthMonitor/1.0" },
    });
    clearTimeout(timeout);

    if (res.status >= 200 && res.status < 400) {
      return {
        provider: "JITSI",
        ok: true,
        status: "OK",
        message: `Servidor Jitsi (${cleanDomain}) operacional.`,
      };
    }

    return {
      provider: "JITSI",
      ok: false,
      status: "ERROR",
      message: `Servidor Jitsi (${cleanDomain}) respondeu HTTP ${res.status}.`,
    };
  } catch (err: unknown) {
    clearTimeout(timeout);
    const msg = err instanceof Error ? err.message : "Tempo limite excedido";
    return {
      provider: "JITSI",
      ok: false,
      status: "ERROR",
      message: `Jitsi (${cleanDomain}) inacessível (${msg}).`,
    };
  }
}

export async function probePeerJsLive(sys: {
  peerJsServerHost?: string | null;
  peerJsServerPort?: number | null;
  peerJsPath?: string | null;
  peerJsSecure?: boolean | null;
} | null): Promise<VideoProbeResult> {
  const host = (sys?.peerJsServerHost || process.env.PEERJS_SERVER_HOST || "0.peerjs.com").trim();
  const port = sys?.peerJsServerPort ?? (host === "0.peerjs.com" ? 443 : 9000);
  const pathRaw = (sys?.peerJsPath || (host === "0.peerjs.com" ? "/" : "/peerjs")).trim();
  const cleanPath = pathRaw.startsWith("/") ? pathRaw.replace(/\/+$/, "") : `/${pathRaw.replace(/\/+$/, "")}`;
  const secure = sys?.peerJsSecure ?? true;
  const proto = secure ? "https" : "http";

  const portPart = (secure && port === 443) || (!secure && port === 80) ? "" : `:${port}`;
  const probeUrl = `${proto}://${host}${portPart}${cleanPath}/peerjs/id`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(probeUrl, {
      method: "GET",
      signal: controller.signal,
      headers: { "User-Agent": "PSI-HealthMonitor/1.0" },
    });
    clearTimeout(timeout);

    if (res.status < 500) {
      return {
        provider: "PEERJS",
        ok: true,
        status: "OK",
        message: `Sinalização PSI Teleconsulta (${host}) acessível.`,
      };
    }
    return {
      provider: "PEERJS",
      ok: false,
      status: "ERROR",
      message: `Sinalização PSI Teleconsulta (${host}) respondeu HTTP ${res.status}.`,
    };
  } catch (err: unknown) {
    clearTimeout(timeout);
    const msg = err instanceof Error ? err.message : "Tempo limite excedido";
    return {
      provider: "PEERJS",
      ok: false,
      status: "ERROR",
      message: `Sinalização externa indisponível (${msg}).`,
    };
  }
}

async function notifyAdminAlert(params: {
  eventType: string;
  title: string;
  message: string;
  targetUrl: string;
  auditAction: string;
  auditDetails: Record<string, unknown>;
}) {
  try {
    const admin = await prisma.adminAccount.findFirst({ select: { id: true } });
    if (admin) {
      await prisma.notification.create({
        data: {
          recipientId: admin.id,
          recipientRole: "ADMIN",
          eventType: params.eventType,
          title: params.title,
          message: params.message,
          targetUrl: params.targetUrl,
          relatedEntityType: "SystemSettings",
          relatedEntityId: "default",
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: admin?.id || null,
        userRole: "SYSTEM",
        action: params.auditAction,
        resource: "SystemSettings",
        resourceId: "default",
        details: JSON.stringify(params.auditDetails),
        ipAddress: "127.0.0.1",
      },
    });
  } catch (err) {
    console.warn("[HealthMonitor] Aviso ao registrar alerta/auditoria:", err);
  }
}

// Estado global singleton para travar execuções concorrentes e o agendador de 12h
const globalMonitor = globalThis as unknown as {
  __psiHealthMonitorRunning?: boolean;
  __psiHealthMonitorTimer?: ReturnType<typeof setInterval>;
  __psiHealthMonitorLastFreshnessCheckMs?: number;
};

/**
 * Executa a verificação completa de chamadas de vídeo (com failover em cascata)
 * e formas de pagamento (desativando automaticamente qualquer gateway offline).
 */
export async function runHealthMonitorCheck(options?: {
  trigger?: "AUTOMATIC_12H" | "MANUAL" | "CRON" | "LAZY_CHECK";
}): Promise<HealthMonitorReport> {
  const trigger = options?.trigger || "MANUAL";

  if (globalMonitor.__psiHealthMonitorRunning) {
    // Se já houver uma execução em andamento, devolve o último snapshot salvo
    const current = await prisma.systemSettings.findUnique({ where: { id: "default" } });
    if (current?.autoHealthLastSummary) {
      try {
        return JSON.parse(current.autoHealthLastSummary) as HealthMonitorReport;
      } catch {
        // segue fluxo se JSON estiver ausente
      }
    }
  }

  globalMonitor.__psiHealthMonitorRunning = true;
  const now = new Date();

  try {
    await initializeDefaultGateways();

    const sys = await prisma.systemSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });

    const currentVideoProvider = (
      ["GOOGLE_MEET", "JITSI", "PEERJS"].includes(sys.activeVideoProvider)
        ? sys.activeVideoProvider
        : "PEERJS"
    ) as SupportedVideoProvider;

    const preferredVideoProvider = (
      sys.preferredVideoProvider &&
      ["GOOGLE_MEET", "JITSI", "PEERJS"].includes(sys.preferredVideoProvider)
        ? sys.preferredVideoProvider
        : currentVideoProvider
    ) as SupportedVideoProvider;

    // 1. Verifica os 3 provedores de vídeo em paralelo
    const [googleProbe, jitsiProbe, peerProbe] = await Promise.all([
      probeGoogleMeetLive(sys),
      probeJitsiLive(sys.jitsiDomain),
      probePeerJsLive(sys),
    ]);

    const videoProbes: Record<SupportedVideoProvider, VideoProbeResult> = {
      GOOGLE_MEET: googleProbe,
      JITSI: jitsiProbe,
      PEERJS: peerProbe,
    };

    const failoverDecision = resolveVideoFailover(currentVideoProvider, videoProbes);

    // 2. Verifica todas as formas de pagamento
    const allGateways = await prisma.gatewayConfiguration.findMany({
      orderBy: { slotNumber: "asc" },
    });

    const paymentItems: PaymentProbeItem[] = [];
    let defaultWasDisabled = false;

    for (const gw of allGateways) {
      const providerKey = gw.providerKey as PaymentProviderKey;

      if (!gw.isEnabled) {
        paymentItems.push({
          providerKey,
          name: gw.name,
          wasEnabled: false,
          isEnabledAfter: false,
          ok: gw.healthStatus === "CONNECTED",
          autoDisabled: false,
          message: "Desativado manualmente ou anteriormente.",
        });
        continue;
      }

      // Gateway está ativado -> testa conectividade/configuração real
      let testOk = false;
      let testMessage = "";

      try {
        const dec = await getDecryptedGatewayCredentials(providerKey);
        const providerImpl = getPaymentProvider(providerKey);
        const testRes = await providerImpl.testConnection(
          dec?.credentials || {},
          dec?.environment || (gw.isSandbox ? "SANDBOX" : "PRODUCTION")
        );
        testOk = Boolean(testRes.success);
        testMessage =
          testRes.message ||
          (testOk ? "Gateway operacional." : "Falha na verificação automática.");
      } catch (err: unknown) {
        testOk = false;
        testMessage =
          err instanceof Error ? err.message : "Erro inesperado ao testar gateway.";
      }

      if (testOk) {
        await prisma.gatewayConfiguration.update({
          where: { providerKey },
          data: {
            healthStatus: "CONNECTED",
            healthMessage: testMessage,
            lastCheckedAt: now,
            lastTestedAt: now,
          },
        });

        paymentItems.push({
          providerKey,
          name: gw.name,
          wasEnabled: true,
          isEnabledAfter: true,
          ok: true,
          autoDisabled: false,
          message: testMessage,
        });
      } else {
        // Desativa automaticamente o gateway offline!
        if (gw.isDefault) {
          defaultWasDisabled = true;
        }

        const autoDisabledMsg = `[Desativado automaticamente pelo monitor] ${testMessage}`;
        await prisma.gatewayConfiguration.update({
          where: { providerKey },
          data: {
            isEnabled: false,
            isDefault: false,
            healthStatus: "ERROR",
            healthMessage: autoDisabledMsg,
            lastCheckedAt: now,
            lastTestedAt: now,
          },
        });

        paymentItems.push({
          providerKey,
          name: gw.name,
          wasEnabled: true,
          isEnabledAfter: false,
          ok: false,
          autoDisabled: true,
          message: autoDisabledMsg,
        });
      }
    }

    // Se o gateway padrão foi desativado e ainda existe algum outro ativo, promove o próximo saudável
    const remainingActive = paymentItems.filter((i) => i.isEnabledAfter);
    if (defaultWasDisabled && remainingActive.length > 0) {
      const nextDefault =
        remainingActive.find((i) => i.providerKey !== "IN_PERSON") || remainingActive[0];
      await prisma.gatewayConfiguration.update({
        where: { providerKey: nextDefault.providerKey },
        data: { isDefault: true },
      });
    }

    const paymentSummary = evaluatePaymentHealthSummary(paymentItems);

    // 3. Calcula status geral consolidado
    let overallStatus: HealthMonitorReport["overallStatus"] = "OK";
    if (paymentSummary.allPaymentsOffline) {
      overallStatus = "PAYMENT_OUTAGE";
    } else if (failoverDecision.failoverApplied || paymentSummary.disabledNow.length > 0) {
      overallStatus = "FALLBACK_APPLIED";
    } else if (!videoProbes[failoverDecision.nextProvider].ok) {
      overallStatus = "DEGRADED";
    }

    const report: HealthMonitorReport = {
      checkedAt: now.toISOString(),
      trigger,
      overallStatus,
      video: {
        previousProvider: currentVideoProvider,
        activeProvider: failoverDecision.nextProvider,
        preferredProvider: preferredVideoProvider,
        failoverApplied: failoverDecision.failoverApplied,
        failoverReason: failoverDecision.reason,
        probes: videoProbes,
      },
      payments: paymentSummary,
    };

    // 4. Persiste atualização em SystemSettings (incluindo failover de vídeo se aplicável)
    await prisma.systemSettings.update({
      where: { id: "default" },
      data: {
        activeVideoProvider: failoverDecision.nextProvider,
        preferredVideoProvider,
        peerJsLastTestedAt: now,
        peerJsTestStatus: peerProbe.ok ? "SUCCESS" : "FAILED",
        autoHealthLastRunAt: now,
        autoHealthLastStatus: overallStatus,
        autoHealthLastSummary: JSON.stringify(report),
      },
    });

    // 5. Dispara alertas ao Admin e trilha de auditoria quando houver failover ou indisponibilidade
    if (failoverDecision.failoverApplied) {
      await notifyAdminAlert({
        eventType: "SYSTEM_VIDEO_FAILOVER",
        title: "Contingência de Vídeo Ativada",
        message: failoverDecision.reason,
        targetUrl: "/admin/configuracoes?tab=video",
        auditAction: "HEALTH_MONITOR_VIDEO_FAILOVER",
        auditDetails: {
          trigger,
          from: currentVideoProvider,
          to: failoverDecision.nextProvider,
          reason: failoverDecision.reason,
        },
      });
    }

    if (paymentSummary.disabledNow.length > 0) {
      const names = paymentSummary.disabledNow.map((p) => p.name).join(", ");
      await notifyAdminAlert({
        eventType: "SYSTEM_PAYMENT_AUTO_DISABLED",
        title: "Forma(s) de Pagamento Desativada(s) Automaticamente",
        message: `O monitor detectou falha e desativou: ${names}. Verifique as credenciais em Integrações → Pagamentos.`,
        targetUrl: "/admin/integracoes?tab=pagamentos",
        auditAction: "HEALTH_MONITOR_PAYMENT_DISABLED",
        auditDetails: {
          trigger,
          disabled: paymentSummary.disabledNow.map((p) => ({
            provider: p.providerKey,
            message: p.message,
          })),
        },
      });
    }

    if (paymentSummary.allPaymentsOffline) {
      await notifyAdminAlert({
        eventType: "SYSTEM_PAYMENT_OUTAGE",
        title: "Todas as Formas de Pagamento Estão Offline",
        message:
          "Nenhum meio de pagamento (nem presencial) está ativo. O site está orientando pacientes a entrar em contato pelo WhatsApp.",
        targetUrl: "/admin/integracoes?tab=pagamentos",
        auditAction: "HEALTH_MONITOR_ALL_PAYMENTS_OFFLINE",
        auditDetails: { trigger, activeCount: 0 },
      });
    }

    return report;
  } finally {
    globalMonitor.__psiHealthMonitorRunning = false;
  }
}

/**
 * Verifica se o intervalo configurado (padrão 12h) já venceu e dispara o check em segundo plano.
 * Seguro para chamar de rotas públicas ou do agendador sem bloquear requisições.
 */
export async function ensureFreshHealthMonitor(
  trigger: "AUTOMATIC_12H" | "LAZY_CHECK" = "LAZY_CHECK"
): Promise<boolean> {
  if (globalMonitor.__psiHealthMonitorRunning) return false;

  const nowMs = Date.now();
  // Evita consultar o banco em toda requisição pública (verifica no máximo a cada 5 minutos em memória)
  if (
    trigger === "LAZY_CHECK" &&
    globalMonitor.__psiHealthMonitorLastFreshnessCheckMs &&
    nowMs - globalMonitor.__psiHealthMonitorLastFreshnessCheckMs < 5 * 60 * 1000
  ) {
    return false;
  }
  globalMonitor.__psiHealthMonitorLastFreshnessCheckMs = nowMs;

  try {
    const sys = await prisma.systemSettings.findUnique({
      where: { id: "default" },
      select: {
        autoHealthMonitorEnabled: true,
        autoHealthCheckIntervalHours: true,
        autoHealthLastRunAt: true,
      },
    });

    if (!sys || !sys.autoHealthMonitorEnabled) {
      return false;
    }

    const intervalHours = Math.max(1, sys.autoHealthCheckIntervalHours || 12);
    const intervalMs = intervalHours * 60 * 60 * 1000;
    const lastRunMs = sys.autoHealthLastRunAt ? sys.autoHealthLastRunAt.getTime() : 0;

    if (!lastRunMs || nowMs - lastRunMs >= intervalMs) {
      void runHealthMonitorCheck({ trigger }).catch((err) => {
        console.warn("[HealthMonitor] Erro na verificação periódica em segundo plano:", err);
      });
      return true;
    }

    return false;
  } catch (err) {
    console.warn("[HealthMonitor] Aviso ao verificar agendamento periódico:", err);
    return false;
  }
}

/**
 * Inicia o agendador interno do processo Node.js (chamado pelo src/instrumentation.ts).
 * Acorda a cada 15 minutos e dispara a checagem sempre que >= 12 horas se passarem.
 */
export function startHealthMonitorScheduler() {
  if (globalMonitor.__psiHealthMonitorTimer) {
    return;
  }

  // Checagem suave 30s após boot caso já tenha passado 12h desde a última execução
  const startupTimer = setTimeout(() => {
    void ensureFreshHealthMonitor("AUTOMATIC_12H");
  }, 30_000);
  if (typeof startupTimer.unref === "function") {
    startupTimer.unref();
  }

  const interval = setInterval(() => {
    void ensureFreshHealthMonitor("AUTOMATIC_12H");
  }, 15 * 60 * 1000);

  if (typeof interval.unref === "function") {
    interval.unref();
  }

  globalMonitor.__psiHealthMonitorTimer = interval;
}

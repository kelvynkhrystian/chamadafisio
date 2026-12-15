import crypto from "crypto";
import {
  IPaymentProvider,
  PaymentProviderKey,
  PaymentEnvironment,
  InfinitePayCredentials,
  CreatePaymentInput,
  CreatePaymentResult,
  RefundInput,
  RefundResult,
  TestConnectionResult,
  WebhookEventResult,
} from "../types";
import { buildPixBrCode, generatePixQrDataUrl } from "../pix-brcode";

// Endpoints oficiais da documentação interativa do Checkout Integrado InfinitePay
export const INFINITEPAY_LINKS_URL = "https://api.checkout.infinitepay.io/links";
export const INFINITEPAY_PAYMENT_CHECK_URL = "https://api.checkout.infinitepay.io/payment_check";

export function normalizeInfiniteTag(raw: string): string {
  return (raw || "").trim().replace(/^[$@]+/, "").toLowerCase();
}

function normalizePhoneE164(phone: string): string | undefined {
  let digits = (phone || "").replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return `+${digits}`;
}

/**
 * A InfinitePay exige que webhook_url seja uma URL pública válida
 * (rejeita localhost, 127.0.0.1 e endereços locais).
 */
export function isPublicWebhookUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".test")
    ) {
      return false;
    }
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function buildInfinitePayAdvancedOptions(
  credentials: InfinitePayCredentials
): Record<string, unknown> | undefined {
  const apiKey = credentials.apiKey?.trim();
  // Conforme documentação oficial, o bloco "options" exige X-Api-Key
  if (!apiKey) return undefined;

  const options: Record<string, unknown> = {
    payment_methods_enabled: ["credit_card", "pix"],
    single_payment: credentials.singlePayment !== false,
  };

  if (
    typeof credentials.assuredInstallments === "number" &&
    Number.isFinite(credentials.assuredInstallments)
  ) {
    const clamped = Math.max(0, Math.min(12, Math.floor(credentials.assuredInstallments)));
    options.assured_installments = clamped;
  }

  const discounts: Record<string, number> = {};
  if (
    typeof credentials.pixDiscountPercent === "number" &&
    Number.isFinite(credentials.pixDiscountPercent) &&
    credentials.pixDiscountPercent > 0 &&
    credentials.pixDiscountPercent < 100
  ) {
    discounts.pix = Number(credentials.pixDiscountPercent.toFixed(2));
  }
  if (
    typeof credentials.creditCardDiscountPercent === "number" &&
    Number.isFinite(credentials.creditCardDiscountPercent) &&
    credentials.creditCardDiscountPercent > 0 &&
    credentials.creditCardDiscountPercent < 100
  ) {
    discounts.credit_card = Number(credentials.creditCardDiscountPercent.toFixed(2));
  }
  if (Object.keys(discounts).length > 0) {
    options.discounts = discounts;
  }

  return options;
}

export interface InfinitePayPaymentCheckResponse {
  success: boolean;
  paid: boolean;
  amount?: number;
  paid_amount?: number;
  installments?: number;
  capture_method?: string;
  raw?: Record<string, unknown>;
}

/**
 * Provedor InfinitePay (Checkout Integrado oficial: Pix taxa 0%, Cartão em até 12x, Apple Pay e Google Pay).
 * - Endpoint de criação: POST https://api.checkout.infinitepay.io/links
 * - Endpoint de verificação: POST https://api.checkout.infinitepay.io/payment_check
 * - Modo simples: basta informar sua InfiniteTag (handle sem $).
 * - Modo avançado (opcional): envie X-Api-Key (dispensa handle obrigatório e libera `options`).
 */
export class InfinitePayProvider implements IPaymentProvider {
  readonly key: PaymentProviderKey = "INFINITEPAY";
  readonly name = "InfinitePay";

  async testConnection(
    credentials: InfinitePayCredentials,
    environment: PaymentEnvironment
  ): Promise<TestConnectionResult> {
    const handle = normalizeInfiniteTag(credentials.handle || "");
    const apiKey = credentials.apiKey?.trim();

    if (!handle && !apiKey) {
      return {
        success: false,
        message:
          "Informe sua InfiniteTag (handle sem o símbolo $) ou uma API Key para conectar a InfinitePay.",
      };
    }

    if (handle && !/^[a-z0-9][a-z0-9._-]{1,48}$/.test(handle)) {
      return {
        success: false,
        message:
          "Formato de InfiniteTag inválido. Use apenas letras, números, ponto, hífen ou sublinhado (sem o símbolo $).",
      };
    }

    // Modo de simulação / Sandbox para testes locais imediatos
    if (
      handle.startsWith("mock_") ||
      apiKey?.startsWith("mock_") ||
      process.env.PSI_MOCK_PAYMENTS === "true"
    ) {
      return {
        success: true,
        message: handle
          ? `InfinitePay pronta para testes no modo Sandbox com a InfiniteTag "$${handle}".`
          : "InfinitePay pronta para testes no modo Sandbox via API Key.",
        details: { mode: "SANDBOX", handle: handle || null, hasApiKey: Boolean(apiKey) },
      };
    }

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "Chamada-PSI/1.0",
      };
      if (apiKey) {
        headers["X-Api-Key"] = apiKey;
      }

      const bodyPayload: Record<string, unknown> = {
        order_nsu: `psi-ping-${Date.now()}`,
      };
      if (handle) {
        bodyPayload.handle = handle;
      }

      const res = await fetch(INFINITEPAY_PAYMENT_CHECK_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(bodyPayload),
      });

      if (res.status === 401 || res.status === 403) {
        return {
          success: false,
          message: `Erro ${res.status}: Credenciais rejeitadas pela InfinitePay. Verifique sua InfiniteTag ou API Key e se o Checkout Integrado está ativado na conta.`,
        };
      }

      if (res.status >= 500) {
        return {
          success: false,
          message: `API da InfinitePay temporariamente indisponível (HTTP ${res.status}).`,
        };
      }

      const data = await res.json().catch(() => ({}));
      if (
        res.status === 404 &&
        typeof data?.message === "string" &&
        /handle|user|account|tag/i.test(data.message)
      ) {
        return {
          success: false,
          message: `InfiniteTag "$${handle}" não localizada na InfinitePay: ${data.message}`,
        };
      }

      return {
        success: true,
        message: handle
          ? `Conexão validada com a API oficial da InfinitePay para a tag "$${handle}".`
          : "Conexão validada com a API oficial da InfinitePay via X-Api-Key.",
        details: {
          endpoint: INFINITEPAY_PAYMENT_CHECK_URL,
          handle: handle || null,
          hasApiKey: Boolean(apiKey),
          httpStatus: res.status,
        },
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        message: `Falha ao conectar à API da InfinitePay: ${msg}`,
      };
    }
  }

  async checkPaymentStatus(
    params: {
      orderNsu?: string;
      transactionNsu?: string;
      slug?: string;
    },
    credentials: InfinitePayCredentials
  ): Promise<InfinitePayPaymentCheckResponse> {
    const handle = normalizeInfiniteTag(credentials.handle || "");
    const apiKey = credentials.apiKey?.trim();

    if (!handle && !apiKey) {
      return { success: false, paid: false };
    }

    if (handle.startsWith("mock_") || apiKey?.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      return {
        success: true,
        paid: Boolean(params.transactionNsu || params.slug),
        capture_method: "pix",
      };
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Chamada-PSI/1.0",
    };
    if (apiKey) {
      headers["X-Api-Key"] = apiKey;
    }

    const body: Record<string, string> = {};
    if (handle) body.handle = handle;
    if (params.orderNsu) body.order_nsu = params.orderNsu;
    if (params.transactionNsu) body.transaction_nsu = params.transactionNsu;
    if (params.slug) body.slug = params.slug;

    const res = await fetch(INFINITEPAY_PAYMENT_CHECK_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return { success: false, paid: false };
    }

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      success: Boolean(data.success ?? true),
      paid: Boolean(data.paid === true),
      amount: typeof data.amount === "number" ? data.amount : undefined,
      paid_amount: typeof data.paid_amount === "number" ? data.paid_amount : undefined,
      installments: typeof data.installments === "number" ? data.installments : undefined,
      capture_method: typeof data.capture_method === "string" ? data.capture_method : undefined,
      raw: data,
    };
  }

  async createPayment(
    input: CreatePaymentInput,
    credentials: InfinitePayCredentials,
    environment: PaymentEnvironment,
    webhookUrl: string
  ): Promise<CreatePaymentResult> {
    const handle = normalizeInfiniteTag(credentials.handle || "");
    const apiKey = credentials.apiKey?.trim();

    if (!handle && !apiKey) {
      throw new Error("Configure sua InfiniteTag (handle) ou API Key da InfinitePay.");
    }

    // Modo Sandbox / Teste local: gera checkout simulado + QR Code Pix escaneável de teste
    if (
      handle.startsWith("mock_") ||
      apiKey?.startsWith("mock_") ||
      process.env.PSI_MOCK_PAYMENTS === "true"
    ) {
      const mockId = `inf_${Date.now()}`;
      const samplePix = buildPixBrCode({
        pixKey: "00000000000",
        merchantName: "INFINITEPAY SANDBOX",
        merchantCity: "SAO PAULO",
        amountCents: input.amountCents,
        txid: `INF${input.paymentId.replace(/[^A-Za-z0-9]/g, "").slice(-15).toUpperCase()}`,
        description: input.description,
      });
      const qrDataUrl = await generatePixQrDataUrl(samplePix);

      return {
        success: true,
        gatewayPaymentId: mockId,
        gatewayStatus: "PENDING",
        pixQrCode: samplePix,
        pixQrCodeBase64: qrDataUrl,
        checkoutUrl: `https://checkout.infinitepay.io/${encodeURIComponent(handle || "sandbox")}?order_nsu=${encodeURIComponent(input.paymentId)}&sandbox=1`,
        instructions:
          "Modo Teste (InfinitePay): abra o link de checkout (Pix ou Cartão) ou use o QR Code de demonstração acima. Em Produção, o link oficial da sua conta InfinitePay será aberto diretamente.",
      };
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Chamada-PSI/1.0",
    };
    if (apiKey) {
      headers["X-Api-Key"] = apiKey;
    }

    const phoneE164 = normalizePhoneE164(input.patient.phone);
    const payload: Record<string, unknown> = {
      ...(handle ? { handle } : {}),
      items: [
        {
          description: input.description.slice(0, 120),
          price: input.amountCents, // API InfinitePay exige centavos inteiros (R$ 10,00 = 1000)
          quantity: 1,
        },
      ],
      order_nsu: input.paymentId,
      customer: {
        name: input.patient.fullName,
        ...(input.patient.email ? { email: input.patient.email } : {}),
        ...(phoneE164 ? { phone_number: phoneE164 } : {}),
      },
    };

    if (input.returnUrl && /^https?:\/\//i.test(input.returnUrl)) {
      payload.redirect_url = input.returnUrl;
    }

    // Só envia webhook_url quando for uma URL pública HTTPS válida (conforme doc oficial)
    if (isPublicWebhookUrl(webhookUrl)) {
      payload.webhook_url = webhookUrl;
    }

    const advancedOptions = buildInfinitePayAdvancedOptions(credentials);
    if (advancedOptions) {
      payload.options = advancedOptions;
    }

    const res = await fetch(INFINITEPAY_LINKS_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.message ||
          data?.error ||
          `Erro InfinitePay (HTTP ${res.status}): não foi possível gerar o link de checkout.`
      );
    }

    const checkoutUrl: string | undefined = data.url || data.checkout_url;
    if (!checkoutUrl) {
      throw new Error("A InfinitePay não retornou a URL do checkout.");
    }

    return {
      success: true,
      gatewayPaymentId: String(data.slug || data.invoice_slug || data.order_nsu || input.paymentId),
      gatewayStatus: "PENDING",
      checkoutUrl,
      instructions:
        "Clique no link seguro da InfinitePay para concluir o pagamento via Pix, Cartão de Crédito, Apple Pay ou Google Pay com confirmação automática.",
      rawResponse: data,
    };
  }

  async processRefund(
    input: RefundInput,
    credentials: InfinitePayCredentials,
    environment: PaymentEnvironment
  ): Promise<RefundResult> {
    const handle = normalizeInfiniteTag(credentials.handle || "");
    if (
      handle.startsWith("mock_") ||
      credentials.apiKey?.startsWith("mock_") ||
      process.env.PSI_MOCK_PAYMENTS === "true"
    ) {
      return {
        success: true,
        gatewayRefundId: `ref_inf_${Date.now()}`,
        gatewayStatus: "REFUNDED",
        refundedAmountCents: input.amountCents,
      };
    }

    return {
      success: false,
      gatewayStatus: "MANUAL_REQUIRED",
      refundedAmountCents: 0,
      error:
        "Estornos da InfinitePay devem ser efetuados diretamente pelo aplicativo ou painel InfinitePay.",
    };
  }

  async verifyWebhook(
    rawBody: string,
    headers: Headers | Record<string, string | string[] | undefined>,
    credentials: InfinitePayCredentials
  ): Promise<WebhookEventResult> {
    let bodyObj: Record<string, any> = {};
    try {
      bodyObj = typeof rawBody === "string" && rawBody.trim() ? JSON.parse(rawBody) : {};
    } catch {
      bodyObj = {};
    }

    const getHeader = (name: string): string | null => {
      if (headers instanceof Headers) return headers.get(name);
      const val = headers[name] || headers[name.toLowerCase()];
      if (Array.isArray(val)) return val[0] || null;
      return typeof val === "string" ? val : null;
    };

    // Retrocompatibilidade: se webhookSecret estiver configurado e o header vier preenchido, valida
    if (credentials.webhookSecret) {
      const provided =
        getHeader("x-infinitepay-secret") ||
        getHeader("x-webhook-secret") ||
        getHeader("authorization")?.replace(/^Bearer\s+/i, "") ||
        null;
      if (provided) {
        const a = Buffer.from(provided, "utf8");
        const b = Buffer.from(credentials.webhookSecret, "utf8");
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return {
            handled: false,
            eventId: `inf_invalid_${Date.now()}`,
            eventType: "webhook.invalid_signature",
            provider: "INFINITEPAY",
            rawPayload: bodyObj,
            message: "Assinatura/segredo do webhook InfinitePay inválido.",
          };
        }
      }
    }

    const orderNsu = String(bodyObj.order_nsu || "");
    const transactionNsu = String(bodyObj.transaction_nsu || "");
    const invoiceSlug = String(bodyObj.invoice_slug || bodyObj.slug || "");
    const receiptUrl = typeof bodyObj.receipt_url === "string" ? bodyObj.receipt_url : undefined;
    const captureMethod = typeof bodyObj.capture_method === "string" ? bodyObj.capture_method : undefined;
    const handle = normalizeInfiniteTag(credentials.handle || "");
    const apiKey = credentials.apiKey?.trim();
    const eventId = String(
      bodyObj.event_id ||
        (transactionNsu ? `inf_${transactionNsu}` : `inf_${orderNsu || Date.now()}`)
    );

    if (!orderNsu && !transactionNsu && !invoiceSlug) {
      return {
        handled: false,
        eventId: `inf_empty_${Date.now()}`,
        eventType: "webhook.missing_identifiers",
        provider: "INFINITEPAY",
        rawPayload: bodyObj,
        message: "Payload de webhook InfinitePay sem order_nsu, transaction_nsu ou invoice_slug.",
      };
    }

    // Conciliação autoritativa via POST https://api.checkout.infinitepay.io/payment_check
    let isPaid = false;
    let rawCheckStatus = "";
    if ((handle || apiKey) && !handle.startsWith("mock_") && !apiKey?.startsWith("mock_")) {
      try {
        const check = await this.checkPaymentStatus(
          {
            orderNsu: orderNsu || undefined,
            transactionNsu: transactionNsu || undefined,
            slug: invoiceSlug || undefined,
          },
          credentials
        );
        isPaid = Boolean(check.paid === true);
        if (check.raw && typeof check.raw.status === "string") {
          rawCheckStatus = check.raw.status.toLowerCase();
        }
      } catch (err) {
        console.warn("[InfinitePay] Falha ao consultar /payment_check:", err);
      }
    } else if (
      (handle.startsWith("mock_") || apiKey?.startsWith("mock_")) &&
      (bodyObj.paid === true || Number(bodyObj.paid_amount) > 0)
    ) {
      isPaid = true;
    }

    const declaredStatus = String(
      rawCheckStatus || bodyObj.status || bodyObj.event || ""
    ).toLowerCase();

    let resolvedStatus: WebhookEventResult["newStatus"] = undefined;
    let resolvedEventType = "invoice.updated";

    if (isPaid) {
      resolvedStatus = "APPROVED";
      resolvedEventType = "invoice.paid";
    } else if (
      declaredStatus.includes("refund") ||
      declaredStatus.includes("chargeback") ||
      declaredStatus.includes("estorn")
    ) {
      resolvedStatus = "REFUNDED";
      resolvedEventType = "invoice.refunded";
    } else if (
      declaredStatus.includes("cancel") ||
      declaredStatus.includes("expir")
    ) {
      resolvedStatus = "CANCELLED";
      resolvedEventType = "invoice.cancelled";
    } else if (
      declaredStatus.includes("reject") ||
      declaredStatus.includes("declin") ||
      declaredStatus.includes("fail")
    ) {
      resolvedStatus = "REJECTED";
      resolvedEventType = "invoice.rejected";
    }

    return {
      handled: true,
      eventId,
      eventType: resolvedEventType,
      provider: "INFINITEPAY",
      gatewayPaymentId: transactionNsu || invoiceSlug || orderNsu,
      paymentId: orderNsu || undefined,
      newStatus: resolvedStatus,
      rawPayload: {
        ...bodyObj,
        ...(transactionNsu ? { transaction_nsu: transactionNsu } : {}),
        ...(receiptUrl ? { receipt_url: receiptUrl } : {}),
        ...(captureMethod ? { capture_method: captureMethod } : {}),
      },
      message: isPaid
        ? `Pagamento InfinitePay confirmado via payment_check (order_nsu: ${orderNsu}, transação: ${transactionNsu || invoiceSlug}).`
        : resolvedStatus
        ? `Notificação InfinitePay conciliada com status ${resolvedStatus} (order_nsu: ${orderNsu}).`
        : `Notificação InfinitePay recebida sem confirmação de liquidação (paid: false).`,
    };
  }
}

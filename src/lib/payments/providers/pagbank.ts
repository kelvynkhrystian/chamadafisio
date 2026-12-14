import crypto from "crypto";
import {
  IPaymentProvider,
  PaymentProviderKey,
  PaymentEnvironment,
  PagBankCredentials,
  CreatePaymentInput,
  CreatePaymentResult,
  RefundInput,
  RefundResult,
  TestConnectionResult,
  WebhookEventResult,
} from "../types";
import { buildPixBrCode, generatePixQrDataUrl } from "../pix-brcode";

function formatPagBankExpirationIso(hoursAhead = 24): string {
  const dt = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
  return dt.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function isValidBrazilianTaxId(digits: string): boolean {
  if (/^(\d)\1+$/.test(digits)) return false;
  if (digits.length === 11) {
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
    let d1 = (sum * 10) % 11;
    if (d1 === 10) d1 = 0;
    if (d1 !== Number(digits[9])) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
    let d2 = (sum * 10) % 11;
    if (d2 === 10) d2 = 0;
    return d2 === Number(digits[10]);
  }
  if (digits.length === 14) {
    const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const calc = (w: number[]) => {
      const r = w.reduce((acc, weight, idx) => acc + Number(digits[idx]) * weight, 0) % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return calc(w1) === Number(digits[12]) && calc(w2) === Number(digits[13]);
  }
  return false;
}

function isPublicHttpsUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      host !== "0.0.0.0" &&
      host !== "::1" &&
      !host.endsWith(".local") &&
      !host.endsWith(".test")
    );
  } catch {
    return false;
  }
}

export class PagBankProvider implements IPaymentProvider {
  readonly key: PaymentProviderKey = "PAGBANK";
  readonly name = "PagBank / PagSeguro";

  private getBaseUrl(env: PaymentEnvironment): string {
    return env === "PRODUCTION"
      ? "https://api.pagseguro.com"
      : "https://sandbox.api.pagseguro.com";
  }

  async testConnection(
    credentials: PagBankCredentials,
    environment: PaymentEnvironment
  ): Promise<TestConnectionResult> {
    const token = credentials.token?.trim();
    if (!token) {
      return { success: false, message: "Token de API do PagBank não fornecido." };
    }

    if (token.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      return {
        success: true,
        message: "Conexão de teste validada com sucesso (Simulação PagBank).",
        details: { mode: "MOCK", environment },
      };
    }

    try {
      const res = await fetch(`${this.getBaseUrl(environment)}/public-keys`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "PSI-Consultorios/1.0",
        },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          success: false,
          message: errorData.error_messages?.[0]?.description || `Erro ${res.status}: Token inválido no PagBank.`,
          details: errorData,
        };
      }

      const data = await res.json();
      return {
        success: true,
        message: "Conectado com sucesso à API do PagBank.",
        details: { publicKey: data.public_key ? "Configurada" : "Pendente" },
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        message: `Falha na requisição ao PagBank: ${errorMsg}`,
      };
    }
  }

  async createPayment(
    input: CreatePaymentInput,
    credentials: PagBankCredentials,
    environment: PaymentEnvironment,
    webhookUrl: string
  ): Promise<CreatePaymentResult> {
    const token = credentials.token?.trim();
    if (!token) {
      throw new Error("Token de API do PagBank não configurado.");
    }

    // Padrão atualizado: Checkout PagBank (Pix + Cartão), exceto quando explicitamente configurado como PIX direto
    const useCheckoutHosted =
      credentials.checkoutMode !== "PIX" || input.methodPreference === "CREDIT_CARD";

    if (token.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      const mockId = `pagbank_${Date.now()}`;
      const samplePix = buildPixBrCode({
        pixKey: "00000000000",
        merchantName: "PAGBANK SANDBOX",
        merchantCity: "SAO PAULO",
        amountCents: input.amountCents,
        txid: `PB${input.paymentId.replace(/[^A-Za-z0-9]/g, "").slice(-16).toUpperCase()}`,
        description: input.description,
      });
      const qrDataUrl = await generatePixQrDataUrl(samplePix);

      return {
        success: true,
        gatewayPaymentId: mockId,
        gatewayStatus: "WAITING_PAYMENT",
        pixQrCode: samplePix,
        pixQrCodeBase64: qrDataUrl,
        checkoutUrl: `https://sandbox.pagseguro.uol.com.br/checkout/payment.html?code=${mockId}`,
        instructions: useCheckoutHosted
          ? "Modo Teste (PagBank / PagSeguro Checkout): acesse o link de pagamento para Pix/Cartão ou use o QR Code de demonstração."
          : "Modo Teste (PagBank / PagSeguro Pix): copie o código Pix ou aponte a câmera para o QR Code de demonstração.",
      };
    }

    const baseUrl = this.getBaseUrl(environment);
    let cleanPhone = input.patient.phone.replace(/\D/g, "");
    if (cleanPhone.length >= 12 && cleanPhone.startsWith("55")) {
      cleanPhone = cleanPhone.slice(2);
    }
    const areaCode = cleanPhone.slice(0, 2) || "11";
    const phoneNumber = cleanPhone.slice(2, 11) || "999999999";
    const cleanCpf = input.patient.cpf ? input.patient.cpf.replace(/\D/g, "") : "";
    const hasValidCpf = isValidBrazilianTaxId(cleanCpf);
    const notifUrls = isPublicHttpsUrl(webhookUrl) ? [webhookUrl] : [];
    const safeEmail = input.patient.email?.trim() || "";
    const hasPublicEmail =
      Boolean(safeEmail) &&
      !safeEmail.endsWith(".test") &&
      !safeEmail.endsWith(".local") &&
      !safeEmail.includes("@localhost");

    // API v4 Checkout PagBank (/checkouts): Pix + Cartão de Crédito em página hospedada
    // Obs.: DEBIT_CARD exige aprovação prévia específica na conta PagBank e é omitido por padrão para evitar HTTP 400.
    // Obs.: payment_notification_urls é obrigatório para receber os webhooks de pagamento (PAID/REFUNDED), enquanto notification_urls notifica eventos do link de checkout.
    if (useCheckoutHosted) {
      const checkoutPayload: Record<string, unknown> = {
        reference_id: input.paymentId,
        expiration_date: formatPagBankExpirationIso(24),
        ...(hasValidCpf && hasPublicEmail
          ? {
              customer: {
                name: input.patient.fullName,
                email: safeEmail,
                tax_id: cleanCpf,
                phone: {
                  country: "+55",
                  area: areaCode,
                  number: phoneNumber,
                },
              },
            }
          : {}),
        items: [
          {
            reference_id: input.appointmentId || input.packageId || "consulta",
            name: input.description.substring(0, 100),
            quantity: 1,
            unit_amount: input.amountCents,
          },
        ],
        payment_methods: [
          { type: "PIX" },
          { type: "CREDIT_CARD" },
        ],
        ...(isPublicHttpsUrl(input.returnUrl)
          ? { redirect_url: input.returnUrl }
          : {}),
        ...(notifUrls.length > 0
          ? {
              notification_urls: notifUrls,
              payment_notification_urls: notifUrls,
            }
          : {}),
      };

      const checkoutRes = await fetch(`${baseUrl}/checkouts`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(checkoutPayload),
      });

      const checkoutData = await checkoutRes.json();
      if (!checkoutRes.ok) {
        const rawMsg =
          checkoutData.error_messages?.map((e: any) => e.description).join("; ") ||
          "Erro ao criar Checkout PagBank.";
        if (/allowlist/i.test(rawMsg)) {
          throw new Error(
            "Sua conta PagBank ainda não foi liberada na Allowlist de Produção para a API de Checkout. Solicite a liberação ao PagBank ou use Sandbox / InfinitePay / Mercado Pago."
          );
        }
        throw new Error(rawMsg);
      }

      const payLink =
        checkoutData.links?.find((l: any) => l.rel === "PAY")?.href ||
        checkoutData.links?.[0]?.href ||
        "";

      return {
        success: true,
        gatewayPaymentId: checkoutData.id,
        gatewayStatus: checkoutData.status || "ACTIVE",
        checkoutUrl: payLink,
        instructions:
          "Clique no link seguro do PagBank / PagSeguro para pagar via Pix, Cartão de Crédito ou Débito.",
        rawResponse: checkoutData,
      };
    }

    const payload = {
      reference_id: input.paymentId,
      customer: {
        name: input.patient.fullName,
        email: input.patient.email,
        ...(hasValidCpf ? { tax_id: cleanCpf } : {}),
        phones: [
          {
            country: "55",
            area: areaCode,
            number: phoneNumber,
            type: "MOBILE",
          },
        ],
      },
      items: [
        {
          reference_id: input.appointmentId || input.packageId || "consulta",
          name: input.description.substring(0, 100),
          quantity: 1,
          unit_amount: input.amountCents, // PagBank espera centavos inteiros
        },
      ],
      qr_codes: [
        {
          amount: {
            value: input.amountCents,
          },
          expiration_date: formatPagBankExpirationIso(24),
        },
      ],
      ...(notifUrls.length > 0 ? { notification_urls: notifUrls } : {}),
    };

    const res = await fetch(`${baseUrl}/orders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      const msg = data.error_messages?.map((e: any) => e.description).join("; ") || "Erro ao criar pedido no PagBank.";
      throw new Error(msg);
    }

    const qrCodeObj = data.qr_codes?.[0];
    const pixText = qrCodeObj?.text || "";
    const pixImageLink = qrCodeObj?.links?.find((l: any) => l.media === "image/png")?.href || "";
    const pixQrCodeBase64 = pixText ? await generatePixQrDataUrl(pixText) : undefined;

    return {
      success: true,
      gatewayPaymentId: data.id,
      gatewayStatus: "WAITING_PAYMENT",
      pixQrCode: pixText,
      pixQrCodeBase64,
      checkoutUrl: pixImageLink,
      instructions: "Utilize o Pix Copia e Cola ou escaneie o QR Code no seu aplicativo do banco para concluir o pagamento.",
      rawResponse: data,
    };
  }

  async processRefund(
    input: RefundInput,
    credentials: PagBankCredentials,
    environment: PaymentEnvironment
  ): Promise<RefundResult> {
    const token = credentials.token?.trim();
    if (!token) {
      return { success: false, gatewayStatus: "FAILED", refundedAmountCents: 0, error: "Token do PagBank não configurado." };
    }

    if (!input.gatewayPaymentId) {
      return { success: false, gatewayStatus: "FAILED", refundedAmountCents: 0, error: "ID de pagamento PagBank ausente." };
    }

    if (token.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      return {
        success: true,
        gatewayRefundId: `ref_pb_${Date.now()}`,
        gatewayStatus: "REFUNDED",
        refundedAmountCents: input.amountCents,
      };
    }

    let chargeId = input.gatewayPaymentId.trim();

    // Se o ID armazenado for um pedido (ORDE_...), consulta GET /orders/{id} para obter o CHAR_... exigido por /charges/{id}/cancel
    if (chargeId.startsWith("ORDE_")) {
      const orderRes = await fetch(`${this.getBaseUrl(environment)}/orders/${encodeURIComponent(chargeId)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
      if (orderRes.ok) {
        const orderData = await orderRes.json().catch(() => ({}));
        const resolvedChargeId = orderData?.charges?.[0]?.id;
        if (typeof resolvedChargeId === "string" && resolvedChargeId.startsWith("CHAR_")) {
          chargeId = resolvedChargeId;
        }
      }
    }

    if (chargeId.startsWith("CHEC_")) {
      return {
        success: false,
        gatewayStatus: "MANUAL_REQUIRED",
        refundedAmountCents: 0,
        error:
          "Esta cobrança do Checkout PagBank ainda não recebeu o identificador da transação (CHAR_...) via webhook. Faça o estorno no app PagBank ou confirme o estorno manual abaixo.",
      };
    }

    const res = await fetch(`${this.getBaseUrl(environment)}/charges/${encodeURIComponent(chargeId)}/cancel`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: {
          value: input.amountCents,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        gatewayStatus: "FAILED",
        refundedAmountCents: 0,
        error: data.error_messages?.[0]?.description || `Erro ao estornar PagBank: ${res.statusText}`,
      };
    }

    return {
      success: true,
      gatewayRefundId: String(data.id || `ref_${Date.now()}`),
      gatewayStatus: data.status || "REFUNDED",
      refundedAmountCents: input.amountCents,
    };
  }

  async verifyWebhook(
    rawBody: string,
    headers: Headers | Record<string, string | string[] | undefined>,
    credentials: PagBankCredentials
  ): Promise<WebhookEventResult> {
    let bodyObj: any = {};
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

    // Verificação criptográfica oficial PagBank: SHA-256("${token}-${rawBody}") em x-authenticity-token
    const authTokenHeader = getHeader("x-authenticity-token");
    const secretForHash = credentials.webhookSecret || credentials.token;
    if (authTokenHeader && secretForHash && !secretForHash.startsWith("mock_")) {
      const expected = crypto
        .createHash("sha256")
        .update(`${secretForHash}-${rawBody}`)
        .digest("hex");
      const a = Buffer.from(expected, "utf8");
      const b = Buffer.from(authTokenHeader.trim(), "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return {
          handled: false,
          eventId: `pb_invalid_${Date.now()}`,
          eventType: "webhook.invalid_signature",
          provider: "PAGBANK",
          rawPayload: bodyObj,
          message: "Assinatura x-authenticity-token do PagBank inválida.",
        };
      }
    }

    const orderId = bodyObj.id || bodyObj.order_id || "";
    const referenceId = bodyObj.reference_id || "";
    const charges = bodyObj.charges || [];
    const firstCharge = charges[0] || {};
    const chargeId = typeof firstCharge.id === "string" ? firstCharge.id : "";
    const chargeStatus = String(
      firstCharge.status || bodyObj.status || "WAITING_PAYMENT"
    ).toUpperCase();
    const eventId = String(bodyObj.event_id || `${chargeId || orderId}_${chargeStatus}_${Date.now()}`);

    let newStatus: any = undefined;
    if (chargeStatus === "PAID") {
      newStatus = "APPROVED";
    } else if (chargeStatus === "REFUNDED") {
      newStatus = "REFUNDED";
    } else if (
      chargeStatus === "CANCELED" ||
      chargeStatus === "CANCELLED" ||
      chargeStatus === "EXPIRED" ||
      chargeStatus === "INACTIVE"
    ) {
      newStatus = "CANCELLED";
    } else if (chargeStatus === "DECLINED") {
      newStatus = "REJECTED";
    } else if (chargeStatus === "WAITING_PAYMENT" || chargeStatus === "IN_ANALYSIS") {
      newStatus = "PENDING";
    }

    return {
      handled: true,
      eventId,
      eventType: `charge.${chargeStatus.toLowerCase()}`,
      provider: "PAGBANK",
      gatewayPaymentId: chargeId || orderId,
      paymentId: referenceId,
      newStatus,
      rawPayload: bodyObj,
      message: `PagBank notificação processada para pedido ${orderId}${chargeId ? ` (cobrança ${chargeId})` : ""}. Status: ${chargeStatus}`,
    };
  }
}

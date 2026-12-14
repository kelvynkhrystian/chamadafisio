import crypto from "crypto";
import {
  IPaymentProvider,
  PaymentProviderKey,
  PaymentEnvironment,
  MercadoPagoCredentials,
  CreatePaymentInput,
  CreatePaymentResult,
  RefundInput,
  RefundResult,
  TestConnectionResult,
  WebhookEventResult,
} from "../types";
import { buildPixBrCode, generatePixQrDataUrl } from "../pix-brcode";

export function isPublicHttpsUrl(url?: string | null): boolean {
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

export class MercadoPagoProvider implements IPaymentProvider {
  readonly key: PaymentProviderKey = "MERCADO_PAGO";
  readonly name = "Mercado Pago";

  private getBaseUrl(): string {
    return "https://api.mercadopago.com";
  }

  async testConnection(
    credentials: MercadoPagoCredentials,
    _environment: PaymentEnvironment
  ): Promise<TestConnectionResult> {
    const token = credentials.accessToken?.trim();
    if (!token) {
      return { success: false, message: "Access Token do Mercado Pago não fornecido." };
    }

    // Suporte a mock em testes ou chaves de teste locais
    if (token.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      return {
        success: true,
        message: "Conexão de teste validada com sucesso (Simulação Local).",
        details: { mode: "MOCK", tokenPrefix: token.substring(0, 10) },
      };
    }

    try {
      const res = await fetch(`${this.getBaseUrl()}/users/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "Chamada-PSI/1.0",
        },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          success: false,
          message: errorData.message || `Erro ${res.status}: Falha ao autenticar no Mercado Pago.`,
          details: errorData,
        };
      }

      const data = await res.json();
      return {
        success: true,
        message: `Conectado com sucesso como ${data.nickname || data.email || "Usuário Mercado Pago"}.`,
        details: {
          id: data.id,
          nickname: data.nickname,
          email: data.email,
          site_id: data.site_id,
        },
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        message: `Falha na requisição ao Mercado Pago: ${errorMsg}`,
      };
    }
  }

  async createPayment(
    input: CreatePaymentInput,
    credentials: MercadoPagoCredentials,
    environment: PaymentEnvironment,
    webhookUrl: string
  ): Promise<CreatePaymentResult> {
    const token = credentials.accessToken?.trim();
    if (!token) {
      throw new Error("Access Token do Mercado Pago não configurado.");
    }

    const amountFloat = Number((input.amountCents / 100).toFixed(2));
    const [firstName, ...rest] = input.patient.fullName.trim().split(" ");
    const lastName = rest.join(" ") || "Paciente";
    // Padrão atualizado: Checkout Pro (Pix + Cartão + Saldo MP + Apple/Google Pay), exceto quando explicitamente em modo PIX direto
    const useCheckoutPro =
      credentials.checkoutMode !== "PIX" || input.methodPreference === "CREDIT_CARD";

    // Simulação controlada em testes (Sandbox / mock_) com QR Code real escaneável
    if (token.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      const mockId = `mp_${Date.now()}`;
      const samplePix = buildPixBrCode({
        pixKey: "00000000000",
        merchantName: "MERCADO PAGO TESTE",
        merchantCity: "SAO PAULO",
        amountCents: input.amountCents,
        txid: `MP${input.paymentId.replace(/[^A-Za-z0-9]/g, "").slice(-16).toUpperCase()}`,
        description: input.description,
      });
      const qrDataUrl = await generatePixQrDataUrl(samplePix);

      return {
        success: true,
        gatewayPaymentId: mockId,
        gatewayStatus: "pending",
        pixQrCode: samplePix,
        pixQrCodeBase64: qrDataUrl,
        checkoutUrl: `https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=${mockId}`,
        instructions: useCheckoutPro
          ? "Modo Teste (Mercado Pago Checkout Pro): clique no link para pagar via Pix ou Cartão, ou use o QR Code Pix de demonstração."
          : "Modo Teste (Mercado Pago Pix): escaneie o QR Code ou copie o código Pix de demonstração.",
      };
    }

    // Checkout Pro (/checkout/preferences): aceita Pix + Cartão de Crédito/Débito + Saldo MP
    if (useCheckoutPro) {
      const hasPublicReturnUrl = isPublicHttpsUrl(input.returnUrl);
      const rawEmail = input.patient.email?.trim() || "";
      const hasPublicEmail =
        Boolean(rawEmail) &&
        !rawEmail.endsWith(".test") &&
        !rawEmail.endsWith(".local") &&
        !rawEmail.includes("@localhost");
      const cpfDigits = input.patient.cpf ? input.patient.cpf.replace(/\D/g, "") : "";
      const hasValidCpf =
        cpfDigits.length === 11 &&
        !/^(\d)\1+$/.test(cpfDigits) &&
        (() => {
          let s1 = 0;
          for (let i = 0; i < 9; i++) s1 += Number(cpfDigits[i]) * (10 - i);
          let d1 = (s1 * 10) % 11;
          if (d1 === 10) d1 = 0;
          if (d1 !== Number(cpfDigits[9])) return false;
          let s2 = 0;
          for (let i = 0; i < 10; i++) s2 += Number(cpfDigits[i]) * (11 - i);
          let d2 = (s2 * 10) % 11;
          if (d2 === 10) d2 = 0;
          return d2 === Number(cpfDigits[10]);
        })();

      const prefPayload: Record<string, unknown> = {
        items: [
          {
            id: input.appointmentId || input.packageId || input.paymentId,
            title: input.description.slice(0, 120),
            quantity: 1,
            currency_id: "BRL",
            unit_price: amountFloat,
          },
        ],
        payer: {
          ...(hasPublicEmail ? { email: rawEmail } : {}),
          name: firstName,
          surname: lastName,
          ...(hasValidCpf
            ? { identification: { type: "CPF", number: cpfDigits } }
            : {}),
        },
        external_reference: input.paymentId,
        statement_descriptor: "CHAMADA PSI",
        payment_methods: {
          // Remove Boleto/lotérica (compensação demora até 3 dias úteis, incompatível com reserva de 30 min)
          excluded_payment_types: [{ id: "ticket" }],
        },
        ...(isPublicHttpsUrl(webhookUrl) ? { notification_url: webhookUrl } : {}),
        ...(hasPublicReturnUrl
          ? {
              back_urls: {
                success: input.returnUrl,
                pending: input.returnUrl,
                failure: input.returnUrl,
              },
              auto_return: "approved",
            }
          : {}),
      };

      const prefRes = await fetch(`${this.getBaseUrl()}/checkout/preferences`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": `psi_pref_${input.paymentId}`,
        },
        body: JSON.stringify(prefPayload),
      });

      const prefData = await prefRes.json();
      if (!prefRes.ok) {
        throw new Error(prefData.message || `Erro Mercado Pago Checkout Pro: ${JSON.stringify(prefData)}`);
      }

      // Em tokens novos APP_USR- (tanto Produção quanto Conta de Teste), o Mercado Pago recomenda init_point;
      // sandbox_init_point fica apenas para tokens legados TEST-...
      const checkoutUrl =
        environment === "SANDBOX" && token.startsWith("TEST-")
          ? prefData.sandbox_init_point || prefData.init_point
          : prefData.init_point || prefData.sandbox_init_point;

      return {
        success: true,
        gatewayPaymentId: String(prefData.id),
        gatewayStatus: "pending",
        checkoutUrl,
        instructions:
          "Clique no link seguro do Mercado Pago para pagar via Pix, Cartão de Crédito, Débito ou saldo Mercado Pago com confirmação automática.",
        rawResponse: prefData,
      };
    }

    // Pix Direto (/v1/payments): gera QR Code e Copia e Cola diretamente na tela do agendamento
    const payload = {
      transaction_amount: amountFloat,
      description: input.description,
      payment_method_id: "pix",
      payer: {
        email: input.patient.email,
        first_name: firstName,
        last_name: lastName,
        identification: input.patient.cpf
          ? { type: "CPF", number: input.patient.cpf.replace(/\D/g, "") }
          : undefined,
      },
      external_reference: input.paymentId,
      ...(isPublicHttpsUrl(webhookUrl) ? { notification_url: webhookUrl } : {}),
    };

    const res = await fetch(`${this.getBaseUrl()}/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `psi_${input.paymentId}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || `Erro Mercado Pago: ${JSON.stringify(data)}`);
    }

    const qrCode = data.point_of_interaction?.transaction_data?.qr_code;
    const qrCodeBase64 =
      data.point_of_interaction?.transaction_data?.qr_code_base64 ||
      (qrCode ? await generatePixQrDataUrl(qrCode) : undefined);
    const ticketUrl = data.point_of_interaction?.transaction_data?.ticket_url;

    return {
      success: true,
      gatewayPaymentId: String(data.id),
      gatewayStatus: data.status || "pending",
      pixQrCode: qrCode,
      pixQrCodeBase64: qrCodeBase64,
      checkoutUrl: ticketUrl,
      instructions:
        "Utilize o Pix Copia e Cola ou escaneie o QR Code no seu aplicativo do banco para concluir o pagamento.",
      rawResponse: data,
    };
  }

  async processRefund(
    input: RefundInput,
    credentials: MercadoPagoCredentials,
    _environment: PaymentEnvironment
  ): Promise<RefundResult> {
    const token = credentials.accessToken?.trim();
    if (!token) {
      return { success: false, gatewayStatus: "FAILED", refundedAmountCents: 0, error: "Access Token não configurado." };
    }

    if (!input.gatewayPaymentId && !input.paymentId) {
      return { success: false, gatewayStatus: "FAILED", refundedAmountCents: 0, error: "ID de pagamento externo não encontrado." };
    }

    // Mock para testes
    if (token.startsWith("mock_") || process.env.PSI_MOCK_PAYMENTS === "true") {
      return {
        success: true,
        gatewayRefundId: `ref_mp_${Date.now()}`,
        gatewayStatus: "approved",
        refundedAmountCents: input.amountCents,
      };
    }

    // Se o gatewayPaymentId ainda for um Preference ID (não numérico) vindo do Checkout Pro,
    // resolve automaticamente o ID numérico real da transação via /v1/payments/search
    let numericPaymentId = (input.gatewayPaymentId || "").trim();
    if (!/^\d+$/.test(numericPaymentId) && input.paymentId) {
      try {
        const searchRes = await fetch(
          `${this.getBaseUrl()}/v1/payments/search?external_reference=${encodeURIComponent(
            input.paymentId
          )}&sort=date_created&criteria=desc`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          }
        );
        if (searchRes.ok) {
          const searchData = await searchRes.json().catch(() => ({}));
          const approvedItem =
            (searchData.results || []).find((r: any) => r.status === "approved") ||
            (searchData.results || [])[0];
          if (approvedItem?.id) {
            numericPaymentId = String(approvedItem.id);
          }
        }
      } catch {
        // segue com o ID disponível
      }
    }

    if (!/^\d+$/.test(numericPaymentId)) {
      return {
        success: false,
        gatewayStatus: "MANUAL_REQUIRED",
        refundedAmountCents: 0,
        error:
          "Não foi possível localizar o ID numérico da transação aprovada no Mercado Pago. Efetue o estorno no painel do Mercado Pago ou confirme o estorno manual abaixo.",
      };
    }

    const refundAmountFloat = Number((input.amountCents / 100).toFixed(2));
    const res = await fetch(`${this.getBaseUrl()}/v1/payments/${encodeURIComponent(numericPaymentId)}/refunds`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `psi_ref_${input.paymentId}_${input.amountCents}_${Date.now()}`,
      },
      body: JSON.stringify({ amount: refundAmountFloat }),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        gatewayStatus: "FAILED",
        refundedAmountCents: 0,
        error: data.message || `Erro ao estornar no Mercado Pago: ${res.statusText}`,
      };
    }

    return {
      success: true,
      gatewayRefundId: String(data.id),
      gatewayStatus: data.status || "approved",
      refundedAmountCents: input.amountCents,
    };
  }

  async verifyWebhook(
    rawBody: string,
    headers: Headers | Record<string, string | string[] | undefined>,
    credentials: MercadoPagoCredentials
  ): Promise<WebhookEventResult> {
    let bodyObj: any = {};
    try {
      bodyObj = typeof rawBody === "string" && rawBody.trim() ? JSON.parse(rawBody) : {};
    } catch {
      bodyObj = {};
    }

    const getHeader = (name: string): string | null => {
      if (headers instanceof Headers) {
        return headers.get(name);
      }
      const val = headers[name] || headers[name.toLowerCase()];
      if (Array.isArray(val)) return val[0] || null;
      return typeof val === "string" ? val : null;
    };

    const xSignature = getHeader("x-signature");
    const xRequestId = getHeader("x-request-id");
    const rawDataId = bodyObj.data?.id ?? bodyObj.id;

    // Validação criptográfica oficial de x-signature (HMAC-SHA256 com data.id em minúsculas)
    if (credentials.webhookSecret && xSignature) {
      try {
        const parts = xSignature.split(",").reduce((acc, part) => {
          const [k, v] = part.split("=");
          if (k && v) acc[k.trim()] = v.trim();
          return acc;
        }, {} as Record<string, string>);

        const ts = parts.ts;
        const v1 = parts.v1;

        if (ts && v1) {
          const manifestParts: string[] = [];
          if (rawDataId !== undefined && rawDataId !== null && String(rawDataId).trim() !== "") {
            manifestParts.push(`id:${String(rawDataId).toLowerCase()}`);
          }
          if (xRequestId) {
            manifestParts.push(`request-id:${xRequestId}`);
          }
          manifestParts.push(`ts:${ts}`);
          const template = `${manifestParts.join(";")};`;

          const hmac = crypto.createHmac("sha256", credentials.webhookSecret);
          hmac.update(template);
          const computedHash = hmac.digest("hex");

          const computedBuf = Buffer.from(computedHash, "utf8");
          const providedBuf = Buffer.from(v1, "utf8");
          const signatureValid =
            computedBuf.length === providedBuf.length &&
            crypto.timingSafeEqual(computedBuf, providedBuf);

          if (!signatureValid) {
            console.warn("[MercadoPago] Assinatura do webhook rejeitada.");
            return {
              handled: false,
              eventId: String(bodyObj.id || `mp_invalid_${Date.now()}`),
              eventType: "webhook.invalid_signature",
              provider: "MERCADO_PAGO",
              rawPayload: bodyObj,
              message: "Assinatura criptográfica x-signature do Mercado Pago inválida.",
            };
          }
        }
      } catch (e) {
        console.warn("[MercadoPago] Falha ao verificar x-signature:", e);
      }
    }

    const eventId = String(bodyObj.id || bodyObj.data?.id || `mp_evt_${Date.now()}`);
    const eventType = String(bodyObj.action || bodyObj.type || "payment.updated");
    const gatewayPaymentId = String(bodyObj.data?.id || bodyObj.id || "");
    const isOrderTopic =
      String(bodyObj.type || "").toLowerCase() === "order" ||
      String(bodyObj.action || "").toLowerCase().startsWith("order.") ||
      gatewayPaymentId.toUpperCase().startsWith("ORD");

    // Consulta autoritativa à API oficial (/v1/payments/{id} ou /v1/orders/{id})
    let authoritativeStatus = bodyObj.data?.status || bodyObj.status;
    let paymentExternalRef = bodyObj.external_reference || bodyObj.data?.external_reference;
    let resolvedGatewayId = gatewayPaymentId;

    if (gatewayPaymentId && credentials.accessToken && !credentials.accessToken.startsWith("mock_")) {
      try {
        const endpoint = isOrderTopic
          ? `${this.getBaseUrl()}/v1/orders/${encodeURIComponent(gatewayPaymentId)}`
          : `${this.getBaseUrl()}/v1/payments/${encodeURIComponent(gatewayPaymentId)}`;
        const checkRes = await fetch(endpoint, {
          headers: { Authorization: `Bearer ${credentials.accessToken}` },
        });
        if (checkRes.ok) {
          const freshData = await checkRes.json();
          if (isOrderTopic) {
            const firstPay = freshData?.transactions?.payments?.[0];
            authoritativeStatus = firstPay?.status || freshData.status || authoritativeStatus;
            paymentExternalRef = freshData.external_reference || paymentExternalRef;
            if (firstPay?.id) resolvedGatewayId = String(firstPay.id);
          } else {
            authoritativeStatus = freshData.status || authoritativeStatus;
            paymentExternalRef = freshData.external_reference || paymentExternalRef;
          }
        }
      } catch {
        // Se a requisição de conciliação falhar, utiliza o status informado no payload
      }
    }

    const normalizedStatus = String(authoritativeStatus || "").toLowerCase();
    let newStatus: any = undefined;
    if (normalizedStatus === "approved" || normalizedStatus === "processed") {
      newStatus = "APPROVED";
    } else if (normalizedStatus === "refunded" || normalizedStatus === "charged_back") {
      newStatus = "REFUNDED";
    } else if (normalizedStatus === "rejected" || normalizedStatus === "failed") {
      newStatus = "REJECTED";
    } else if (normalizedStatus === "cancelled" || normalizedStatus === "canceled" || normalizedStatus === "expired") {
      newStatus = "CANCELLED";
    } else if (
      normalizedStatus === "pending" ||
      normalizedStatus === "in_process" ||
      normalizedStatus === "action_required"
    ) {
      newStatus = "PENDING";
    }

    return {
      handled: true,
      eventId,
      eventType,
      provider: "MERCADO_PAGO",
      gatewayPaymentId: resolvedGatewayId,
      paymentId: paymentExternalRef,
      newStatus,
      rawPayload: bodyObj,
      message: `Mercado Pago evento ${eventType} processado. Status: ${authoritativeStatus}`,
    };
  }
}

import {
  IPaymentProvider,
  PaymentProviderKey,
  PaymentEnvironment,
  PixDirectCredentials,
  CreatePaymentInput,
  CreatePaymentResult,
  RefundInput,
  RefundResult,
  TestConnectionResult,
  WebhookEventResult,
} from "../types";
import {
  buildPixBrCode,
  generatePixQrDataUrl,
  validatePixKey,
} from "../pix-brcode";

/**
 * Pix Direto (Chave Pix — Taxa 0% em qualquer conta bancária PF ou PJ).
 * Gera BR Code oficial no padrão EMVCo do Banco Central com QR Code escaneável
 * e código Copia e Cola sem intermediário nem cobrança de taxa por transação.
 */
export class PixDirectProvider implements IPaymentProvider {
  readonly key: PaymentProviderKey = "PIX_DIRECT";
  readonly name = "Pix Direto (Taxa 0%)";

  async testConnection(
    credentials: PixDirectCredentials,
    _environment: PaymentEnvironment
  ): Promise<TestConnectionResult> {
    const validation = validatePixKey(credentials.pixKey || "");
    if (!validation.valid || !validation.normalizedKey) {
      return {
        success: false,
        message: validation.error || "Chave Pix inválida.",
      };
    }

    const merchantName = (credentials.merchantName || "").trim();
    const merchantCity = (credentials.merchantCity || "").trim();

    if (!merchantName) {
      return {
        success: false,
        message: "Informe o nome do titular/recebedor da conta Pix.",
      };
    }

    if (!merchantCity) {
      return {
        success: false,
        message: "Informe a cidade do titular para geração do BR Code oficial.",
      };
    }

    try {
      const sampleCode = buildPixBrCode({
        pixKey: validation.normalizedKey,
        merchantName,
        merchantCity,
        amountCents: 100,
        txid: "PSITESTE01",
        description: "Teste Pix PSI",
      });

      return {
        success: true,
        message: `Chave Pix (${validation.keyType}) validada! BR Code oficial do Banco Central gerado com taxa 0% (compatível com qualquer banco).`,
        details: {
          keyType: validation.keyType,
          bankName: credentials.bankName || "Qualquer conta bancária",
          crc: sampleCode.slice(-4),
        },
      };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : "Erro ao gerar BR Code Pix de teste.",
      };
    }
  }

  async createPayment(
    input: CreatePaymentInput,
    credentials: PixDirectCredentials,
    _environment: PaymentEnvironment,
    _webhookUrl: string
  ): Promise<CreatePaymentResult> {
    const validation = validatePixKey(credentials.pixKey || "");
    if (!validation.valid || !validation.normalizedKey) {
      throw new Error(validation.error || "Chave Pix do consultório não configurada.");
    }

    const txid = `PSI${input.paymentId.replace(/[^A-Za-z0-9]/g, "").slice(-18).toUpperCase()}`;
    const brCode = buildPixBrCode({
      pixKey: validation.normalizedKey,
      merchantName: credentials.merchantName || "CONSULTORIO PSI",
      merchantCity: credentials.merchantCity || "SAO PAULO",
      amountCents: input.amountCents,
      txid,
      description: input.description,
    });

    const qrCodeDataUrl = await generatePixQrDataUrl(brCode);
    const bankLabel = credentials.bankName ? ` (${credentials.bankName})` : "";

    return {
      success: true,
      gatewayPaymentId: txid,
      gatewayStatus: "WAITING_PAYMENT",
      pixQrCode: brCode,
      pixQrCodeBase64: qrCodeDataUrl,
      instructions:
        credentials.instructions ||
        `Escaneie o QR Code ou use o Pix Copia e Cola no app do seu banco para transferir diretamente para ${credentials.merchantName || "o consultório"}${bankLabel}. Após o pagamento, a confirmação será registrada pelo profissional.`,
    };
  }

  async processRefund(
    _input: RefundInput,
    _credentials: PixDirectCredentials,
    _environment: PaymentEnvironment
  ): Promise<RefundResult> {
    return {
      success: false,
      gatewayStatus: "MANUAL_REQUIRED",
      refundedAmountCents: 0,
      error:
        "No Pix Direto (sem intermediário), a devolução deve ser realizada diretamente pelo aplicativo do seu banco (função Devolver Pix).",
    };
  }

  async verifyWebhook(
    rawBody: string,
    _headers: Headers | Record<string, string | string[] | undefined>,
    _credentials: PixDirectCredentials
  ): Promise<WebhookEventResult> {
    return {
      handled: false,
      eventId: `pixdirect_${Date.now()}`,
      eventType: "manual.only",
      provider: "PIX_DIRECT",
      rawPayload: rawBody,
      message: "Pix Direto utiliza confirmação manual no módulo Admin → Financeiro.",
    };
  }
}

import { PaymentStatus, PaymentMethod } from "@prisma/client";

export type PaymentProviderKey =
  | "MERCADO_PAGO"
  | "ASAAS"
  | "PAGBANK"
  | "INFINITEPAY"
  | "PIX_DIRECT"
  | "IN_PERSON";

export const PROVIDER_SLUG_MAP: Record<string, PaymentProviderKey> = {
  mercadopago: "MERCADO_PAGO",
  asaas: "ASAAS",
  pagbank: "PAGBANK",
  pagseguro: "PAGBANK",
  infinitepay: "INFINITEPAY",
  infinitypay: "INFINITEPAY",
  pixdireto: "PIX_DIRECT",
  "pix-direto": "PIX_DIRECT",
  presencial: "IN_PERSON",
};

export const PROVIDER_KEY_TO_SLUG: Record<PaymentProviderKey, string> = {
  MERCADO_PAGO: "mercadopago",
  ASAAS: "asaas",
  PAGBANK: "pagbank",
  INFINITEPAY: "infinitepay",
  PIX_DIRECT: "pixdireto",
  IN_PERSON: "presencial",
};

export type PaymentEnvironment = "SANDBOX" | "PRODUCTION";

export type ProviderHealthStatus = "CONNECTED" | "ERROR" | "NOT_CONFIGURED" | "DISCONNECTED";

export type GatewayCheckoutMode = "PIX" | "CHECKOUT";

export interface MercadoPagoCredentials {
  accessToken: string;
  publicKey?: string;
  webhookSecret?: string;
  checkoutMode?: GatewayCheckoutMode;
}

export interface AsaasCredentials {
  apiKey: string;
  webhookSecret?: string;
}

export interface PagBankCredentials {
  token: string;
  publicKey?: string;
  webhookSecret?: string;
  checkoutMode?: GatewayCheckoutMode;
}

export interface InfinitePayCredentials {
  handle?: string;
  apiKey?: string;
  webhookSecret?: string;
  assuredInstallments?: number; // 0..12 (requer X-Api-Key)
  singlePayment?: boolean; // default true (requer X-Api-Key)
  pixDiscountPercent?: number | null; // 0 < x < 100 (requer X-Api-Key)
  creditCardDiscountPercent?: number | null; // 0 < x < 100 (requer X-Api-Key)
}

export interface PixDirectCredentials {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  bankName?: string;
  instructions?: string;
}

export interface InPersonCredentials {
  instructions?: string;
}

export type AnyProviderCredentials =
  | MercadoPagoCredentials
  | AsaasCredentials
  | PagBankCredentials
  | InfinitePayCredentials
  | PixDirectCredentials
  | InPersonCredentials;

export interface GatewayConfigDTO {
  id: string;
  slotNumber: number;
  providerKey: PaymentProviderKey;
  name: string;
  isEnabled: boolean;
  isSandbox: boolean;
  isDefault: boolean;
  environment: PaymentEnvironment;
  hasCredentials: boolean;
  hasProductionCredentials?: boolean;
  hasSandboxCredentials?: boolean;
  maskedAccessToken?: string;
  maskedProductionToken?: string;
  maskedSandboxToken?: string;
  maskedPublicKey?: string;
  maskedWebhookSecret?: string;
  checkoutMode?: GatewayCheckoutMode;
  infiniteTag?: string;
  infiniteOptions?: {
    assuredInstallments?: number;
    singlePayment?: boolean;
    pixDiscountPercent?: number | null;
    creditCardDiscountPercent?: number | null;
  };
  pixKeyMasked?: string;
  pixMerchantName?: string;
  pixMerchantCity?: string;
  pixBankName?: string;
  webhookUrl: string;
  healthStatus: ProviderHealthStatus;
  healthMessage?: string | null;
  lastCheckedAt?: string | null;
  lastTestedAt?: string | null;
  lastWebhookReceivedAt?: string | null;
  instructions?: string | null;
}

export interface CreatePaymentInput {
  paymentId: string;
  appointmentId?: string;
  packageId?: string;
  patient: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    cpf?: string | null;
  };
  amountCents: number;
  description: string;
  returnUrl?: string;
  methodPreference?: "PIX" | "CREDIT_CARD" | "ANY";
}

export interface CreatePaymentResult {
  success: boolean;
  gatewayPaymentId: string;
  gatewayStatus: string;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  checkoutUrl?: string;
  instructions?: string;
  rawResponse?: any;
  error?: string;
}

export interface RefundInput {
  paymentId: string;
  gatewayPaymentId?: string;
  amountCents: number;
  reason?: string;
  adminUserId: string;
}

export interface RefundResult {
  success: boolean;
  gatewayRefundId?: string;
  gatewayStatus: string;
  refundedAmountCents: number;
  error?: string;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  details?: Record<string, unknown>;
}

export interface WebhookEventResult {
  handled: boolean;
  duplicate?: boolean;
  eventId: string;
  eventType: string;
  provider: PaymentProviderKey;
  gatewayPaymentId?: string;
  paymentId?: string;
  newStatus?: PaymentStatus;
  refundAmountCents?: number;
  rawPayload: any;
  message?: string;
}

export interface IPaymentProvider {
  readonly key: PaymentProviderKey;
  readonly name: string;

  testConnection(
    credentials: AnyProviderCredentials,
    environment: PaymentEnvironment
  ): Promise<TestConnectionResult>;

  createPayment(
    input: CreatePaymentInput,
    credentials: AnyProviderCredentials,
    environment: PaymentEnvironment,
    webhookUrl: string
  ): Promise<CreatePaymentResult>;

  processRefund(
    input: RefundInput,
    credentials: AnyProviderCredentials,
    environment: PaymentEnvironment
  ): Promise<RefundResult>;

  verifyWebhook(
    rawBody: string,
    headers: Headers | Record<string, string | string[] | undefined>,
    credentials: AnyProviderCredentials
  ): Promise<WebhookEventResult>;
}

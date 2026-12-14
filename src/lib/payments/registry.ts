import { prisma } from "../prisma";
import { encryptSecret, decryptSecret, maskSecret } from "../secrets";
import {
  PaymentProviderKey,
  IPaymentProvider,
  GatewayConfigDTO,
  PaymentEnvironment,
  ProviderHealthStatus,
} from "./types";
import { MercadoPagoProvider } from "./providers/mercado-pago";
import { AsaasProvider } from "./providers/asaas";
import { PagBankProvider } from "./providers/pagbank";
import { InfinitePayProvider } from "./providers/infinitepay";
import { PixDirectProvider } from "./providers/pix-direct";
import { InPersonProvider } from "./providers/in-person";

const providerRegistry = new Map<PaymentProviderKey, IPaymentProvider>([
  ["MERCADO_PAGO", new MercadoPagoProvider()],
  ["ASAAS", new AsaasProvider()],
  ["PAGBANK", new PagBankProvider()],
  ["INFINITEPAY", new InfinitePayProvider()],
  ["PIX_DIRECT", new PixDirectProvider()],
  ["IN_PERSON", new InPersonProvider()],
]);

export function getPaymentProvider(key: PaymentProviderKey): IPaymentProvider {
  const provider = providerRegistry.get(key);
  if (!provider) {
    throw new Error(`Provedor de pagamento não suportado: ${key}`);
  }
  return provider;
}

export const DEFAULT_GATEWAYS_METADATA: Array<{
  slotNumber: number;
  providerKey: PaymentProviderKey;
  name: string;
  defaultInstructions?: string;
}> = [
  {
    slotNumber: 1,
    providerKey: "MERCADO_PAGO",
    name: "Mercado Pago",
    defaultInstructions: "Pagamento online instantâneo via Pix ou Cartão de Crédito/Débito pelo Mercado Pago.",
  },
  {
    slotNumber: 2,
    providerKey: "PAGBANK",
    name: "PagBank / PagSeguro",
    defaultInstructions: "Pagamento seguro via Pix ou Cartão de Crédito com processamento oficial PagBank / PagSeguro.",
  },
  {
    slotNumber: 3,
    providerKey: "INFINITEPAY",
    name: "InfinitePay",
    defaultInstructions: "Checkout oficial InfinitePay com Pix sem taxa e parcelamento no cartão.",
  },
  {
    slotNumber: 4,
    providerKey: "IN_PERSON",
    name: "Pagamento Presencial",
    defaultInstructions: "O pagamento poderá ser realizado diretamente na recepção em dinheiro, cartão ou Pix no dia do atendimento.",
  },
];

/**
 * Garante a inicialização dos slots padrão no banco de dados
 */
export async function initializeDefaultGateways() {
  for (const meta of DEFAULT_GATEWAYS_METADATA) {
    const existing = await prisma.gatewayConfiguration.findUnique({
      where: { providerKey: meta.providerKey },
    });

    if (!existing) {
      const isInPerson = meta.providerKey === "IN_PERSON";
      const isProductionOnly = isInPerson || meta.providerKey === "INFINITEPAY";
      await prisma.gatewayConfiguration.create({
        data: {
          slotNumber: meta.slotNumber,
          providerKey: meta.providerKey,
          name: meta.name,
          isEnabled: isInPerson,
          isDefault: isInPerson,
          isSandbox: !isProductionOnly,
          environment: isProductionOnly ? "PRODUCTION" : "SANDBOX",
          healthStatus: isInPerson ? "CONNECTED" : "NOT_CONFIGURED",
          instructions: meta.defaultInstructions || null,
        },
      });
    }
  }

  // Garante que InfinitePay esteja sempre em Produção (lê descriptografado pois environment usa criptografia aleatória)
  try {
    const infGateway = await prisma.gatewayConfiguration.findUnique({
      where: { providerKey: "INFINITEPAY" },
      select: { id: true, isSandbox: true, environment: true },
    });
    if (infGateway && (infGateway.isSandbox || infGateway.environment !== "PRODUCTION")) {
      await prisma.gatewayConfiguration.update({
        where: { id: infGateway.id },
        data: { isSandbox: false, environment: "PRODUCTION" },
      });
    }
  } catch {
    // segue caso ainda não exista no banco
  }

  // Garante que gateways removidos ou em breve (Asaas, Pix Direto e PagBank) fiquem desativados
  try {
    await prisma.gatewayConfiguration.updateMany({
      where: {
        providerKey: { in: ["ASAAS", "PIX_DIRECT", "PAGBANK"] },
        isEnabled: true,
      },
      data: { isEnabled: false, isDefault: false },
    });
  } catch {
    // segue caso ainda não existam no banco
  }
}

/**
 * Retorna lista de configurações de todos os gateways com credenciais mascaradas para o painel admin
 */
export async function getGatewayConfigs(originUrl?: string): Promise<GatewayConfigDTO[]> {
  await initializeDefaultGateways();

  const supportedKeys = new Set(["MERCADO_PAGO", "INFINITEPAY", "IN_PERSON"]);
  const allGateways = await prisma.gatewayConfiguration.findMany({
    orderBy: { slotNumber: "asc" },
  });
  const gateways = allGateways.filter((g) => supportedKeys.has(g.providerKey));

  const baseOrigin = originUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  return gateways.map((g) => {
    let creds: any = {};
    if (g.configDataEncrypted) {
      try {
        const decryptedJson = decryptSecret(g.configDataEncrypted);
        if (decryptedJson) {
          creds = JSON.parse(decryptedJson);
        }
      } catch {
        creds = {};
      }
    }

    const providerKey = g.providerKey as PaymentProviderKey;
    const webhookPath = `/api/webhooks/payments/${providerKey.toLowerCase().replace(/_/g, "")}`;
    const fullWebhookUrl = `${baseOrigin}${webhookPath}`;

    const isProductionOnly = providerKey === "INFINITEPAY" || providerKey === "IN_PERSON" || providerKey === "PIX_DIRECT";
    const effectiveIsSandbox = isProductionOnly ? false : g.isSandbox;
    const effectiveEnvironment: PaymentEnvironment = isProductionOnly
      ? "PRODUCTION"
      : (g.environment as PaymentEnvironment) || (g.isSandbox ? "SANDBOX" : "PRODUCTION");

    let maskedAccessToken: string | undefined = undefined;
    let maskedProductionToken: string | undefined = undefined;
    let maskedSandboxToken: string | undefined = undefined;
    let maskedPublicKey: string | undefined = undefined;
    let maskedWebhookSecret: string | undefined = undefined;

    let prodToken = "";
    let sandboxToken = "";

    if (providerKey === "MERCADO_PAGO") {
      prodToken =
        creds.productionAccessToken ||
        (!creds.sandboxAccessToken && effectiveEnvironment === "PRODUCTION"
          ? creds.accessToken || ""
          : "");
      sandboxToken =
        creds.sandboxAccessToken ||
        (!creds.productionAccessToken && effectiveEnvironment === "SANDBOX"
          ? creds.accessToken || ""
          : "");
    } else if (providerKey === "PAGBANK") {
      prodToken =
        creds.productionToken ||
        (!creds.sandboxToken && effectiveEnvironment === "PRODUCTION" ? creds.token || "" : "");
      sandboxToken =
        creds.sandboxToken ||
        (!creds.productionToken && effectiveEnvironment === "SANDBOX" ? creds.token || "" : "");
    }

    if (prodToken) maskedProductionToken = maskSecret(prodToken);
    if (sandboxToken) maskedSandboxToken = maskSecret(sandboxToken);

    const rawToken =
      providerKey === "MERCADO_PAGO" || providerKey === "PAGBANK"
        ? effectiveEnvironment === "PRODUCTION"
          ? prodToken
          : sandboxToken
        : creds.accessToken || creds.apiKey || creds.token;
    if (rawToken) {
      maskedAccessToken = maskSecret(rawToken);
    }
    if (creds.publicKey) {
      maskedPublicKey = maskSecret(creds.publicKey);
    }
    const pixKeyMasked = creds.pixKey ? maskSecret(creds.pixKey) : undefined;
    const hasConfiguredCreds = Boolean(
      rawToken || prodToken || sandboxToken || creds.handle || creds.pixKey
    );

    if (g.webhookSecretEncrypted) {
      try {
        const decryptedSec = decryptSecret(g.webhookSecretEncrypted);
        if (decryptedSec) maskedWebhookSecret = maskSecret(decryptedSec);
      } catch {
        maskedWebhookSecret = "••••••••";
      }
    }

    return {
      id: g.id,
      slotNumber: g.slotNumber,
      providerKey,
      name: g.name,
      isEnabled: g.isEnabled,
      isSandbox: effectiveIsSandbox,
      isDefault: g.isDefault,
      environment: effectiveEnvironment,
      hasCredentials: hasConfiguredCreds,
      hasProductionCredentials: Boolean(prodToken),
      hasSandboxCredentials: Boolean(sandboxToken),
      maskedAccessToken,
      maskedProductionToken,
      maskedSandboxToken,
      maskedPublicKey,
      maskedWebhookSecret,
      checkoutMode: "CHECKOUT",
      infiniteTag: creds.handle || undefined,
      infiniteOptions:
        providerKey === "INFINITEPAY"
          ? {
              assuredInstallments:
                typeof creds.assuredInstallments === "number" ? creds.assuredInstallments : 0,
              singlePayment: creds.singlePayment !== false,
              pixDiscountPercent:
                typeof creds.pixDiscountPercent === "number" ? creds.pixDiscountPercent : null,
              creditCardDiscountPercent:
                typeof creds.creditCardDiscountPercent === "number"
                  ? creds.creditCardDiscountPercent
                  : null,
            }
          : undefined,
      pixKeyMasked,
      pixMerchantName: creds.merchantName || undefined,
      pixMerchantCity: creds.merchantCity || undefined,
      pixBankName: creds.bankName || undefined,
      webhookUrl: g.webhookUrl || fullWebhookUrl,
      healthStatus: (g.healthStatus as ProviderHealthStatus) || "NOT_CONFIGURED",
      healthMessage: g.healthMessage,
      lastCheckedAt: g.lastCheckedAt ? g.lastCheckedAt.toISOString() : null,
      lastTestedAt: g.lastTestedAt ? g.lastTestedAt.toISOString() : null,
      lastWebhookReceivedAt: g.lastWebhookReceivedAt ? g.lastWebhookReceivedAt.toISOString() : null,
      instructions: g.instructions,
    };
  });
}

/**
 * Retorna as credenciais decriptografadas completas para uso no backend
 */
export async function getDecryptedGatewayCredentials(providerKey: PaymentProviderKey) {
  const gateway = await prisma.gatewayConfiguration.findUnique({
    where: { providerKey },
  });

  if (!gateway) return null;

  let credentials: any = {};
  if (gateway.configDataEncrypted) {
    try {
      const decrypted = decryptSecret(gateway.configDataEncrypted);
      if (decrypted) {
        credentials = JSON.parse(decrypted);
      }
    } catch {
      credentials = {};
    }
  }

  let webhookSecret: string | undefined = undefined;
  if (gateway.webhookSecretEncrypted) {
    try {
      webhookSecret = decryptSecret(gateway.webhookSecretEncrypted) || undefined;
    } catch {
      webhookSecret = undefined;
    }
  }

  if (webhookSecret && !credentials.webhookSecret) {
    credentials.webhookSecret = webhookSecret;
  }

  const isProductionOnly =
    providerKey === "INFINITEPAY" || providerKey === "IN_PERSON" || providerKey === "PIX_DIRECT";
  const effectiveEnvironment: PaymentEnvironment = isProductionOnly
    ? "PRODUCTION"
    : (gateway.environment as PaymentEnvironment) || (gateway.isSandbox ? "SANDBOX" : "PRODUCTION");

  // Garante isolamento estrito entre token de Sandbox e token de Produção
  if (providerKey === "MERCADO_PAGO") {
    const resolved =
      effectiveEnvironment === "PRODUCTION"
        ? credentials.productionAccessToken ||
          (!credentials.sandboxAccessToken ? credentials.accessToken : "")
        : credentials.sandboxAccessToken ||
          (!credentials.productionAccessToken ? credentials.accessToken : "");
    credentials = { ...credentials, accessToken: resolved || "" };
  } else if (providerKey === "PAGBANK") {
    const resolved =
      effectiveEnvironment === "PRODUCTION"
        ? credentials.productionToken || (!credentials.sandboxToken ? credentials.token : "")
        : credentials.sandboxToken || (!credentials.productionToken ? credentials.token : "");
    credentials = { ...credentials, token: resolved || "" };
  }

  return {
    gateway,
    credentials,
    environment: effectiveEnvironment,
    isEnabled: gateway.isEnabled,
    isDefault: gateway.isDefault,
    instructions: gateway.instructions,
  };
}

/**
 * Retorna todos os gateways ativos e configurados para seleção no checkout de agendamento
 */
export async function getActivePaymentOptions() {
  await initializeDefaultGateways();

  // Apenas gateways habilitados e devidamente configurados (ou presenciais) ficam disponíveis para os pacientes
  // Obs: healthStatus usa criptografia aleatória, portanto filtramos após a descriptografia do Prisma
  const enabledGateways = await prisma.gatewayConfiguration.findMany({
    where: {
      isEnabled: true,
    },
    orderBy: [{ isDefault: "desc" }, { slotNumber: "asc" }],
  });

  const activeGateways = enabledGateways.filter(
    (g) =>
      g.providerKey === "IN_PERSON" ||
      (Boolean(g.configDataEncrypted) && g.healthStatus !== "NOT_CONFIGURED")
  );

  const supportedKeys = new Set(["MERCADO_PAGO", "INFINITEPAY", "IN_PERSON"]);
  const eligibleGateways = activeGateways.filter((g) => supportedKeys.has(g.providerKey));

  if (eligibleGateways.length === 0) {
    return [];
  }

  return eligibleGateways.map((g) => ({
    provider: g.providerKey as PaymentProviderKey,
    name: g.name,
    isDefault: g.isDefault,
    instructions: g.instructions,
    isSandbox: g.isSandbox,
  }));
}

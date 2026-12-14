import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { encryptSecret, decryptSecret } from "@/lib/secrets";
import {
  getGatewayConfigs,
  DEFAULT_GATEWAYS_METADATA,
  initializeDefaultGateways,
} from "@/lib/payments/registry";
import { PaymentProviderKey } from "@/lib/payments/types";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { resolvePublicOrigin } from "@/lib/public-origin";

const updateGatewaySchema = z.object({
  providerKey: z.enum(["MERCADO_PAGO", "ASAAS", "PAGBANK", "INFINITEPAY", "PIX_DIRECT", "IN_PERSON"]),
  isEnabled: z.boolean(),
  isSandbox: z.boolean().optional(),
  environment: z.enum(["SANDBOX", "PRODUCTION"]).optional(),
  isDefault: z.boolean().optional(),
  accessToken: z.string().optional(),
  apiKey: z.string().optional(),
  token: z.string().optional(),
  publicKey: z.string().optional(),
  webhookSecret: z.string().optional(),
  checkoutMode: z.enum(["PIX", "CHECKOUT"]).optional(),
  handle: z.string().optional(),
  assuredInstallments: z.number().int().min(0).max(12).optional(),
  singlePayment: z.boolean().optional(),
  pixDiscountPercent: z.number().min(0).max(99.99).nullable().optional(),
  creditCardDiscountPercent: z.number().min(0).max(99.99).nullable().optional(),
  pixKey: z.string().optional(),
  merchantName: z.string().max(80).optional(),
  merchantCity: z.string().max(40).optional(),
  bankName: z.string().max(60).optional(),
  instructions: z.string().max(1000).optional().nullable(),
  clearCredentials: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const origin = resolvePublicOrigin(req);
    const configs = await getGatewayConfigs(origin);

    return NextResponse.json({
      success: true,
      gateways: configs,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao listar gateways de pagamento:", error);
    return NextResponse.json({ error: "Erro interno ao carregar configurações." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const body = await req.json().catch(() => null);
    const result = updateGatewaySchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = result.data;
    await initializeDefaultGateways();

    const existing = await prisma.gatewayConfiguration.findUnique({
      where: { providerKey: data.providerKey },
    });

    if (!existing) {
      return NextResponse.json({ error: "Gateway não encontrado." }, { status: 404 });
    }

    // Se marcado como padrão, desmarca os outros
    if (data.isDefault) {
      await prisma.gatewayConfiguration.updateMany({
        where: { providerKey: { not: data.providerKey } },
        data: { isDefault: false },
      });
    }

    // Carrega credenciais anteriores para preservá-las caso não tenham sido reenviadas
    let existingCreds: any = {};
    if (existing.configDataEncrypted) {
      try {
        const dec = decryptSecret(existing.configDataEncrypted);
        if (dec) existingCreds = JSON.parse(dec);
      } catch {
        existingCreds = {};
      }
    }

    const isProductionOnly =
      data.providerKey === "INFINITEPAY" ||
      data.providerKey === "IN_PERSON" ||
      data.providerKey === "PIX_DIRECT";

    const isSandbox = isProductionOnly
      ? false
      : data.isSandbox !== undefined
      ? data.isSandbox
      : data.environment
      ? data.environment === "SANDBOX"
      : existing.isSandbox;

    const targetEnv: "SANDBOX" | "PRODUCTION" = isProductionOnly
      ? "PRODUCTION"
      : isSandbox
      ? "SANDBOX"
      : "PRODUCTION";

    const previousEnv: "SANDBOX" | "PRODUCTION" =
      existing.environment === "PRODUCTION" || !existing.isSandbox ? "PRODUCTION" : "SANDBOX";

    // Migra token legado único para o ambiente anterior antes de atualizar o ambiente atual
    let updatedCreds: any = { ...existingCreds };
    if (data.providerKey === "MERCADO_PAGO" && updatedCreds.accessToken && !updatedCreds.productionAccessToken && !updatedCreds.sandboxAccessToken) {
      if (previousEnv === "PRODUCTION") updatedCreds.productionAccessToken = updatedCreds.accessToken;
      else updatedCreds.sandboxAccessToken = updatedCreds.accessToken;
    }
    if (data.providerKey === "PAGBANK" && updatedCreds.token && !updatedCreds.productionToken && !updatedCreds.sandboxToken) {
      if (previousEnv === "PRODUCTION") updatedCreds.productionToken = updatedCreds.token;
      else updatedCreds.sandboxToken = updatedCreds.token;
    }

    if (data.clearCredentials) {
      updatedCreds = {};
    } else {
      if (data.accessToken !== undefined && data.accessToken.trim()) {
        const cleanTok = data.accessToken.trim();
        if (data.providerKey === "MERCADO_PAGO") {
          if (targetEnv === "PRODUCTION") updatedCreds.productionAccessToken = cleanTok;
          else updatedCreds.sandboxAccessToken = cleanTok;
        } else {
          updatedCreds.accessToken = cleanTok;
        }
      }
      if (data.apiKey !== undefined && data.apiKey.trim()) {
        updatedCreds.apiKey = data.apiKey.trim();
      }
      if (data.token !== undefined && data.token.trim()) {
        const cleanTok = data.token.trim();
        if (data.providerKey === "PAGBANK") {
          if (targetEnv === "PRODUCTION") updatedCreds.productionToken = cleanTok;
          else updatedCreds.sandboxToken = cleanTok;
        } else {
          updatedCreds.token = cleanTok;
        }
      }
      if (data.publicKey !== undefined && data.publicKey.trim()) {
        updatedCreds.publicKey = data.publicKey.trim();
      }
      if (data.webhookSecret !== undefined && data.webhookSecret.trim()) {
        updatedCreds.webhookSecret = data.webhookSecret.trim();
      }
      if (data.providerKey === "MERCADO_PAGO" || data.providerKey === "PAGBANK") {
        updatedCreds.checkoutMode = "CHECKOUT";
      } else if (data.checkoutMode !== undefined) {
        updatedCreds.checkoutMode = data.checkoutMode;
      }
      if (data.handle !== undefined && data.handle.trim()) {
        updatedCreds.handle = data.handle.trim().replace(/^[$@]+/, "");
      }
      if (data.assuredInstallments !== undefined) {
        updatedCreds.assuredInstallments = data.assuredInstallments;
      }
      if (data.singlePayment !== undefined) {
        updatedCreds.singlePayment = data.singlePayment;
      }
      if (data.pixDiscountPercent !== undefined) {
        updatedCreds.pixDiscountPercent =
          data.pixDiscountPercent && data.pixDiscountPercent > 0 ? data.pixDiscountPercent : null;
      }
      if (data.creditCardDiscountPercent !== undefined) {
        updatedCreds.creditCardDiscountPercent =
          data.creditCardDiscountPercent && data.creditCardDiscountPercent > 0
            ? data.creditCardDiscountPercent
            : null;
      }
      if (data.pixKey !== undefined && data.pixKey.trim()) {
        updatedCreds.pixKey = data.pixKey.trim();
      }
      if (data.merchantName !== undefined) {
        updatedCreds.merchantName = data.merchantName.trim();
      }
      if (data.merchantCity !== undefined) {
        updatedCreds.merchantCity = data.merchantCity.trim();
      }
      if (data.bankName !== undefined) {
        updatedCreds.bankName = data.bankName.trim();
      }

      // Mantém o campo principal espelhando APENAS o token do ambiente ativo
      if (data.providerKey === "MERCADO_PAGO") {
        updatedCreds.accessToken =
          targetEnv === "PRODUCTION"
            ? updatedCreds.productionAccessToken || ""
            : updatedCreds.sandboxAccessToken || "";
      }
      if (data.providerKey === "PAGBANK") {
        updatedCreds.token =
          targetEnv === "PRODUCTION"
            ? updatedCreds.productionToken || ""
            : updatedCreds.sandboxToken || "";
      }
    }

    const hasAnyCred = Object.keys(updatedCreds).length > 0;
    const configDataEncrypted = hasAnyCred
      ? encryptSecret(JSON.stringify(updatedCreds))
      : null;

    let webhookSecretEncrypted = existing.webhookSecretEncrypted;
    if (data.clearCredentials) {
      webhookSecretEncrypted = null;
    } else if (data.webhookSecret && data.webhookSecret.trim()) {
      webhookSecretEncrypted = encryptSecret(data.webhookSecret.trim());
    }

    const environment = targetEnv;

    // Atualiza o gateway
    const updated = await prisma.gatewayConfiguration.update({
      where: { providerKey: data.providerKey },
      data: {
        isEnabled: data.isEnabled,
        isSandbox,
        environment,
        isDefault: data.isDefault !== undefined ? data.isDefault : existing.isDefault,
        configDataEncrypted,
        webhookSecretEncrypted,
        instructions: data.instructions !== undefined ? data.instructions : existing.instructions,
        healthStatus: data.isEnabled
          ? data.providerKey === "IN_PERSON" || hasAnyCred
            ? existing.healthStatus === "NOT_CONFIGURED"
              ? "CONNECTED"
              : existing.healthStatus
            : "NOT_CONFIGURED"
          : "DISCONNECTED",
      },
    });

    // Registra auditoria
    await prisma.auditLog.create({
      data: {
        userId: admin.userId,
        userRole: admin.role,
        action: "UPDATE_PAYMENT_GATEWAY",
        resource: "GatewayConfiguration",
        resourceId: updated.id,
        details: `Gateway ${data.providerKey} atualizado. Ativo: ${data.isEnabled}, Ambiente: ${environment}`,
      },
    });

    const configs = await getGatewayConfigs(resolvePublicOrigin(req));
    const updatedDTO = configs.find((c) => c.providerKey === data.providerKey);

    return NextResponse.json({
      success: true,
      message: `Configurações de ${updated.name} salvas com sucesso.`,
      gateway: updatedDTO,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao salvar gateway de pagamento:", error);
    return NextResponse.json({ error: "Erro ao salvar alterações do gateway." }, { status: 500 });
  }
}

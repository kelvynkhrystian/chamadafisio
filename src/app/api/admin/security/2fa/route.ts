import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, verifyPassword } from "@/lib/auth";
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  countRecoveryCodes,
  generateQrCodeDataUrl,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCodes,
  signTwoFactorSetupToken,
  verifyTotpCode,
  verifyTwoFactorSetupToken,
} from "@/lib/two-factor";

const twoFactorActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("setup"),
  }),
  z.object({
    action: z.literal("verify-enable"),
    setupToken: z.string().min(20, "Token de configuração inválido."),
    code: z.string().min(6, "Informe o código de 6 dígitos do autenticador.").max(12),
  }),
  z.object({
    action: z.literal("regenerate-recovery-codes"),
    code: z.string().min(6, "Informe o código de 6 dígitos do autenticador.").max(12),
  }),
  z.object({
    action: z.literal("disable"),
    currentPassword: z.string().min(1, "Informe sua senha administrativa atual."),
    code: z.string().min(6, "Informe o código de 6 dígitos ou código de recuperação.").max(24),
  }),
]);

export async function GET() {
  try {
    const adminSession = await requireAdmin();
    const admin = await prisma.adminAccount.findUnique({
      where: { id: adminSession.userId },
      select: {
        id: true,
        email: true,
        twoFactorEnabled: true,
        twoFactorEnabledAt: true,
        twoFactorRecoveryCodes: true,
      },
    });

    if (!admin) {
      return NextResponse.json({ error: "Conta administrativa não encontrada." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      enabled: Boolean(admin.twoFactorEnabled),
      enabledAt: admin.twoFactorEnabledAt ? admin.twoFactorEnabledAt.toISOString() : null,
      recoveryCodesRemaining: countRecoveryCodes(admin.twoFactorRecoveryCodes),
      accountEmail: admin.email,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao consultar status 2FA:", error);
    return NextResponse.json({ error: "Erro interno ao consultar 2FA." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    const clientIp =
      req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "127.0.0.1";

    const body = await req.json().catch(() => null);
    const parsed = twoFactorActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para configuração 2FA.", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const admin = await prisma.adminAccount.findUnique({
      where: { id: adminSession.userId },
    });
    if (!admin) {
      return NextResponse.json({ error: "Conta administrativa não encontrada." }, { status: 404 });
    }

    const data = parsed.data;

    if (data.action === "setup") {
      const site = await prisma.siteSettings.findUnique({
        where: { id: "default" },
        select: { clinicName: true },
      });

      const secret = generateTotpSecret();
      const issuer = site?.clinicName ? `Chamada PSI — ${site.clinicName}` : "Chamada PSI";
      const otpAuthUri = buildOtpAuthUri({
        secret,
        accountEmail: admin.email,
        issuer,
      });
      const qrCodeDataUrl = await generateQrCodeDataUrl(otpAuthUri);
      const setupToken = await signTwoFactorSetupToken({
        adminId: admin.id,
        secret,
      });

      return NextResponse.json({
        success: true,
        setupToken,
        manualKey: secret.match(/.{1,4}/g)?.join(" ") || secret,
        qrCodeDataUrl,
        issuer,
        accountEmail: admin.email,
      });
    }

    if (data.action === "verify-enable") {
      const pending = await verifyTwoFactorSetupToken(data.setupToken);
      if (!pending || pending.adminId !== admin.id) {
        return NextResponse.json(
          { error: "A sessão de configuração do QR Code expirou. Gere um novo QR Code e tente novamente." },
          { status: 400 }
        );
      }

      if (!verifyTotpCode(pending.secret, data.code)) {
        return NextResponse.json(
          { error: "Código inválido. Confira o código de 6 dígitos no aplicativo autenticador e tente novamente." },
          { status: 400 }
        );
      }

      const recoveryCodes = generateRecoveryCodes();
      const hashedRecoveryCodes = await hashRecoveryCodes(recoveryCodes);
      const enabledAt = new Date();

      await prisma.adminAccount.update({
        where: { id: admin.id },
        data: {
          twoFactorEnabled: true,
          twoFactorSecret: pending.secret,
          twoFactorRecoveryCodes: hashedRecoveryCodes,
          twoFactorEnabledAt: enabledAt,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          userRole: "ADMIN",
          action: "ADMIN_2FA_ENABLED",
          resource: "AdminAccount",
          resourceId: admin.id,
          ipAddress: clientIp,
        },
      });

      return NextResponse.json({
        success: true,
        enabled: true,
        enabledAt: enabledAt.toISOString(),
        recoveryCodes,
        recoveryCodesRemaining: recoveryCodes.length,
        message: "Autenticação em Dois Fatores (2FA) ativada com sucesso! Salve os códigos de recuperação em local seguro.",
      });
    }

    if (data.action === "regenerate-recovery-codes") {
      if (!admin.twoFactorEnabled || !admin.twoFactorSecret) {
        return NextResponse.json(
          { error: "A autenticação em dois fatores (2FA) não está ativa nesta conta." },
          { status: 400 }
        );
      }

      if (!verifyTotpCode(admin.twoFactorSecret, data.code)) {
        return NextResponse.json(
          { error: "Código do autenticador inválido. Informe o código atual de 6 dígitos." },
          { status: 400 }
        );
      }

      const recoveryCodes = generateRecoveryCodes();
      const hashedRecoveryCodes = await hashRecoveryCodes(recoveryCodes);

      await prisma.adminAccount.update({
        where: { id: admin.id },
        data: {
          twoFactorRecoveryCodes: hashedRecoveryCodes,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          userRole: "ADMIN",
          action: "ADMIN_2FA_RECOVERY_REGENERATED",
          resource: "AdminAccount",
          resourceId: admin.id,
          ipAddress: clientIp,
        },
      });

      return NextResponse.json({
        success: true,
        recoveryCodes,
        recoveryCodesRemaining: recoveryCodes.length,
        message: "Novos códigos de recuperação gerados. Os códigos anteriores foram invalidados.",
      });
    }

    if (data.action === "disable") {
      if (!admin.twoFactorEnabled || !admin.twoFactorSecret) {
        return NextResponse.json(
          { error: "A autenticação em dois fatores já está desativada." },
          { status: 400 }
        );
      }

      const passwordOk = await verifyPassword(data.currentPassword, admin.passwordHash);
      if (!passwordOk) {
        return NextResponse.json(
          { error: "Senha administrativa incorreta." },
          { status: 401 }
        );
      }

      const totpOk = verifyTotpCode(admin.twoFactorSecret, data.code);
      const recoveryOk = totpOk
        ? { matched: false }
        : await consumeRecoveryCode(data.code, admin.twoFactorRecoveryCodes);

      if (!totpOk && !recoveryOk.matched) {
        return NextResponse.json(
          { error: "Código 2FA ou código de recuperação inválido." },
          { status: 401 }
        );
      }

      await prisma.adminAccount.update({
        where: { id: admin.id },
        data: {
          twoFactorEnabled: false,
          twoFactorSecret: null,
          twoFactorRecoveryCodes: null,
          twoFactorEnabledAt: null,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          userRole: "ADMIN",
          action: "ADMIN_2FA_DISABLED",
          resource: "AdminAccount",
          resourceId: admin.id,
          ipAddress: clientIp,
        },
      });

      return NextResponse.json({
        success: true,
        enabled: false,
        enabledAt: null,
        recoveryCodesRemaining: 0,
        message: "Autenticação em Dois Fatores (2FA) desativada com sucesso.",
      });
    }

    return NextResponse.json({ error: "Ação não suportada." }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao processar ação 2FA:", error);
    return NextResponse.json({ error: "Erro interno ao atualizar 2FA." }, { status: 500 });
  }
}

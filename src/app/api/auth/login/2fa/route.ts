import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, AUTH_SESSION_MAX_AGE, signToken } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  consumeRecoveryCode,
  countRecoveryCodes,
  verifyTotpCode,
  verifyTwoFactorChallengeToken,
} from "@/lib/two-factor";

const verifyTwoFactorLoginSchema = z.object({
  challengeToken: z.string().min(20, "Desafio de autenticação inválido."),
  code: z.string().min(6, "Informe o código de 6 dígitos ou código de recuperação.").max(24),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "127.0.0.1";

    // Rate limiting rigoroso por IP para verificação 2FA
    const rateCheck = checkRateLimit("login_2fa", clientIp, { windowMs: 60 * 1000, max: 10 });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Muitas tentativas de verificação 2FA. Tente novamente em ${rateCheck.retryAfterSeconds} segundo(s).`,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = verifyTwoFactorLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Informe um código válido.", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const challenge = await verifyTwoFactorChallengeToken(parsed.data.challengeToken);
    if (!challenge) {
      return NextResponse.json(
        {
          error: "A sessão de verificação 2FA expirou. Informe seu e-mail e senha novamente.",
          expiredChallenge: true,
        },
        { status: 401 }
      );
    }

    const admin = await prisma.adminAccount.findUnique({
      where: { id: challenge.adminId },
    });

    if (!admin || !admin.twoFactorEnabled || !admin.twoFactorSecret) {
      return NextResponse.json(
        { error: "Verificação 2FA indisponível para esta conta. Faça login novamente." },
        { status: 401 }
      );
    }

    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      const remainingMinutes = Math.ceil(
        (admin.lockedUntil.getTime() - Date.now()) / (1000 * 60)
      );
      return NextResponse.json(
        {
          error: `Conta temporariamente bloqueada por excesso de tentativas. Tente novamente em ${remainingMinutes} minuto(s).`,
        },
        { status: 423 }
      );
    }

    const rawCode = parsed.data.code.trim();
    const validTotp = verifyTotpCode(admin.twoFactorSecret, rawCode);

    let usedRecoveryCode = false;
    let nextRecoveryCodesJson = admin.twoFactorRecoveryCodes;
    let recoveryCodesRemaining = countRecoveryCodes(admin.twoFactorRecoveryCodes);

    if (!validTotp) {
      const recoveryCheck = await consumeRecoveryCode(rawCode, admin.twoFactorRecoveryCodes);
      if (recoveryCheck.matched) {
        usedRecoveryCode = true;
        nextRecoveryCodesJson = recoveryCheck.remainingHashesJson;
        recoveryCodesRemaining = recoveryCheck.remainingCount;
      }
    }

    if (!validTotp && !usedRecoveryCode) {
      const newFailed = (admin.failedLogins || 0) + 1;
      const lockedUntil =
        newFailed >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : admin.lockedUntil;

      await prisma.adminAccount.update({
        where: { id: admin.id },
        data: { failedLogins: newFailed, lockedUntil },
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          userRole: "ADMIN",
          action: "ADMIN_2FA_LOGIN_FAILED",
          resource: "AdminAccount",
          resourceId: admin.id,
          ipAddress: clientIp,
        },
      });

      return NextResponse.json(
        { error: "Código de verificação incorreto ou expirado." },
        { status: 401 }
      );
    }

    await prisma.adminAccount.update({
      where: { id: admin.id },
      data: {
        failedLogins: 0,
        lockedUntil: null,
        ...(usedRecoveryCode ? { twoFactorRecoveryCodes: nextRecoveryCodesJson } : {}),
      },
    });

    const token = await signToken({
      userId: admin.id,
      email: admin.email,
      name: admin.name,
      role: "ADMIN",
      mustChangePassword: admin.mustChangePassword,
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        userRole: "ADMIN",
        action: "ADMIN_2FA_LOGIN_SUCCESS",
        resource: "AdminAccount",
        resourceId: admin.id,
        details: JSON.stringify({
          method: usedRecoveryCode ? "RECOVERY_CODE" : "TOTP",
          recoveryCodesRemaining,
        }),
        ipAddress: clientIp,
      },
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: "ADMIN",
        mustChangePassword: admin.mustChangePassword,
      },
      usedRecoveryCode,
      recoveryCodesRemaining,
      redirectTo: "/admin",
    });

    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_SESSION_MAX_AGE,
    });

    return response;
  } catch (error) {
    console.error("Erro na verificação 2FA de login:", error);
    return NextResponse.json(
      { error: "Erro interno ao validar o código de autenticação." },
      { status: 500 }
    );
  }
}

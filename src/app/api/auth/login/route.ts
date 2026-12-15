import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, AUTH_SESSION_MAX_AGE, signToken, verifyPassword } from "@/lib/auth";
import {
  findAdminByEmailResilient,
  healAdminEncryption,
} from "@/lib/auth-lookup";
import { checkRateLimit } from "@/lib/rate-limit";
import { signTwoFactorChallengeToken } from "@/lib/two-factor";

const loginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(1, "A senha é obrigatória"),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "127.0.0.1";

    // Rate Limiting por IP: máximo de 10 tentativas de login por minuto
    const rateCheck = checkRateLimit("login", clientIp, { windowMs: 60 * 1000, max: 10 });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Muitas tentativas de login a partir deste endereço. Tente novamente em ${rateCheck.retryAfterSeconds} segundo(s).` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const result = loginSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { email, password } = result.data;
    const normalizedEmail = email.trim().toLowerCase();

    // 1. Tenta autenticar como ADMIN (com fallback automático para registros legados/chave alternativa)
    const adminLookup = await findAdminByEmailResilient(normalizedEmail);
    const admin = adminLookup?.admin ?? null;

    if (admin) {
      // Verifica bloqueio por tentativas excessivas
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

      const isValid = await verifyPassword(password, admin.passwordHash);
      if (!isValid) {
        const newFailed = admin.failedLogins + 1;
        let lockedUntil = admin.lockedUntil;
        if (newFailed >= 5) {
          lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 minutos de bloqueio
        }

        await prisma.adminAccount.update({
          where: { id: admin.id },
          data: { failedLogins: newFailed, lockedUntil },
        });

        // Registrar auditoria de falha
        await prisma.auditLog.create({
          data: {
            userId: admin.id,
            userRole: "ADMIN",
            action: "LOGIN_FAILED",
            resource: "AdminAccount",
            resourceId: admin.id,
            ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
          },
        });

        return NextResponse.json(
          { error: "Credenciais incorretas." },
          { status: 401 }
        );
      }

      // Login com senha válida: zera falhas anteriores e auto-migra criptografia se conta era legada
      await prisma.adminAccount.update({
        where: { id: admin.id },
        data: { failedLogins: 0, lockedUntil: null },
      });
      if (adminLookup?.needsReencrypt) {
        await healAdminEncryption(admin);
      }

      // Se 2FA estiver ativo na conta Admin, emite desafio temporário (5 min) sem liberar sessão ainda
      if (admin.twoFactorEnabled && admin.twoFactorSecret) {
        const challengeToken = await signTwoFactorChallengeToken({
          adminId: admin.id,
          email: admin.email,
        });

        await prisma.auditLog.create({
          data: {
            userId: admin.id,
            userRole: "ADMIN",
            action: "ADMIN_2FA_CHALLENGE_ISSUED",
            resource: "AdminAccount",
            resourceId: admin.id,
            ipAddress: clientIp,
          },
        });

        return NextResponse.json({
          success: true,
          requiresTwoFactor: true,
          challengeToken,
          email: admin.email,
          message: "Informe o código de 6 dígitos do seu aplicativo autenticador.",
        });
      }

      const token = await signToken({
        userId: admin.id,
        email: admin.email,
        name: admin.name,
        role: "ADMIN",
        mustChangePassword: admin.mustChangePassword,
      });

      // Registrar auditoria de sucesso
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          userRole: "ADMIN",
          action: "LOGIN_SUCCESS",
          resource: "AdminAccount",
          resourceId: admin.id,
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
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
    }

    return NextResponse.json(
      { error: "Credenciais incorretas." },
      { status: 401 }
    );
  } catch (error) {
    console.error("Erro no login:", error);
    return NextResponse.json(
      { error: "Erro interno ao processar login." },
      { status: 500 }
    );
  }
}

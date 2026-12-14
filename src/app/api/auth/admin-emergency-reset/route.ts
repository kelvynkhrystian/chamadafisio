import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { verifyAdminSetupCode } from "@/lib/admin-setup-code";
import { checkRateLimit } from "@/lib/rate-limit";

const emergencyResetSchema = z.object({
  setupCode: z.string().min(1, "Informe o código de instalação (ADMIN_SETUP_CODE)."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail administrativo válido."),
  newPassword: z.string().min(8, "A nova senha deve ter no mínimo 8 caracteres."),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1";

    // Rate limit estrito: máximo 5 tentativas a cada 15 minutos por IP
    const rateCheck = checkRateLimit("admin-emergency-reset", clientIp, {
      windowMs: 15 * 60 * 1000,
      max: 5,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Muitas tentativas de redefinição. Aguarde ${rateCheck.retryAfterSeconds} segundo(s) antes de tentar novamente.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = emergencyResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { setupCode, email, newPassword } = parsed.data;
    const codeCheck = verifyAdminSetupCode(setupCode);

    if (!codeCheck.configured) {
      return NextResponse.json(
        {
          error:
            "A variável ADMIN_SETUP_CODE não está configurada no arquivo .env do servidor. Defina-a para usar a recuperação administrativa.",
        },
        { status: 503 }
      );
    }

    if (!codeCheck.valid) {
      return NextResponse.json(
        {
          error:
            "Código de instalação incorreto. Confira o valor de ADMIN_SETUP_CODE na .env do servidor.",
        },
        { status: 403 }
      );
    }

    const existingAdmin = await prisma.adminAccount.findFirst({
      orderBy: { createdAt: "asc" },
    });

    if (!existingAdmin) {
      return NextResponse.json(
        {
          error: "Nenhuma conta administrativa encontrada. Conclua a configuração inicial em /setup.",
        },
        { status: 404 }
      );
    }

    const newHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.adminAccount.update({
        where: { id: existingAdmin.id },
        data: {
          email,
          passwordHash: newHash,
          failedLogins: 0,
          lockedUntil: null,
          mustChangePassword: false,
        },
      }),
      prisma.auditLog.create({
        data: {
          userId: existingAdmin.id,
          userRole: "ADMIN",
          action: "ADMIN_EMERGENCY_PASSWORD_RESET",
          resource: "AdminAccount",
          resourceId: existingAdmin.id,
          details: JSON.stringify({ method: "ADMIN_SETUP_CODE", emailUpdated: true }),
          ipAddress: clientIp,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      message:
        "Acesso administrativo redefinido com sucesso! Você já pode fazer login com seu e-mail e nova senha.",
    });
  } catch (error) {
    console.error("Erro na redefinição emergencial do administrador:", error);
    return NextResponse.json(
      { error: "Erro interno ao redefinir o acesso administrativo." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, AUTH_SESSION_MAX_AGE, requireAdmin, signToken, verifyPassword } from "@/lib/auth";
import { verifyAdminSetupCode } from "@/lib/admin-setup-code";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const changeAdminEmailSchema = z.object({
  newEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um endereço de e-mail válido."),
  currentPassword: z
    .string()
    .min(1, "Informe sua senha atual para confirmar a alteração do e-mail."),
  setupCode: z
    .string()
    .min(1, "Informe o código de segurança (ADMIN_SETUP_CODE) configurado na .env do servidor."),
});

export async function PUT(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const body = await req.json().catch(() => null);
    const parsed = changeAdminEmailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { newEmail, currentPassword, setupCode } = parsed.data;
    const ipAddress = req.headers.get("x-forwarded-for") || "127.0.0.1";

    // Modo 1: exige validação do código secreto ADMIN_SETUP_CODE definido na .env da hospedagem (Hostinger)
    const codeCheck = verifyAdminSetupCode(setupCode);
    if (!codeCheck.configured) {
      return NextResponse.json(
        {
          error:
            "A variável ADMIN_SETUP_CODE não está configurada na .env do servidor (Hostinger). Defina-a para liberar a troca do e-mail administrativo.",
        },
        { status: 503 }
      );
    }
    if (!codeCheck.valid) {
      return NextResponse.json(
        {
          error:
            "Código de segurança (.env) incorreto. Verifique a variável ADMIN_SETUP_CODE nas configurações do servidor.",
        },
        { status: 403 }
      );
    }

    const admin = await prisma.adminAccount.findUnique({
      where: { id: adminSession.userId },
    });

    if (!admin) {
      return NextResponse.json({ error: "Conta administrativa não encontrada." }, { status: 404 });
    }

    const passwordValid = await verifyPassword(currentPassword, admin.passwordHash);
    if (!passwordValid) {
      return NextResponse.json(
        { error: "A senha atual informada está incorreta." },
        { status: 400 }
      );
    }

    const previousEmail = admin.email.trim().toLowerCase();
    if (newEmail === previousEmail) {
      return NextResponse.json(
        { error: "O novo e-mail informado é idêntico ao e-mail administrativo atual." },
        { status: 400 }
      );
    }

    const [existingWithEmail, existingPatientWithEmail] = await Promise.all([
      prisma.adminAccount.findUnique({
        where: { email: newEmail },
        select: { id: true },
      }),
      prisma.patient.findUnique({
        where: { email: newEmail },
        select: { id: true },
      }),
    ]);
    if (existingWithEmail && existingWithEmail.id !== admin.id) {
      return NextResponse.json(
        { error: "Este e-mail já está em uso por outra conta administrativa." },
        { status: 409 }
      );
    }
    if (existingPatientWithEmail) {
      return NextResponse.json(
        { error: "Este e-mail já está cadastrado em uma conta de paciente. Utilize um endereço exclusivo para o acesso administrativo." },
        { status: 409 }
      );
    }

    const updatedAdmin = await prisma.adminAccount.update({
      where: { id: admin.id },
      data: { email: newEmail },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        userRole: "ADMIN",
        action: "ADMIN_EMAIL_CHANGED",
        resource: "AdminAccount",
        resourceId: admin.id,
        details: JSON.stringify({
          previousEmail,
          newEmail,
        }),
        ipAddress,
      },
    });

    // Atualiza o cookie de sessão JWT com o novo e-mail para manter o admin conectado sem interrupção
    const refreshedToken = await signToken({
      userId: updatedAdmin.id,
      email: newEmail,
      name: updatedAdmin.name,
      role: "ADMIN",
      mustChangePassword: updatedAdmin.mustChangePassword,
    });

    const response = NextResponse.json({
      success: true,
      email: newEmail,
      message: "E-mail administrativo alterado com sucesso! Utilize o novo e-mail no próximo login.",
    });

    response.cookies.set(AUTH_COOKIE_NAME, refreshedToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_SESSION_MAX_AGE,
    });

    return response;
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao alterar e-mail administrativo:", error);
    return NextResponse.json(
      { error: "Erro interno ao atualizar o e-mail administrativo." },
      { status: 500 }
    );
  }
}

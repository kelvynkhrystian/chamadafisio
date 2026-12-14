import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getEmailProviderConfigs,
  updateEmailProviderConfig,
} from "@/lib/email/registry";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const updateEmailProviderSchema = z.object({
  providerKey: z.enum(["GMAIL", "BREVO", "MAILJET", "RESEND", "MAILGUN", "CUSTOM_SMTP"]),
  isEnabled: z.boolean().optional(),
  enforceDailyLimit: z.boolean().optional(),
  dailyLimit: z.number().int().min(1).max(100000).optional(),
  priority: z.number().int().min(1).max(999).optional(),
  smtpHost: z.string().max(255).optional().nullable(),
  smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
  smtpEncryption: z.enum(["TLS", "SSL", "NONE"]).optional(),
  smtpUser: z.string().max(255).optional().nullable(),
  smtpPass: z.string().max(512).optional().nullable(),
  clearPassword: z.boolean().optional(),
  senderEmail: z.string().max(255).optional().nullable(),
  senderName: z.string().max(120).optional().nullable(),
  replyTo: z.string().max(255).optional().nullable(),
  resetTodayCounter: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const { providers, summary } = await getEmailProviderConfigs();

    return NextResponse.json({
      success: true,
      providers,
      summary,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")
    ) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("[PSI] Erro ao listar provedores de e-mail:", error);
    return NextResponse.json(
      { error: "Erro interno ao carregar provedores de e-mail." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const body = await req.json().catch(() => null);
    const parsed = updateEmailProviderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updated = await updateEmailProviderConfig(parsed.data);

    // Auditoria sem expor senhas ou segredos
    await prisma.auditLog
      .create({
        data: {
          userId: admin.userId,
          userRole: "ADMIN",
          action: "EMAIL_PROVIDER_UPDATED",
          resource: "EmailProviderConfig",
          resourceId: updated.id,
          details: JSON.stringify({
            providerKey: updated.providerKey,
            isEnabled: updated.isEnabled,
            enforceDailyLimit: updated.enforceDailyLimit,
            dailyLimit: updated.dailyLimit,
            priority: updated.priority,
            isConfigured: updated.isConfigured,
            passwordChanged: Boolean(parsed.data.smtpPass?.trim() || parsed.data.clearPassword),
            resetTodayCounter: Boolean(parsed.data.resetTodayCounter),
          }),
        },
      })
      .catch(() => undefined);

    const { providers, summary } = await getEmailProviderConfigs();

    return NextResponse.json({
      success: true,
      provider: updated,
      providers,
      summary,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")
    ) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("[PSI] Erro ao atualizar provedor de e-mail:", error);
    return NextResponse.json(
      { error: "Erro interno ao salvar configuração do provedor de e-mail." },
      { status: 500 }
    );
  }
}

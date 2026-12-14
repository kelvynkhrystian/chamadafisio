import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, hashPassword } from "@/lib/auth";

const updateSupportMonitoringSchema = z.object({
  contactName: z
    .string()
    .trim()
    .min(2, "Informe o nome para contato (mínimo de 2 caracteres).")
    .max(191, "Nome muito longo."),
  contactPhone: z
    .string()
    .trim()
    .min(8, "Informe um telefone válido para contato.")
    .max(64, "Telefone muito longo."),
  contactEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido para contato.")
    .max(191, "E-mail muito longo."),
  apiPassword: z.string().trim().max(128, "Senha muito longa.").optional().default(""),
});

export async function GET() {
  try {
    await requireAdmin();

    const config = await prisma.supportMonitoringConfig.findUnique({
      where: { id: "default" },
    });

    return NextResponse.json(
      {
        contactName: config?.contactName || "",
        contactPhone: config?.contactPhone || "",
        contactEmail: config?.contactEmail || "",
        hasApiPassword: Boolean(config?.apiPasswordHash),
        updatedAt: config?.updatedAt ? config.updatedAt.toISOString() : null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao carregar configurações de suporte e monitoramento:", error);
    return NextResponse.json(
      { error: "Erro interno ao carregar configurações de suporte." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireAdmin();

    const body = await req.json().catch(() => null);
    const parsed = updateSupportMonitoringSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { contactName, contactPhone, contactEmail, apiPassword } = parsed.data;

    const existing = await prisma.supportMonitoringConfig.findUnique({
      where: { id: "default" },
    });

    const isChangingPassword = apiPassword.length > 0;
    if (!existing?.apiPasswordHash && !isChangingPassword) {
      return NextResponse.json(
        {
          error:
            "Defina uma senha de acesso para a API de monitoramento técnico (mínimo de 6 caracteres).",
        },
        { status: 400 }
      );
    }

    if (isChangingPassword && apiPassword.length < 6) {
      return NextResponse.json(
        { error: "A senha da API de monitoramento deve ter no mínimo 6 caracteres." },
        { status: 400 }
      );
    }

    // Único campo criptografado/protegido da tabela de suporte: hash bcrypt da senha da API
    const nextPasswordHash = isChangingPassword
      ? await hashPassword(apiPassword)
      : existing?.apiPasswordHash || null;

    const saved = await prisma.supportMonitoringConfig.upsert({
      where: { id: "default" },
      update: {
        contactName,
        contactPhone,
        contactEmail: contactEmail.toLowerCase(),
        apiPasswordHash: nextPasswordHash,
      },
      create: {
        id: "default",
        contactName,
        contactPhone,
        contactEmail: contactEmail.toLowerCase(),
        apiPasswordHash: nextPasswordHash,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.userId,
        userRole: "ADMIN",
        action: "SUPPORT_MONITORING_CONFIG_UPDATED",
        resource: "SupportMonitoringConfig",
        resourceId: "default",
        details: JSON.stringify({
          passwordUpdated: isChangingPassword,
          hasContactEmail: Boolean(saved.contactEmail),
        }),
        ipAddress: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "127.0.0.1",
      },
    });

    return NextResponse.json({
      success: true,
      message: isChangingPassword
        ? "Dados de suporte e senha da API atualizados com sucesso."
        : "Dados de suporte salvos com sucesso.",
      config: {
        contactName: saved.contactName,
        contactPhone: saved.contactPhone,
        contactEmail: saved.contactEmail,
        hasApiPassword: Boolean(saved.apiPasswordHash),
        updatedAt: saved.updatedAt.toISOString(),
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao salvar configurações de suporte e monitoramento:", error);
    return NextResponse.json(
      { error: "Erro interno ao salvar configurações de suporte." },
      { status: 500 }
    );
  }
}

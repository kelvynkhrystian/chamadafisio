import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  findAdminByEmailResilient,
  findPatientByEmailResilient,
} from "@/lib/auth-lookup";
import { resolvePublicOrigin } from "@/lib/public-origin";
import { hasAdminSetupCode } from "@/lib/admin-setup-code";
import { sendNotification } from "@/lib/notifications";
import { getEmailCapability } from "@/lib/integrations-email";

const recoverSchema = z.object({
  email: z.string().email("E-mail inválido"),
});

async function loadRecoveryAvailability() {
  const [sys, site, adminAccount] = await Promise.all([
    prisma.systemSettings.findFirst(),
    prisma.siteSettings.findFirst({
      select: {
        clinicName: true,
        phone: true,
        whatsappNumber: true,
        email: true,
      },
    }),
    prisma.adminAccount.findFirst({
      orderBy: { createdAt: "asc" },
      select: { phone: true },
    }),
  ]);

  const emailCap = getEmailCapability(sys);
  return {
    sys,
    emailCap,
    clinicContact: {
      clinicName: site?.clinicName || "Chamada PSI",
      phone: site?.phone || adminAccount?.phone || null,
      whatsappNumber: adminAccount?.phone || site?.whatsappNumber || null,
      email: site?.email || null,
    },
  };
}

export async function GET() {
  try {
    const info = await loadRecoveryAvailability();
    return NextResponse.json({
      emailEnabled: info.emailCap.enabled,
      emailCanSend: info.emailCap.canSendRealEmails,
      recoveryStrategy: info.emailCap.enabled ? null : "ADMIN_ASSISTED",
      adminSetupCodeConfigured: hasAdminSetupCode(),
      clinicContact: info.clinicContact,
    });
  } catch (error) {
    console.error("Erro ao consultar disponibilidade de recuperação:", error);
    return NextResponse.json(
      { error: "Erro ao consultar opções de recuperação de acesso." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const result = recoverSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Informe um e-mail válido." },
        { status: 400 }
      );
    }

    const normalizedEmail = result.data.email.trim().toLowerCase();
    const availability = await loadRecoveryAvailability();

    // Quando o e-mail estiver desativado, orienta atendimento assistido.
    if (!availability.emailCap.enabled) {
      return NextResponse.json(
        {
          error:
            "A recuperação automática por e-mail está desativada no momento. Entre em contato diretamente com o profissional ou consultório para redefinir seu acesso.",
          strategy: "ADMIN_ASSISTED",
          clinicContact: availability.clinicContact,
        },
        { status: 422 }
      );
    }

    // Busca paciente ou admin (com fallback automático para registros legados/chave alternativa)
    const [patientLookup, adminLookup] = await Promise.all([
      findPatientByEmailResilient(normalizedEmail),
      findAdminByEmailResilient(normalizedEmail),
    ]);
    const patient = patientLookup?.patient ?? null;
    const admin = adminLookup?.admin ?? null;

    const targetUser = patient || admin;
    const userName = patient ? patient.fullName : admin ? admin.name : null;

    if (targetUser && userName) {
      const resetToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");

      // Invalida tokens pendentes anteriores para este e-mail
      await prisma.passwordResetToken.deleteMany({
        where: { email: normalizedEmail, usedAt: null },
      });

      // Registra o novo token com hash e validade de 15 minutos
      await prisma.passwordResetToken.create({
        data: {
          email: normalizedEmail,
          tokenHash,
          role: targetUser.id === patient?.id ? "PATIENT" : "ADMIN",
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });

      const baseUrl = resolvePublicOrigin(req);
      const resetLink = `${baseUrl}/redefinir-senha?token=${resetToken}&email=${encodeURIComponent(normalizedEmail)}`;

      const delivery = await sendNotification({
        recipient: normalizedEmail,
        channel: "EMAIL",
        templateType: "APPOINTMENT_CREATED",
        messageType: "PASSWORD_RECOVERY",
        subject: "Recuperação de Senha — PSI",
        patientId: patient?.id,
        variables: {
          patientName: userName,
          professionalName: availability.clinicContact.clinicName,
          appointmentDateTime: resetLink,
        },
        customMessage: `Olá, ${userName}!\n\nRecebemos uma solicitação para redefinição da sua senha no ${availability.clinicContact.clinicName}.\n\nAcesse o link abaixo para continuar (válido por 1 hora):\n${resetLink}\n\nCaso não tenha solicitado, ignore esta mensagem.`,
      });

      await prisma.auditLog.create({
        data: {
          userId: targetUser.id,
          userRole: patient ? "PATIENT" : "ADMIN",
          action: "PASSWORD_RECOVERY_REQUESTED",
          resource: patient ? "Patient" : "AdminAccount",
          resourceId: targetUser.id,
          details: JSON.stringify({
            channel: "EMAIL",
            status: delivery.status,
            simulated: Boolean(delivery.simulated),
          }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });

      if (availability.emailCap.canSendRealEmails && !delivery.success && !delivery.simulated) {
        return NextResponse.json(
          {
            error:
              "Não foi possível enviar o e-mail de recuperação no momento. Tente novamente ou contate o consultório.",
          },
          { status: 502 }
        );
      }

      // Em ambiente de desenvolvimento sem SMTP pronto, expõe link de teste apenas no modo não produtivo
      if (process.env.NODE_ENV !== "production" && !availability.emailCap.canSendRealEmails && delivery.simulated) {
        return NextResponse.json({
          success: true,
          channel: "EMAIL",
          message:
            "Instruções de recuperação registradas. Em modo desenvolvimento, utilize o link de teste abaixo.",
          devLink: resetLink,
          simulated: true,
        });
      }
    }

    // Resposta padrão (não vaza se o email existe ou não)
    return NextResponse.json({
      success: true,
      channel: "EMAIL",
      message:
        "Se o e-mail informado estiver cadastrado, as instruções para redefinição de senha foram enviadas.",
    });
  } catch (error) {
    console.error("Erro na recuperação de senha:", error);
    return NextResponse.json(
      { error: "Erro ao processar solicitação." },
      { status: 500 }
    );
  }
}

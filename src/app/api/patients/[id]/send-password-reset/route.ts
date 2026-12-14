import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { sendNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { resolvePublicOrigin } from "@/lib/public-origin";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const { id } = await params;
    const patient = await prisma.patient.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    });

    if (!patient) {
      return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });
    }

    const normalizedEmail = patient.email.trim().toLowerCase();
    const site = await prisma.siteSettings.findFirst({
      select: { clinicName: true },
    });
    const clinicName = site?.clinicName?.trim() || "Consultório";

    // Invalida tokens anteriores ainda não utilizados
    await prisma.passwordResetToken.deleteMany({
      where: { email: normalizedEmail, usedAt: null },
    });

    const resetToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");

    await prisma.passwordResetToken.create({
      data: {
        email: normalizedEmail,
        tokenHash,
        role: "PATIENT",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 horas
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      },
    });

    const baseUrl = resolvePublicOrigin(req);

    const resetLink = `${baseUrl}/redefinir-senha?token=${resetToken}&email=${encodeURIComponent(
      normalizedEmail
    )}`;

    const delivery = await sendNotification({
      recipient: normalizedEmail,
      channel: "EMAIL",
      templateType: "APPOINTMENT_CREATED",
      messageType: "PASSWORD_RECOVERY",
      subject: `Redefinição de senha — ${clinicName}`,
      patientId: patient.id,
      variables: {
        patientName: patient.fullName,
        professionalName: clinicName,
        appointmentDateTime: resetLink,
      },
      customMessage: `Olá, ${patient.fullName}!\n\nRecebemos uma solicitação do consultório (${clinicName}) para você criar ou redefinir sua senha de acesso à plataforma.\n\nAcesse o link abaixo para definir sua nova senha (válido por 24 horas):\n${resetLink}\n\nSe precisar de ajuda, responda a este e-mail ou fale diretamente com o consultório.`,
    });

    await prisma.auditLog.create({
      data: {
        userId: adminSession.userId,
        userRole: "ADMIN",
        action: "ADMIN_SENT_PATIENT_PASSWORD_RESET",
        resource: "Patient",
        resourceId: patient.id,
        details: JSON.stringify({
          emailSent: Boolean(delivery.success && !delivery.simulated),
          status: delivery.status,
        }),
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      },
    });

    if (!delivery.success || delivery.simulated) {
      return NextResponse.json(
        {
          success: false,
          error:
            "O link foi gerado, mas o e-mail não pôde ser entregue agora. Verifique seus provedores em Integrações → E-mail.",
          resetLink,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `E-mail de redefinição de senha enviado para ${normalizedEmail}.`,
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")
    ) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao enviar e-mail de redefinição de senha do paciente:", error);
    return NextResponse.json(
      { error: "Erro interno ao enviar e-mail de redefinição de senha." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEmailCapability, sendEmailMessage } from "@/lib/integrations-email";
import {
  RegistrationCodeLimit,
  registrationClientIp,
  registrationEmailSchema,
  reserveRegistrationCode,
} from "@/lib/patient-registration-code";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { maskRecipient } from "@/lib/notifications";

const schema = z.object({ email: registrationEmailSchema });
const sendError = "Não foi possível enviar o código agora. Aguarde um minuto e tente novamente.";

export async function POST(req: NextRequest) {
  try {
    const ip = registrationClientIp(req.headers);
    const rate = checkRateLimit("register-code-request", ip, { windowMs: 60_000, max: 20 });
    if (!rate.allowed) {
      return NextResponse.json({ error: "Muitas solicitações de código.", retryAfterSeconds: rate.retryAfterSeconds }, {
        status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) },
      });
    }

    const result = schema.safeParse(await req.json().catch(() => null));
    if (!result.success) return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
    const { email } = result.data;
    const [settings, admin, patient] = await Promise.all([
      prisma.systemSettings.findUnique({ where: { id: "default" } }),
      prisma.adminAccount.findUnique({ where: { email }, select: { id: true } }),
      prisma.patient.findUnique({ where: { email }, select: { id: true } }),
    ]);
    if (admin || patient) return NextResponse.json({ error: "Este e-mail já está cadastrado. Entre na sua conta." }, { status: 409 });
    if (!getEmailCapability(settings).enabled) {
      return NextResponse.json({ error: "O envio de e-mail está indisponível. Entre em contato com o consultório." }, { status: 503 });
    }

    const verification = await reserveRegistrationCode(email, ip);
    const now = new Date();
    await Promise.all([
      prisma.patientRegistrationChallenge.deleteMany({ where: { purgeAfter: { lte: now } } }),
      prisma.patientRegistrationQuota.deleteMany({ where: { expiresAt: { lte: now } } }),
    ]).catch(() => {});
    const delivery = await sendEmailMessage(settings, {
      to: email,
      subject: "Seu código para confirmar o cadastro",
      text: `Seu código para confirmar o cadastro é ${verification.code}. Ele vale por 10 minutos. Use-o na tela de cadastro. Se você não solicitou este código, ignore a mensagem.`,
      allowSandbox: false,
    }).catch(() => null);

    const deliverySucceeded = Boolean(delivery?.ok && !delivery.isSandboxRelay);
    await prisma.notificationDelivery.create({
      data: {
        recipient: email,
        maskedRecipient: maskRecipient(email, "EMAIL"),
        channel: "EMAIL",
        templateType: "REGISTRATION_CODE",
        subjectOrCategory: "Confirmação de cadastro",
        status: deliverySucceeded ? "ACCEPTED" : "FAILED",
        simulated: Boolean(delivery?.isSandboxRelay),
        provider: delivery?.provider ?? "SYSTEM",
        acceptedAt: deliverySucceeded ? new Date() : null,
        failedAt: deliverySucceeded ? null : new Date(),
        errorCode: delivery?.errorCode ?? null,
      },
    }).catch(() => {});

    if (!delivery?.ok || delivery.isSandboxRelay) {
      await prisma.patientRegistrationChallenge.updateMany({
        where: { emailKey: verification.emailKey, challengeId: verification.challengeId },
        data: { expiresAt: new Date() },
      });
      return NextResponse.json({ error: sendError, retryAfterSeconds: 60 }, { status: 502, headers: { "Retry-After": "60" } });
    }

    return NextResponse.json({ challengeId: verification.challengeId, retryAfterSeconds: 60 });
  } catch (error) {
    if (error instanceof RegistrationCodeLimit) {
      return NextResponse.json({ error: error.message, retryAfterSeconds: error.retryAfterSeconds }, {
        status: 429, headers: { "Retry-After": String(error.retryAfterSeconds) },
      });
    }
    return NextResponse.json({ error: sendError }, { status: 503 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import {
  getActivePaymentOptions,
  getDecryptedGatewayCredentials,
  getPaymentProvider,
} from "@/lib/payments/registry";
import type { PaymentProviderKey } from "@/lib/payments/types";
import { resolvePublicOrigin } from "@/lib/public-origin";

const payInvoiceSchema = z.object({
  gatewayProvider: z.enum(["MERCADO_PAGO", "PAGBANK", "INFINITEPAY"]).optional(),
  regenerate: z.boolean().optional().default(false),
  forAppointment: z.boolean().optional().default(false),
});

function isBrokenInfinitePaySandboxLink(url?: string | null): boolean {
  if (!url) return false;
  return url.includes("infinitepay.io") && url.includes("sandbox=1");
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const { id } = await params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = payInvoiceSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para iniciar pagamento.", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    if (parsed.data.forAppointment) {
      const appointment = await prisma.appointment.findUnique({
        where: { id },
        include: { payment: true, service: true },
      });
      if (!appointment) {
        return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
      }
      if (
        !["PENDING_CONFIRMATION", "CONFIRMED", "COMPLETED"].includes(appointment.status) ||
        (appointment.publicRequest && appointment.status === "PENDING_CONFIRMATION")
      ) {
        return NextResponse.json({ error: "Aceite a solicitação antes de gerar a cobrança." }, { status: 409 });
      }
      if (!appointment.payment) {
        if (appointment.service.isFree || appointment.service.priceCents <= 0) {
          return NextResponse.json({ error: "Este atendimento é gratuito." }, { status: 400 });
        }
        const options = await getActivePaymentOptions();
        if (!options.some((option) => option.provider !== "IN_PERSON")) {
          return NextResponse.json({ error: "Ative um meio de pagamento on-line nas integrações." }, { status: 409 });
        }
        await prisma.payment.upsert({
          where: { appointmentId: id },
          create: {
            appointmentId: id,
            patientId: appointment.patientId,
            amountCents: appointment.service.priceCents,
            status: "PENDING",
            method: "IN_PERSON",
            adminCheckout: true,
          },
          update: {},
        });
      }
    }

    const payment = await prisma.payment.findUnique({
      where: parsed.data.forAppointment ? { appointmentId: id } : { id },
      include: {
        patient: true,
        appointment: {
          include: { service: true },
        },
        package: true,
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "Fatura não encontrada." }, { status: 404 });
    }

    if (payment.status !== "PENDING" && payment.status !== "REJECTED") {
      return NextResponse.json(
        { error: "Apenas faturas em aberto podem ser pagas." },
        { status: 400 }
      );
    }

    if (payment.amountCents <= 0) {
      return NextResponse.json(
        { error: "Esta fatura não possui valor pendente para cobrança." },
        { status: 400 }
      );
    }

    const activeOptions = await getActivePaymentOptions();
    const onlineGateways = activeOptions.filter((opt) => opt.provider !== "IN_PERSON");

    if (onlineGateways.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nenhum meio de pagamento online (InfinitePay, Mercado Pago ou PagBank) está ativo no momento. Entre em contato com o consultório.",
        },
        { status: 409 }
      );
    }

    let chosenProvider: PaymentProviderKey;
    if (parsed.data.gatewayProvider) {
      const found = onlineGateways.find((g) => g.provider === parsed.data.gatewayProvider);
      if (!found) {
        return NextResponse.json(
          { error: "O meio de pagamento selecionado não está disponível no momento." },
          { status: 409 }
        );
      }
      chosenProvider = found.provider;
    } else {
      const existingOnline = onlineGateways.find(
        (g) => g.provider === payment.gatewayProvider || g.provider === payment.method
      );
      chosenProvider = existingOnline
        ? existingOnline.provider
        : (onlineGateways.find((g) => g.isDefault) || onlineGateways[0]).provider;
    }

    const gatewayData = await getDecryptedGatewayCredentials(chosenProvider);
    if (!gatewayData || !gatewayData.isEnabled) {
      return NextResponse.json(
        { error: "As credenciais do meio de pagamento selecionado não estão disponíveis." },
        { status: 409 }
      );
    }

    const effectiveEnv =
      chosenProvider === "INFINITEPAY" && !String(gatewayData.credentials?.handle || "").startsWith("mock_")
        ? "PRODUCTION"
        : gatewayData.environment;

    const hasDeprecatedMpSandboxLink =
      chosenProvider === "MERCADO_PAGO" &&
      Boolean(payment.checkoutUrl?.includes("sandbox.mercadopago.com.br")) &&
      String(gatewayData.credentials?.accessToken || "").startsWith("APP_USR-");

    const hasReusableLink =
      !parsed.data.regenerate &&
      payment.status === "PENDING" &&
      payment.gatewayProvider === chosenProvider &&
      Boolean(payment.checkoutUrl) &&
      !isBrokenInfinitePaySandboxLink(payment.checkoutUrl) &&
      !hasDeprecatedMpSandboxLink;

    if (hasReusableLink) {
      return NextResponse.json({
        success: true,
        reused: true,
        payment: {
          id: payment.id,
          amountCents: payment.amountCents,
          status: payment.status,
          method: payment.method,
          gatewayProvider: chosenProvider,
          checkoutUrl: payment.checkoutUrl,
          pixQrCode: null,
          pixQrCodeBase64: null,
          instructions: gatewayData.instructions || "",
          isSandbox: effectiveEnv === "SANDBOX",
        },
      });
    }

    const providerImpl = getPaymentProvider(chosenProvider);
    const publicOrigin = resolvePublicOrigin(req);
    const webhookUrl = `${publicOrigin}/api/webhooks/payments/${chosenProvider
      .toLowerCase()
      .replace(/_/g, "")}`;

    const description = payment.appointment?.service?.name
      ? `Agendamento - ${payment.appointment.service.name}`
      : payment.package?.title
      ? `Pacote - ${payment.package.title}`
      : "Fatura de Consulta";

    const payResult = await providerImpl.createPayment(
      {
        paymentId: payment.id,
        appointmentId: payment.appointmentId || undefined,
        packageId: payment.packageId || undefined,
        patient: {
          id: payment.patient.id,
          fullName: payment.patient.fullName,
          email: payment.patient.email || "",
          phone: payment.patient.phone,
          cpf: payment.patient.cpf,
        },
        amountCents: payment.amountCents,
        description,
        returnUrl: publicOrigin,
      },
      {
        ...gatewayData.credentials,
        checkoutMode: "CHECKOUT",
        ...(gatewayData.instructions ? { instructions: gatewayData.instructions } : {}),
      },
      effectiveEnv,
      webhookUrl
    );

    if (!payResult.success) {
      return NextResponse.json(
        {
          error:
            payResult.error ||
            "Não foi possível gerar o link de pagamento no provedor selecionado. Tente novamente ou escolha outra opção.",
        },
        { status: 502 }
      );
    }

    const isFakeSandboxPix = Boolean(payResult.pixQrCode?.includes("00000000000"));
    const safePixQrCode =
      payResult.checkoutUrl || isFakeSandboxPix ? null : payResult.pixQrCode || null;
    const safePixQrCodeBase64 =
      payResult.checkoutUrl || isFakeSandboxPix ? null : payResult.pixQrCodeBase64 || null;

    const updatedPayment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "PENDING",
        adminCheckout: true,
        method: chosenProvider as any,
        gatewayProvider: chosenProvider,
        gatewayPaymentId: payResult.gatewayPaymentId || null,
        gatewayStatus: payResult.gatewayStatus || "PENDING",
        checkoutUrl: payResult.checkoutUrl || null,
        pixQrCode: safePixQrCode,
        pixQrCodeBase64: safePixQrCodeBase64,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.userId,
        userRole: session.role,
        action: "PAYMENT_CHECKOUT_INITIATED",
        resource: "Payment",
        resourceId: payment.id,
        details: JSON.stringify({
          gatewayProvider: chosenProvider,
          environment: effectiveEnv,
          hasCheckoutUrl: Boolean(updatedPayment.checkoutUrl),
          hasPixQrCode: Boolean(updatedPayment.pixQrCode),
        }),
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      },
    });

    return NextResponse.json({
      success: true,
      reused: false,
      payment: {
        id: updatedPayment.id,
        amountCents: updatedPayment.amountCents,
        status: updatedPayment.status,
        method: updatedPayment.method,
        gatewayProvider: chosenProvider,
        checkoutUrl: updatedPayment.checkoutUrl,
        pixQrCode: updatedPayment.pixQrCode,
        pixQrCodeBase64: updatedPayment.pixQrCodeBase64,
        instructions: payResult.instructions || gatewayData.instructions || "",
        isSandbox: effectiveEnv === "SANDBOX",
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });
    }
    console.error("Erro ao iniciar pagamento da fatura:", error);
    return NextResponse.json(
      { error: "Erro interno ao gerar link de pagamento." },
      { status: 500 }
    );
  }
}

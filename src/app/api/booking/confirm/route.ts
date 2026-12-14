import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { createAtomicAppointment } from "@/lib/schedule";
import { allowsAutomaticConfirmation } from "@/lib/appointment-payment";
import { dispatchNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { getPaymentProvider, getDecryptedGatewayCredentials, getActivePaymentOptions } from "@/lib/payments/registry";
import { PaymentProviderKey } from "@/lib/payments/types";
import { isSimulatedPaymentAllowed } from "@/lib/file-validation";
import { PAYMENT_OUTAGE_MESSAGE } from "@/lib/health-monitor";
import { resolveAbsoluteMeetingUrl } from "@/lib/utils";
import { resolvePublicOrigin } from "@/lib/public-origin";

const confirmBookingSchema = z.object({
  holdToken: z.string().min(8),
  modality: z.enum(["PRESENTIAL", "ONLINE", "BOTH"]),
  paymentMethod: z.string().optional().default("IN_PERSON"),
  gatewayProvider: z
    .enum([
      "MERCADO_PAGO",
      "ASAAS",
      "PAGBANK",
      "INFINITEPAY",
      "PIX_DIRECT",
      "IN_PERSON",
      "ONLINE_SIMULATED",
    ])
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    if (session.role !== "PATIENT") {
      return NextResponse.json(
        {
          error:
            "Para confirmar um agendamento pelo site público, acesse com uma conta de paciente (ou use Novo Agendamento no Painel Administrativo).",
        },
        { status: 403 }
      );
    }
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const body = await req.json();
    const result = confirmBookingSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { holdToken, modality, paymentMethod } = result.data;

    // Busca o hold ativo
    const hold = await prisma.appointmentHold.findUnique({
      where: { holdToken },
      include: { service: true },
    });

    if (!hold || hold.expiresAt < new Date()) {
      return NextResponse.json(
        { error: "O tempo de reserva deste horário expirou. Por favor, selecione o horário novamente." },
        { status: 410 }
      );
    }

    const isFree = hold.service.isFree || hold.service.priceCents === 0;
    const chosenProvider = (
      result.data.gatewayProvider ||
      (paymentMethod === "IN_PERSON"
        ? "IN_PERSON"
        : paymentMethod === "MERCADO_PAGO"
        ? "MERCADO_PAGO"
        : paymentMethod === "ASAAS"
        ? "ASAAS"
        : paymentMethod === "PAGBANK"
        ? "PAGBANK"
        : paymentMethod === "INFINITEPAY"
        ? "INFINITEPAY"
        : paymentMethod === "PIX_DIRECT"
        ? "PIX_DIRECT"
        : paymentMethod === "ONLINE_SIMULATED"
        ? "ONLINE_SIMULATED"
        : "IN_PERSON")
    ) as PaymentProviderKey | "ONLINE_SIMULATED";

    // Bloqueia pagamento simulado em ambiente de produção antes de criar qualquer agendamento
    if (!isFree && chosenProvider === "ONLINE_SIMULATED" && !isSimulatedPaymentAllowed()) {
      return NextResponse.json(
        {
          error:
            "O método de pagamento simulado está desativado em produção. Selecione um meio de pagamento ativo.",
        },
        { status: 403 }
      );
    }

    // Valida se há pelo menos uma forma de pagamento ativa e se o provedor escolhido está habilitado
    if (!isFree && chosenProvider !== "ONLINE_SIMULATED") {
      const activeOptions = await getActivePaymentOptions();
      if (activeOptions.length === 0) {
        return NextResponse.json(
          { error: PAYMENT_OUTAGE_MESSAGE, paymentUnavailable: true },
          { status: 503 }
        );
      }

      const isChosenActive = activeOptions.some((opt) => opt.provider === chosenProvider);
      if (!isChosenActive) {
        return NextResponse.json(
          {
            error:
              "A forma de pagamento selecionada ficou indisponível no momento. Atualize a página e escolha outra opção ativa.",
          },
          { status: 409 }
        );
      }
    }

    const immediatelyPaid = chosenProvider === "ONLINE_SIMULATED";
    const initialStatus = allowsAutomaticConfirmation(hold.service.confirmationPolicy) && (isFree || immediatelyPaid)
      ? "CONFIRMED" : "PENDING_CONFIRMATION";
    const { payment: initialPayment, ...appointment } = await createAtomicAppointment({
      patientId: session.userId,
      serviceId: hold.serviceId,
      startAt: hold.startAt,
      endAt: hold.endAt,
      modality,
      status: initialStatus,
      holdToken,
      payment: isFree ? undefined : {
        amountCents: hold.service.priceCents,
        status: immediatelyPaid ? "APPROVED" : "PENDING",
        method: chosenProvider,
        gatewayProvider: immediatelyPaid ? "SIMULATOR" : chosenProvider,
        isSimulated: immediatelyPaid,
        confirmedAt: immediatelyPaid ? new Date() : null,
        confirmedBy: immediatelyPaid ? "SIMULATOR" : null,
      },
    });

    let payment = initialPayment;
    let paymentInstructions = "";
    let paymentError: string | null = null;

    if (payment && !immediatelyPaid) {
      if (chosenProvider === "IN_PERSON") {
        const inPersonGateway = await getDecryptedGatewayCredentials("IN_PERSON");
        paymentInstructions =
          inPersonGateway?.instructions ||
          "O pagamento poderá ser realizado diretamente na recepção em dinheiro, cartão ou Pix no dia do atendimento.";
      } else {
        const gatewayData = await getDecryptedGatewayCredentials(chosenProvider);
        const patientData = await prisma.patient.findUnique({ where: { id: session.userId } });
        if (gatewayData && patientData) {
          try {
            const providerImpl = getPaymentProvider(chosenProvider);
            const publicOrigin = resolvePublicOrigin(req);
            const webhookUrl = `${publicOrigin}/api/webhooks/payments/${chosenProvider.toLowerCase().replace(/_/g, "")}`;
            const payResult = await providerImpl.createPayment(
              {
                paymentId: payment.id,
                appointmentId: appointment.id,
                patient: {
                  id: patientData.id,
                  fullName: patientData.fullName,
                  email: patientData.email,
                  phone: patientData.phone,
                  cpf: patientData.cpf,
                },
                amountCents: hold.service.priceCents,
                description: `Agendamento - ${hold.service.name}`,
                returnUrl: `${publicOrigin}/paciente/financeiro`,
              },
              {
                ...gatewayData.credentials,
                checkoutMode: "CHECKOUT",
                ...(gatewayData.instructions ? { instructions: gatewayData.instructions } : {}),
              },
              gatewayData.environment,
              webhookUrl
            );

            if (payResult.success) {
              const isFakeSandboxPix = Boolean(payResult.pixQrCode?.includes("00000000000"));
              const safePixQrCode =
                payResult.checkoutUrl || isFakeSandboxPix ? null : payResult.pixQrCode || null;
              const safePixQrCodeBase64 =
                payResult.checkoutUrl || isFakeSandboxPix ? null : payResult.pixQrCodeBase64 || null;

              payment = await prisma.payment.update({
                where: { id: payment.id },
                data: {
                  gatewayPaymentId: payResult.gatewayPaymentId,
                  gatewayStatus: payResult.gatewayStatus,
                  pixQrCode: safePixQrCode,
                  pixQrCodeBase64: safePixQrCodeBase64,
                  checkoutUrl: payResult.checkoutUrl,
                },
              });
              paymentInstructions = payResult.instructions || "";
            } else {
              paymentError =
                payResult.error ||
                "Não foi possível gerar o link de pagamento agora. Você pode pagar em Meus Pacotes & Faturas.";
            }
          } catch (payErr) {
            console.error(`Erro ao gerar cobrança no ${chosenProvider}:`, payErr);
            paymentError =
              payErr instanceof Error && payErr.message
                ? `Não foi possível abrir o checkout agora (${payErr.message}). Você pode concluir o pagamento em Meus Pacotes & Faturas.`
                : "Não foi possível abrir o checkout agora. Você pode concluir o pagamento em Meus Pacotes & Faturas.";
          }
        }
      }
    }

    // Busca detalhes do paciente e da clínica
    const [patient, site, profile] = await Promise.all([
      prisma.patient.findUnique({ where: { id: session.userId } }),
      prisma.siteSettings.findUnique({ where: { id: "default" } }),
      prisma.professionalProfile.findUnique({ where: { id: "default" } }),
    ]);

    const patientName = patient?.fullName || "Paciente";
    const professionalName = profile?.fullName || "Profissional";
    const location =
      modality === "PRESENTIAL"
        ? site?.address || "Consultório Presencial"
        : "Sala de Teleconsulta Virtual";

    // 1. Notificação para o Paciente
    if (patient) {
      await dispatchNotification({
        recipientId: patient.id,
        recipientRole: "PATIENT",
        eventType: initialStatus === "CONFIRMED" ? "APPOINTMENT_CONFIRMED" : "APPOINTMENT_REGISTERED",
        targetUrl: "/paciente",
        relatedEntityType: "Appointment",
        relatedEntityId: appointment.id,
        vars: {
          patientName,
          professionalName,
          serviceName: hold.service.name,
          date: appointment.startAt,
          time: appointment.startAt,
          valueCents: hold.service.priceCents,
          location,
          meetingLink:
            modality === "PRESENTIAL"
              ? ""
              : resolveAbsoluteMeetingUrl(appointment.meetingUrlSnapshot),
        },
        idempotencyKey: `booking-patient-${appointment.id}`,
      });
    }

    // 2. Notificação para o Administrador
    const admin = await prisma.adminAccount.findFirst();
    if (admin) {
      await dispatchNotification({
        recipientId: admin.id,
        recipientRole: "ADMIN",
        eventType: "ADMIN_NEW_APPOINTMENT",
        targetUrl: "/admin/agenda",
        relatedEntityType: "Appointment",
        relatedEntityId: appointment.id,
        vars: {
          patientName,
          serviceName: hold.service.name,
          date: appointment.startAt,
          time: appointment.startAt,
          valueCents: hold.service.priceCents,
        },
        idempotencyKey: `booking-admin-${appointment.id}`,
      });
    }

    return NextResponse.json(
      {
        success: true,
        appointment,
        payment: payment
          ? {
              ...payment,
              instructions: paymentInstructions,
              paymentError,
            }
          : null,
        message:
          initialStatus === "CONFIRMED"
            ? "Consulta agendada e confirmada com sucesso!"
            : payment?.status === "PENDING"
              ? "Horário reservado. A consulta aguarda a confirmação do pagamento."
              : "Consulta solicitada! Aguardando confirmação do profissional.",
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Faça login para concluir o agendamento." }, { status: 401 });
    }
    console.error("Erro ao confirmar agendamento:", error);
    return NextResponse.json({ error: "Erro interno ao confirmar agendamento." }, { status: 500 });
  }
}

import { confirmAppointmentAfterPayment } from "@/lib/appointment-payment";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getDecryptedGatewayCredentials } from "@/lib/payments/registry";
import { dispatchNotification } from "@/lib/notifications";

const mpReturnSchema = z.object({
  payment_id: z.string().min(1),
  external_reference: z.string().optional(),
});

/**
 * Confirmação imediata no retorno do Checkout Pro do Mercado Pago (back_urls.success).
 * Consulta autoritativamente GET https://api.mercadopago.com/v1/payments/{payment_id}
 * antes de marcar como pago — nunca confia apenas nos query params da URL.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = mpReturnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
    }

    const mpPaymentId = parsed.data.payment_id.trim();
    const externalRef = parsed.data.external_reference?.trim();

    const gatewayData = await getDecryptedGatewayCredentials("MERCADO_PAGO");
    const accessToken = gatewayData?.credentials?.accessToken?.trim();
    if (!accessToken || accessToken.startsWith("mock_")) {
      return NextResponse.json({ paid: false, message: "Credenciais do Mercado Pago não configuradas." });
    }

    // Consulta autoritativa direta à API oficial do Mercado Pago
    const mpRes = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(mpPaymentId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      }
    );

    if (!mpRes.ok) {
      return NextResponse.json({
        paid: false,
        message: "Ainda aguardando confirmação do pagamento pelo Mercado Pago.",
      });
    }

    const mpData = await mpRes.json().catch(() => ({}));
    const status = String(mpData?.status || "").toLowerCase();
    const resolvedPaymentId = String(mpData?.external_reference || externalRef || "");

    if (!resolvedPaymentId) {
      return NextResponse.json({ paid: false, message: "Referência da fatura não identificada." });
    }

    let payment = await prisma.payment.findUnique({
      where: { id: resolvedPaymentId },
      include: {
        patient: true,
        appointment: { include: { service: true } },
      },
    });

    if (!payment) {
      const recentWithRef = await prisma.payment.findMany({
        where: { externalReference: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 200,
        include: {
          patient: true,
          appointment: { include: { service: true } },
        },
      });
      payment = recentWithRef.find((p) => p.externalReference === resolvedPaymentId) ?? null;
    }

    if (!payment) {
      return NextResponse.json({ error: "Fatura não encontrada." }, { status: 404 });
    }

    if (session.role === "PATIENT" && payment.patientId !== session.userId) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }

    if (payment.status === "APPROVED") {
      return NextResponse.json({
        success: true,
        paid: true,
        message: "Pagamento já confirmado com sucesso!",
      });
    }

    if (status !== "approved") {
      return NextResponse.json({
        success: true,
        paid: false,
        status,
        message: "Pagamento ainda em processamento no Mercado Pago.",
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "APPROVED",
          gatewayProvider: "MERCADO_PAGO",
          gatewayPaymentId: mpPaymentId,
          gatewayStatus: "approved",
          isSimulated: false,
          confirmedAt: new Date(),
          confirmedBy: "MERCADO_PAGO_RETURN_CHECK",
        },
      });

      if (payment.appointmentId) {
        await confirmAppointmentAfterPayment(tx, payment.appointmentId);
      }

      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action: "PAYMENT_CONFIRMED_MERCADO_PAGO_RETURN",
          resource: "Payment",
          resourceId: payment.id,
          details: JSON.stringify({ mpPaymentId, paymentMethod: mpData?.payment_method_id }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });
    });

    if (payment.patient && payment.appointment) {
      dispatchNotification({
        recipientId: payment.patient.id,
        recipientRole: "PATIENT",
        eventType: "PAYMENT_APPROVED",
        relatedEntityType: "APPOINTMENT",
        relatedEntityId: payment.appointment.id,
        targetUrl: "/paciente/financeiro",
        vars: {
          patientName: payment.patient.fullName,
          valueCents: payment.amountCents,
          date: payment.appointment.startAt,
        },
        idempotencyKey: `pay-approved-${payment.id}`,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      paid: true,
      message: "Pagamento confirmado com sucesso pelo Mercado Pago!",
    });
  } catch (error) {
    console.error("Erro ao confirmar retorno do Mercado Pago:", error);
    return NextResponse.json({ error: "Erro ao verificar pagamento." }, { status: 500 });
  }
}

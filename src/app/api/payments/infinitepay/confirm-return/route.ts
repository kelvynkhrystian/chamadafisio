import { confirmAppointmentAfterPayment } from "@/lib/appointment-payment";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDecryptedGatewayCredentials } from "@/lib/payments/registry";
import { InfinitePayProvider } from "@/lib/payments/providers/infinitepay";

const confirmReturnSchema = z.object({
  order_nsu: z.string().min(1, "Identificador do pedido ausente."),
  transaction_nsu: z.string().optional(),
  slug: z.string().optional(),
  receipt_url: z.string().optional(),
  capture_method: z.string().optional(),
});

/**
 * Confirma o retorno do paciente vindo da redirect_url do Checkout Integrado InfinitePay.
 * Consulta a API oficial POST https://api.checkout.infinitepay.io/payment_check
 * e, se pago (paid === true), aprova o pagamento e confirma o agendamento em tempo real.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = confirmReturnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Parâmetros de retorno inválidos." }, { status: 400 });
    }

    const { order_nsu, transaction_nsu, slug, receipt_url, capture_method } = parsed.data;

    const payment = await prisma.payment.findUnique({
      where: { id: order_nsu },
      include: { appointment: true },
    });

    if (!payment) {
      return NextResponse.json({ error: "Cobrança não localizada." }, { status: 404 });
    }

    // Autorização estrita: apenas ADMIN ou o próprio paciente titular da cobrança
    if (session.role !== "ADMIN" && payment.patientId !== session.userId) {
      return NextResponse.json({ error: "Acesso negado a esta cobrança." }, { status: 403 });
    }

    if (payment.status === "APPROVED") {
      return NextResponse.json({
        success: true,
        paid: true,
        alreadyApproved: true,
        message: "Pagamento já confirmado!",
      });
    }

    const gatewayData = await getDecryptedGatewayCredentials("INFINITEPAY");
    if (!gatewayData) {
      return NextResponse.json({ error: "Integração InfinitePay não configurada." }, { status: 400 });
    }

    const provider = new InfinitePayProvider();
    const check = await provider.checkPaymentStatus(
      {
        orderNsu: order_nsu,
        transactionNsu: transaction_nsu,
        slug,
      },
      gatewayData.credentials
    );

    if (!check.paid) {
      return NextResponse.json({
        success: true,
        paid: false,
        message: "Pagamento ainda em processamento na InfinitePay.",
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "APPROVED",
          gatewayProvider: "INFINITEPAY",
          gatewayPaymentId: transaction_nsu || slug || payment.gatewayPaymentId || order_nsu,
          gatewayStatus: capture_method ? `paid_${capture_method}` : "paid",
          isSimulated: false,
          confirmedAt: new Date(),
          confirmedBy: "INFINITEPAY_PAYMENT_CHECK",
        },
      });

      await tx.paymentAttempt.create({
        data: {
          paymentId: payment.id,
          amountCents: payment.amountCents,
          rawStatus: "INFINITEPAY_RETURN_CONFIRMED",
          rawResponse: JSON.stringify({
            order_nsu,
            transaction_nsu,
            slug,
            receipt_url,
            capture_method,
            check,
          }),
        },
      });

      if (payment.appointmentId) {
        await confirmAppointmentAfterPayment(tx, payment.appointmentId);
      }
    });

    return NextResponse.json({
      success: true,
      paid: true,
      receiptUrl: receipt_url || null,
      captureMethod: check.capture_method || capture_method || null,
      message: "Pagamento confirmado com sucesso via InfinitePay!",
    });
  } catch (error: unknown) {
    console.error("Erro ao validar retorno da InfinitePay:", error);
    return NextResponse.json(
      { error: "Não foi possível verificar o status do pagamento agora." },
      { status: 500 }
    );
  }
}

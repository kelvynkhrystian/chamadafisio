import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPaymentProvider, getDecryptedGatewayCredentials } from "@/lib/payments/registry";
import { PaymentProviderKey } from "@/lib/payments/types";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";

const refundSchema = z.object({
  amountCents: z.number().int().min(1).optional(),
  reason: z.string().max(500).optional(),
  confirmManualRefund: z.boolean().optional().default(false),
});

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
    const body = await req.json().catch(() => ({}));
    const result = refundSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos para estorno.", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: { refunds: true, patient: true, appointment: true },
    });

    if (!payment) {
      return NextResponse.json({ error: "Pagamento não encontrado." }, { status: 404 });
    }

    if (payment.status !== "APPROVED") {
      return NextResponse.json(
        { error: "Apenas pagamentos aprovados podem ser estornados." },
        { status: 400 }
      );
    }

    const totalAlreadyRefunded = payment.refunds.reduce((acc, r) => acc + r.amountCents, 0);
    const availableToRefund = payment.amountCents - totalAlreadyRefunded;

    if (availableToRefund <= 0) {
      return NextResponse.json(
        { error: "Este pagamento já foi totalmente estornado." },
        { status: 400 }
      );
    }

    const amountCentsToRefund = result.data.amountCents || availableToRefund;

    if (amountCentsToRefund > availableToRefund) {
      const formattedAvailable = (availableToRefund / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      });
      return NextResponse.json(
        { error: `O valor solicitado excede o saldo disponível para estorno (${formattedAvailable}).` },
        { status: 400 }
      );
    }

    const providerKey = (payment.gatewayProvider || payment.method) as PaymentProviderKey;
    let gatewayRefundId: string | undefined = undefined;
    let gatewayStatus = "approved";

    // Se foi pago por um gateway online, dispara ou valida o estorno na implementação do provedor
    if (
      providerKey === "MERCADO_PAGO" ||
      providerKey === "ASAAS" ||
      providerKey === "PAGBANK" ||
      providerKey === "INFINITEPAY" ||
      providerKey === "PIX_DIRECT"
    ) {
      try {
        const gatewayData = await getDecryptedGatewayCredentials(providerKey);
        if (gatewayData) {
          const providerImpl = getPaymentProvider(providerKey);
          const refundRes = await providerImpl.processRefund(
            {
              paymentId: payment.id,
              gatewayPaymentId: payment.gatewayPaymentId || undefined,
              amountCents: amountCentsToRefund,
              reason: result.data.reason,
              adminUserId: adminSession.userId,
            },
            gatewayData.credentials,
            gatewayData.environment
          );

          if (!refundRes.success) {
            if (refundRes.gatewayStatus === "MANUAL_REQUIRED") {
              if (result.data.confirmManualRefund) {
                gatewayRefundId = `manual_refund_${Date.now()}`;
                gatewayStatus = "MANUAL_CONFIRMED";
              } else {
                return NextResponse.json(
                  {
                    error:
                      refundRes.error ||
                      "Este provedor exige que o estorno seja feito diretamente no aplicativo do provedor antes de registrar aqui.",
                    requiresManualRefund: true,
                  },
                  { status: 409 }
                );
              }
            } else {
              return NextResponse.json(
                { error: refundRes.error || "Falha na comunicação com o gateway para processar o estorno." },
                { status: 502 }
              );
            }
          } else {
            gatewayRefundId = refundRes.gatewayRefundId;
            gatewayStatus = refundRes.gatewayStatus;
          }
        }
      } catch (err: unknown) {
        console.error("Erro ao chamar API de estorno do gateway:", err);
        return NextResponse.json(
          { error: `Erro no provedor de pagamento: ${err instanceof Error ? err.message : String(err)}` },
          { status: 502 }
        );
      }
    }

    // Persistência atômica do estorno e atualização de status (com revalidação concorrente de saldo)
    const [refundRecord, updatedPayment] = await prisma.$transaction(async (tx) => {
      const freshPayment = await tx.payment.findUnique({
        where: { id: payment.id },
        include: { refunds: true },
      });
      if (!freshPayment || freshPayment.status !== "APPROVED") {
        throw new Error("REFUND_ALREADY_PROCESSED");
      }
      const freshRefunded = freshPayment.refunds.reduce((acc, r) => acc + r.amountCents, 0);
      const freshAvailable = freshPayment.amountCents - freshRefunded;
      if (amountCentsToRefund > freshAvailable) {
        throw new Error("REFUND_EXCEEDS_AVAILABLE");
      }

      const isFullRefund = freshRefunded + amountCentsToRefund >= freshPayment.amountCents;

      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          amountCents: amountCentsToRefund,
          reason: result.data.reason || "Estorno autorizado pelo administrador",
          gatewayRefundId,
          gatewayStatus,
          refundedBy: adminSession.userId,
        },
      });

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: isFullRefund ? "REFUNDED" : "APPROVED",
        },
      });

      await tx.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: adminSession.role,
          action: "PROCESS_REFUND",
          resource: "Payment",
          resourceId: payment.id,
          details: `Estorno de R$ ${(amountCentsToRefund / 100).toFixed(2)} processado via ${providerKey}. Motivo: ${result.data.reason || "Não informado"}`,
        },
      });

      return [refund, updated];
    });

    return NextResponse.json({
      success: true,
      message: "Estorno processado com sucesso.",
      refund: refundRecord,
      payment: updatedPayment,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    if (error instanceof Error && error.message === "REFUND_ALREADY_PROCESSED") {
      return NextResponse.json(
        { error: "Este pagamento não está mais disponível para estorno." },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message === "REFUND_EXCEEDS_AVAILABLE") {
      return NextResponse.json(
        { error: "O valor solicitado excede o saldo atual disponível para estorno." },
        { status: 409 }
      );
    }
    console.error("Erro no processamento do estorno:", error);
    return NextResponse.json({ error: "Erro interno ao processar estorno." }, { status: 500 });
  }
}

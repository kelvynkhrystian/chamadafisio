import { NextResponse } from "next/server";
import { getActivePaymentOptions } from "@/lib/payments/registry";
import { ensureFreshHealthMonitor, PAYMENT_OUTAGE_MESSAGE } from "@/lib/health-monitor";

export async function GET() {
  try {
    // Se já passaram 12h desde a última checagem e o monitor está ativo, dispara verificação em segundo plano
    void ensureFreshHealthMonitor("LAZY_CHECK");

    const options = await getActivePaymentOptions();
    const paymentUnavailable = options.length === 0;

    return NextResponse.json({
      success: true,
      options,
      paymentUnavailable,
      message: paymentUnavailable ? PAYMENT_OUTAGE_MESSAGE : null,
    });
  } catch (error: unknown) {
    console.error("Erro ao listar opções de pagamento ativas:", error);
    return NextResponse.json(
      {
        success: false,
        options: [],
        paymentUnavailable: true,
        message: PAYMENT_OUTAGE_MESSAGE,
      },
      { status: 500 }
    );
  }
}

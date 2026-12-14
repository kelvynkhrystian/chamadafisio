import { NextRequest, NextResponse } from "next/server";
import { processPaymentWebhook } from "@/lib/payments/webhook-handler";
import { PaymentProviderKey } from "@/lib/payments/types";

function normalizeProviderKey(raw: string): PaymentProviderKey | null {
  const clean = raw.toLowerCase().replace(/[-_]/g, "");
  if (clean === "mercadopago" || clean === "mp") return "MERCADO_PAGO";
  if (clean === "asaas") return "ASAAS";
  if (clean === "pagbank" || clean === "pagseguro") return "PAGBANK";
  if (clean === "infinitepay" || clean === "infinitypay") return "INFINITEPAY";
  if (clean === "pixdirect" || clean === "pixdireto") return "PIX_DIRECT";
  if (clean === "inperson" || clean === "presencial") return "IN_PERSON";
  return null;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider } = await params;
    const providerKey = normalizeProviderKey(provider);

    if (!providerKey) {
      return NextResponse.json({ error: `Provedor ${provider} desconhecido.` }, { status: 400 });
    }

    const rawBody = await req.text();
    const result = await processPaymentWebhook(providerKey, rawBody, req.headers);

    if (providerKey === "INFINITEPAY" && !result.success) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    console.error("Erro no processamento do webhook:", error);
    // Conforme doc InfinitePay, responder 400 sinaliza erro para reenvio automático
    const { provider } = await params.catch(() => ({ provider: "" }));
    const isInfinitePay = normalizeProviderKey(provider) === "INFINITEPAY";
    return NextResponse.json(
      { success: false, message: "Erro interno no webhook.", error: String(error) },
      { status: isInfinitePay ? 400 : 500 }
    );
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  return NextResponse.json({ status: "ok", provider, timestamp: new Date().toISOString() });
}

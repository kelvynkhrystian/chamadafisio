import { prisma } from "@/lib/prisma";

export const ONLINE_PAYMENT_WINDOW_MINUTES = 30;
export const ONLINE_PAYMENT_WINDOW_MS = ONLINE_PAYMENT_WINDOW_MINUTES * 60 * 1000;

export const ONLINE_CHECKOUT_METHODS = [
  "INFINITEPAY",
  "MERCADO_PAGO",
  "PAGBANK",
] as const;

export function isOnlineCheckoutMethod(method?: string | null): boolean {
  if (!method) return false;
  return (ONLINE_CHECKOUT_METHODS as readonly string[]).includes(method);
}

export function getOnlinePaymentExpiresAt(createdAt: Date | string): Date {
  const base = createdAt instanceof Date ? createdAt : new Date(createdAt);
  return new Date(base.getTime() + ONLINE_PAYMENT_WINDOW_MS);
}

/**
 * Cancela automaticamente faturas online não pagas após 30 minutos
 * e libera o horário correspondente na agenda para outros pacientes.
 */
export async function expireStaleOnlinePayments(): Promise<number> {
  const cutoff = new Date(Date.now() - ONLINE_PAYMENT_WINDOW_MS);

  const stalePayments = await prisma.payment.findMany({
    where: {
      status: { in: ["PENDING", "REJECTED"] },
      method: { in: ["INFINITEPAY", "MERCADO_PAGO", "PAGBANK"] },
      createdAt: { lt: cutoff },
      adminCheckout: false,
    },
    include: {
      appointment: {
        select: { id: true, status: true },
      },
    },
    take: 50,
  });

  if (stalePayments.length === 0) {
    return 0;
  }

  const now = new Date();
  const paymentIds = stalePayments.map((p) => p.id);
  const appointmentIdsToCancel = stalePayments
    .filter(
      (p) =>
        p.appointment &&
        (p.appointment.status === "PENDING_CONFIRMATION" ||
          p.appointment.status === "CONFIRMED")
    )
    .map((p) => p.appointment!.id);

  await prisma.$transaction(async (tx) => {
    await tx.payment.updateMany({
      where: {
        id: { in: paymentIds },
        status: { in: ["PENDING", "REJECTED"] },
      },
      data: {
        status: "CANCELLED",
        gatewayStatus: "EXPIRED_30M",
      },
    });

    if (appointmentIdsToCancel.length > 0) {
      await tx.appointment.updateMany({
        where: {
          id: { in: appointmentIdsToCancel },
          status: { in: ["PENDING_CONFIRMATION", "CONFIRMED"] },
        },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          cancelledBy: "SYSTEM",
          cancellationReason:
            "Prazo de 30 minutos para conclusão do pagamento online expirado",
        },
      });
    }
  });

  return stalePayments.length;
}

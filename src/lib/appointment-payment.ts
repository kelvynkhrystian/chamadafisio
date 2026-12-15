import type { Prisma } from "@prisma/client";

export function isAppointmentPaymentOutstanding(payment?: { amountCents: number; status: string } | null) {
  return Boolean(payment && payment.amountCents > 0 && payment.status !== "APPROVED");
}

export function allowsAutomaticConfirmation(policy: string) {
  return policy === "AUTOMATIC" || policy === "UPON_PAYMENT";
}

export async function confirmAppointmentAfterPayment(tx: Prisma.TransactionClient, appointmentId: string) {
  await tx.appointment.updateMany({
    where: {
      id: appointmentId,
      status: "PENDING_CONFIRMATION",
      publicRequest: false,
      service: { confirmationPolicy: { in: ["AUTOMATIC", "UPON_PAYMENT"] } },
    },
    data: { status: "CONFIRMED" },
  });
}

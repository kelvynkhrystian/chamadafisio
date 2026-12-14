import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { findPatientByNormalizedCpf } from "@/lib/auth-lookup";

const reviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const result = reviewSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: "Decisão inválida." }, { status: 400 });
    }

    const { decision } = result.data;

    const request = await prisma.patientProfileChangeRequest.findUnique({
      where: { id },
      include: { patient: true },
    });

    if (!request || request.status !== "PENDING") {
      return NextResponse.json(
        { error: "Solicitação não encontrada ou já processada." },
        { status: 404 }
      );
    }

    // Validações prévias de integridade antes de aprovar a alteração
    const updateData: Record<string, unknown> = {};
    if (decision === "APPROVED") {
      if (request.field === "fullName") {
        const trimmed = request.newValue.trim();
        if (trimmed.length < 2) {
          return NextResponse.json({ error: "Nome completo inválido." }, { status: 400 });
        }
        updateData.fullName = trimmed;
      } else if (request.field === "cpf") {
        const digits = request.newValue.replace(/\D/g, "");
        if (digits) {
          const cpfConflict = await findPatientByNormalizedCpf(digits, request.patientId);
          if (cpfConflict) {
            return NextResponse.json(
              { error: "Este CPF já está cadastrado para outro paciente." },
              { status: 409 }
            );
          }
          updateData.cpf = digits;
        } else {
          updateData.cpf = null;
        }
      } else if (request.field === "birthDate") {
        const parsedDate = new Date(request.newValue);
        if (Number.isNaN(parsedDate.getTime())) {
          return NextResponse.json({ error: "Data de nascimento inválida." }, { status: 400 });
        }
        updateData.birthDate = parsedDate;
      } else if (request.field === "email") {
        const normalizedEmail = request.newValue.trim().toLowerCase();
        const [patientConflict, adminConflict] = await Promise.all([
          prisma.patient.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
          prisma.adminAccount.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
        ]);
        if ((patientConflict && patientConflict.id !== request.patientId) || adminConflict) {
          return NextResponse.json(
            { error: "Este e-mail já está em uso por outra conta no sistema." },
            { status: 409 }
          );
        }
        updateData.email = normalizedEmail;
      }
    }

    await prisma.$transaction(async (tx) => {
      // Trava otimista: garante processamento único
      const claim = await tx.patientProfileChangeRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: decision,
          reviewedAt: new Date(),
          reviewedBy: adminSession.userId,
        },
      });
      if (claim.count !== 1) {
        throw new Error("PROFILE_CHANGE_ALREADY_PROCESSED");
      }

      // Se aprovado, aplica a mudança no paciente
      if (decision === "APPROVED" && Object.keys(updateData).length > 0) {
        await tx.patient.update({
          where: { id: request.patientId },
          data: updateData,
        });
      }

      // Auditoria
      await tx.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: "ADMIN",
          action: `PROFILE_CHANGE_${decision}`,
          resource: "PatientProfileChangeRequest",
          resourceId: id,
          details: JSON.stringify({
            patientId: request.patientId,
            field: request.field,
            newValue: request.newValue,
          }),
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: `Solicitação ${decision === "APPROVED" ? "aprovada" : "rejeitada"} com sucesso.`,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    if (error instanceof Error && error.message === "PROFILE_CHANGE_ALREADY_PROCESSED") {
      return NextResponse.json(
        { error: "Esta solicitação já foi processada anteriormente." },
        { status: 409 }
      );
    }
    console.error("Erro ao revisar alteração cadastral:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

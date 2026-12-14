import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, hashPassword } from "@/lib/auth";
import { findPatientByNormalizedCpf } from "@/lib/auth-lookup";

const patientUpdateSchema = z.object({
  fullName: z.string().trim().min(3).optional(),
  email: z.string().trim().email("E-mail inválido").optional(),
  phone: z.string().trim().min(8).optional(),
  cpf: z.string().nullable().optional(),
  birthDate: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  emergencyContact: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  smsOptIn: z.boolean().optional(),
  newPassword: z
    .string()
    .min(8, "A nova senha deve ter no mínimo 8 caracteres.")
    .max(128)
    .optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;

    if (req.nextUrl.searchParams.get("view") === "edit") {
      const patient = await prisma.patient.findUnique({
        where: { id },
        select: { id: true, fullName: true, email: true, phone: true, isActive: true },
      });
      if (!patient) return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });
      return NextResponse.json(patient);
    }

    const patient = await prisma.patient.findUnique({
      where: { id },
      omit: {
        passwordHash: true,
        cpf: true,
        birthDate: true,
        gender: true,
        address: true,
        emergencyContact: true,
      },
      include: {
        appointments: {
          include: { service: true, payment: true, videoMeeting: true },
          orderBy: { startAt: "desc" },
        },
        profileChanges: {
          orderBy: { createdAt: "desc" },
        },
        anamnesisSubmits: {
          include: { template: true },
          orderBy: { createdAt: "desc" },
        },
        clinicalRecords: {
          include: {
            revisions: { orderBy: { revisedAt: "desc" } },
            appointment: { include: { service: true } },
          },
          orderBy: { sessionDate: "desc" },
        },
        fileShares: {
          include: { file: true },
          orderBy: { sharedAt: "desc" },
        },
        payments: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!patient) {
      return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });
    }

    return NextResponse.json(patient);
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao carregar paciente:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const result = patientUpdateSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existingPatient = await prisma.patient.findUnique({
      where: { id },
      select: { id: true, smsOptIn: true, smsOptInAt: true },
    });

    if (!existingPatient) {
      return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });
    }

    const { newPassword, email: rawEmail, ...profileFields } = result.data;

    let normalizedEmail: string | undefined;
    if (rawEmail) {
      normalizedEmail = rawEmail.trim().toLowerCase();
      const [emailOwner, adminOwner] = await Promise.all([
        prisma.patient.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        }),
        prisma.adminAccount.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        }),
      ]);
      if ((emailOwner && emailOwner.id !== id) || adminOwner) {
        return NextResponse.json(
          { error: "Já existe outra conta cadastrada com este e-mail." },
          { status: 409 }
        );
      }
    }

    let normalizedCpf: string | null | undefined = undefined;
    if (profileFields.cpf !== undefined) {
      normalizedCpf = profileFields.cpf ? profileFields.cpf.replace(/\D/g, "") || null : null;
      if (normalizedCpf) {
        const cpfOwner = await findPatientByNormalizedCpf(normalizedCpf, id);
        if (cpfOwner) {
          return NextResponse.json(
            { error: "Já existe outro paciente cadastrado com este CPF." },
            { status: 409 }
          );
        }
      }
    }

    let parsedBirthDate: Date | null | undefined = undefined;
    if (profileFields.birthDate !== undefined) {
      if (!profileFields.birthDate || !profileFields.birthDate.trim()) {
        parsedBirthDate = null;
      } else {
        const d = new Date(profileFields.birthDate);
        if (Number.isNaN(d.getTime())) {
          return NextResponse.json(
            { error: "Data de nascimento inválida." },
            { status: 400 }
          );
        }
        parsedBirthDate = d;
      }
    }

    const newPasswordHash = newPassword ? await hashPassword(newPassword) : undefined;

    const updated = await prisma.patient.update({
      where: { id },
      data: {
        ...(profileFields.fullName !== undefined ? { fullName: profileFields.fullName } : {}),
        ...(profileFields.phone !== undefined ? { phone: profileFields.phone } : {}),
        ...(profileFields.isActive !== undefined ? { isActive: profileFields.isActive } : {}),
        ...(normalizedCpf !== undefined ? { cpf: normalizedCpf } : {}),
        ...(parsedBirthDate !== undefined ? { birthDate: parsedBirthDate } : {}),
        ...(profileFields.gender !== undefined ? { gender: profileFields.gender?.trim() || null } : {}),
        ...(profileFields.address !== undefined ? { address: profileFields.address?.trim() || null } : {}),
        ...(profileFields.emergencyContact !== undefined
          ? { emergencyContact: profileFields.emergencyContact?.trim() || null }
          : {}),
        ...(normalizedEmail ? { email: normalizedEmail } : {}),
        ...(newPasswordHash
          ? { passwordHash: newPasswordHash, mustChangePassword: false }
          : {}),
        ...(profileFields.smsOptIn !== undefined
          ? {
              smsOptIn: profileFields.smsOptIn,
              smsOptInAt: profileFields.smsOptIn
                ? existingPatient.smsOptIn && existingPatient.smsOptInAt
                  ? existingPatient.smsOptInAt
                  : new Date()
                : null,
            }
          : {}),
      },
    });

    // Auditoria (nunca grava senhas no log)
    await prisma.auditLog.create({
      data: {
        userId: adminSession.userId,
        userRole: "ADMIN",
        action: newPasswordHash && Object.keys(profileFields).length === 0 && !normalizedEmail
          ? "ADMIN_PATIENT_PASSWORD_UPDATED"
          : "PATIENT_UPDATED_BY_ADMIN",
        resource: "Patient",
        resourceId: id,
        details: JSON.stringify({
          ...profileFields,
          ...(normalizedEmail ? { emailChanged: true } : {}),
          ...(newPasswordHash ? { passwordChangedByAdmin: true } : {}),
        }),
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      },
    });

    const { passwordHash: _hash, ...safeUpdated } = updated;
    return NextResponse.json(safeUpdated);
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao atualizar paciente:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await requireAdmin();
    const { id } = await params;
    const { searchParams } = new URL(req.url);

    let action = searchParams.get("action")?.toUpperCase();
    if (!action) {
      try {
        const body = await req.json();
        if (body && body.action) action = String(body.action).toUpperCase();
      } catch {
        // Sem corpo json, mantém ação padrão
      }
    }

    const patient = await prisma.patient.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            clinicalRecords: true,
            appointments: true,
            payments: true,
          },
        },
      },
    });

    if (!patient) {
      return NextResponse.json({ error: "Paciente não encontrado ou já excluído." }, { status: 404 });
    }

    const hasProtectedRecords =
      patient._count.clinicalRecords > 0 ||
      patient._count.appointments > 0 ||
      patient._count.payments > 0;

    // Ação: INATIVAR / ARQUIVAR CONTA
    if (action === "ARCHIVE" || action === "INACTIVATE") {
      await prisma.$transaction(async (tx) => {
        await tx.patient.update({
          where: { id },
          data: { isActive: false },
        });

        // Revoga sessões ativas do paciente para impedir login imediato
        await tx.session.deleteMany({
          where: { userId: id },
        });

        // Revoga compartilhamentos de arquivos ativos
        await tx.storedFileShare.updateMany({
          where: { patientId: id, canDownload: true },
          data: { canDownload: false, revokedAt: new Date() },
        });

        await tx.auditLog.create({
          data: {
            userId: adminSession.userId,
            userRole: "ADMIN",
            action: "PATIENT_ARCHIVED",
            resource: "Patient",
            resourceId: id,
            details: JSON.stringify({
              fullName: patient.fullName,
              email: patient.email,
              clinicalRecordsCount: patient._count.clinicalRecords,
              appointmentsCount: patient._count.appointments,
              note: "Conta inativada pelo profissional.",
            }),
            ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1",
          },
        });
      });

      return NextResponse.json({
        success: true,
        action: "ARCHIVED",
        message: "Conta do paciente inativada com sucesso. O login e os agendamentos foram suspensos, e os registros clínicos foram preservados com segurança.",
      });
    }

    // Ação: REATIVAR / RESTAURAR CONTA
    if (action === "RESTORE" || action === "ACTIVATE") {
      await prisma.patient.update({
        where: { id },
        data: { isActive: true },
      });

      await prisma.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: "ADMIN",
          action: "PATIENT_RESTORED",
          resource: "Patient",
          resourceId: id,
          details: JSON.stringify({
            fullName: patient.fullName,
            email: patient.email,
            note: "Conta reativada pelo profissional.",
          }),
          ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1",
        },
      });

      return NextResponse.json({
        success: true,
        action: "RESTORED",
        message: "Conta do paciente reativada com sucesso para a lista ativa.",
      });
    }

    // Ação: APAGAR / EXCLUSÃO PERMANENTE (Autorizado pelo Psicólogo)
    await prisma.$transaction(async (tx) => {
      // 1. Exclui revisões e prontuários clínicos vinculados
      const records = await tx.clinicalRecord.findMany({
        where: { patientId: id },
        select: { id: true },
      });
      const recordIds = records.map((r) => r.id);
      if (recordIds.length > 0) {
        await tx.clinicalRecordRevision.deleteMany({
          where: { recordId: { in: recordIds } },
        });
        await tx.clinicalRecord.deleteMany({
          where: { patientId: id },
        });
      }

      // 2. Exclui reembolsos e pagamentos vinculados
      const payments = await tx.payment.findMany({
        where: { patientId: id },
        select: { id: true },
      });
      const paymentIds = payments.map((p) => p.id);
      if (paymentIds.length > 0) {
        await tx.refund.deleteMany({
          where: { paymentId: { in: paymentIds } },
        });
        await tx.payment.deleteMany({
          where: { patientId: id },
        });
      }

      // 3. Exclui videoMeetings e agendamentos vinculados
      const appointments = await tx.appointment.findMany({
        where: { patientId: id },
        select: { id: true },
      });
      const appointmentIds = appointments.map((a) => a.id);
      if (appointmentIds.length > 0) {
        await tx.videoMeeting.deleteMany({
          where: { appointmentId: { in: appointmentIds } },
        });
        await tx.appointment.deleteMany({
          where: { patientId: id },
        });
      }

      // 4. Exclui registros secundários e permissões
      await tx.storedFileShare.deleteMany({ where: { patientId: id } });
      await tx.patientFormAssignment.deleteMany({ where: { patientId: id } });
      await tx.anamnesisSubmission.deleteMany({ where: { patientId: id } });
      await tx.appointmentPackage.deleteMany({ where: { patientId: id } });
      await tx.appointmentHold.deleteMany({ where: { patientId: id } });
      await tx.guardian.deleteMany({ where: { patientId: id } });
      await tx.consentAcceptance.deleteMany({ where: { patientId: id } });
      await tx.patientProfileChangeRequest.deleteMany({ where: { patientId: id } });
      await tx.patientEmailChangeToken.deleteMany({ where: { patientId: id } });
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.notification.deleteMany({ where: { recipientId: id } });

      // 5. Exclui a conta do paciente
      await tx.patient.delete({
        where: { id },
      });

      // 6. Registra auditoria com justificativa de exclusão permanente solicitada
      await tx.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: "ADMIN",
          action: "PATIENT_PERMANENTLY_DELETED",
          resource: "Patient",
          resourceId: id,
          details: JSON.stringify({
            fullName: patient.fullName,
            email: patient.email,
            reason: "Exclusão permanente realizada pelo profissional titular.",
          }),
          ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1",
        },
      });
    });

    return NextResponse.json({
      success: true,
      action: "DELETED",
      message: "Conta do paciente e registros associados excluídos permanentemente com sucesso.",
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message.includes("FORBIDDEN"))) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao processar exclusão do paciente:", error);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}


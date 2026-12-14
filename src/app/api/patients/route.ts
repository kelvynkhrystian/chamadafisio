import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, hashPassword } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { sendNotification } from "@/lib/notifications";
import { findPatientByNormalizedCpf } from "@/lib/auth-lookup";
import { resolvePublicOrigin } from "@/lib/public-origin";

const createPatientAdminSchema = z.object({
  fullName: z.string().trim().min(3, "Nome completo é obrigatório"),
  email: z.string().trim().email("E-mail inválido"),
  phone: z.string().trim().min(8, "WhatsApp / Telefone é obrigatório"),
  password: z
    .string()
    .optional()
    .refine(
      (val) => !val || val.trim().length === 0 || val.trim().length >= 8,
      "A senha deve ter no mínimo 8 caracteres."
    ),
  sendAccessEmail: z.boolean().optional().default(true),
  cpf: z.string().optional(),
  birthDate: z.string().optional(),
  isMinor: z.boolean().default(false),
  gender: z.string().optional(),
  address: z.string().optional(),
  emergencyContact: z.string().optional(),
  guardianFullName: z.string().optional(),
  guardianCpf: z.string().optional(),
  guardianPhone: z.string().optional(),
  guardianEmail: z.string().optional(),
  guardianRelationship: z.string().optional(),
  smsOptIn: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim() || "";
    const statusParam = searchParams.get("status")?.toUpperCase();

    let activeFilter: boolean | undefined = undefined;
    if (statusParam === "ACTIVE") {
      activeFilter = true;
    } else if (statusParam === "ARCHIVED") {
      activeFilter = false;
    } else if (statusParam === "ALL") {
      activeFilter = undefined;
    } else {
      // Padrão: remove arquivados da listagem padrão ativa
      activeFilter = true;
    }

    const patients = await prisma.patient.findMany({
      where: {
        ...(typeof activeFilter === "boolean" ? { isActive: activeFilter } : {}),
      },
      include: {
        guardians: true,
        _count: {
          select: {
            appointments: true,
            clinicalRecords: true,
          },
        },
      },
    });

    const normalizedSearch = search.toLowerCase();
    const filteredPatients = normalizedSearch
      ? patients.filter(
          (p) =>
            p.fullName.toLowerCase().includes(normalizedSearch) ||
            p.email.toLowerCase().includes(normalizedSearch) ||
            p.phone.toLowerCase().includes(normalizedSearch)
        )
      : patients;

    filteredPatients.sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));

    const safePatients = filteredPatients.map(({ passwordHash: _hash, ...safe }) => safe);
    return NextResponse.json(safePatients);
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao listar pacientes:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const body = await req.json();
    const result = createPatientAdminSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = result.data;
    const normalizedEmail = data.email.trim().toLowerCase();

    const existing = await prisma.patient.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Já existe um paciente cadastrado com este e-mail." },
        { status: 409 }
      );
    }

    const customPassword = data.password?.trim() || "";
    const hasCustomPassword = customPassword.length >= 8;
    const rawPasswordToHash = hasCustomPassword
      ? customPassword
      : crypto.randomBytes(24).toString("hex");
    const passwordHash = await hashPassword(rawPasswordToHash);

    const normalizedCpf = data.cpf ? data.cpf.replace(/\D/g, "") || null : null;
    if (normalizedCpf) {
      const existingCpf = await findPatientByNormalizedCpf(normalizedCpf);
      if (existingCpf) {
        return NextResponse.json(
          { error: "Já existe um paciente cadastrado com este CPF." },
          { status: 409 }
        );
      }
    }

    let birthDateObj: Date | null = null;
    if (data.birthDate && data.birthDate.trim()) {
      birthDateObj = new Date(data.birthDate);
      if (Number.isNaN(birthDateObj.getTime())) {
        return NextResponse.json(
          { error: "Data de nascimento inválida." },
          { status: 400 }
        );
      }
    }

    let isMinor = data.isMinor;
    if (birthDateObj) {
      const ageDiff = Date.now() - birthDateObj.getTime();
      const age = Math.abs(new Date(ageDiff).getUTCFullYear() - 1970);
      if (age < 18) isMinor = true;
    }

    const guardianCpf = data.guardianCpf?.replace(/\D/g, "") || "";
    if (isMinor && (!data.guardianFullName?.trim() || guardianCpf.length !== 11 || !data.guardianPhone?.trim())) {
      return NextResponse.json(
        { error: "Para pacientes menores de 18 anos, informe nome, CPF e telefone do responsável legal." },
        { status: 400 }
      );
    }

    const patient = await prisma.patient.create({
      data: {
        fullName: data.fullName,
        email: normalizedEmail,
        passwordHash,
        mustChangePassword: !hasCustomPassword,
        phone: data.phone,
        cpf: normalizedCpf,
        birthDate: birthDateObj,
        isMinor,
        gender: data.gender?.trim() || null,
        address: data.address?.trim() || null,
        emergencyContact: data.emergencyContact?.trim() || null,
        smsOptIn: Boolean(data.smsOptIn),
        smsOptInAt: data.smsOptIn ? new Date() : null,
        guardians: isMinor && data.guardianFullName
          ? {
              create: {
                fullName: data.guardianFullName,
                cpf: guardianCpf,
                phone: data.guardianPhone || "",
                email: data.guardianEmail || "",
                relationship: data.guardianRelationship || "Responsável Legal",
              },
            }
          : undefined,
      },
      include: {
        guardians: true,
      },
    });

    // Envio opcional de e-mail de cadastro com acesso à plataforma e link para criar a senha
    let emailSent = false;
    let emailError: string | null = null;
    let setupLink: string | null = null;

    if (data.sendAccessEmail) {
      const site = await prisma.siteSettings.findFirst({
        select: { clinicName: true },
      });
      const clinicName = site?.clinicName?.trim() || "Consultório";

      const resetToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");

      await prisma.passwordResetToken.deleteMany({
        where: { email: normalizedEmail, usedAt: null },
      });

      await prisma.passwordResetToken.create({
        data: {
          email: normalizedEmail,
          tokenHash,
          role: "PATIENT",
          expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000), // 48 horas
          ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        },
      });

      const baseUrl = resolvePublicOrigin(req);

      setupLink = `${baseUrl}/redefinir-senha?token=${resetToken}&email=${encodeURIComponent(
        normalizedEmail
      )}`;
      const loginUrl = `${baseUrl}/login`;

      const welcomeText = hasCustomPassword
        ? `Olá, ${patient.fullName}!\n\nSeu cadastro no ${clinicName} foi realizado com sucesso e seu acesso à plataforma já está liberado.\n\nVocê pode acessar sua área do paciente em:\n${loginUrl}\n\nSe preferir criar uma nova senha pessoal agora, use o link seguro abaixo (válido por 48 horas):\n${setupLink}`
        : `Olá, ${patient.fullName}!\n\nSeu cadastro no ${clinicName} foi realizado com sucesso!\n\nPara acessar a plataforma do paciente (consultas, documentos, formulários e financeiro), clique no link abaixo e crie sua senha (válido por 48 horas):\n${setupLink}\n\nDepois de definir sua senha, seu login será com o e-mail ${normalizedEmail} em:\n${loginUrl}`;

      const delivery = await sendNotification({
        recipient: normalizedEmail,
        channel: "EMAIL",
        templateType: "APPOINTMENT_CREATED",
        messageType: "PATIENT_WELCOME_ACCESS",
        subject: `Você foi cadastrado(a) no ${clinicName} — Acesse a plataforma`,
        patientId: patient.id,
        variables: {
          patientName: patient.fullName,
          professionalName: clinicName,
          appointmentDateTime: setupLink,
        },
        customMessage: welcomeText,
      });

      emailSent = Boolean(delivery.success && !delivery.simulated);
      if (!emailSent) {
        emailError =
          "Paciente cadastrado, mas o e-mail de acesso não pôde ser enviado agora. Você pode copiar o link de criação de senha abaixo ou verificar Integrações → E-mail.";
      }
    }

    // Registra auditoria (jamais grava senhas ou tokens)
    await prisma.auditLog.create({
      data: {
        userId: adminSession.userId,
        userRole: "ADMIN",
        action: "PATIENT_CREATED_BY_ADMIN",
        resource: "Patient",
        resourceId: patient.id,
        details: JSON.stringify({
          fullName: patient.fullName,
          email: patient.email,
          sendAccessEmail: Boolean(data.sendAccessEmail),
          emailSent,
          passwordDefinedManually: hasCustomPassword,
        }),
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      },
    });

    const { passwordHash: _hash, ...safePatient } = patient;

    return NextResponse.json(
      {
        patient: safePatient,
        emailSent,
        emailError,
        setupLink,
        message: data.sendAccessEmail
          ? emailSent
            ? "Paciente cadastrado e e-mail de acesso com link para criar senha enviado!"
            : "Paciente cadastrado com sucesso (e-mail de acesso pendente)."
          : "Paciente cadastrado com sucesso!",
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao cadastrar paciente:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

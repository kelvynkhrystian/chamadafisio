import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { findPatientByNormalizedCpf } from "@/lib/auth-lookup";
import { patientContactFields } from "@/lib/patient-contact";

const createPatientAdminSchema = z.object({
  fullName: z.string().trim().min(1, "Nome do paciente é obrigatório").max(160),
  ...patientContactFields,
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
            p.email?.toLowerCase().includes(normalizedSearch) ||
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
        email: data.email || null,
        phone: data.phone || "",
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

    await prisma.auditLog.create({
      data: {
        userId: adminSession.userId,
        userRole: "ADMIN",
        action: "PATIENT_CREATED_BY_ADMIN",
        resource: "Patient",
        resourceId: patient.id,
      },
    });

    const { passwordHash: _hash, ...safePatient } = patient;
    return NextResponse.json({ patient: safePatient }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao cadastrar paciente:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

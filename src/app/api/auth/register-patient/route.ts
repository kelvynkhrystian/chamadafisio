import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, AUTH_SESSION_MAX_AGE, hashPassword, signToken } from "@/lib/auth";
import { dispatchNotification } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { findPatientByNormalizedCpf } from "@/lib/auth-lookup";
import { checkRegistrationCode, registrationClientIp, registrationEmailKey, registrationEmailSchema, registrationTransaction } from "@/lib/patient-registration-code";

const registerSchema = z
  .object({
    fullName: z.string().min(3, "Nome completo é obrigatório"),
    email: registrationEmailSchema,
    challengeId: z.string().uuid("Solicite um código de confirmação para este cadastro."),
    code: z.string().regex(/^\d{6}$/, "Informe o código de 6 dígitos."),
    password: z.string().min(8, "A senha deve ter no mínimo 8 caracteres"),
    phone: z.string().min(8, "Telefone é obrigatório"),
    cpf: z.string().optional(),
    birthDate: z.string().optional(),
    isMinor: z.boolean().default(false),
    gender: z.string().optional(),
    address: z.string().optional(),
    guardianFullName: z.string().optional(),
    guardianCpf: z.string().optional(),
    guardianPhone: z.string().optional(),
    guardianEmail: z.string().optional(),
    guardianRelationship: z.string().optional(),
    smsOptIn: z.boolean().optional().default(false),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Você deve aceitar os termos de uso e política de privacidade",
    }),
  })
  .refine(
    (data) => {
      if (data.isMinor) {
        return !!(
          data.guardianFullName?.trim() &&
          data.guardianPhone?.trim() &&
          data.guardianCpf?.replace(/\D/g, "").length === 11 &&
          data.guardianRelationship?.trim()
        );
      }
      return true;
    },
    {
      message:
        "Para pacientes menores de idade, informe o nome, CPF, telefone e parentesco do responsável legal.",
      path: ["guardianFullName"],
    }
  );

export async function POST(req: NextRequest) {
  try {
    const clientIp = registrationClientIp(req.headers);

    // Limite de requisições de confirmação antes da verificação persistente por e-mail
    const rateCheck = checkRateLimit("register-confirm", clientIp, { windowMs: 60_000, max: 30 });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Muitas solicitações de confirmação. Tente mais tarde." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    const result = registerSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues[0]?.message || "Dados inválidos.", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = result.data;
    const normalizedEmail = data.email;
    const emailKey = await registrationEmailKey(normalizedEmail);
    const normalizedCpf = data.cpf?.replace(/\D/g, "") || null;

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

    // Se a data de nascimento tem menos de 18 anos, força isMinor
    let isMinor = data.isMinor;
    if (birthDateObj) {
      const ageDiffMs = Date.now() - birthDateObj.getTime();
      const ageDate = new Date(ageDiffMs);
      const calculatedAge = Math.abs(ageDate.getUTCFullYear() - 1970);
      if (calculatedAge < 18) {
        isMinor = true;
      }
    }

    const guardianCpf = data.guardianCpf?.replace(/\D/g, "") || "";
    if (isMinor && (!data.guardianFullName?.trim() || !data.guardianPhone?.trim() || !data.guardianRelationship?.trim() || guardianCpf.length !== 11)) {
      return NextResponse.json({ error: "Informe nome, CPF, telefone e parentesco do responsável legal." }, { status: 400 });
    }

    const smsOptIn = Boolean(data.smsOptIn);

    const registration = await registrationTransaction(async (db) => {
      const invalidCode = await checkRegistrationCode(db, emailKey, data.challengeId, data.code);
      if (invalidCode) return { failure: invalidCode };

      const [existingAdmin, existingPatient] = await Promise.all([
        db.adminAccount.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
        db.patient.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
      ]);
      if (existingAdmin || existingPatient) {
        return { failure: { error: "Este e-mail já está cadastrado no sistema.", status: 409 } };
      }
      if (normalizedCpf && await findPatientByNormalizedCpf(normalizedCpf, undefined, db)) {
        return { failure: { error: "Este CPF já está cadastrado no sistema.", status: 409 } };
      }
      const passwordHash = await hashPassword(data.password);
      const patient = await db.patient.create({
        data: {
          fullName: data.fullName,
          email: normalizedEmail,
          passwordHash,
          phone: data.phone,
          cpf: normalizedCpf,
          birthDate: birthDateObj,
          isMinor,
          gender: data.gender?.trim() || null,
          address: data.address?.trim() || null,
          smsOptIn,
          smsOptInAt: smsOptIn ? new Date() : null,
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
          consentAcceptances: {
            create: [
              {
                policyType: "TERMS_AND_PRIVACY",
                policyVersion: "1.0",
                ipAddress: clientIp,
                userAgent: req.headers.get("user-agent") || undefined,
                context: "PUBLIC_REGISTRATION",
              },
            ],
          },
        },
      });

      // Registra auditoria
      await db.auditLog.create({
        data: {
          userId: patient.id,
          userRole: "PATIENT",
          action: "PATIENT_REGISTERED",
          resource: "Patient",
          resourceId: patient.id,
          details: JSON.stringify({ isMinor, smsOptIn }),
          ipAddress: clientIp,
        },
      });

      await db.patientRegistrationChallenge.delete({ where: { emailKey } });
      return { patient };
    });

    if (registration.failure) {
      const failure = registration.failure;
      const retryAfterSeconds = "until" in failure && failure.until
        ? Math.max(1, Math.ceil((failure.until.getTime() - Date.now()) / 1000)) : undefined;
      return NextResponse.json({ error: failure.error, retryAfterSeconds }, {
        status: failure.status,
        headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined,
      });
    }
    const { patient } = registration;

    // Notificação ao administrador sobre novo paciente
    const admin = await prisma.adminAccount.findFirst();
    if (admin) {
      await dispatchNotification({
        recipientId: admin.id,
        recipientRole: "ADMIN",
        eventType: "ADMIN_NEW_PATIENT",
        targetUrl: `/admin/pacientes/${patient.id}`,
        relatedEntityType: "Patient",
        relatedEntityId: patient.id,
        vars: {
          patientName: patient.fullName,
        },
        idempotencyKey: `new-patient-${patient.id}`,
      }).catch(() => {});
    }

    const token = await signToken({
      userId: patient.id,
      email: patient.email,
      name: patient.fullName,
      role: "PATIENT",
    });

    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: patient.id,
          name: patient.fullName,
          email: patient.email,
          role: "PATIENT",
        },
        redirectTo: "/paciente",
      },
      { status: 201 }
    );

    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_SESSION_MAX_AGE,
    });

    return response;
  } catch (error) {
    console.error("Erro no cadastro de paciente:", error);
    return NextResponse.json(
      { error: "Erro interno ao processar cadastro." },
      { status: 500 }
    );
  }
}

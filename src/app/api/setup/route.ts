import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, AUTH_SESSION_MAX_AGE, hashPassword, signToken } from "@/lib/auth";
import { hasAdminSetupCode, verifyAdminSetupCode } from "@/lib/admin-setup-code";
import { initializeDefaultGateways } from "@/lib/payments/registry";
import { normalizeWhatsAppNumber } from "@/lib/phone-utils";

const setupSchema = z.object({
  setupCode: z.string().min(1, "Informe o código de instalação configurado na .env."),
  name: z.string().trim().optional(),
  crpCrm: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  clinicName: z.string().trim().optional(),
  email: z.string().trim().toLowerCase().email("Informe um e-mail administrativo válido."),
  password: z.string().min(8, "A senha deve ter no mínimo 8 caracteres."),
});

export async function GET() {
  try {
    const adminCount = await prisma.adminAccount.count();
    return NextResponse.json(
      {
        needsSetup: adminCount === 0,
        setupCodeConfigured: hasAdminSetupCode(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Erro ao consultar status de setup:", error);
    return NextResponse.json(
      { error: "Erro interno ao verificar estado da instalação." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const existingAdminCount = await prisma.adminAccount.count();
    if (existingAdminCount > 0) {
      return NextResponse.json(
        {
          error:
            "A instalação inicial já foi concluída e bloqueada por segurança. Para alterar o e-mail do titular, faça login e acesse Configurações → Perfil.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados inválidos para instalação inicial.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { setupCode, name, crpCrm, phone, clinicName, email, password } = parsed.data;
    const codeCheck = verifyAdminSetupCode(setupCode);

    if (!codeCheck.configured) {
      return NextResponse.json(
        {
          error:
            "A variável ADMIN_SETUP_CODE não está configurada no arquivo .env do servidor (Hostinger). Defina-a antes de concluir o setup inicial.",
        },
        { status: 503 }
      );
    }

    if (!codeCheck.valid) {
      return NextResponse.json(
        { error: "Código de instalação incorreto. Confira a variável ADMIN_SETUP_CODE na .env do servidor." },
        { status: 403 }
      );
    }

    const finalName = (name || "").trim() || "Profissional Titular";
    const finalCrpCrm = (crpCrm || "").trim();
    const normalizedPhone = phone?.trim()
      ? normalizeWhatsAppNumber(phone) || phone.trim()
      : "";
    const finalClinicName = (clinicName || "").trim() || "Chamada PSI";
    const passwordHash = await hashPassword(password);
    const ipAddress = req.headers.get("x-forwarded-for") || "127.0.0.1";

    const admin = await prisma.$transaction(async (tx) => {
      // Dupla verificação atômica para impedir corrida em instalações simultâneas
      const countInsideTx = await tx.adminAccount.count();
      if (countInsideTx > 0) {
        throw new Error("SETUP_ALREADY_COMPLETED");
      }

      const createdAdmin = await tx.adminAccount.create({
        data: {
          name: finalName,
          email,
          passwordHash,
          phone: normalizedPhone,
          crpCrm: finalCrpCrm,
          mustChangePassword: false,
        },
      });

      await tx.professionalProfile.upsert({
        where: { id: "default" },
        update: {
          fullName: finalName,
          displayName: finalName,
          crpCrm: finalCrpCrm,
          title: "Psicólogo(a) Clínico(a)",
        },
        create: {
          id: "default",
          fullName: finalName,
          displayName: finalName,
          crpCrm: finalCrpCrm,
          title: "Psicólogo(a) Clínico(a)",
          bio: "Atendimento clínico acolhedor, ético e baseado em evidências.",
        },
      });

      await tx.siteSettings.upsert({
        where: { id: "default" },
        update: {
          clinicName: finalClinicName,
          phone: normalizedPhone,
          whatsappNumber: normalizedPhone,
        },
        create: {
          id: "default",
          clinicName: finalClinicName,
          tagline: "Cuidado humanizado e escuta qualificada para o seu bem-estar.",
          heroTitle: "Sua jornada de acolhimento e cuidado começa aqui",
          heroSubtitle:
            "Agende sua sessão presencial ou online com praticidade, comodidade e sigilo profissional.",
          aboutText:
            "Nosso consultório oferece um espaço acolhedor, seguro e confidencial para o cuidado da sua saúde emocional.",
          phone: normalizedPhone,
          whatsappNumber: normalizedPhone,
        },
      });

      await tx.systemSettings.upsert({
        where: { id: "default" },
        update: {},
        create: {
          id: "default",
          timezone: "America/Sao_Paulo",
          holdExpiryMinutes: 30,
          activeVideoProvider: "PEERJS",
          jitsiDomain: "meet.jit.si",
          enableOnlinePayment: true,
          enableInPersonPayment: true,
          enableWhatsAppPayment: true,
        },
      });

      // Disponibilidade semanal inicial (Seg a Sex, 08:00 às 18:00) se ainda não existir
      const existingWeeklyCount = await tx.weeklyAvailability.count();
      if (existingWeeklyCount === 0) {
        for (let day = 1; day <= 5; day++) {
          await tx.weeklyAvailability.create({
            data: {
              dayOfWeek: day,
              startTime: "08:00",
              endTime: "18:00",
              isActive: true,
            },
          });
        }
      }

      // Template de Anamnese padrão se ainda não existir
      const existingAnamnesisCount = await tx.anamnesisTemplate.count();
      if (existingAnamnesisCount === 0) {
        await tx.anamnesisTemplate.create({
          data: {
            title: "Anamnese Clínica Inicial do Paciente",
            description:
              "Formulário inicial para levantamento de histórico, queixas atuais e contexto de vida.",
            version: 1,
            isActive: true,
            fieldsJson: JSON.stringify([
              {
                id: "main_complaint",
                label: "Qual o motivo principal que o(a) levou a buscar apoio psicológico neste momento?",
                type: "textarea",
                required: true,
              },
              {
                id: "symptoms_duration",
                label: "Há quanto tempo você percebe esses sintomas ou dificuldades?",
                type: "text",
                required: true,
              },
              {
                id: "previous_therapy",
                label: "Já realizou psicoterapia ou acompanhamento psiquiátrico anteriormente?",
                type: "radio",
                options: ["Sim", "Não"],
                required: true,
              },
              {
                id: "current_medication",
                label: "Faz uso de alguma medicação contínua? Se sim, quais?",
                type: "textarea",
                required: false,
              },
              {
                id: "sleep_and_routine",
                label: "Como tem sido a qualidade do seu sono, alimentação e rotina diária?",
                type: "textarea",
                required: false,
              },
            ]),
          },
        });
      }

      // Páginas Legais (LGPD, Privacidade, Termos e Cookies)
      const defaultLegalPages = [
        {
          id: "privacy",
          title: "Política de Privacidade",
          contentHtml:
            "<h2>1. Compromisso com a Privacidade</h2><p>Este consultório respeita a sua privacidade e garante o sigilo ético e legal sobre todas as informações coletadas, em conformidade com o Código de Ética Profissional e a Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018).</p>",
        },
        {
          id: "terms",
          title: "Termos de Uso e Contrato Terapêutico",
          contentHtml:
            "<h2>1. Pontualidade e Agendamentos</h2><p>As sessões possuem duração acordada no ato do agendamento. Cancelamentos ou reagendamentos devem respeitar o prazo configurado pelo profissional.</p>",
        },
        {
          id: "cookies",
          title: "Política de Cookies",
          contentHtml:
            "<h2>Uso de Cookies Essenciais</h2><p>Utilizamos apenas cookies essenciais para manter sua sessão autenticada com segurança e preservar preferências visuais.</p>",
        },
        {
          id: "lgpd",
          title: "Tratamento de Dados Pessoais (LGPD)",
          contentHtml:
            "<h2>Direitos do Titular</h2><p>Em conformidade com a LGPD, o paciente tem direito de acesso aos seus dados cadastrais, correção e informações sobre o tratamento, observadas as normas de guarda obrigatória de prontuários.</p>",
        },
      ];
      for (const page of defaultLegalPages) {
        await tx.legalPage.upsert({
          where: { id: page.id },
          update: {},
          create: page,
        });
      }

      await tx.auditLog.create({
        data: {
          userId: createdAdmin.id,
          userRole: "ADMIN",
          action: "INITIAL_ADMIN_SETUP",
          resource: "AdminAccount",
          resourceId: createdAdmin.id,
          details: JSON.stringify({ email, name, crpCrm }),
          ipAddress,
        },
      });

      return createdAdmin;
    });

    await initializeDefaultGateways().catch(() => {});

    const token = await signToken({
      userId: admin.id,
      email,
      name: admin.name,
      role: "ADMIN",
      mustChangePassword: false,
    });

    const response = NextResponse.json(
      {
        success: true,
        message: "Conta administrativa criada com sucesso! Redirecionando para o painel...",
        redirectTo: "/admin",
      },
      { status: 201 }
    );

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_SESSION_MAX_AGE,
    });

    return response;
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "SETUP_ALREADY_COMPLETED") {
      return NextResponse.json(
        { error: "A instalação inicial já foi concluída anteriormente." },
        { status: 403 }
      );
    }
    console.error("Erro no setup inicial do administrador:", error);
    return NextResponse.json(
      { error: "Erro interno ao concluir a instalação inicial." },
      { status: 500 }
    );
  }
}

import { prisma as defaultPrisma } from "@/lib/prisma";
import type { PrismaClient, FormQuestionType } from "@prisma/client";

export const SYSTEM_ANAMNESIS_FORM_ID = "system-anamnesis";

export interface DefaultAnamnesisQuestion {
  type: FormQuestionType;
  label: string;
  description?: string | null;
  placeholder?: string | null;
  isRequired: boolean;
  orderIndex: number;
  options?: string[] | null;
}

export const DEFAULT_ANAMNESIS_QUESTIONS: DefaultAnamnesisQuestion[] = [
  {
    type: "INFO_SECTION",
    label: "1. Motivo da Consulta e Queixa Principal",
    description: "Espaço para relatar o que motivou a busca pelo acompanhamento terapêutico no momento atual.",
    isRequired: false,
    orderIndex: 0,
  },
  {
    type: "LONG_TEXT",
    label: "Qual é o principal motivo ou queixa que o(a) trouxe para atendimento?",
    description: "Descreva com suas palavras o que está sentindo, desde quando isso ocorre e como tem afetado seu dia a dia.",
    placeholder: "Ex: Tenho sentido crises recorrentes de ansiedade e dificuldade para dormir há cerca de 3 meses...",
    isRequired: true,
    orderIndex: 1,
  },
  {
    type: "INFO_SECTION",
    label: "2. Histórico Clínico e Psicoterapêutico",
    description: "Informações sobre experiências prévias com profissionais de saúde mental.",
    isRequired: false,
    orderIndex: 2,
  },
  {
    type: "YES_NO",
    label: "Já realizou psicoterapia ou acompanhamento psicológico anteriormente?",
    description: "Indique se esta é sua primeira vez ou se já esteve em terapia antes.",
    isRequired: true,
    orderIndex: 3,
  },
  {
    type: "YES_NO",
    label: "Faz uso regular de medicamentos psiquiátricos ou de uso contínuo?",
    description: "Antidepressivos, ansiolíticos, estabilizadores de humor, etc.",
    isRequired: true,
    orderIndex: 4,
  },
  {
    type: "LONG_TEXT",
    label: "Se respondeu sim, quais medicações e dosagens está utilizando atualmente?",
    description: "Nome dos medicamentos, tempo de uso e médico prescritor (opcional).",
    placeholder: "Ex: Escitalopram 10mg pela manhã sob acompanhamento psiquiátrico.",
    isRequired: false,
    orderIndex: 5,
  },
  {
    type: "INFO_SECTION",
    label: "3. Saúde Geral e Rotina",
    description: "Aspectos do sono, hábitos e condições de saúde que possam influenciar seu bem-estar.",
    isRequired: false,
    orderIndex: 6,
  },
  {
    type: "SINGLE_CHOICE",
    label: "Como você avalia a qualidade geral do seu sono recentemente?",
    isRequired: true,
    orderIndex: 7,
    options: [
      "Boa e reparadora",
      "Regular (acordo algumas vezes durante a noite)",
      "Ruim (insônia para iniciar o sono)",
      "Ruim (acordo muito cedo e não consigo voltar a dormir)",
      "Muito perturbada ou insuficiente",
    ],
  },
  {
    type: "LONG_TEXT",
    label: "Possui histórico de doenças crônicas ou condições médicas relevantes?",
    description: "Hipertensão, diabetes, enxaqueca, alterações da tireoide, etc.",
    placeholder: "Descreva caso se aplique, ou deixe em branco se não houver.",
    isRequired: false,
    orderIndex: 8,
  },
  {
    type: "INFO_SECTION",
    label: "4. Expectativas e Objetivos",
    description: "O que você espera alcançar com o processo terapêutico.",
    isRequired: false,
    orderIndex: 9,
  },
  {
    type: "LONG_TEXT",
    label: "Quais são suas principais expectativas e metas para este processo?",
    description: "O que faria você considerar que as sessões foram positivas e transformadoras para sua vida?",
    placeholder: "Ex: Aprender a lidar com pensamentos intrusivos, melhorar minha comunicação e reduzir o estresse...",
    isRequired: true,
    orderIndex: 10,
  },
  {
    type: "LONG_TEXT",
    label: "Há mais alguma informação relevante que considera importante compartilhar antes da sessão?",
    placeholder: "Espaço livre para observações adicionais...",
    isRequired: false,
    orderIndex: 11,
  },
];

/**
 * Determina se o formulário informado é a Anamnese padrão do sistema.
 */
export function isSystemAnamnesisForm(form: { id: string; title?: string | null }): boolean {
  if (form.id === SYSTEM_ANAMNESIS_FORM_ID) {
    return true;
  }
  const normalizedTitle = (form.title || "").trim().toLowerCase();
  return (
    form.id.startsWith("system-") ||
    normalizedTitle === "ficha de anamnese clínica" ||
    normalizedTitle === "anamnese" ||
    normalizedTitle === "anamnese clínica"
  );
}

/**
 * Garante que o modelo permanente de Anamnese exista no banco de dados.
 * Preserva edições já efetuadas pelo usuário caso o registro já exista.
 */
export async function ensureSystemAnamnesisFormTemplate(
  prismaClient: PrismaClient = defaultPrisma
) {
  try {
    const existing = await prismaClient.formTemplate.findUnique({
      where: { id: SYSTEM_ANAMNESIS_FORM_ID },
      include: { _count: { select: { questions: true } } },
    });

    if (existing) {
      return existing;
    }

    // Se ainda não existe, cria com id fixo e perguntas padrão
    const created = await prismaClient.formTemplate.create({
      data: {
        id: SYSTEM_ANAMNESIS_FORM_ID,
        title: "Ficha de Anamnese Clínica",
        description:
          "Questionário clínico padrão do consultório. Permite coletar o histórico de saúde, queixa principal e expectativas do paciente antes da primeira sessão.",
        instructions:
          "Por favor, responda com o máximo de sinceridade e detalhes possíveis para que possamos compreender melhor o seu contexto.",
        status: "PUBLISHED",
        version: 1,
        questions: {
          create: DEFAULT_ANAMNESIS_QUESTIONS.map((q) => ({
            type: q.type,
            label: q.label,
            description: q.description || null,
            placeholder: q.placeholder || null,
            isRequired: q.isRequired,
            orderIndex: q.orderIndex,
            options: q.options && q.options.length > 0 ? (q.options as any) : undefined,
          })),
        },
      },
      include: {
        _count: {
          select: {
            questions: true,
            assignments: true,
          },
        },
      },
    });

    return created;
  } catch (err: any) {
    console.error("[forms-system] Erro ao garantir modelo de Anamnese:", err);
    return null;
  }
}

/**
 * Ordena a lista de formulários garantindo que a Ficha de Anamnese do Sistema
 * esteja SEMPRE no topo absoluto (índice 0).
 */
export function sortFormsWithSystemFirst<T extends { id: string; title?: string | null }>(
  forms: T[]
): T[] {
  const systemForms: T[] = [];
  const otherForms: T[] = [];

  for (const form of forms) {
    if (isSystemAnamnesisForm(form)) {
      systemForms.push(form);
    } else {
      otherForms.push(form);
    }
  }

  return [...systemForms, ...otherForms];
}

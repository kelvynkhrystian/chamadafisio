import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { hashScopedValue } from "@/lib/auth";

const purpose = "public-form-response";
const tokenSchema = z.string().regex(/^[a-z0-9]{20,40}\.[a-f0-9]{64}$/);

export async function formResponsePath(assignmentId: string) {
  return `/formularios/${assignmentId}.${await hashScopedValue(purpose, assignmentId)}`;
}

export async function verifyFormResponseToken(token: string) {
  if (!tokenSchema.safeParse(token).success) return null;
  const [id, signature] = token.split(".");
  const expected = await hashScopedValue(purpose, id);
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex")) ? id : null;
}

export const publicFormSnapshot = z.object({
  title: z.string(),
  description: z.string().nullish(),
  instructions: z.string().nullish(),
  questions: z.array(z.object({
    id: z.string(),
    type: z.enum(["SHORT_TEXT", "LONG_TEXT", "SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "NUMBER", "DATE", "YES_NO", "INFO_SECTION"]),
    label: z.string(),
    description: z.string().nullish(),
    placeholder: z.string().nullish(),
    isRequired: z.boolean(),
    options: z.array(z.string()).nullish(),
  })),
});

export type PublicForm = z.infer<typeof publicFormSnapshot>;
export type PublicAnswer = string | string[];

export function validatePublicAnswers(form: PublicForm, submitted: Record<string, PublicAnswer>) {
  const answers: Record<string, PublicAnswer> = {};
  for (const question of form.questions) {
    if (question.type === "INFO_SECTION") continue;
    const answer = submitted[question.id];
    const value = typeof answer === "string" ? answer.trim() : answer;
    if (!value || value.length === 0) {
      if (question.isRequired) return { error: `Responda à pergunta “${question.label}”.` };
      continue;
    }

    const options = question.options || [];
    let valid: boolean;
    switch (question.type) {
      case "MULTIPLE_CHOICE":
        valid = Array.isArray(value) && new Set(value).size === value.length && value.every((item) => options.includes(item));
        break;
      case "SINGLE_CHOICE":
      case "DROPDOWN":
        valid = typeof value === "string" && options.includes(value);
        break;
      case "YES_NO":
        valid = value === "Sim" || value === "Não";
        break;
      case "NUMBER":
        valid = typeof value === "string" && Number.isFinite(Number(value));
        break;
      case "DATE":
        valid = typeof value === "string" && z.string().date().safeParse(value).success;
        break;
      default:
        valid = typeof value === "string";
    }
    if (!valid) return { error: `Revise a resposta à pergunta “${question.label}”.` };
    answers[question.id] = value;
  }
  return { answers };
}

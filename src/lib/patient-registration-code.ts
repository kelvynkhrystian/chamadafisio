import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { hashScopedValue } from "./auth";
import { prisma } from "./prisma";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MAX_EMAIL_SENDS = 5;
const MAX_CODE_ATTEMPTS = 5;

export const registrationEmailSchema = z.string().trim().max(254).email("E-mail inválido.").transform((value) => value.toLowerCase());

export function registrationClientIp(headers: Headers) {
  const real = headers.get("x-real-ip")?.trim() ?? "";
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  return isIP(real) ? real : isIP(forwarded) ? forwarded : "unknown";
}

export class RegistrationCodeLimit extends Error {
  readonly retryAfterSeconds: number;

  constructor(message: string, until: Date, now: Date) {
    super(message);
    this.retryAfterSeconds = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 1000));
  }
}

export async function registrationTransaction<T>(work: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: "Serializable" });
    } catch (error) {
      if (attempt >= 3 || typeof error !== "object" || !error || !("code" in error) ||
          (error.code !== "P2034" && error.code !== "P2002")) throw error;
      await new Promise((resolve) => setTimeout(resolve, randomInt(10, 40) * (attempt + 1)));
    }
  }
}

export function registrationEmailKey(email: string) {
  return hashScopedValue("patient-registration-email", email);
}

function hashCode(emailKey: string, challengeId: string, code: string) {
  return hashScopedValue("patient-registration-code", `${emailKey}:${challengeId}:${code}`);
}

export async function reserveRegistrationCode(email: string, ip: string) {
  const [emailKey, ipKey, globalKey] = await Promise.all([
    registrationEmailKey(email),
    hashScopedValue("patient-registration-quota", `ip:${ip}`),
    hashScopedValue("patient-registration-quota", "global"),
  ]);
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const challengeId = randomUUID();
  const codeHash = await hashCode(emailKey, challengeId, code);

  await registrationTransaction(async (db) => {
    const now = new Date();
    const timestamp = now.getTime();
    // Serializa as emissões antes de verificar ou incrementar as quotas.
    await db.$executeRaw`
      INSERT INTO PatientRegistrationQuota (\`key\`, count, expiresAt)
      VALUES (${globalKey}, 0, ${now})
      ON DUPLICATE KEY UPDATE count = count
    `;
    await lockChallenge(db, emailKey);
    const previous = await db.patientRegistrationChallenge.findUnique({ where: { emailKey } });
    if (previous?.blockedUntil && previous.blockedUntil > now) {
      throw new RegistrationCodeLimit("Muitas tentativas de confirmar o código. Aguarde antes de tentar novamente.", previous.blockedUntil, now);
    }
    if (previous && previous.sendCount >= MAX_EMAIL_SENDS && previous.lastSentAt.getTime() + HOUR > timestamp) {
      throw new RegistrationCodeLimit("Limite de envios para este e-mail atingido.", new Date(previous.lastSentAt.getTime() + HOUR), now);
    }
    if (previous && previous.lastSentAt.getTime() + MINUTE > timestamp) {
      throw new RegistrationCodeLimit("Aguarde para pedir outro código.", new Date(previous.lastSentAt.getTime() + MINUTE), now);
    }

    for (const { key, max } of [{ key: globalKey, max: 30 }, { key: ipKey, max: 5 }]) {
      const quota = await db.patientRegistrationQuota.findUnique({ where: { key } });
      const active = quota && quota.expiresAt > now ? quota : null;
      if (active && active.count >= max) {
        throw new RegistrationCodeLimit("Limite de envios atingido. Aguarde antes de tentar novamente.", active.expiresAt, now);
      }
      const window = { count: (active?.count ?? 0) + 1, expiresAt: active?.expiresAt ?? new Date(timestamp + HOUR) };
      await db.patientRegistrationQuota.upsert({ where: { key }, create: { key, ...window }, update: window });
    }

    const sendWindowStart = previous && previous.sendCount < MAX_EMAIL_SENDS && previous.sendWindowStart.getTime() + HOUR > timestamp
      ? previous.sendWindowStart : now;
    const challenge = {
      challengeId,
      codeHash,
      expiresAt: new Date(timestamp + 10 * MINUTE),
      lastSentAt: now,
      sendWindowStart,
      sendCount: previous && sendWindowStart === previous.sendWindowStart ? previous.sendCount + 1 : 1,
      failedAttempts: previous && !previous.blockedUntil && sendWindowStart === previous.sendWindowStart
        ? previous.failedAttempts : 0,
      blockedUntil: null,
      purgeAfter: new Date(timestamp + 2 * HOUR),
    };
    await db.patientRegistrationChallenge.upsert({
      where: { emailKey },
      create: { emailKey, ...challenge },
      update: challenge,
    });
  });

  return { emailKey, challengeId, code };
}

export async function checkRegistrationCode(db: Prisma.TransactionClient, emailKey: string, challengeId: string, code: string) {
  await lockChallenge(db, emailKey);
  const now = new Date();
  const challenge = await db.patientRegistrationChallenge.findUnique({ where: { emailKey } });
  if (challenge?.blockedUntil && challenge.blockedUntil > now) {
    return { error: "Muitas tentativas incorretas. Aguarde antes de confirmar novamente.", status: 429, until: challenge.blockedUntil };
  }
  if (!challenge || challenge.challengeId !== challengeId || challenge.expiresAt <= now) {
    return { error: "Este código expirou ou foi substituído. Solicite um novo.", status: 400 };
  }
  const expected = Buffer.from(challenge.codeHash, "hex");
  const received = Buffer.from(await hashCode(emailKey, challengeId, code), "hex");
  if (timingSafeEqual(expected, received)) return null;

  const failedAttempts = challenge.failedAttempts + 1;
  const blockedUntil = failedAttempts >= MAX_CODE_ATTEMPTS ? new Date(now.getTime() + HOUR) : null;
  await db.patientRegistrationChallenge.update({ where: { emailKey }, data: { failedAttempts, blockedUntil } });
  if (blockedUntil) {
    return { error: "Você atingiu 5 tentativas incorretas. Aguarde 1 hora e solicite outro código.", status: 429, until: blockedUntil };
  }
  return { error: "Código incorreto. Confira o e-mail e tente novamente.", status: 400 };
}

async function lockChallenge(db: Prisma.TransactionClient, emailKey: string) {
  await db.$queryRaw`SELECT emailKey FROM PatientRegistrationChallenge WHERE emailKey = ${emailKey} FOR UPDATE`;
}

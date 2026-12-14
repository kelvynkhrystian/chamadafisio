import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { Role } from "@prisma/client";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  const isProduction = process.env.NODE_ENV === "production";
  const isLocalhost = !process.env.APP_URL || process.env.APP_URL.includes("localhost") || process.env.APP_URL.includes("127.0.0.1");

  if (isProduction && !isLocalhost) {
    if (!secret || secret.trim().length < 32 || secret.includes("psi_dev_jwt_secret")) {
      throw new Error(
        "FATAL DE SEGURANÇA: A variável de ambiente JWT_SECRET é obrigatória em produção e deve possuir no mínimo 32 caracteres com alta entropia."
      );
    }
  }
  return new TextEncoder().encode(secret || "psi_dev_jwt_secret_98fbc9823e47a21cd678e012fae84321_secure");
}

const JWT_SECRET = getJwtSecret();

export const AUTH_COOKIE_NAME = "psi_auth_token";
export const AUTH_SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword?: boolean;
}

/**
 * Cria hash de senha seguro com bcrypt (10 rounds)
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/**
 * Verifica correspondência de senha em texto puro contra o hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Assina um JWT com validade configurada (padrão: 7 dias)
 */
export async function signToken(payload: SessionPayload): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + AUTH_SESSION_MAX_AGE)
    .sign(JWT_SECRET);
}

/**
 * Verifica e decodifica um token JWT de sessão autenticada
 */
export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if (
      payload.purpose !== undefined ||
      typeof payload.userId !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

async function getScopedSecret(purpose: string): Promise<Uint8Array> {
  const suffix = new TextEncoder().encode(`:scoped:${purpose}`);
  const combined = new Uint8Array(JWT_SECRET.length + suffix.length);
  combined.set(JWT_SECRET, 0);
  combined.set(suffix, JWT_SECRET.length);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", combined);
  return new Uint8Array(digest);
}

export async function hashScopedValue(purpose: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new Uint8Array(await getScopedSecret(purpose)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const hashed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hashed), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Assina um token JWT curto com propósito e chave derivada isolados (ex: desafio 2FA ou setup 2FA)
 */
export async function signScopedToken(
  payload: Record<string, unknown>,
  purpose: string,
  expiresIn: string
): Promise<string> {
  const scopedSecret = await getScopedSecret(purpose);
  return new SignJWT({ ...payload, purpose })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(scopedSecret);
}

/**
 * Verifica um token JWT com propósito específico, rejeitando tokens de sessão ou de outros fluxos
 */
export async function verifyScopedToken<T extends Record<string, unknown>>(
  token: string,
  expectedPurpose: string
): Promise<T | null> {
  try {
    const scopedSecret = await getScopedSecret(expectedPurpose);
    const { payload } = await jwtVerify(token, scopedSecret);
    if (payload.purpose !== expectedPurpose) return null;
    return payload as unknown as T;
  } catch {
    return null;
  }
}

/**
 * Obtém a sessão atual a partir dos cookies da requisição
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

/**
 * Exige autenticação geral; lança erro ou retorna sessão
 */
export async function requireAuth(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

/**
 * Exige papel de ADMIN; lança erro se não for o profissional
 */
export async function requireAdmin(): Promise<SessionPayload> {
  const session = await requireAuth();
  if (session.role !== "ADMIN") {
    throw new Error("FORBIDDEN");
  }
  return session;
}

/**
 * Exige papel de PATIENT; valida titularidade do recurso
 */
export async function requirePatient(expectedPatientId?: string): Promise<SessionPayload> {
  const session = await requireAuth();
  if (session.role !== "PATIENT") {
    throw new Error("FORBIDDEN");
  }
  if (expectedPatientId && session.userId !== expectedPatientId) {
    throw new Error("FORBIDDEN_RESOURCE_ACCESS");
  }
  return session;
}

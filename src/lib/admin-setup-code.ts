import crypto from "crypto";

export const ADMIN_SETUP_CODE_ENV_NAME = "ADMIN_SETUP_CODE";

export function getConfiguredAdminSetupCode(): string | null {
  const raw = process.env.ADMIN_SETUP_CODE?.trim();
  return raw && raw.length >= 4 ? raw : null;
}

export function hasAdminSetupCode(): boolean {
  return getConfiguredAdminSetupCode() !== null;
}

/**
 * Compara o código informado pelo administrador com `process.env.ADMIN_SETUP_CODE`
 * em tempo constante (via SHA-256 + timingSafeEqual), evitando vazamento por timing ou tamanho.
 */
export function verifyAdminSetupCode(providedCode: string | null | undefined): {
  configured: boolean;
  valid: boolean;
} {
  const expected = getConfiguredAdminSetupCode();
  if (!expected) {
    return { configured: false, valid: false };
  }
  const cleanProvided = (providedCode || "").trim();
  if (!cleanProvided) {
    return { configured: true, valid: false };
  }

  const expectedDigest = crypto.createHash("sha256").update(expected, "utf8").digest();
  const providedDigest = crypto.createHash("sha256").update(cleanProvided, "utf8").digest();

  return {
    configured: true,
    valid: crypto.timingSafeEqual(expectedDigest, providedDigest),
  };
}

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { signScopedToken, verifyScopedToken } from "./auth";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const RECOVERY_CODES_COUNT = 8;

const PURPOSE_2FA_LOGIN = "admin_2fa_login";
const PURPOSE_2FA_SETUP = "admin_2fa_setup";

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error("Caractere inválido no segredo Base32.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Gera um segredo TOTP criptograficamente forte (160 bits, compatível com RFC 6238 / Google Authenticator).
 */
export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

/**
 * Calcula o código TOTP de 6 dígitos (RFC 6238 / HMAC-SHA1) para um instante específico.
 */
export function generateTotpCode(
  secret: string,
  timeMs = Date.now(),
  stepSeconds = TOTP_PERIOD_SECONDS,
  digits = TOTP_DIGITS
): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / stepSeconds);

  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, "0");
}

/**
 * Valida um código TOTP de 6 dígitos com tolerância de ±1 janela (30s) usando comparação em tempo constante.
 */
export function verifyTotpCode(
  secret: string,
  rawCode: string,
  options?: { window?: number; timeMs?: number }
): boolean {
  const sanitized = (rawCode || "").replace(/[\s-]+/g, "");
  if (!/^\d{6}$/.test(sanitized)) return false;

  const window = options?.window ?? 1;
  const baseTime = options?.timeMs ?? Date.now();
  const providedBuf = Buffer.from(sanitized, "utf8");

  for (let delta = -window; delta <= window; delta++) {
    const candidate = generateTotpCode(
      secret,
      baseTime + delta * TOTP_PERIOD_SECONDS * 1000
    );
    const candidateBuf = Buffer.from(candidate, "utf8");
    if (
      candidateBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, providedBuf)
    ) {
      return true;
    }
  }

  return false;
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountEmail: string;
  issuer: string;
}): string {
  const safeIssuer = (params.issuer || "PSI Consultório").replace(/[:]/g, " ").trim();
  const label = `${encodeURIComponent(safeIssuer)}:${encodeURIComponent(params.accountEmail)}`;
  const query = new URLSearchParams({
    secret: params.secret,
    issuer: safeIssuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

export async function generateQrCodeDataUrl(otpAuthUri: string): Promise<string> {
  return QRCode.toDataURL(otpAuthUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#171717",
      light: "#FFFFFF",
    },
  });
}

function normalizeRecoveryCode(code: string): string {
  return (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Gera códigos de recuperação de uso único (formato XXXX-XXXX) sem caracteres ambíguos (0/O/1/I).
 */
export function generateRecoveryCodes(count = RECOVERY_CODES_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let raw = "";
    for (let j = 0; j < 8; j++) {
      raw += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export async function hashRecoveryCodes(codes: string[]): Promise<string> {
  const hashes: string[] = [];
  for (const code of codes) {
    const normalized = normalizeRecoveryCode(code);
    hashes.push(await bcrypt.hash(normalized, 10));
  }
  return JSON.stringify(hashes);
}

export function countRecoveryCodes(hashedCodesJson?: string | null): number {
  if (!hashedCodesJson) return 0;
  try {
    const parsed = JSON.parse(hashedCodesJson);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Verifica e consome (uso único) um código de recuperação.
 */
export async function consumeRecoveryCode(
  inputCode: string,
  hashedCodesJson?: string | null
): Promise<{
  matched: boolean;
  remainingHashesJson: string | null;
  remainingCount: number;
}> {
  const normalized = normalizeRecoveryCode(inputCode);
  if (normalized.length < 6 || !hashedCodesJson) {
    return {
      matched: false,
      remainingHashesJson: hashedCodesJson || null,
      remainingCount: countRecoveryCodes(hashedCodesJson),
    };
  }

  let hashes: string[] = [];
  try {
    const parsed = JSON.parse(hashedCodesJson);
    if (!Array.isArray(parsed)) {
      return { matched: false, remainingHashesJson: hashedCodesJson, remainingCount: 0 };
    }
    hashes = parsed.filter((h): h is string => typeof h === "string");
  } catch {
    return { matched: false, remainingHashesJson: hashedCodesJson, remainingCount: 0 };
  }

  for (let i = 0; i < hashes.length; i++) {
    const ok = await bcrypt.compare(normalized, hashes[i]);
    if (ok) {
      const remaining = [...hashes.slice(0, i), ...hashes.slice(i + 1)];
      return {
        matched: true,
        remainingHashesJson: JSON.stringify(remaining),
        remainingCount: remaining.length,
      };
    }
  }

  return {
    matched: false,
    remainingHashesJson: hashedCodesJson,
    remainingCount: hashes.length,
  };
}

export async function signTwoFactorChallengeToken(params: {
  adminId: string;
  email: string;
}): Promise<string> {
  return signScopedToken(params, PURPOSE_2FA_LOGIN, "5m");
}

export async function verifyTwoFactorChallengeToken(
  token: string
): Promise<{ adminId: string; email: string } | null> {
  const payload = await verifyScopedToken<{ adminId?: unknown; email?: unknown }>(
    token,
    PURPOSE_2FA_LOGIN
  );
  if (!payload || typeof payload.adminId !== "string" || typeof payload.email !== "string") {
    return null;
  }
  return { adminId: payload.adminId, email: payload.email };
}

export async function signTwoFactorSetupToken(params: {
  adminId: string;
  secret: string;
}): Promise<string> {
  return signScopedToken(params, PURPOSE_2FA_SETUP, "10m");
}

export async function verifyTwoFactorSetupToken(
  token: string
): Promise<{ adminId: string; secret: string } | null> {
  const payload = await verifyScopedToken<{ adminId?: unknown; secret?: unknown }>(
    token,
    PURPOSE_2FA_SETUP
  );
  if (!payload || typeof payload.adminId !== "string" || typeof payload.secret !== "string") {
    return null;
  }
  return { adminId: payload.adminId, secret: payload.secret };
}

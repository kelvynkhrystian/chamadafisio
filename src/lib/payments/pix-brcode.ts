import QRCode from "qrcode";

export type PixKeyType = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";

export interface PixKeyValidationResult {
  valid: boolean;
  keyType?: PixKeyType;
  normalizedKey?: string;
  error?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Remove acentos e caracteres fora do padrão ASCII imprimível exigido pela especificação EMVCo/BCB.
 */
export function sanitizeEmvText(value: string, maxLength: number): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 \-./]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Valida e normaliza uma chave Pix de qualquer banco brasileiro (CPF, CNPJ, E-mail, Telefone ou Chave Aleatória).
 */
export function validatePixKey(rawKey: string): PixKeyValidationResult {
  const trimmed = (rawKey || "").trim();
  if (!trimmed) {
    return { valid: false, error: "Informe uma chave Pix válida." };
  }

  // 1. Chave Aleatória (EVP / UUID)
  if (UUID_REGEX.test(trimmed)) {
    return { valid: true, keyType: "EVP", normalizedKey: trimmed.toLowerCase() };
  }

  // 2. E-mail
  if (EMAIL_REGEX.test(trimmed)) {
    if (trimmed.length > 77) {
      return { valid: false, error: "A chave Pix de e-mail não pode ultrapassar 77 caracteres." };
    }
    return { valid: true, keyType: "EMAIL", normalizedKey: trimmed.toLowerCase() };
  }

  // 3. Telefone explícito com +55 ou formatação telefônica (parênteses / traço com 10-11 dígitos começando com DDD + 9)
  const digitsOnly = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    if (digitsOnly.length >= 12 && digitsOnly.length <= 13 && digitsOnly.startsWith("55")) {
      return { valid: true, keyType: "PHONE", normalizedKey: `+${digitsOnly}` };
    }
    return { valid: false, error: "Telefone Pix inválido. Use o formato +5511999999999." };
  }

  if (/[()]/.test(trimmed) && (digitsOnly.length === 10 || digitsOnly.length === 11)) {
    return { valid: true, keyType: "PHONE", normalizedKey: `+55${digitsOnly}` };
  }

  // 4. CNPJ (14 dígitos)
  if (digitsOnly.length === 14) {
    return { valid: true, keyType: "CNPJ", normalizedKey: digitsOnly };
  }

  // 5. CPF (11 dígitos)
  if (digitsOnly.length === 11) {
    return { valid: true, keyType: "CPF", normalizedKey: digitsOnly };
  }

  // 6. Telefone colado com DDI 55 sem sinal de + (12 ou 13 dígitos)
  if ((digitsOnly.length === 12 || digitsOnly.length === 13) && digitsOnly.startsWith("55")) {
    return { valid: true, keyType: "PHONE", normalizedKey: `+${digitsOnly}` };
  }

  return {
    valid: false,
    error:
      "Formato de chave Pix não reconhecido. Informe CPF, CNPJ, e-mail, telefone (+55...) ou chave aleatória.",
  };
}

function formatTlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

/**
 * Calcula CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF) conforme Manual de Padrões para Iniciação do Pix (BCB).
 */
export function computePixCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface BuildPixBrCodeInput {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amountCents?: number;
  txid?: string;
  description?: string;
}

/**
 * Gera payload BR Code EMVCo oficial do Banco Central (compatível com todos os bancos do Brasil).
 */
export function buildPixBrCode(input: BuildPixBrCodeInput): string {
  const keyValidation = validatePixKey(input.pixKey);
  if (!keyValidation.valid || !keyValidation.normalizedKey) {
    throw new Error(keyValidation.error || "Chave Pix inválida.");
  }

  const merchantName = sanitizeEmvText(input.merchantName || "CONSULTORIO PSI", 25).toUpperCase() || "CONSULTORIO PSI";
  const merchantCity = sanitizeEmvText(input.merchantCity || "SAO PAULO", 15).toUpperCase() || "SAO PAULO";

  // Tag 26: Merchant Account Information (GUI + Chave + Descrição opcional respeitando limite de 99 chars)
  const guiField = formatTlv("00", "br.gov.bcb.pix");
  const keyField = formatTlv("01", keyValidation.normalizedKey);
  let descField = "";
  if (input.description) {
    const maxDescLen = Math.max(0, 99 - guiField.length - keyField.length - 4);
    const cleanDesc = sanitizeEmvText(input.description, Math.min(40, maxDescLen));
    if (cleanDesc) {
      descField = formatTlv("02", cleanDesc);
    }
  }
  const merchantAccountInfo = formatTlv("26", `${guiField}${keyField}${descField}`);

  // Tag 62: Additional Data Field Template (txid alfanumérico até 25 caracteres)
  const cleanTxid =
    (input.txid || "***")
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(0, 25) || "***";
  const additionalData = formatTlv("62", formatTlv("05", cleanTxid));

  const parts: string[] = [
    formatTlv("00", "01"), // Payload Format Indicator
    formatTlv("01", "11"), // Static/Reusable BR Code with fixed amount
    merchantAccountInfo,
    formatTlv("52", "0000"), // Merchant Category Code
    formatTlv("53", "986"), // BRL
  ];

  if (typeof input.amountCents === "number" && input.amountCents > 0) {
    parts.push(formatTlv("54", (input.amountCents / 100).toFixed(2)));
  }

  parts.push(
    formatTlv("58", "BR"),
    formatTlv("59", merchantName),
    formatTlv("60", merchantCity),
    additionalData,
    "6304"
  );

  const payloadWithoutCrc = parts.join("");
  const crc = computePixCrc16(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}

/**
 * Gera QR Code PNG base64 escaneável para qualquer código Pix Copia e Cola.
 */
export async function generatePixQrDataUrl(brCode: string): Promise<string> {
  return QRCode.toDataURL(brCode, {
    width: 260,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#171717",
      light: "#FFFFFF",
    },
  });
}

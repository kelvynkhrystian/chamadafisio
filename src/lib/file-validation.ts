import path from "path";

export interface ValidatedDocumentFile {
  mimeType: string;
  extension: string;
  label: string;
}

const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

function startsWithBytes(buffer: Buffer, signature: number[], offset = 0): boolean {
  if (buffer.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (buffer[offset + i] !== signature[i]) return false;
  }
  return true;
}

/**
 * Valida a assinatura binária real (magic bytes) de documentos privados enviados
 * para `storage/uploads/`, evitando spoofing de Content-Type ou extensão.
 */
export function validatePrivateDocumentMagicBytes(
  buffer: Buffer,
  declaredMimeType?: string | null,
  originalFilename?: string | null
): ValidatedDocumentFile {
  if (!buffer || buffer.length === 0) {
    throw new Error("O arquivo enviado está vazio.");
  }

  const normalizedMime = (declaredMimeType || "").trim().toLowerCase();
  const ext = path.extname(originalFilename || "").trim().toLowerCase();

  // 1. PDF (%PDF-)
  if (startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    if (normalizedMime && normalizedMime !== "application/pdf" && normalizedMime !== "application/octet-stream") {
      throw new Error("O conteúdo do arquivo (PDF) não corresponde ao tipo informado.");
    }
    return { mimeType: "application/pdf", extension: ".pdf", label: "PDF" };
  }

  // 2. PNG (\x89PNG\r\n\x1A\n)
  if (startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    if (normalizedMime && normalizedMime !== "image/png" && normalizedMime !== "application/octet-stream") {
      throw new Error("O conteúdo do arquivo (PNG) não corresponde ao tipo informado.");
    }
    return { mimeType: "image/png", extension: ".png", label: "PNG" };
  }

  // 3. JPEG (\xFF\xD8\xFF)
  if (startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
    if (
      normalizedMime &&
      normalizedMime !== "image/jpeg" &&
      normalizedMime !== "image/jpg" &&
      normalizedMime !== "application/octet-stream"
    ) {
      throw new Error("O conteúdo do arquivo (JPEG) não corresponde ao tipo informado.");
    }
    return { mimeType: "image/jpeg", extension: ".jpg", label: "JPEG" };
  }

  // 4. WebP (RIFF....WEBP)
  if (
    startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46], 0) &&
    startsWithBytes(buffer, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    if (normalizedMime && normalizedMime !== "image/webp" && normalizedMime !== "application/octet-stream") {
      throw new Error("O conteúdo do arquivo (WebP) não corresponde ao tipo informado.");
    }
    return { mimeType: "image/webp", extension: ".webp", label: "WebP" };
  }

  // 5. Word legado .doc (OLE Compound File: D0 CF 11 E0 A1 B1 1A E1)
  if (startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    if (
      normalizedMime &&
      normalizedMime !== "application/msword" &&
      normalizedMime !== "application/octet-stream"
    ) {
      throw new Error("O conteúdo do arquivo (DOC) não corresponde ao tipo informado.");
    }
    return { mimeType: "application/msword", extension: ".doc", label: "DOC" };
  }

  // 6. Word moderno .docx (ZIP OpenXML: PK\x03\x04 + extensão .docx ou MIME docx)
  const isZipHeader =
    startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08]);

  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (isZipHeader && (ext === ".docx" || normalizedMime === docxMime)) {
    // Verificação adicional de que o ZIP contém estrutura OpenXML (word/ ou [Content_Types].xml)
    const sample = buffer.subarray(0, Math.min(buffer.length, 65536)).toString("latin1");
    if (sample.includes("[Content_Types].xml") || sample.includes("word/")) {
      return { mimeType: docxMime, extension: ".docx", label: "DOCX" };
    }
    throw new Error("O arquivo ZIP enviado não corresponde a um documento Word (.docx) válido.");
  }

  if (normalizedMime && !ALLOWED_DOCUMENT_MIME_TYPES.has(normalizedMime)) {
    throw new Error(
      "Formato de arquivo não permitido. Apenas PDFs, imagens (JPG, PNG, WEBP) e documentos Word são aceitos."
    );
  }

  throw new Error(
    "Assinatura binária inválida ou não suportada. O conteúdo real do arquivo não corresponde a um PDF, imagem (JPG, PNG, WEBP) ou documento Word válido."
  );
}

/**
 * Define se o provedor de pagamento simulado é permitido no ambiente atual.
 * Em produção (`NODE_ENV === "production"`), o simulador é estritamente bloqueado.
 */
export function isSimulatedPaymentAllowed(nodeEnv = process.env.NODE_ENV): boolean {
  return nodeEnv !== "production";
}

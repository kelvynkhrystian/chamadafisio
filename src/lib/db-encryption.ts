import crypto from "crypto";
import type { PrismaClient } from "@prisma/client";

export const RANDOM_ENC_PREFIX = "enc:v1:";
export const DET_ENC_PREFIX = "enc:d1:";
export const ENCRYPTED_JSON_KEY = "__psi_enc__";

const DEV_FALLBACK_KEY_MATERIAL = "psi-local-dev-encryption-fallback-only";
let warnedMissingKey = false;

export type FieldEncryptionMode = "random" | "deterministic" | "deterministic_lower" | "json";

export type ModelEncryptionConfig = Record<string, FieldEncryptionMode>;

function getMasterKeyMaterial(customKeyMaterial?: string): string {
  const material =
    customKeyMaterial ||
    process.env.PSI_ENCRYPTION_KEY?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    "";

  if (!material) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("PSI_ENCRYPTION_KEY ou JWT_SECRET ausente em produção.");
    }
    if (!warnedMissingKey) {
      warnedMissingKey = true;
      console.warn(
        "[PSI][db-encryption] Aviso: PSI_ENCRYPTION_KEY e JWT_SECRET não definidos; usando chave local de desenvolvimento."
      );
    }
    return DEV_FALLBACK_KEY_MATERIAL;
  }

  return material;
}

/**
 * Chave AES-256 compatível com `src/lib/secrets.ts` (`enc:v1:...`).
 */
function getRandomKey(customKeyMaterial?: string): Buffer {
  const material = getMasterKeyMaterial(customKeyMaterial);
  return crypto.createHash("sha256").update(material).digest();
}

/**
 * Chaves separadas por domínio para criptografia determinística SIV (`enc:d1:...`).
 */
function getDeterministicKeys(customKeyMaterial?: string): { encKey: Buffer; ivKey: Buffer } {
  const material = getMasterKeyMaterial(customKeyMaterial);
  const encKey = crypto.createHash("sha256").update(`${material}:psi-db-det-key-v1`).digest();
  const ivKey = crypto.createHash("sha256").update(`${material}:psi-db-det-iv-v1`).digest();
  return { encKey, ivKey };
}

export function isEncryptedDbString(value: unknown): boolean {
  return (
    typeof value === "string" &&
    (value.startsWith(RANDOM_ENC_PREFIX) || value.startsWith(DET_ENC_PREFIX))
  );
}

export function isEncryptedJsonEnvelope(value: unknown): value is { [ENCRYPTED_JSON_KEY]: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value as Record<string, unknown>);
  if (keys.length !== 1 || keys[0] !== ENCRYPTED_JSON_KEY) return false;
  return isEncryptedDbString((value as Record<string, unknown>)[ENCRYPTED_JSON_KEY]);
}

/**
 * Criptografa uma string com AES-256-GCM e IV aleatório de 96 bits (`enc:v1:...`).
 * Preserva espaços, quebras de linha e strings vazias byte a byte. Idempotente.
 */
export function encryptDbRandom(plainText: string, customKeyMaterial?: string): string {
  if (isEncryptedDbString(plainText)) return plainText;

  const key = getRandomKey(customKeyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${RANDOM_ENC_PREFIX}${iv.toString("base64url")}:${authTag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Criptografa uma string de forma determinística (AES-256-GCM SIV por domínio modelo.campo -> `enc:d1:...`),
 * permitindo buscas exatas (`where`) e restrições `@unique` diretamente no MySQL sem expor dados em claro.
 */
export function encryptDbDeterministic(
  plainText: string,
  model: string,
  field: string,
  options?: { normalizeLowercase?: boolean; customKeyMaterial?: string }
): string {
  if (isEncryptedDbString(plainText)) return plainText;

  const canonical = options?.normalizeLowercase ? plainText.trim().toLowerCase() : plainText;
  const { encKey, ivKey } = getDeterministicKeys(options?.customKeyMaterial);
  const iv = crypto
    .createHmac("sha256", ivKey)
    .update(`${model}.${field}:${canonical}`, "utf8")
    .digest()
    .subarray(0, 12);

  const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
  const encrypted = Buffer.concat([cipher.update(canonical, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${DET_ENC_PREFIX}${iv.toString("base64url")}:${authTag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Descriptografa valores `enc:v1:...` ou `enc:d1:...`.
 * Mantém compatibilidade reversa segura para eventuais registros legados em texto puro.
 */
export function decryptDbString(storedValue: string, customKeyMaterial?: string): string {
  if (typeof storedValue !== "string") return storedValue;

  let isDet = false;
  let rest = "";
  if (storedValue.startsWith(RANDOM_ENC_PREFIX)) {
    rest = storedValue.slice(RANDOM_ENC_PREFIX.length);
  } else if (storedValue.startsWith(DET_ENC_PREFIX)) {
    isDet = true;
    rest = storedValue.slice(DET_ENC_PREFIX.length);
  } else {
    return storedValue;
  }

  const parts = rest.split(":");
  if (parts.length !== 3) return storedValue;

  try {
    const key = isDet ? getDeterministicKeys(customKeyMaterial).encKey : getRandomKey(customKeyMaterial);
    const iv = Buffer.from(parts[0], "base64url");
    const authTag = Buffer.from(parts[1], "base64url");
    const ciphertext = Buffer.from(parts[2], "base64url");
    if (iv.length !== 12 || authTag.length !== 16) return storedValue;

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return storedValue;
  }
}

function isPrismaSentinel(value: unknown): boolean {
  if (typeof value === "symbol") return true;
  if (!value || typeof value !== "object") return false;
  const ctorName = (value as { constructor?: { name?: string } }).constructor?.name;
  return Boolean(ctorName && ctorName !== "Object" && ctorName !== "Array");
}

export function encryptDbJson(value: unknown, customKeyMaterial?: string): unknown {
  if (value === null || value === undefined) return value;
  if (isPrismaSentinel(value)) return value;
  if (isEncryptedJsonEnvelope(value)) return value;

  const serialized = JSON.stringify(value);
  return {
    [ENCRYPTED_JSON_KEY]: encryptDbRandom(serialized, customKeyMaterial),
  };
}

export function decryptDbJson(value: unknown, customKeyMaterial?: string): unknown {
  if (value === null || value === undefined) return value;
  if (!isEncryptedJsonEnvelope(value)) return value;

  const decrypted = decryptDbString(value[ENCRYPTED_JSON_KEY], customKeyMaterial);
  if (decrypted === value[ENCRYPTED_JSON_KEY]) return value;

  try {
    return JSON.parse(decrypted);
  } catch {
    return value;
  }
}

export function encryptFieldValue(
  model: string,
  field: string,
  mode: FieldEncryptionMode,
  value: unknown,
  customKeyMaterial?: string
): unknown {
  if (value === null || value === undefined) return value;

  if (mode === "json") {
    return encryptDbJson(value, customKeyMaterial);
  }

  if (typeof value !== "string") return value;

  if (mode === "deterministic") {
    return encryptDbDeterministic(value, model, field, {
      normalizeLowercase: false,
      customKeyMaterial,
    });
  }
  if (mode === "deterministic_lower") {
    return encryptDbDeterministic(value, model, field, {
      normalizeLowercase: true,
      customKeyMaterial,
    });
  }
  return encryptDbRandom(value, customKeyMaterial);
}

export function decryptFieldValue(
  mode: FieldEncryptionMode,
  value: unknown,
  customKeyMaterial?: string
): unknown {
  if (value === null || value === undefined) return value;

  if (mode === "json") {
    return decryptDbJson(value, customKeyMaterial);
  }

  if (typeof value !== "string") return value;
  return decryptDbString(value, customKeyMaterial);
}

/**
 * Mapa completo de criptografia em repouso para TODOS os modelos do banco.
 *
 * ÚNICA EXCEÇÃO INTENCIONAL:
 * - `SupportMonitoringConfig` NÃO consta neste mapa: seus campos `contactName`, `contactPhone`
 *   e `contactEmail` permanecem em texto puro para suporte, enquanto apenas `apiPasswordHash`
 *   é armazenado criptografado/hasheado com bcrypt.
 */
export const MODEL_ENCRYPTION_MAP: Record<string, ModelEncryptionConfig> = {
  AdminAccount: {
    name: "random",
    email: "deterministic_lower",
    passwordHash: "random",
    phone: "random",
    crpCrm: "random",
    twoFactorSecret: "random",
    twoFactorRecoveryCodes: "random",
  },
  Patient: {
    fullName: "random",
    email: "deterministic_lower",
    passwordHash: "random",
    phone: "random",
    cpf: "random",
    gender: "random",
    address: "random",
    emergencyContact: "random",
  },
  Guardian: {
    fullName: "random",
    cpf: "random",
    phone: "random",
    email: "random",
    relationship: "random",
  },
  PatientProfileChangeRequest: {
    field: "deterministic",
    oldValue: "random",
    newValue: "random",
    status: "deterministic",
    reviewedBy: "random",
  },
  PatientEmailChangeToken: {
    oldEmail: "random",
    newEmail: "random",
    tokenHash: "deterministic",
    ipAddress: "random",
  },
  // Os identificadores e códigos de cadastro já são autenticados por HMAC.
  PatientRegistrationChallenge: {},
  PatientRegistrationQuota: {},
  PasswordResetToken: {
    email: "deterministic_lower",
    tokenHash: "deterministic",
    ipAddress: "random",
  },
  ConsentAcceptance: {
    policyType: "deterministic",
    policyVersion: "deterministic",
    ipAddress: "random",
    userAgent: "random",
    context: "random",
  },
  Session: {
    token: "deterministic",
    ipAddress: "random",
    userAgent: "random",
  },
  Service: {
    name: "random",
    description: "random",
  },
  WeeklyAvailability: {
    startTime: "random",
    endTime: "random",
  },
  AvailabilityException: {
    startTime: "random",
    endTime: "random",
    reason: "random",
  },
  Appointment: {
    cancellationReason: "random",
    cancelledBy: "random",
    meetingUrlSnapshot: "random",
  },
  AppointmentHold: {
    holdToken: "deterministic",
    ownerSession: "deterministic",
    reason: "deterministic",
  },
  AppointmentPackage: {
    title: "random",
    description: "random",
  },
  Payment: {
    gatewayProvider: "deterministic",
    gatewayPaymentId: "deterministic",
    gatewayStatus: "random",
    pixQrCode: "random",
    pixQrCodeBase64: "random",
    checkoutUrl: "random",
    metadataJson: "random",
    externalReference: "random",
    idempotencyKey: "deterministic",
    confirmedBy: "random",
  },
  PaymentAttempt: {
    rawStatus: "random",
    rawResponse: "random",
  },
  Refund: {
    reason: "random",
    gatewayRefundId: "random",
    gatewayStatus: "random",
    refundedBy: "random",
  },
  GatewayConfiguration: {
    providerKey: "deterministic",
    name: "random",
    environment: "random",
    configDataEncrypted: "random",
    webhookUrl: "random",
    webhookSecretEncrypted: "random",
    healthStatus: "random",
    healthMessage: "random",
    instructions: "random",
  },
  EmailProviderConfig: {
    providerKey: "deterministic",
    name: "random",
    sentTodayDate: "random",
    smtpHost: "random",
    smtpEncryption: "random",
    smtpUser: "random",
    smtpPassEncrypted: "random",
    senderEmail: "random",
    senderName: "random",
    replyTo: "random",
    healthStatus: "random",
    healthMessage: "random",
  },
  PaymentWebhookEvent: {
    provider: "deterministic",
    eventId: "deterministic",
    eventType: "random",
    payloadJson: "random",
    processedStatus: "random",
    errorMessage: "random",
  },
  AnamnesisTemplate: {
    title: "random",
    description: "random",
    fieldsJson: "random",
  },
  AnamnesisSubmission: {
    answersJson: "random",
    reviewerNotes: "random",
  },
  ClinicalRecord: {
    noteRichText: "random",
    summary: "random",
  },
  ClinicalRecordRevision: {
    contentSnapshot: "random",
    revisedBy: "random",
  },
  StoredFile: {
    title: "random",
    originalName: "random",
    description: "random",
    storedFileName: "deterministic",
    mimeType: "random",
    category: "deterministic",
    uploadedBy: "random",
  },
  StoredFileShare: {},
  VideoMeeting: {
    provider: "random",
    roomName: "deterministic",
    psiEntryToken: "deterministic",
    conferenceUrl: "random",
    calendarEventId: "random",
  },
  NotificationTemplate: {
    subject: "random",
    bodyTemplate: "random",
  },
  NotificationDelivery: {
    recipient: "random",
    status: "deterministic",
    errorDetails: "random",
    idempotencyKey: "deterministic",
    messageType: "random",
    recipientReference: "random",
    maskedRecipient: "random",
    subjectOrCategory: "random",
    provider: "random",
    providerMessageId: "random",
    errorCode: "random",
    sanitizedErrorMessage: "random",
    metadataJson: "random",
  },
  SiteSettings: {
    clinicName: "random",
    tagline: "random",
    aboutText: "random",
    heroTitle: "random",
    heroSubtitle: "random",
    logoUrl: "random",
    logoHorizontalUrl: "random",
    faviconUrl: "random",
    themeName: "random",
    primaryColor: "random",
    secondaryColor: "random",
    accentColor: "random",
    buttonColor: "random",
    backgroundColor: "random",
    textColor: "random",
    address: "random",
    phone: "random",
    whatsappNumber: "random",
    email: "random",
    instagram: "random",
    customHtml: "random",
    heroMediaType: "random",
    heroMediaUrl: "random",
    heroPosterUrl: "random",
    heroPlaybackMode: "random",
    heroPlaybackDirection: "random",
    heroPositioning: "random",
    heroFramesJson: "random",
    heroBgMode: "random",
    heroBgDetectedColor: "random",
    heroBgCustomColor: "random",
    heroBgStatus: "random",
    heroBgMediaRef: "random",
    heroMobileMediaType: "random",
    heroMobileMediaUrl: "random",
    heroMobilePosterUrl: "random",
    heroMobilePlaybackMode: "random",
    heroMobilePlaybackDirection: "random",
    heroMobilePositioning: "random",
    heroMobileFramesJson: "random",
    heroMobileBgDetectedColor: "random",
    heroMobileBgStatus: "random",
    heroMobileBgMediaRef: "random",
    aboutMediaType: "random",
    aboutMediaUrl: "random",
    aboutPosterUrl: "random",
    aboutPlaybackMode: "random",
    aboutPlaybackDirection: "random",
    aboutPositioning: "random",
    aboutFramesJson: "random",
    benefitsJson: "random",
    addressNumber: "random",
    addressComplement: "random",
    addressNeighborhood: "random",
    addressCity: "random",
    addressState: "random",
    addressPostalCode: "random",
    googleMapsUrl: "random",
    googleMapsEmbedUrl: "random",
    whatsappDefaultMessage: "random",
    sectionsConfigJson: "random",
  },
  ProfessionalProfile: {
    fullName: "random",
    displayName: "random",
    title: "random",
    crpCrm: "random",
    bio: "random",
    avatarUrl: "random",
  },
  LegalPage: {
    title: "random",
    description: "random",
    contentHtml: "random",
    version: "random",
  },
  SystemSettings: {
    timezone: "random",
    activeVideoProvider: "random",
    jitsiDomain: "random",
    smtpHost: "random",
    smtpUser: "random",
    smtpPass: "random",
    smtpFrom: "random",
    smtpEncryption: "random",
    smtpSenderName: "random",
    emailMode: "random",
    smtpReplyTo: "random",
    emailHealthStatus: "random",
    emailHealthMessage: "random",
    emailDisabledRecoveryStrategy: "random",
    smsProvider: "random",
    textbeeHostingMode: "random",
    textbeeApiUrl: "random",
    textbeeApiKey: "random",
    textbeeDeviceId: "random",
    smsHealthStatus: "random",
    smsHealthMessage: "random",
    whatsappApiUrl: "random",
    whatsappApiToken: "random",
    whatsappInstanceId: "random",
    whatsappProvider: "random",
    whatsappSenderNumber: "random",
    whatsappMetaPhoneNumberId: "random",
    whatsappMetaWabaId: "random",
    whatsappMetaAccessToken: "random",
    whatsappMetaVerifyToken: "random",
    whatsappMetaAppSecret: "random",
    whatsappMetaTemplateName: "random",
    whatsappMetaTemplateLanguage: "random",
    openWaApiUrl: "random",
    openWaApiKey: "random",
    openWaSessionId: "random",
    openWaConnectedNumber: "random",
    whatsappHealthStatus: "random",
    whatsappHealthMessage: "random",
    googleMeetClientId: "random",
    googleMeetClientSecret: "random",
    googleMeetRefreshToken: "random",
    googleMeetAccessToken: "random",
    googleMeetAccountEmail: "random",
    googleMeetStatus: "random",
    peerJsServerHost: "random",
    peerJsPath: "random",
    peerJsStunServer: "random",
    peerJsTurnServer: "random",
    peerJsTurnUser: "random",
    peerJsTurnSecret: "random",
    peerJsTestStatus: "random",
    autoHealthLastStatus: "random",
    autoHealthLastSummary: "random",
    preferredVideoProvider: "random",
  },
  AuditLog: {
    userRole: "random",
    action: "deterministic",
    resource: "deterministic",
    resourceId: "deterministic",
    details: "random",
    ipAddress: "random",
  },
  TechnicalAccessLog: {
    endpoint: "random",
    ipAddress: "random",
    userAgent: "random",
  },
  BackupJob: {
    filename: "random",
    checksumSha256: "random",
    status: "random",
    details: "random",
  },
  Notification: {
    recipientRole: "deterministic",
    eventType: "deterministic",
    title: "random",
    message: "random",
    targetUrl: "random",
    relatedEntityType: "deterministic",
    relatedEntityId: "deterministic",
  },
  SharedNotificationTemplate: {
    eventType: "deterministic",
    title: "random",
    body: "random",
    deliveryMode: "random",
  },
  FormTemplate: {
    title: "random",
    description: "random",
    instructions: "random",
  },
  FormQuestion: {
    label: "random",
    description: "random",
    placeholder: "random",
    options: "json",
  },
  PatientFormAssignment: {
    snapshot: "json",
    answers: "json",
    notes: "random",
    pdfPath: "random",
  },
};

/**
 * Mapa de relacionamentos Prisma para recursão em `include`, `select`, `where` e escritas aninhadas.
 */
export const MODEL_RELATIONS_MAP: Record<string, Record<string, string>> = {
  AdminAccount: {
    sessions: "Session",
  },
  Patient: {
    guardians: "Guardian",
    consentAcceptances: "ConsentAcceptance",
    profileChanges: "PatientProfileChangeRequest",
    emailChangeTokens: "PatientEmailChangeToken",
    appointments: "Appointment",
    appointmentHolds: "AppointmentHold",
    packages: "AppointmentPackage",
    anamnesisSubmits: "AnamnesisSubmission",
    clinicalRecords: "ClinicalRecord",
    fileShares: "StoredFileShare",
    payments: "Payment",
    sessions: "Session",
    formAssignments: "PatientFormAssignment",
  },
  Guardian: {
    patient: "Patient",
  },
  PatientProfileChangeRequest: {
    patient: "Patient",
  },
  PatientEmailChangeToken: {
    patient: "Patient",
  },
  ConsentAcceptance: {
    patient: "Patient",
  },
  Session: {
    adminAccount: "AdminAccount",
    patient: "Patient",
  },
  Service: {
    appointments: "Appointment",
    holds: "AppointmentHold",
  },
  Appointment: {
    patient: "Patient",
    service: "Service",
    package: "AppointmentPackage",
    payment: "Payment",
    clinicalRecord: "ClinicalRecord",
    videoMeeting: "VideoMeeting",
  },
  AppointmentHold: {
    patient: "Patient",
    service: "Service",
    package: "AppointmentPackage",
  },
  AppointmentPackage: {
    patient: "Patient",
    appointments: "Appointment",
    payment: "Payment",
    holds: "AppointmentHold",
  },
  Payment: {
    appointment: "Appointment",
    package: "AppointmentPackage",
    patient: "Patient",
    attempts: "PaymentAttempt",
    refunds: "Refund",
  },
  PaymentAttempt: {
    payment: "Payment",
  },
  Refund: {
    payment: "Payment",
  },
  AnamnesisTemplate: {
    submissions: "AnamnesisSubmission",
  },
  AnamnesisSubmission: {
    template: "AnamnesisTemplate",
    patient: "Patient",
  },
  ClinicalRecord: {
    appointment: "Appointment",
    patient: "Patient",
    revisions: "ClinicalRecordRevision",
    attachments: "StoredFile",
  },
  ClinicalRecordRevision: {
    record: "ClinicalRecord",
  },
  StoredFile: {
    clinicalRecord: "ClinicalRecord",
    shares: "StoredFileShare",
  },
  StoredFileShare: {
    file: "StoredFile",
    patient: "Patient",
  },
  VideoMeeting: {
    appointment: "Appointment",
  },
  FormTemplate: {
    questions: "FormQuestion",
    assignments: "PatientFormAssignment",
  },
  FormQuestion: {
    template: "FormTemplate",
  },
  PatientFormAssignment: {
    patient: "Patient",
    template: "FormTemplate",
  },
};

const COMPOUND_UNIQUE_KEYS: Record<string, Record<string, string[]>> = {
  PaymentWebhookEvent: {
    provider_eventId: ["provider", "eventId"],
  },
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (value instanceof Date || Buffer.isBuffer(value)) return false;
  if (isPrismaSentinel(value)) return false;
  return true;
}

function transformDeterministicFilter(
  model: string,
  field: string,
  mode: "deterministic" | "deterministic_lower",
  filterValue: unknown
): unknown {
  if (filterValue === null || filterValue === undefined) return filterValue;

  const enc = (raw: string) =>
    encryptDbDeterministic(raw, model, field, {
      normalizeLowercase: mode === "deterministic_lower",
    });

  if (typeof filterValue === "string") {
    return enc(filterValue);
  }

  if (isPlainObject(filterValue)) {
    const out: Record<string, unknown> = { ...filterValue };
    if (typeof out.equals === "string") {
      out.equals = enc(out.equals);
    }
    if (Array.isArray(out.in)) {
      out.in = out.in.map((v) => (typeof v === "string" ? enc(v) : v));
    }
    if (Array.isArray(out.notIn)) {
      out.notIn = out.notIn.map((v) => (typeof v === "string" ? enc(v) : v));
    }
    if (out.not !== undefined) {
      out.not = transformDeterministicFilter(model, field, mode, out.not);
    }
    return out;
  }

  return filterValue;
}

export function encryptWhereInput(model: string, where: unknown): unknown {
  if (!isPlainObject(where)) return where;

  const fields = MODEL_ENCRYPTION_MAP[model];
  const relations = MODEL_RELATIONS_MAP[model];
  const compoundKeys = COMPOUND_UNIQUE_KEYS[model];

  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(where)) {
    if (key === "AND" || key === "OR" || key === "NOT") {
      if (Array.isArray(value)) {
        out[key] = value.map((item) => encryptWhereInput(model, item));
      } else {
        out[key] = encryptWhereInput(model, value);
      }
      continue;
    }

    if (compoundKeys && compoundKeys[key] && isPlainObject(value)) {
      out[key] = encryptWhereInput(model, value);
      continue;
    }

    const mode = fields?.[key];
    if (mode === "deterministic" || mode === "deterministic_lower") {
      out[key] = transformDeterministicFilter(model, key, mode, value);
      continue;
    }

    const targetModel = relations?.[key];
    if (targetModel && isPlainObject(value)) {
      const relOut: Record<string, unknown> = {};
      for (const [rk, rv] of Object.entries(value)) {
        if (
          rk === "is" ||
          rk === "isNot" ||
          rk === "some" ||
          rk === "every" ||
          rk === "none"
        ) {
          relOut[rk] = encryptWhereInput(targetModel, rv);
        } else {
          // Filtro direto de relação (ex: { patient: { email: "..." } })
          const directFields = MODEL_ENCRYPTION_MAP[targetModel];
          const directMode = directFields?.[rk];
          if (directMode === "deterministic" || directMode === "deterministic_lower") {
            relOut[rk] = transformDeterministicFilter(targetModel, rk, directMode, rv);
          } else {
            relOut[rk] = rv;
          }
        }
      }
      out[key] = relOut;
      continue;
    }

    out[key] = value;
  }

  return out;
}

function encryptNestedRelationWrite(targetModel: string, value: unknown): unknown {
  if (!isPlainObject(value)) return value;

  const out: Record<string, unknown> = {};
  for (const [op, payload] of Object.entries(value)) {
    if (op === "create") {
      out[op] = Array.isArray(payload)
        ? payload.map((item) => encryptDataInput(targetModel, item))
        : encryptDataInput(targetModel, payload);
    } else if (op === "createMany" && isPlainObject(payload)) {
      out[op] = {
        ...payload,
        data: Array.isArray(payload.data)
          ? payload.data.map((item) => encryptDataInput(targetModel, item))
          : encryptDataInput(targetModel, payload.data),
      };
    } else if (op === "update") {
      if (Array.isArray(payload)) {
        out[op] = payload.map((item) =>
          isPlainObject(item)
            ? {
                ...item,
                ...(item.where ? { where: encryptWhereInput(targetModel, item.where) } : {}),
                ...(item.data ? { data: encryptDataInput(targetModel, item.data) } : {}),
              }
            : item
        );
      } else if (isPlainObject(payload)) {
        if ("where" in payload || "data" in payload) {
          out[op] = {
            ...payload,
            ...(payload.where ? { where: encryptWhereInput(targetModel, payload.where) } : {}),
            ...(payload.data ? { data: encryptDataInput(targetModel, payload.data) } : {}),
          };
        } else {
          out[op] = encryptDataInput(targetModel, payload);
        }
      } else {
        out[op] = payload;
      }
    } else if (op === "updateMany") {
      if (Array.isArray(payload)) {
        out[op] = payload.map((item) =>
          isPlainObject(item)
            ? {
                ...item,
                ...(item.where ? { where: encryptWhereInput(targetModel, item.where) } : {}),
                ...(item.data ? { data: encryptDataInput(targetModel, item.data) } : {}),
              }
            : item
        );
      } else if (isPlainObject(payload)) {
        out[op] = {
          ...payload,
          ...(payload.where ? { where: encryptWhereInput(targetModel, payload.where) } : {}),
          ...(payload.data ? { data: encryptDataInput(targetModel, payload.data) } : {}),
        };
      } else {
        out[op] = payload;
      }
    } else if (op === "upsert") {
      const transformUpsertItem = (item: unknown) =>
        isPlainObject(item)
          ? {
              ...item,
              ...(item.where ? { where: encryptWhereInput(targetModel, item.where) } : {}),
              ...(item.create ? { create: encryptDataInput(targetModel, item.create) } : {}),
              ...(item.update ? { update: encryptDataInput(targetModel, item.update) } : {}),
            }
          : item;
      out[op] = Array.isArray(payload) ? payload.map(transformUpsertItem) : transformUpsertItem(payload);
    } else if (op === "connect" || op === "disconnect" || op === "delete" || op === "deleteMany") {
      out[op] = Array.isArray(payload)
        ? payload.map((item) => encryptWhereInput(targetModel, item))
        : encryptWhereInput(targetModel, payload);
    } else if (op === "connectOrCreate") {
      const transformCoc = (item: unknown) =>
        isPlainObject(item)
          ? {
              ...item,
              ...(item.where ? { where: encryptWhereInput(targetModel, item.where) } : {}),
              ...(item.create ? { create: encryptDataInput(targetModel, item.create) } : {}),
            }
          : item;
      out[op] = Array.isArray(payload) ? payload.map(transformCoc) : transformCoc(payload);
    } else {
      out[op] = payload;
    }
  }
  return out;
}

export function encryptDataInput(model: string, data: unknown): unknown {
  if (!isPlainObject(data)) return data;

  const fields = MODEL_ENCRYPTION_MAP[model];
  const relations = MODEL_RELATIONS_MAP[model];

  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    const mode = fields?.[key];
    if (mode) {
      if (mode !== "json" && isPlainObject(value) && "set" in value && Object.keys(value).length === 1) {
        out[key] = {
          set: encryptFieldValue(model, key, mode, value.set),
        };
      } else {
        out[key] = encryptFieldValue(model, key, mode, value);
      }
      continue;
    }

    const targetModel = relations?.[key];
    if (targetModel && isPlainObject(value)) {
      out[key] = encryptNestedRelationWrite(targetModel, value);
      continue;
    }

    out[key] = value;
  }

  return out;
}

export function decryptModelResult(model: string, result: unknown): unknown {
  if (result === null || result === undefined) return result;

  if (Array.isArray(result)) {
    return result.map((item) => decryptModelResult(model, item));
  }

  if (!isPlainObject(result)) return result;

  const fields = MODEL_ENCRYPTION_MAP[model];
  const relations = MODEL_RELATIONS_MAP[model];

  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(result)) {
    const mode = fields?.[key];
    if (mode) {
      out[key] = decryptFieldValue(mode, value);
      continue;
    }

    const targetModel = relations?.[key];
    if (targetModel && value !== null && value !== undefined) {
      out[key] = decryptModelResult(targetModel, value);
      continue;
    }

    out[key] = value;
  }

  return out;
}

function transformIncludeOrSelectWhere(model: string, container: unknown): unknown {
  if (!isPlainObject(container)) return container;

  const relations = MODEL_RELATIONS_MAP[model];
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(container)) {
    const targetModel = relations?.[key];
    if (targetModel && isPlainObject(value)) {
      const nextRel: Record<string, unknown> = { ...value };
      if (nextRel.where) {
        nextRel.where = encryptWhereInput(targetModel, nextRel.where);
      }
      if (nextRel.include) {
        nextRel.include = transformIncludeOrSelectWhere(targetModel, nextRel.include);
      }
      if (nextRel.select) {
        nextRel.select = transformIncludeOrSelectWhere(targetModel, nextRel.select);
      }
      out[key] = nextRel;
    } else {
      out[key] = value;
    }
  }

  return out;
}

/**
 * Envolve um PrismaClient com criptografia transparente em repouso (AES-256-GCM)
 * para todas as tabelas exceto `SupportMonitoringConfig`.
 */
export function createEncryptedPrismaClient(baseClient: PrismaClient) {
  return baseClient.$extends({
    name: "psi-full-db-encryption",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !(model in MODEL_ENCRYPTION_MAP)) {
            return query(args);
          }

          const nextArgs: Record<string, unknown> = isPlainObject(args) ? { ...args } : {};

          // 1. Criptografia de filtros `where` em campos determinísticos e relacionamentos
          if (nextArgs.where) {
            nextArgs.where = encryptWhereInput(model, nextArgs.where);
          }

          if (nextArgs.include) {
            nextArgs.include = transformIncludeOrSelectWhere(model, nextArgs.include);
          }

          if (nextArgs.select) {
            nextArgs.select = transformIncludeOrSelectWhere(model, nextArgs.select);
          }

          // 2. Criptografia de payloads de escrita
          const opName = operation as string;
          if (
            opName === "create" ||
            opName === "update" ||
            opName === "updateMany" ||
            opName === "updateManyAndReturn"
          ) {
            if (nextArgs.data) {
              nextArgs.data = encryptDataInput(model, nextArgs.data);
            }
          } else if (opName === "createMany" || opName === "createManyAndReturn") {
            if (Array.isArray(nextArgs.data)) {
              nextArgs.data = nextArgs.data.map((row) => encryptDataInput(model, row));
            } else if (nextArgs.data) {
              nextArgs.data = encryptDataInput(model, nextArgs.data);
            }
          } else if (opName === "upsert") {
            if (nextArgs.create) {
              nextArgs.create = encryptDataInput(model, nextArgs.create);
            }
            if (nextArgs.update) {
              nextArgs.update = encryptDataInput(model, nextArgs.update);
            }
          }

          const rawResult = await query(nextArgs);

          // 3. Descriptografia transparente dos resultados retornados
          if (
            operation === "count" ||
            operation === "aggregate" ||
            operation === "deleteMany" ||
            operation === "updateMany" ||
            operation === "createMany"
          ) {
            return rawResult;
          }

          if (operation === "groupBy") {
            return decryptModelResult(model, rawResult);
          }

          return decryptModelResult(model, rawResult);
        },
      },
    },
  });
}

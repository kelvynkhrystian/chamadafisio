const FAKE_PROVIDERS = new Set([
  "SIMULATED",
  "KAGENDA_DEFAULT",
  "KAGENDA_DIRECT",
  "MOCK",
  "CONSOLE",
  "ETHEREAL",
]);

const FAKE_EMAIL_DOMAINS = [
  "@localhost.test",
  "@psi.test",
  "@example.com",
  "@exemplo.com",
  "@test.local",
  "@fake.local",
];

export function isFakeOrSimulatedDeliveryLog(log: {
  simulated?: boolean | null;
  status?: string | null;
  provider?: string | null;
  recipient?: string | null;
  maskedRecipient?: string | null;
}): boolean {
  if (log.simulated) return true;

  const status = String(log.status || "").trim().toUpperCase();
  if (status === "SIMULATED") return true;

  const provider = String(log.provider || "").trim().toUpperCase();
  if (provider && FAKE_PROVIDERS.has(provider)) return true;

  const rec = String(log.recipient || "").trim().toLowerCase();
  const masked = String(log.maskedRecipient || "").trim().toLowerCase();
  for (const domain of FAKE_EMAIL_DOMAINS) {
    if (rec.endsWith(domain) || masked.endsWith(domain)) {
      return true;
    }
  }

  return false;
}

export function formatFriendlyProviderName(provider?: string | null, metadataProviderName?: string | null): string {
  if (metadataProviderName && metadataProviderName.trim()) {
    return metadataProviderName.trim();
  }
  const raw = String(provider || "").trim().toUpperCase();
  switch (raw) {
    case "EMAIL_GMAIL":
      return "Google / Gmail";
    case "EMAIL_BREVO":
      return "Brevo";
    case "EMAIL_MAILJET":
      return "Mailjet";
    case "EMAIL_RESEND":
      return "Resend";
    case "EMAIL_MAILGUN":
      return "Mailgun";
    case "EMAIL_CUSTOM_SMTP":
      return "Hostinger / SMTP Próprio";
    case "SMTP_CUSTOM":
      return "SMTP Personalizado";
    case "SMTP_DEFAULT":
      return "SMTP Padrão";
    case "TEXTBEE":
      return "TextBee (SMS)";
    case "META_CLOUD":
      return "WhatsApp Cloud API";
    case "OPENWA":
      return "OpenWA (WhatsApp)";
    default:
      return provider || "Sistema";
  }
}

export function parseDeliveryMetadata(metadataJson?: string | null): {
  subject: string | null;
  body: string | null;
  providerName: string | null;
} {
  if (!metadataJson) {
    return { subject: null, body: null, providerName: null };
  }
  try {
    const parsed = JSON.parse(metadataJson) as Record<string, unknown>;
    const subject =
      typeof parsed.subject === "string"
        ? parsed.subject
        : typeof parsed.title === "string"
        ? parsed.title
        : null;
    const body =
      typeof parsed.message === "string"
        ? parsed.message
        : typeof parsed.body === "string"
        ? parsed.body
        : typeof parsed.text === "string"
        ? parsed.text
        : null;
    const providerName =
      typeof parsed.providerName === "string" ? parsed.providerName : null;
    return { subject, body, providerName };
  } catch {
    return { subject: null, body: null, providerName: null };
  }
}

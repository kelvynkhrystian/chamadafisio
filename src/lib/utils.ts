import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formata centavos de Real (BRL cents) para string em formato moeda pt-BR (ex: R$ 150,00)
 */
export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

const DEFAULT_TIMEZONE = "America/Sao_Paulo";

function resolveSafeTimezone(timezone?: string | null): string {
  const candidate = timezone?.trim() || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * Formata data e hora para exibição em pt-BR com base no timezone do consultório
 */
export function formatDateTime(
  date: Date | string,
  timezone?: string | null,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: resolveSafeTimezone(timezone),
    dateStyle: options?.dateStyle ?? "short",
    timeStyle: options?.timeStyle ?? "short",
    ...options,
  }).format(d);
}

/**
 * Formata apenas a hora (HH:mm) no timezone do consultório
 */
export function formatTime(date: Date | string, timezone?: string | null): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: resolveSafeTimezone(timezone),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

/**
 * Formata apenas a data (DD/MM/AAAA) no timezone do consultório
 */
export function formatDate(date: Date | string, timezone?: string | null): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: resolveSafeTimezone(timezone),
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/**
 * Retorna o nome do dia da semana em pt-BR (ex: "Segunda-feira")
 */
export function getDayOfWeekName(dayIndex: number): string {
  const days = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
  ];
  return days[dayIndex] ?? "";
}

/**
 * Mascara segura de CPF: 123.***.***-00
 */
export function maskCPF(cpf?: string | null): string {
  if (!cpf) return "";
  const cleaned = cpf.replace(/\D/g, "");
  if (cleaned.length !== 11) return cpf;
  return `${cleaned.slice(0, 3)}.***.***-${cleaned.slice(9)}`;
}

/**
 * Retorna a data no formato YYYY-MM-DD no fuso horário do consultório (padrão America/Sao_Paulo).
 */
export function toLocalDateString(
  dateInput?: Date | string | null,
  timezone?: string | null
): string {
  const d = dateInput
    ? typeof dateInput === "string"
      ? new Date(dateInput)
      : dateInput
    : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: resolveSafeTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Converte data (YYYY-MM-DD) e hora (HH:mm) do fuso horário informado para um objeto Date UTC exato.
 */
export function zonedTimeToUtc(
  dateStr: string,
  timeStr: string,
  timezone?: string | null
): Date {
  const safeTz = resolveSafeTimezone(timezone);
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = timeStr.split(":").map(Number);
  const naive = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  });

  const getOffset = (d: Date): number => {
    const parts = formatter.formatToParts(d);
    const p: Record<string, string> = {};
    for (const part of parts) p[part.type] = part.value;
    const formattedDate = new Date(
      Date.UTC(
        parseInt(p.year, 10),
        parseInt(p.month, 10) - 1,
        parseInt(p.day, 10),
        parseInt(p.hour === "24" ? "0" : p.hour, 10),
        parseInt(p.minute, 10),
        parseInt(p.second, 10)
      )
    );
    return formattedDate.getTime() - d.getTime();
  };

  const offset = getOffset(naive);
  const targetUtc = new Date(naive.getTime() - offset);
  const offset2 = getOffset(targetUtc);
  return new Date(naive.getTime() - offset2);
}

/**
 * Converte um timestamp UTC para componentes de data e hora no fuso horário do consultório.
 */
export function utcToZonedTime(
  date: Date | string,
  timezone?: string | null
): { dateStr: string; timeStr: string } {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return { dateStr: "", timeStr: "" };
  return {
    dateStr: toLocalDateString(d, timezone),
    timeStr: formatTime(d, timezone),
  };
}

/**
 * Normaliza qualquer URL de sala de teleconsulta para uso interno no navegador (`/consulta-virtual/<token>`),
 * evitando que links salvos em `localhost:3000` (ex: após restaurar backup ou mudar domínio) quebrem em produção.
 * Mantém intactas URLs externas legítimas (ex: Google Meet direto).
 */
export function resolveMeetingEntryHref(
  rawUrl: string | null | undefined,
  psiEntryToken?: string | null
): string | null {
  if (psiEntryToken && psiEntryToken.trim()) {
    return `/consulta-virtual/${psiEntryToken.trim()}`;
  }
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/\/consulta-virtual\/([^/?#]+)/i);
  if (match && match[1]) {
    return `/consulta-virtual/${match[1]}`;
  }
  return trimmed;
}

/**
 * Converte qualquer URL de sala de teleconsulta em URL absoluta usando o domínio oficial atual (`APP_URL`),
 * garantindo que lembretes por E-mail, WhatsApp e SMS nunca enviem `localhost:3000` em produção.
 */
export function resolveAbsoluteMeetingUrl(
  rawUrl: string | null | undefined,
  baseUrl?: string | null,
  psiEntryToken?: string | null
): string {
  const relative = resolveMeetingEntryHref(rawUrl, psiEntryToken);
  if (!relative) return "";
  if (/^https?:\/\//i.test(relative)) {
    return relative;
  }
  const cleanBase = (
    baseUrl ||
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  )
    .trim()
    .replace(/\/+$/, "");
  return `${cleanBase}${relative.startsWith("/") ? relative : `/${relative}`}`;
}

/**
 * Converte uma string monetária em Real (ex: "1.200,50", "180,00", "180.50", "R$ 250")
 * para centavos inteiros (`Int`). Retorna `null` se o valor for vazio ou inválido.
 */
export function parseBrlToCents(raw: string): number | null {
  const cleaned = String(raw || "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .replace(/[^\d.,-]/g, "");

  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    // Ex: "1.200,50" -> vírgula é separador decimal; pontos são milhar
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  } else if (hasDot) {
    // Se houver múltiplos pontos (ex: "1.000.000") ou 3 dígitos após o ponto (ex: "1.200"), trata como milhar
    const parts = cleaned.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, "");
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

// Re-exporta helpers centralizados de tradução e localização pt-BR
export * from "./translations";


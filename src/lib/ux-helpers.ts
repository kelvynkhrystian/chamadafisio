/**
 * Helpers de UX centrados nas Leis de Postel, Tesler, Zeigarnik/Parkinson e Regra do Pico-Fim.
 */

/**
 * Lei de Postel: aceita números colados em qualquer formato brasileiro ou internacional
 * (ex: "+55 (11) 99999-9999", "5511999999999", "011 99999-9999", "11999999999")
 * removendo o DDI +55 ou zero de operadora sem truncar os últimos dígitos.
 */
export function normalizeBrazilianPhoneInput(rawValue: string): string {
  let digits = (rawValue || "").replace(/\D/g, "");

  // Remove prefixo internacional DDI Brasil (+55 / 55) quando colado com DDD + número (12 ou 13 dígitos)
  if (digits.length >= 12 && digits.startsWith("55")) {
    digits = digits.slice(2);
  }

  // Remove zero à esquerda de discagem interurbana (ex: 011999999999 -> 11999999999)
  if (digits.length === 12 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  digits = digits.slice(0, 11);

  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/**
 * Lei de Postel: normaliza CPF colado com espaços, pontos, traços ou texto extra.
 */
export function normalizeCpfInput(rawValue: string): string {
  const digits = (rawValue || "").replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
  isValidMinLength: boolean;
}

/**
 * Feedback instantâneo de força de senha durante a digitação (Limiar de Doherty + Postel).
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = password || "";
  const isValidMinLength = value.length >= 8;

  if (!value) {
    return {
      score: 0,
      label: "",
      barClass: "bg-slate-200",
      textClass: "text-slate-500",
      isValidMinLength: false,
    };
  }

  let points = 0;
  if (value.length >= 8) points += 1;
  if (value.length >= 12) points += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) points += 1;
  if (/\d/.test(value)) points += 1;
  if (/[^A-Za-z0-9]/.test(value)) points += 1;

  if (!isValidMinLength || points <= 1) {
    return {
      score: 1,
      label: "Fraca (mínimo 8 caracteres)",
      barClass: "bg-rose-500",
      textClass: "text-rose-600",
      isValidMinLength,
    };
  }
  if (points === 2) {
    return {
      score: 2,
      label: "Razoável (adicione letras maiúsculas ou números)",
      barClass: "bg-amber-500",
      textClass: "text-amber-700",
      isValidMinLength,
    };
  }
  if (points === 3) {
    return {
      score: 3,
      label: "Boa",
      barClass: "bg-emerald-500",
      textClass: "text-emerald-700",
      isValidMinLength,
    };
  }
  return {
    score: 4,
    label: "Forte",
    barClass: "bg-emerald-600",
    textClass: "text-emerald-700",
    isValidMinLength,
  };
}

/**
 * Formata tempo restante de uma reserva temporária em MM:SS (Zeigarnik + Parkinson).
 */
export function formatCountdown(msRemaining: number): string {
  const safeSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export interface CalendarEventParams {
  title: string;
  description?: string;
  location?: string;
  startAtIso: string;
  endAtIso: string;
}

function formatIsoToIcsUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return (text || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Regra do Pico-Fim: gera link direto de 1 clique para Google Calendar.
 */
export function buildGoogleCalendarUrl(params: CalendarEventParams): string {
  const startUtc = formatIsoToIcsUtc(params.startAtIso);
  const endUtc = formatIsoToIcsUtc(params.endAtIso);
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: params.title,
    dates: `${startUtc}/${endUtc}`,
  });
  if (params.description) query.set("details", params.description);
  if (params.location) query.set("location", params.location);
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

/**
 * Regra do Pico-Fim: gera arquivo RFC 5545 (.ics) compatível com Apple Calendar, Outlook e Android.
 */
export function buildAppointmentIcsContent(params: CalendarEventParams): string {
  const dtStamp = formatIsoToIcsUtc(new Date().toISOString());
  const dtStart = formatIsoToIcsUtc(params.startAtIso);
  const dtEnd = formatIsoToIcsUtc(params.endAtIso);
  const uid = `psi-${dtStart}-${Math.random().toString(36).slice(2, 10)}@agendapsi`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PSI Consultorio//Agendamento//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
  ];

  if (params.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(params.description)}`);
  }
  if (params.location) {
    lines.push(`LOCATION:${escapeIcsText(params.location)}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadIcsFile(filename: string, content: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

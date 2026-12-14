import type { NextRequest } from "next/server";

function isLocalhostOrigin(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host === "0.0.0.0"
    );
  } catch {
    return false;
  }
}

function normalizeOrigin(raw?: string | null): string | null {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.origin;
  } catch {
    return null;
  }
}

/**
 * Resolve a origem pública real (https://dominio.com.br) a partir de headers de proxy reverso
 * (`x-forwarded-host`, `x-forwarded-proto`, `host`), `APP_URL`/`NEXT_PUBLIC_APP_URL` e `req.nextUrl.origin`.
 *
 * Evita que links de webhook, retorno de pagamento, OAuth e redefinição de senha vazem
 * `http://localhost:3000` em ambientes atrás de proxy reverso (ex.: Hostinger / Nginx / LiteSpeed).
 */
export function resolvePublicOrigin(req?: NextRequest | null): string {
  // 1. Headers de proxy reverso (sempre refletem o domínio real que o cliente acessou)
  if (req) {
    const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const rawHost = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim() || "";
    if (rawHost) {
      const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
      const proto =
        forwardedProto ||
        (req.nextUrl?.protocol ? req.nextUrl.protocol.replace(/:$/, "") : "https");
      const candidate = normalizeOrigin(`${proto}://${rawHost}`);
      if (candidate && !isLocalhostOrigin(candidate)) {
        return candidate;
      }
    }
  }

  // 2. Variáveis de ambiente explícitas (se não apontarem para localhost)
  const envOrigin =
    normalizeOrigin(process.env.APP_URL) ||
    normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (envOrigin && !isLocalhostOrigin(envOrigin)) {
    return envOrigin;
  }

  // 3. Origem da requisição (quando não localhost)
  const reqOrigin = req ? normalizeOrigin(req.nextUrl?.origin) : null;
  if (reqOrigin && !isLocalhostOrigin(reqOrigin)) {
    return reqOrigin;
  }

  // 4. Fallback em desenvolvimento local
  return envOrigin || reqOrigin || "http://localhost:3000";
}

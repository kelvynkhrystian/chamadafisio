import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, signScopedToken } from "@/lib/auth";
import { getGoogleOAuthUrl, resolveGoogleRedirectUri } from "@/lib/google-calendar";
import { resolvePublicOrigin } from "@/lib/public-origin";

export async function GET(req: NextRequest) {
  try {
    const session = await requireAdmin();

    const settings = await prisma.systemSettings.findFirst();
    const clientId = settings?.googleMeetClientId || process.env.GOOGLE_CLIENT_ID;
    const clientSecret = settings?.googleMeetClientSecret || process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        {
          error:
            "Client ID e Client Secret do Google OAuth são obrigatórios. Salve as credenciais nas configurações antes de conectar.",
        },
        { status: 400 }
      );
    }

    const redirectUri = resolveGoogleRedirectUri(resolvePublicOrigin(req));

    // State CSRF assinado criptograficamente (validade 10 min, isolado por propósito)
    const nonce = crypto.randomBytes(16).toString("hex");
    const state = await signScopedToken(
      { adminId: session.userId, nonce },
      "google_oauth_state",
      "10m"
    );

    const authUrl = getGoogleOAuthUrl({
      clientId,
      redirectUri,
      state,
    });

    const isJson = req.headers.get("accept")?.includes("application/json");
    if (isJson) {
      return NextResponse.json({ authUrl, redirectUri });
    }

    return NextResponse.redirect(authUrl);
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao gerar URL de autorização Google:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, verifyScopedToken } from "@/lib/auth";
import {
  exchangeGoogleCode,
  resolveGoogleAppOrigin,
  resolveGoogleRedirectUri,
} from "@/lib/google-calendar";
import { resolvePublicOrigin } from "@/lib/public-origin";

export async function GET(req: NextRequest) {
  const publicOrigin = resolvePublicOrigin(req);
  const appOrigin = resolveGoogleAppOrigin(publicOrigin);
  const redirectBase = `${appOrigin}/admin/integracoes?tab=consultas`;

  try {
    // 1. Garante que o callback seja concluído exclusivamente pelo ADMIN autenticado
    let session;
    try {
      session = await requireAdmin();
    } catch {
      return NextResponse.redirect(
        `${appOrigin}/login?error=${encodeURIComponent(
          "Faça login como administrador para concluir a conexão com o Google."
        )}`
      );
    }

    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const error = searchParams.get("error");
    const state = searchParams.get("state");

    if (error) {
      console.warn("[Google OAuth Callback] Erro retornado pelo Google:", error);
      return NextResponse.redirect(
        `${redirectBase}&error=${encodeURIComponent(
          "Autorização cancelada ou negada no Google."
        )}`
      );
    }

    if (!code || !state) {
      return NextResponse.redirect(
        `${redirectBase}&error=${encodeURIComponent(
          "Parâmetros de autorização inválidos ou ausentes no retorno do Google."
        )}`
      );
    }

    // 2. Validação anti-CSRF criptográfica do parâmetro state
    const verifiedState = await verifyScopedToken<{ adminId?: unknown }>(
      state,
      "google_oauth_state"
    );
    if (!verifiedState || verifiedState.adminId !== session.userId) {
      return NextResponse.redirect(
        `${redirectBase}&error=${encodeURIComponent(
          "Validação de segurança (state OAuth) expirada ou inválida. Inicie a conexão novamente."
        )}`
      );
    }

    const settings = await prisma.systemSettings.findFirst();
    const clientId = settings?.googleMeetClientId || process.env.GOOGLE_CLIENT_ID;
    const clientSecret = settings?.googleMeetClientSecret || process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.redirect(
        `${redirectBase}&error=${encodeURIComponent(
          "Configurações de Client ID ou Client Secret ausentes no sistema."
        )}`
      );
    }

    const redirectUri = resolveGoogleRedirectUri(publicOrigin);

    // 3. Troca o código pelo token
    const tokenData = await exchangeGoogleCode({
      code,
      clientId,
      clientSecret,
      redirectUri,
    });

    const effectiveRefreshToken =
      tokenData.refreshToken || settings?.googleMeetRefreshToken || null;

    if (!effectiveRefreshToken) {
      return NextResponse.redirect(
        `${redirectBase}&error=${encodeURIComponent(
          "O Google não retornou um Refresh Token permanente. Revogue o acesso do aplicativo na sua conta Google (myaccount.google.com/permissions) e conecte novamente."
        )}`
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + tokenData.expiresIn * 1000);

    // 4. Salva as credenciais OAuth e status da conta
    await prisma.systemSettings.upsert({
      where: { id: "default" },
      update: {
        googleMeetRefreshToken: effectiveRefreshToken,
        googleMeetAccessToken: tokenData.accessToken,
        googleMeetTokenExpiresAt: expiresAt,
        googleMeetAccountEmail: tokenData.email,
        googleMeetConnectedAt: now,
        googleMeetStatus: "CONNECTED",
      },
      create: {
        id: "default",
        googleMeetRefreshToken: effectiveRefreshToken,
        googleMeetAccessToken: tokenData.accessToken,
        googleMeetTokenExpiresAt: expiresAt,
        googleMeetAccountEmail: tokenData.email,
        googleMeetConnectedAt: now,
        googleMeetStatus: "CONNECTED",
      },
    });

    // 5. Registra auditoria
    await prisma.auditLog.create({
      data: {
        userId: session.userId,
        userRole: "ADMIN",
        action: "GOOGLE_MEET_CONNECTED",
        resource: "SystemSettings",
        resourceId: "default",
        details: `Conta Google ${tokenData.email} autorizada para geração de links Google Meet via Google Calendar API.`,
        ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1",
      },
    });

    return NextResponse.redirect(`${redirectBase}&google_connected=1`);
  } catch (err: unknown) {
    console.error("[Google OAuth Callback Error]", err);
    const msg =
      err instanceof Error
        ? err.message
        : "Erro interno durante a autenticação com o Google.";
    return NextResponse.redirect(`${redirectBase}&error=${encodeURIComponent(msg)}`);
  }
}

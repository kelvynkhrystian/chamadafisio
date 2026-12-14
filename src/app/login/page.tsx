"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { PublicFlowMotion } from "@/components/minisite/public-flow-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { BookingHeader } from "@/components/booking/booking-header";
import { CHAMADA_FISIO, publicBrandName } from "@/lib/mariana-brand";
import {
  LogIn,
  UserCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
} from "pulsoicon-react";

export const dynamic = "force-dynamic";

interface SiteSettingsData {
  clinicName?: string;
  logoUrl?: string | null;
  logoHorizontalUrl?: string | null;
  showLocation?: boolean;
  themeName?: string;
  primaryColor?: string;
  whatsappNumber?: string;
}

interface ProfileData {
  fullName?: string;
  displayName?: string;
  title?: string;
  crpCrm?: string | null;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromParam = searchParams.get("from");

  // Dados dinâmicos do consultório e do profissional
  const [site, setSite] = useState<SiteSettingsData | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [sectionsConfig, setSectionsConfig] = useState<any>(null);

  // Estados do formulário
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Etapa 2: Autenticação em Dois Fatores (2FA — Admin)
  const [twoFactorChallengeToken, setTwoFactorChallengeToken] = useState<string | null>(null);
  const [twoFactorEmail, setTwoFactorEmail] = useState<string>("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);

  // Carrega configurações de identidade visual e dados do profissional
  useEffect(() => {
    let active = true;

    // 0. Se for instalação nova (banco zerado sem admin), direciona para o setup inicial
    fetch("/api/setup", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((setupData) => {
        if (active && setupData?.needsSetup) {
          router.replace("/setup");
        }
      })
      .catch(() => {});

    // 1. Configurações de branding e tema do site
    fetch("/api/site/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const siteData = data.site || data;
        setSite(siteData);
        if (data.profile) setProfile(data.profile);
        if (data.sectionsConfig) {
          try {
            setSectionsConfig(
              typeof data.sectionsConfig === "string"
                ? JSON.parse(data.sectionsConfig)
                : data.sectionsConfig
            );
          } catch {
            setSectionsConfig(null);
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Navegação segura do botão Voltar
  const handleBack = () => {
    if (fromParam === "agendar") {
      router.push("/agendar");
    } else {
      router.push("/");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Falha ao realizar login. Verifique seus dados.");
        setIsLoading(false);
        return;
      }

      if (data.requiresTwoFactor && data.challengeToken) {
        setTwoFactorChallengeToken(data.challengeToken);
        setTwoFactorEmail(data.email || email.trim().toLowerCase());
        setTwoFactorCode("");
        setUseRecoveryMode(false);
        setIsLoading(false);
        return;
      }

      if (fromParam === "agendar") {
        router.push("/agendar");
      } else {
        router.push(data.redirectTo || "/");
      }
      router.refresh();
    } catch {
      setError("Erro de conexão com o servidor. Tente novamente.");
      setIsLoading(false);
    }
  };

  const handleSubmitTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorChallengeToken) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeToken: twoFactorChallengeToken,
          code: twoFactorCode.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Código de verificação inválido.");
        if (data.expiredChallenge) {
          setTwoFactorChallengeToken(null);
          setTwoFactorCode("");
        }
        setIsLoading(false);
        return;
      }

      router.push(data.redirectTo || "/admin");
      router.refresh();
    } catch {
      setError("Erro de conexão ao validar o código 2FA.");
      setIsLoading(false);
    }
  };

  const registerHref = fromParam ? `/cadastro?from=${fromParam}` : "/cadastro";
  const recoverPasswordHref = fromParam
    ? `/recuperar-senha?from=${fromParam}`
    : "/recuperar-senha";

  const brandName =
    publicBrandName(site?.clinicName) || publicBrandName(profile?.displayName) || publicBrandName(profile?.fullName) || CHAMADA_FISIO;

  return (
    <div
      data-theme="light"
      className="public-flow-root min-h-screen flex flex-col justify-between public-floral-background text-slate-900 selection:bg-[var(--primary)] selection:text-white relative overflow-x-hidden"
    >
      <PublicFlowMotion />
      {/* 1. Header Oficial Dedicado e Minimalista */}
      <BookingHeader
        siteLayout
        logoHorizontalUrl={site?.logoHorizontalUrl}
        logoUrl={site?.logoUrl}
        clinicName={brandName}
        professionalName={profile?.displayName || profile?.fullName}
        crpCrm={profile?.crpCrm}
        shouldShowLocation={site?.showLocation}
        visibleSections={{
          atendimentos: sectionsConfig?.atendimentos?.isVisible,
          diferenciais: sectionsConfig?.diferenciais?.isVisible !== false && (sectionsConfig?.diferenciais?.items?.length ?? 1) > 0,
          comoFunciona: sectionsConfig?.comoFunciona?.isVisible,
        }}
        onBack={handleBack}
      />

      {/* 2. Conteúdo Principal Centralizado */}
      <main className="flex-1 flex items-center justify-center px-4 pt-20 sm:pt-28 pb-8 sm:pb-12">
        <div className="w-full md:max-w-md mx-auto my-auto">
          <div data-flow-reveal className="bg-white border border-slate-200/90 rounded-3xl shadow-sm p-6 sm:p-8 space-y-6">
            {/* Cabeçalho do Card */}
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--primary)]/10 flex items-center justify-center text-[var(--primary)] mb-2 shadow-xs">
                {twoFactorChallengeToken ? (
                  <KeyRound className="h-6 w-6" />
                ) : (
                  <ShieldCheck className="h-6 w-6" />
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                {twoFactorChallengeToken ? "Verificação em Dois Fatores" : "Acesse sua Conta"}
              </h1>
              <p className="text-[13px] sm:text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
                {twoFactorChallengeToken
                  ? useRecoveryMode
                    ? `Digite um dos códigos de recuperação salvos para ${twoFactorEmail}`
                    : `Digite o código de 6 dígitos do aplicativo autenticador para ${twoFactorEmail}`
                  : "Área de acesso seguro para pacientes e profissional de saúde"}
              </p>
            </div>

            {/* Alerta de Erro */}
            {error && (
              <Alert variant="destructive" className="flex items-center gap-2 text-xs py-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </Alert>
            )}

            {/* Formulário de Login ou Verificação 2FA */}
            {twoFactorChallengeToken ? (
              <form onSubmit={handleSubmitTwoFactor} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 text-center">
                    {useRecoveryMode ? "Código de Recuperação (XXXX-XXXX)" : "Código do Aplicativo (6 dígitos)"}
                  </label>
                  <Input
                    type="text"
                    inputMode={useRecoveryMode ? "text" : "numeric"}
                    autoComplete="one-time-code"
                    autoFocus
                    required
                    placeholder={useRecoveryMode ? "ABCD-EFGH" : "000 000"}
                    maxLength={useRecoveryMode ? 16 : 8}
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value)}
                    className="h-12 rounded-xl text-center font-mono text-base tracking-[0.25em] tabular-nums"
                  />
                </div>

                <Button
                  type="submit"
                  isLoading={isLoading}
                  className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs"
                  style={{
                    backgroundColor: "var(--button-bg, var(--primary))",
                    color: "var(--button-fg, #ffffff)",
                  }}
                >
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Verificar e Entrar
                </Button>

                <div className="flex flex-col items-center gap-2 pt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setUseRecoveryMode((prev) => !prev);
                      setTwoFactorCode("");
                      setError(null);
                    }}
                    className="text-[var(--primary)] font-semibold hover:underline cursor-pointer"
                  >
                    {useRecoveryMode
                      ? "Voltar para código de 6 dígitos do aplicativo"
                      : "Perdeu o celular? Usar código de recuperação"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTwoFactorChallengeToken(null);
                      setTwoFactorCode("");
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar para e-mail e senha</span>
                  </button>
                </div>
              </form>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  E-mail
                </label>
                <div className="relative">
                  <Input
                    type="email"
                    required
                    placeholder="seu.email@exemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 rounded-xl text-xs pl-9"
                    autoComplete="email"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Senha
                  </label>
                  <Link
                    href={recoverPasswordHref}
                    className="inline-flex items-center py-2 -my-1.5 text-xs text-[var(--primary)] font-semibold hover:underline"
                  >
                    Esqueceu sua senha?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 rounded-xl text-sm pl-9 pr-11"
                    autoComplete="current-password"
                  />
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3.5 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-0.5 top-0.5 h-10 w-10 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100/70 transition-colors cursor-pointer"
                    aria-label={showPassword ? "Ocultar senha" : "Exibir senha"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                isLoading={isLoading}
                className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs mt-2"
                style={{
                  backgroundColor: "var(--button-bg, var(--primary))",
                  color: "var(--button-fg, #ffffff)",
                }}
              >
                <LogIn className="h-4 w-4 mr-2" />
                Entrar no Sistema
              </Button>
            </form>
            )}

            {/* Separador Visual */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2.5 text-slate-600 font-semibold tracking-wide">
                  Primeira vez aqui?
                </span>
              </div>
            </div>

            {/* Ação Secundária: Cadastro de Paciente */}
            <div>
              <Link
                href={registerHref}
                className="public-action inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--public-accent-border)] text-xs font-semibold text-[var(--primary-text,var(--primary))] transition-colors hover:bg-[var(--public-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] sm:text-sm"
              >
                <UserCheck className="size-4" aria-hidden="true" />
                Criar Cadastro de Paciente
              </Link>
            </div>
          </div>

          <p className="text-center text-xs text-slate-600 mt-6">
            Ambiente em conformidade com as diretrizes do CFP e LGPD.
          </p>
        </div>
      </main>

      {/* 3. Rodapé Oficial */}
      <footer className="py-5 px-4 text-center border-t border-slate-200/60 bg-white/40">
        <p className="text-xs text-slate-600">
          &copy; {new Date().getFullYear()} {brandName}. Todos os direitos reservados.
        </p>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center public-floral-background">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--primary)] border-t-transparent animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}

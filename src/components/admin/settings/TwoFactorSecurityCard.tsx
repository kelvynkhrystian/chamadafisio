"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { formatDate } from "@/lib/utils";
import {
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Lock,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
} from "pulsoicon-react";

interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
  accountEmail: string;
}

interface PendingSetup {
  setupToken: string;
  manualKey: string;
  qrCodeDataUrl: string;
  issuer: string;
  accountEmail: string;
}

export function TwoFactorSecurityCard() {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Fluxo de ativação (setup)
  const [pendingSetup, setPendingSetup] = useState<PendingSetup | null>(null);
  const [isStartingSetup, setIsStartingSetup] = useState(false);
  const [verifyCode, setVerifyCode] = useState("");
  const [isVerifyingEnable, setIsVerifyingEnable] = useState(false);
  const [copiedManualKey, setCopiedManualKey] = useState(false);

  // Códigos de recuperação exibidos uma única vez
  const [freshRecoveryCodes, setFreshRecoveryCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

  // Regenerar códigos
  const [showRegenerateForm, setShowRegenerateForm] = useState(false);
  const [regenerateCode, setRegenerateCode] = useState("");
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Desativar 2FA
  const [showDisableForm, setShowDisableForm] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [showDisablePassword, setShowDisablePassword] = useState(false);
  const [disableCode, setDisableCode] = useState("");
  const [isDisabling, setIsDisabling] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const loadStatus = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/admin/security/2fa", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setStatus({
          enabled: Boolean(data.enabled),
          enabledAt: data.enabledAt || null,
          recoveryCodesRemaining: Number(data.recoveryCodesRemaining || 0),
          accountEmail: data.accountEmail || "",
        });
      }
    } catch {
      // Silencioso no load inicial
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleStartSetup = async () => {
    setIsStartingSetup(true);
    setFeedback(null);
    setFreshRecoveryCodes(null);
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setup" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Não foi possível iniciar o 2FA." });
        return;
      }
      setPendingSetup({
        setupToken: data.setupToken,
        manualKey: data.manualKey,
        qrCodeDataUrl: data.qrCodeDataUrl,
        issuer: data.issuer,
        accountEmail: data.accountEmail,
      });
      setVerifyCode("");
    } catch {
      setFeedback({ type: "error", text: "Erro de conexão ao gerar QR Code 2FA." });
    } finally {
      setIsStartingSetup(false);
    }
  };

  const handleVerifyEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingSetup) return;
    setIsVerifyingEnable(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify-enable",
          setupToken: pendingSetup.setupToken,
          code: verifyCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Código inválido." });
        return;
      }
      setPendingSetup(null);
      setVerifyCode("");
      setFreshRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : null);
      setStatus((prev) => ({
        enabled: true,
        enabledAt: data.enabledAt || new Date().toISOString(),
        recoveryCodesRemaining: Number(data.recoveryCodesRemaining || 8),
        accountEmail: prev?.accountEmail || "",
      }));
      setFeedback({
        type: "success",
        text: data.message || "Autenticação em Dois Fatores (2FA) ativada com sucesso!",
      });
    } catch {
      setFeedback({ type: "error", text: "Erro de comunicação ao ativar 2FA." });
    } finally {
      setIsVerifyingEnable(false);
    }
  };

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsRegenerating(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "regenerate-recovery-codes",
          code: regenerateCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Não foi possível gerar novos códigos." });
        return;
      }
      setFreshRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : null);
      setStatus((prev) =>
        prev
          ? { ...prev, recoveryCodesRemaining: Number(data.recoveryCodesRemaining || 8) }
          : prev
      );
      setRegenerateCode("");
      setShowRegenerateForm(false);
      setFeedback({
        type: "success",
        text: data.message || "Novos códigos de recuperação gerados.",
      });
    } catch {
      setFeedback({ type: "error", text: "Erro de comunicação ao regenerar códigos." });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleDisableTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsDisabling(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disable",
          currentPassword: disablePassword,
          code: disableCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Não foi possível desativar o 2FA." });
        return;
      }
      setStatus((prev) =>
        prev
          ? { ...prev, enabled: false, enabledAt: null, recoveryCodesRemaining: 0 }
          : { enabled: false, enabledAt: null, recoveryCodesRemaining: 0, accountEmail: "" }
      );
      setFreshRecoveryCodes(null);
      setShowDisableForm(false);
      setDisablePassword("");
      setDisableCode("");
      setFeedback({
        type: "success",
        text: data.message || "Autenticação em Dois Fatores (2FA) desativada.",
      });
    } catch {
      setFeedback({ type: "error", text: "Erro de comunicação ao desativar 2FA." });
    } finally {
      setIsDisabling(false);
    }
  };

  const handleCopyManualKey = () => {
    if (!pendingSetup) return;
    navigator.clipboard?.writeText(pendingSetup.manualKey.replace(/\s+/g, ""));
    setCopiedManualKey(true);
    setTimeout(() => setCopiedManualKey(false), 2000);
  };

  const handleCopyRecoveryCodes = () => {
    if (!freshRecoveryCodes) return;
    navigator.clipboard?.writeText(freshRecoveryCodes.join("\n"));
    setCopiedCodes(true);
    setTimeout(() => setCopiedCodes(false), 2000);
  };

  return (
    <Card className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] shadow-2xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
      <CardHeader className="pb-4 border-b border-[#E5E5E5] dark:border-[#262626]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <CardTitle className="text-base font-semibold">
                Autenticação em Dois Fatores (2FA — Conta Admin)
              </CardTitle>
              <CardDescription className="text-xs">
                Proteja o acesso ao painel clínico exigindo um código de 6 dígitos (Google Authenticator, Authy ou Microsoft Authenticator) além da senha.
              </CardDescription>
            </div>
          </div>

          {!isLoading && status && (
            <Badge variant={status.enabled ? "success" : "warning"} className="text-[11px] px-2.5 py-0.5">
              {status.enabled ? "2FA Ativo" : "Desativado"}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-5 space-y-4 text-xs">
        {feedback && (
          <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
            {feedback.text}
          </Alert>
        )}

        {isLoading ? (
          <div className="h-24 rounded-xl bg-[#E5E5E5]/70 dark:bg-[#141414] animate-pulse" />
        ) : (
          <>
            {/* CÓDIGOS DE RECUPERAÇÃO RECÉM-GERADOS (EXIBIDOS UMA ÚNICA VEZ) */}
            {freshRecoveryCodes && freshRecoveryCodes.length > 0 && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-amber-900 dark:text-amber-200">
                        Salve seus 8 Códigos de Recuperação agora
                      </p>
                      <p className="text-[11px] text-amber-800/85 dark:text-amber-300/80">
                        Eles são exibidos apenas uma vez. Cada código permite entrar caso você perca acesso ao celular.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyRecoveryCodes}
                    className="gap-1.5 text-xs shrink-0"
                  >
                    {copiedCodes ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCodes ? "Copiados" : "Copiar Todos"}</span>
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {freshRecoveryCodes.map((code) => (
                    <div
                      key={code}
                      className="px-3 py-2 rounded-lg bg-white dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#2C2C2C] font-mono text-xs font-semibold text-center text-[#171717] dark:text-[#F5F5F5] tabular-nums select-all"
                    >
                      {code}
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setFreshRecoveryCodes(null)}
                    className="text-xs"
                  >
                    Já salvei em local seguro
                  </Button>
                </div>
              </div>
            )}

            {/* ESTADO 1: 2FA DESATIVADO (SEM WIZARD ABERTO) */}
            {!status?.enabled && !pendingSetup && (
              <div className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-semibold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--primary)]" />
                    <span>Camada extra contra acesso indevido</span>
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] leading-relaxed max-w-xl">
                    O segredo TOTP e os códigos de recuperação ficam criptografados em repouso (AES-256-GCM) no banco de dados. Recomendado para proteger prontuários e dados LGPD.
                  </p>
                </div>

                <Button
                  type="button"
                  onClick={handleStartSetup}
                  isLoading={isStartingSetup}
                  className="gap-2 w-full sm:w-auto shrink-0 text-xs"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Configurar 2FA (QR Code)</span>
                </Button>
              </div>
            )}

            {/* ESTADO 2: WIZARD DE CONFIGURAÇÃO DO QR CODE */}
            {!status?.enabled && pendingSetup && (
              <div className="p-4 sm:p-5 rounded-xl bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#262626] space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-5 items-start">
                  <div className="flex flex-col items-center gap-2">
                    <div className="p-2.5 rounded-2xl bg-white border border-[#E5E5E5] shadow-xs">
                      <img
                        src={pendingSetup.qrCodeDataUrl}
                        alt="QR Code para aplicativo autenticador 2FA"
                        className="w-44 h-44 object-contain"
                      />
                    </div>
                    <span className="text-[11px] text-[#737373] dark:text-[#8E8E8E] text-center">
                      Escaneie com Google Authenticator, Authy ou 1Password
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1">
                      <p className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
                        1. Escaneie o QR Code ou digite a chave manual
                      </p>
                      <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                        Conta: <strong className="text-[#171717] dark:text-[#E5E5E5]">{pendingSetup.accountEmail}</strong>
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2E2E2E] font-mono text-xs text-[#171717] dark:text-[#F5F5F5] tracking-wider select-all break-all">
                          {pendingSetup.manualKey}
                        </code>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleCopyManualKey}
                          className="h-9 px-3 gap-1.5 text-xs shrink-0"
                        >
                          {copiedManualKey ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedManualKey ? "Copiado" : "Copiar"}</span>
                        </Button>
                      </div>
                    </div>

                    <form onSubmit={handleVerifyEnable} className="space-y-3 pt-2 border-t border-[#E5E5E5] dark:border-[#242424]">
                      <p className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
                        2. Digite o código de 6 dígitos gerado pelo aplicativo
                      </p>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                        <div className="flex-1 sm:max-w-[220px]">
                          <Input
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder="000 000"
                            maxLength={8}
                            value={verifyCode}
                            onChange={(e) => setVerifyCode(e.target.value)}
                            className="font-mono text-center tracking-[0.25em] text-sm tabular-nums dark:bg-[#1A1A1A]"
                            required
                          />
                        </div>
                        <Button
                          type="submit"
                          isLoading={isVerifyingEnable}
                          className="h-10 gap-2 text-xs"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Confirmar e Ativar 2FA</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            setPendingSetup(null);
                            setVerifyCode("");
                            setFeedback(null);
                          }}
                          className="h-10 text-xs"
                        >
                          Cancelar
                        </Button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* ESTADO 3: 2FA ATIVO */}
            {status?.enabled && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Proteção 2FA ativa para {status.accountEmail}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                      {status.enabledAt && <span>Ativado em {formatDate(status.enabledAt)}</span>}
                      <span>
                        Códigos de recuperação restantes:{" "}
                        <strong className="text-[#171717] dark:text-[#F5F5F5]">
                          {status.recoveryCodesRemaining}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowRegenerateForm((prev) => !prev);
                        setShowDisableForm(false);
                        setFeedback(null);
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Novos Códigos</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowDisableForm((prev) => !prev);
                        setShowRegenerateForm(false);
                        setFeedback(null);
                      }}
                      className="gap-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Desativar 2FA</span>
                    </Button>
                  </div>
                </div>

                {/* Formulário para Regenerar Códigos */}
                {showRegenerateForm && (
                  <form
                    onSubmit={handleRegenerateCodes}
                    className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-3"
                  >
                    <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      Gerar 8 novos códigos de recuperação (os anteriores serão invalidados)
                    </p>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                      <div className="flex-1 sm:max-w-[220px]">
                        <Input
                          label="Código atual do autenticador *"
                          type="text"
                          inputMode="numeric"
                          placeholder="000000"
                          maxLength={8}
                          value={regenerateCode}
                          onChange={(e) => setRegenerateCode(e.target.value)}
                          className="font-mono text-center tracking-[0.2em] tabular-nums"
                          required
                        />
                      </div>
                      <Button type="submit" isLoading={isRegenerating} className="h-10 text-xs">
                        Gerar Novos Códigos
                      </Button>
                    </div>
                  </form>
                )}

                {/* Formulário para Desativar 2FA (exige senha + código) */}
                {showDisableForm && (
                  <form
                    onSubmit={handleDisableTwoFactor}
                    className="p-4 rounded-xl bg-red-500/5 border border-red-500/20 space-y-3"
                  >
                    <p className="font-semibold text-red-700 dark:text-red-300">
                      Confirmar desativação do 2FA (exige senha atual e código 2FA)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="relative">
                        <Input
                          label="Senha Administrativa Atual *"
                          type={showDisablePassword ? "text" : "password"}
                          value={disablePassword}
                          onChange={(e) => setDisablePassword(e.target.value)}
                          placeholder="••••••••"
                          className="pr-10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowDisablePassword((p) => !p)}
                          className="absolute right-3 top-8 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                          aria-label={showDisablePassword ? "Ocultar senha" : "Exibir senha"}
                        >
                          {showDisablePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      <Input
                        label="Código 2FA ou Código de Recuperação *"
                        type="text"
                        value={disableCode}
                        onChange={(e) => setDisableCode(e.target.value)}
                        placeholder="000000 ou XXXX-XXXX"
                        className="font-mono tabular-nums"
                        required
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowDisableForm(false)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        variant="destructive"
                        size="sm"
                        isLoading={isDisabling}
                      >
                        Desativar 2FA
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

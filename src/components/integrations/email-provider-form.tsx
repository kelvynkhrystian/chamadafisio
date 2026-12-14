"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { EmailProviderEmblem } from "./email-providers-tab";
import {
  EMAIL_PROVIDERS_META,
  type EmailProviderDTO,
  type EmailProviderKey,
  type SmtpEncryptionType,
} from "@/lib/email/types";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
} from "pulsoicon-react";
import { cn } from "@/lib/utils";

interface EmailProviderConfigPageProps {
  providerKey: EmailProviderKey;
}

export function EmailProviderConfigPage({ providerKey }: EmailProviderConfigPageProps) {
  const meta = EMAIL_PROVIDERS_META[providerKey];

  const [provider, setProvider] = useState<EmailProviderDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTestingConn, setIsTestingConn] = useState(false);

  // Campos do formulário
  const [isEnabled, setIsEnabled] = useState(false);
  const [enforceDailyLimit, setEnforceDailyLimit] = useState(true);
  const [dailyLimit, setDailyLimit] = useState<string>(String(meta.defaultDailyLimit));
  const [priority, setPriority] = useState<string>(String(meta.defaultPriority));
  const [smtpHost, setSmtpHost] = useState(meta.defaultSmtpHost);
  const [smtpPort, setSmtpPort] = useState<string>(String(meta.defaultSmtpPort));
  const [smtpEncryption, setSmtpEncryption] = useState<SmtpEncryptionType>(
    meta.defaultSmtpEncryption
  );
  const [smtpUser, setSmtpUser] = useState(providerKey === "RESEND" ? "resend" : "");
  const [smtpPass, setSmtpPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [clearPassword, setClearPassword] = useState(false);
  const [senderEmail, setSenderEmail] = useState("");
  const [replyTo, setReplyTo] = useState("");


  // Feedbacks
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [testFeedback, setTestFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const hydrateFromDTO = useCallback((dto: EmailProviderDTO) => {
    setProvider(dto);
    setIsEnabled(dto.isEnabled);
    setEnforceDailyLimit(dto.enforceDailyLimit);
    setDailyLimit(String(dto.dailyLimit));
    setPriority(String(dto.priority));
    setSmtpHost(dto.smtpHost);
    setSmtpPort(String(dto.smtpPort));
    setSmtpEncryption(dto.smtpEncryption);
    setSmtpUser(dto.smtpUser);
    setSmtpPass("");
    setClearPassword(false);
    setSenderEmail(dto.senderEmail);
    setReplyTo(dto.replyTo);
  }, []);

  const fetchProvider = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch("/api/admin/integrations/email/providers", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Não foi possível carregar as configurações.");
      }
      const found = (data.providers as EmailProviderDTO[]).find(
        (p) => p.providerKey === providerKey
      );
      if (found) {
        hydrateFromDTO(found);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao carregar provedor.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [providerKey, hydrateFromDTO]);

  useEffect(() => {
    fetchProvider();
  }, [fetchProvider]);

  const handleSave = async (e?: React.FormEvent, extra?: { resetTodayCounter?: boolean }) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setFeedback(null);

    try {
      const parsedLimit = Math.max(1, Number(dailyLimit) || meta.defaultDailyLimit);
      const parsedPriority = Math.max(1, Number(priority) || meta.defaultPriority);
      const parsedPort = Number(smtpPort) || meta.defaultSmtpPort;

      const res = await fetch("/api/admin/integrations/email/providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerKey,
          isEnabled,
          enforceDailyLimit,
          dailyLimit: parsedLimit,
          priority: parsedPriority,
          smtpHost: smtpHost.trim(),
          smtpPort: parsedPort,
          smtpEncryption,
          smtpUser: smtpUser.trim(),
          smtpPass: smtpPass.trim() || undefined,
          clearPassword: clearPassword || undefined,
          senderEmail: senderEmail.trim(),
          replyTo: replyTo.trim(),
          resetTodayCounter: extra?.resetTodayCounter || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Não foi possível salvar as alterações.");
      }

      if (data.provider) {
        hydrateFromDTO(data.provider);
      }
      setFeedback({
        type: "success",
        text: extra?.resetTodayCounter
          ? `Contador diário de ${meta.name} zerado e configurações salvas!`
          : `Configurações de ${meta.name} salvas com sucesso!`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao salvar configurações.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerifyConnection = async () => {
    setIsTestingConn(true);
    setTestFeedback(null);

    try {
      const res = await fetch(`/api/admin/integrations/email/providers/${meta.slug}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          smtpHost: smtpHost.trim() || undefined,
          smtpPort: Number(smtpPort) || undefined,
          smtpEncryption,
          smtpUser: smtpUser.trim() || undefined,
          smtpPass: smtpPass.trim() || undefined,
          senderEmail: senderEmail.trim() || undefined,
          replyTo: replyTo.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (data.provider) {
        setProvider(data.provider);
      }

      if (!res.ok || !data.ok) {
        setTestFeedback({
          type: "error",
          text: data.message || data.error || "Falha ao validar a conexão SMTP.",
        });
      } else {
        setTestFeedback({
          type: "success",
          text: data.message || "Conexão validada com sucesso!",
        });
      }
    } catch {
      setTestFeedback({
        type: "error",
        text: "Erro de comunicação ao testar o provedor SMTP.",
      });
    } finally {
      setIsTestingConn(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-[#737373] dark:text-[#888888]">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-[var(--primary)]" />
        Carregando configurações de {meta.name}...
      </div>
    );
  }

  const sentToday = provider?.sentTodayCount ?? 0;
  const limitNum = Math.max(1, Number(dailyLimit) || meta.defaultDailyLimit);
  const pct = Math.min(100, Math.round((sentToday / limitNum) * 100));

  return (
    <div className="w-full space-y-6">
      {/* Navegação de Retorno */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Link
          href="/admin/integracoes?tab=email"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[var(--primary)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Integrações de E-mail</span>
        </Link>

        <a
          href={meta.portalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#E0E0E0] dark:border-[#333333] bg-white dark:bg-[#1A1A1A] text-[#171717] dark:text-[#F5F5F5] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors"
        >
          <span>{meta.portalButtonText}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Cabeçalho do Provedor */}
      <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-[#141414] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <EmailProviderEmblem providerKey={providerKey} size="lg" />
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                {meta.name}
              </h1>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                {meta.costBadge} • {meta.freeTierLabel}
              </span>
            </div>
            <p className="text-xs text-[#666666] dark:text-[#999999]">{meta.tagline}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center">
          <span className="text-xs font-semibold text-[#525252] dark:text-[#D4D4D4]">
            {isEnabled ? "Ativo no roteamento" : "Inativo"}
          </span>
          <ToggleSwitch
            checked={isEnabled}
            onChange={setIsEnabled}
            label={`Ativar ${meta.name}`}
          />
        </div>
      </div>

      {/* Guia Rápido em 3 Passos */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Mail className="h-4 w-4 text-[var(--primary)]" />
            <span>Como configurar {meta.name} em 3 passos</span>
          </CardTitle>
          <CardDescription className="text-xs">{meta.domainTip}</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <ol className="space-y-2 text-xs text-[#525252] dark:text-[#CCCCCC]">
            {meta.setupSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="h-5 w-5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {feedback && (
        <Alert variant={feedback.type === "error" ? "destructive" : "success"} className="text-xs">
          {feedback.text}
        </Alert>
      )}

      <form onSubmit={(e) => handleSave(e)} className="space-y-6">
        {/* Card 1: Controle de Limite Diário, Contador e Prioridade */}
        <Card>
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#262626]">
            <CardTitle className="text-sm">Limite Diário, Contador e Prioridade</CardTitle>
            <CardDescription className="text-xs">
              Defina quantos e-mails por dia este provedor pode enviar antes do roteador passar automaticamente para o próximo da fila.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-5">
            {/* Toggle Limite Diário */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#1A1A1A] p-4">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Ativar limite diário automático
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#888888]">
                  Quando ativado, ao atingir o limite abaixo o sistema alterna automaticamente para o próximo provedor ativo. Desative se quiser disparar sem trava de cota.
                </p>
              </div>
              <ToggleSwitch
                checked={enforceDailyLimit}
                onChange={setEnforceDailyLimit}
                label="Ativar limite diário"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                  Limite diário (e-mails/dia)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={100000}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  disabled={!enforceDailyLimit}
                />
                <p className="text-[11px] text-[#737373] dark:text-[#888888]">
                  Plano gratuito recomendado: {meta.defaultDailyLimit} e-mails/dia.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                  Prioridade na fila de roteamento
                </label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                />
                <p className="text-[11px] text-[#737373] dark:text-[#888888]">
                  Menor número é usado primeiro (ex: 10 = primeiro, 20 = segundo).
                </p>
              </div>
            </div>

            {/* Contador de Envios de Hoje */}
            <div className="rounded-xl border border-[#E5E5E5] dark:border-[#262626] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Contador de Envios Hoje (fuso São Paulo)
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#888888]">
                    Zerado automaticamente todos os dias à meia-noite (America/Sao_Paulo).
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                    {sentToday} / {enforceDailyLimit ? limitNum : "∞"}
                  </span>
                  {sentToday > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => handleSave(undefined, { resetTodayCounter: true })}
                      className="h-8 text-[11px] gap-1.5 rounded-lg"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Zerar hoje</span>
                    </Button>
                  )}
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-[#EAEAEA] dark:bg-[#262626] overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    enforceDailyLimit && sentToday >= limitNum ? "bg-amber-500" : "bg-emerald-500"
                  )}
                  style={{ width: `${enforceDailyLimit ? pct : Math.min(100, sentToday > 0 ? 25 : 0)}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Credenciais SMTP */}
        <Card>
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#262626]">
            <CardTitle className="text-sm">Servidor SMTP e Credenciais</CardTitle>
            <CardDescription className="text-xs">
              Os campos técnicos já vêm pré-preenchidos para {meta.name}. A senha/API Key é criptografada com AES-256-GCM antes de ser salva.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                  Host SMTP
                </label>
                <Input
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder={meta.defaultSmtpHost}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                    Porta
                  </label>
                  <Input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder={String(meta.defaultSmtpPort)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                    Segurança
                  </label>
                  <select
                    value={smtpEncryption}
                    onChange={(e) => setSmtpEncryption(e.target.value as SmtpEncryptionType)}
                    className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1A1A1A] px-3 text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                  >
                    <option value="TLS">TLS (587)</option>
                    <option value="SSL">SSL (465)</option>
                    <option value="NONE">Sem TLS</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                  {meta.smtpUserLabel}
                </label>
                <Input
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder={meta.smtpUserPlaceholder}
                  autoComplete="off"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                    {meta.smtpPassLabel}
                  </label>
                  {provider?.hasPassword && !clearPassword && (
                    <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      Salva ({provider.maskedPassword || "••••"})
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Input
                    type={showPass ? "text" : "password"}
                    value={smtpPass}
                    onChange={(e) => {
                      setSmtpPass(e.target.value);
                      if (clearPassword) setClearPassword(false);
                    }}
                    placeholder={
                      provider?.hasPassword && !clearPassword
                        ? "Deixe em branco para manter a senha atual"
                        : meta.smtpPassPlaceholder
                    }
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#171717] dark:hover:text-white p-1"
                    aria-label="Mostrar ou ocultar senha"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#F0F0F0] dark:border-[#242424]">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                  E-mail remetente (From)
                </label>
                <Input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder={meta.senderEmailPlaceholder}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#171717] dark:text-[#E5E5E5]">
                  Responder para (Reply-To)
                </label>
                <Input
                  type="email"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  placeholder="Opcional"
                />
              </div>
            </div>

            {/* Status atual do provedor */}
            {provider?.healthMessage && (
              <div
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2",
                  provider.healthStatus === "CONNECTED"
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300"
                )}
              >
                {provider.healthStatus === "CONNECTED" ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{provider.healthMessage}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card 3: Testar Conexão e Disparo Real */}
        <Card>
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#262626]">
            <CardTitle className="text-sm">Verificar conexão SMTP</CardTitle>
            <CardDescription className="text-xs">
              Confira a autenticação SMTP antes ou depois de salvar.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            {testFeedback && (
              <Alert
                variant={testFeedback.type === "error" ? "destructive" : "success"}
                className="text-xs"
              >
                {testFeedback.text}
              </Alert>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleVerifyConnection}
                disabled={isTestingConn}
                className="h-10 text-xs gap-2 rounded-xl shrink-0"
              >
                {isTestingConn ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>Verificar conexão</span>
              </Button>

            </div>
          </CardContent>
        </Card>

        {/* Barra de Salvamento */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/admin/integracoes?tab=email"
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl text-xs font-semibold border border-[#E0E0E0] dark:border-[#333333] text-[#525252] dark:text-[#CCCCCC] hover:bg-[#F5F5F5] dark:hover:bg-[#1F1F1F] transition-colors"
          >
            Cancelar
          </Link>
          <Button
            type="submit"
            disabled={isSaving}
            className="h-10 px-5 text-xs gap-2 rounded-xl"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>Salvar Alterações</span>
          </Button>
        </div>
      </form>
    </div>
  );
}

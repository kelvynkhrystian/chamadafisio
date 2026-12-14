"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { IntegrationStatusBadge } from "./integration-status-badge";
import {
  ArrowLeft,
  Check,
  Copy,
  CreditCard,
  DollarSign,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  AlertTriangle,
  Receipt,
  Store,
  ChevronDown,
  Sparkles,
} from "pulsoicon-react";
import { cn } from "@/lib/utils";
import { PaymentProviderLogo } from "@/components/payments/payment-provider-logo";
import { GatewayFeeCard } from "@/components/payments/gateway-fee-card";
import { GatewayConnectionGuide } from "@/components/payments/gateway-connection-guide";
import {
  type GatewayConfigDTO,
  type GatewayCheckoutMode,
  type PaymentProviderKey,
  type PaymentEnvironment,
  PROVIDER_SLUG_MAP,
  PROVIDER_KEY_TO_SLUG,
} from "@/lib/payments/types";

export { PROVIDER_SLUG_MAP, PROVIDER_KEY_TO_SLUG };

interface ProviderMeta {
  key: PaymentProviderKey;
  slug: string;
  name: string;
  shortDesc: string;
  fullDesc: string;
  iconBg: string;
  iconColor: string;
  badgeCode: string;
  docUrl: string;
}

export const PROVIDERS_META: Partial<Record<PaymentProviderKey, ProviderMeta>> = {
  MERCADO_PAGO: {
    key: "MERCADO_PAGO",
    slug: "mercadopago",
    name: "Mercado Pago",
    shortDesc: "Pix dinâmico instantâneo e Checkout Pro (Pix + Cartão de Crédito/Débito).",
    fullDesc:
      "Integração oficial atualizada com Mercado Pago (API v1 Pix e Checkout Pro). Escolha entre QR Code Pix direto no agendamento ou link hospedado com Pix e Cartão de Crédito/Débito, com verificação criptográfica x-signature (HMAC-SHA256).",
    iconBg: "bg-[#009EE3]/10",
    iconColor: "text-[#009EE3]",
    badgeCode: "MP",
    docUrl: "https://www.mercadopago.com.br/developers/panel/app",
  },
  PAGBANK: {
    key: "PAGBANK",
    slug: "pagbank",
    name: "PagBank / PagSeguro",
    shortDesc: "API v4 PagBank / PagSeguro com suporte a Pix instantâneo e Checkout (Pix + Cartão).",
    fullDesc:
      "Integração atualizada com a API v4 do PagBank (antigo PagSeguro) para recebimento de consultas via Pix dinâmico (/orders) ou Checkout Hospedado com Pix e Cartão (/checkouts), incluindo validação de assinatura SHA-256 nos webhooks.",
    iconBg: "bg-[#00A868]/10",
    iconColor: "text-[#00A868]",
    badgeCode: "PB",
    docUrl: "https://developer.pagbank.com.br",
  },
  INFINITEPAY: {
    key: "INFINITEPAY",
    slug: "infinitepay",
    name: "InfinitePay",
    shortDesc: "Checkout InfinitePay com Pix taxa zero, Cartão até 12x, Apple Pay e Google Pay.",
    fullDesc:
      "Integração oficial atualizada com o Checkout Integrado InfinitePay (api.checkout.infinitepay.io). Basta informar sua InfiniteTag (sem o $) para gerar links de pagamento com Pix 0%, Cartão em até 12x, Apple Pay e Google Pay, com confirmação automática via Webhook e /payment_check.",
    iconBg: "bg-violet-500/10",
    iconColor: "text-violet-600 dark:text-violet-400",
    badgeCode: "IP",
    docUrl: "https://app.infinitepay.io/external-checkout#configuracoes",
  },
  IN_PERSON: {
    key: "IN_PERSON",
    slug: "presencial",
    name: "Pagamento Presencial",
    shortDesc: "Recebimento diretamente no consultório físico (dinheiro, cartão na maquininha ou Pix presencial).",
    fullDesc:
      "Permite ao paciente agendar a consulta e efetuar o acerto financeiro diretamente na recepção no dia do atendimento. Não requer chaves de API nem webhooks externos.",
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600",
    badgeCode: "PS",
    docUrl: "",
  },
};

interface PaymentProviderConfigPageProps {
  providerKey: PaymentProviderKey;
}

export function PaymentProviderConfigPage({ providerKey }: PaymentProviderConfigPageProps) {
  const router = useRouter();
  const meta = PROVIDERS_META[providerKey] || PROVIDERS_META.MERCADO_PAGO!;

  const [gateway, setGateway] = useState<GatewayConfigDTO | null>(null);
  const [allGateways, setAllGateways] = useState<GatewayConfigDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Campos do formulário
  const [isEnabled, setIsEnabled] = useState(false);
  const [environment, setEnvironment] = useState<PaymentEnvironment>(
    providerKey === "INFINITEPAY" || providerKey === "IN_PERSON" ? "PRODUCTION" : "SANDBOX"
  );
  const [isDefault, setIsDefault] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState<GatewayCheckoutMode>("CHECKOUT");
  const [accessToken, setAccessToken] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [token, setToken] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [infiniteHandle, setInfiniteHandle] = useState("");
  const [infiniteAssuredInstallments, setInfiniteAssuredInstallments] = useState<number>(0);
  const [infiniteSinglePayment, setInfiniteSinglePayment] = useState<boolean>(true);
  const [infinitePixDiscount, setInfinitePixDiscount] = useState<string>("");
  const [infiniteCardDiscount, setInfiniteCardDiscount] = useState<string>("");
  const [isInfiniteAdvancedOpen, setIsInfiniteAdvancedOpen] = useState(false);
  const [pixKey, setPixKey] = useState("");
  const [pixMerchantName, setPixMerchantName] = useState("");
  const [pixMerchantCity, setPixMerchantCity] = useState("SAO PAULO");
  const [pixBankName, setPixBankName] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [instructions, setInstructions] = useState("");

  // Visibilidade de senhas
  const [showSecret1, setShowSecret1] = useState(false);
  const [showSecret2, setShowSecret2] = useState(false);

  // Carrega configurações
  const loadGateways = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch("/api/admin/integrations/payments");
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Não foi possível carregar as configurações.");
      }

      setAllGateways(data.gateways || []);
      const current = (data.gateways || []).find((g: GatewayConfigDTO) => g.providerKey === providerKey);

      if (current) {
        setGateway(current);
        setIsEnabled(current.isEnabled);
        setEnvironment(
          providerKey === "INFINITEPAY"
            ? "PRODUCTION"
            : current.environment || (current.isSandbox ? "SANDBOX" : "PRODUCTION")
        );
        setIsDefault(current.isDefault);
        setCheckoutMode(current.checkoutMode || "CHECKOUT");
        setInfiniteHandle(current.infiniteTag || "");
        if (current.infiniteOptions) {
          setInfiniteAssuredInstallments(current.infiniteOptions.assuredInstallments ?? 0);
          setInfiniteSinglePayment(current.infiniteOptions.singlePayment !== false);
          setInfinitePixDiscount(
            current.infiniteOptions.pixDiscountPercent ? String(current.infiniteOptions.pixDiscountPercent) : ""
          );
          setInfiniteCardDiscount(
            current.infiniteOptions.creditCardDiscountPercent
              ? String(current.infiniteOptions.creditCardDiscountPercent)
              : ""
          );
        }
        setPixMerchantName(current.pixMerchantName || "");
        setPixMerchantCity(current.pixMerchantCity || "SAO PAULO");
        setPixBankName(current.pixBankName || "");
        setInstructions(current.instructions || "");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao carregar gateway.");
    } finally {
      setIsLoading(false);
    }
  }, [providerKey]);

  useEffect(() => {
    loadGateways();
  }, [loadGateways]);

  // Salvar alterações
  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const payload: Record<string, unknown> = {
        providerKey,
        isEnabled,
        isDefault,
        instructions: instructions.trim() || null,
      };

      if (providerKey === "PIX_DIRECT") {
        payload.environment = "PRODUCTION";
        payload.isSandbox = false;
        if (pixKey.trim()) payload.pixKey = pixKey.trim();
        if (pixMerchantName.trim()) payload.merchantName = pixMerchantName.trim();
        if (pixMerchantCity.trim()) payload.merchantCity = pixMerchantCity.trim();
        payload.bankName = pixBankName.trim();
      } else if (providerKey !== "IN_PERSON") {
        const effectiveEnv: PaymentEnvironment =
          providerKey === "INFINITEPAY" ? "PRODUCTION" : environment;
        payload.environment = effectiveEnv;
        payload.isSandbox = effectiveEnv === "SANDBOX";

        if (providerKey === "MERCADO_PAGO") {
          payload.checkoutMode = checkoutMode;
          if (accessToken.trim()) payload.accessToken = accessToken.trim();
          if (webhookSecret.trim()) payload.webhookSecret = webhookSecret.trim();
        } else if (providerKey === "ASAAS") {
          if (apiKey.trim()) payload.apiKey = apiKey.trim();
          if (webhookSecret.trim()) payload.webhookSecret = webhookSecret.trim();
        } else if (providerKey === "PAGBANK") {
          payload.checkoutMode = checkoutMode;
          if (token.trim()) payload.token = token.trim();
          if (publicKey.trim()) payload.publicKey = publicKey.trim();
          if (webhookSecret.trim()) payload.webhookSecret = webhookSecret.trim();
        } else if (providerKey === "INFINITEPAY") {
          if (infiniteHandle.trim()) payload.handle = infiniteHandle.trim().replace(/^[$@]+/, "");
          if (apiKey.trim()) payload.apiKey = apiKey.trim();
          payload.assuredInstallments = Math.max(0, Math.min(12, Math.floor(Number(infiniteAssuredInstallments) || 0)));
          payload.singlePayment = infiniteSinglePayment;
          const pixDisc = parseFloat(infinitePixDiscount.replace(",", "."));
          const cardDisc = parseFloat(infiniteCardDiscount.replace(",", "."));
          payload.pixDiscountPercent = Number.isFinite(pixDisc) && pixDisc > 0 && pixDisc < 100 ? pixDisc : null;
          payload.creditCardDiscountPercent =
            Number.isFinite(cardDisc) && cardDisc > 0 && cardDisc < 100 ? cardDisc : null;
        }
      }

      const res = await fetch("/api/admin/integrations/payments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Falha ao salvar configurações do gateway.");
      }

      setSuccessMessage(`Configurações de ${meta.name} salvas com sucesso!`);
      setAccessToken("");
      setApiKey("");
      setToken("");
      setPublicKey("");
      setPixKey("");
      setWebhookSecret("");
      await loadGateways();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setIsSaving(false);
    }
  };

  // Testar conexão (envia também valores digitados no formulário antes mesmo de salvar)
  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);

    try {
      const testBody: Record<string, unknown> = {
        environment:
          providerKey === "PIX_DIRECT" || providerKey === "INFINITEPAY"
            ? "PRODUCTION"
            : environment,
      };

      if (providerKey === "MERCADO_PAGO") {
        testBody.checkoutMode = checkoutMode;
        if (accessToken.trim()) testBody.accessToken = accessToken.trim();
      } else if (providerKey === "ASAAS") {
        if (apiKey.trim()) testBody.apiKey = apiKey.trim();
      } else if (providerKey === "PAGBANK") {
        testBody.checkoutMode = checkoutMode;
        if (token.trim()) testBody.token = token.trim();
        if (publicKey.trim()) testBody.publicKey = publicKey.trim();
      } else if (providerKey === "INFINITEPAY") {
        if (infiniteHandle.trim()) testBody.handle = infiniteHandle.trim().replace(/^[$@]+/, "");
        if (apiKey.trim()) testBody.apiKey = apiKey.trim();
      } else if (providerKey === "PIX_DIRECT") {
        if (pixKey.trim()) testBody.pixKey = pixKey.trim();
        if (pixMerchantName.trim()) testBody.merchantName = pixMerchantName.trim();
        if (pixMerchantCity.trim()) testBody.merchantCity = pixMerchantCity.trim();
        if (pixBankName.trim()) testBody.bankName = pixBankName.trim();
      }

      const res = await fetch(`/api/admin/integrations/payments/${providerKey}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(testBody),
      });
      const data = await res.json();
      setTestResult({
        success: data.success,
        message: data.message || (data.success ? "Conexão estabelecida com sucesso!" : "Falha na conexão."),
      });
      await loadGateways();
    } catch {
      setTestResult({
        success: false,
        message: "Erro de comunicação ao testar conexão.",
      });
    } finally {
      setIsTesting(false);
    }
  };

  const copyWebhookUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2500);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500 text-xs">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-[var(--primary)]" />
        Carregando configurações de {meta.name}...
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Botão Voltar para a Visão Geral de Pagamentos */}
      <div>
        <Link
          href="/admin/integracoes?tab=pagamentos"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[var(--primary)] transition-colors group"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          <span>Voltar para Integrações de Pagamentos</span>
        </Link>
      </div>

      {/* Alertas Globais */}
      {error && (
        <Alert variant="destructive" className="text-xs">
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" className="text-xs">
          {successMessage}
        </Alert>
      )}

      {/* Cartão Principal do Provedor */}
      <Card className="border border-slate-200 dark:border-[#2C2C2C] rounded-2xl shadow-xs overflow-hidden">
        <CardHeader className="border-b border-slate-100 dark:border-[#2C2C2C] bg-slate-50/50 dark:bg-[#1A1A1A] py-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <PaymentProviderLogo provider={providerKey} variant="icon" />
              <div>
                <CardTitle className="text-lg flex items-center gap-2 flex-wrap">
                  <span>{meta.name}</span>
                  {isEnabled && (
                    <Badge variant="success" className="text-[10px] py-0 px-2">
                      Ativo
                    </Badge>
                  )}
                  {isDefault && (
                    <Badge variant="secondary" className="text-[10px] py-0 px-2 bg-blue-50 text-blue-700 border-blue-200">
                      Padrão
                    </Badge>
                  )}
                  {providerKey !== "IN_PERSON" && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] py-0 px-2 font-semibold",
                        environment === "SANDBOX"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                      )}
                    >
                      {environment === "SANDBOX" ? "Sandbox" : "Produção"}
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  {meta.shortDesc}
                </CardDescription>
              </div>
            </div>

            {/* Toggle de Ativação (Reaproveitado de Configurações → Horários) */}
            <div className="flex items-center gap-3 bg-white dark:bg-[#202020] border border-slate-200 dark:border-[#333333] px-3.5 py-2 rounded-xl shrink-0 self-start sm:self-auto">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isEnabled ? "Gateway Ativado" : "Gateway Desativado"}
              </span>
              <ToggleSwitch
                checked={isEnabled}
                onChange={(val) => setIsEnabled(val)}
                label={`Alternar ativação do ${meta.name}`}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 sm:p-6 space-y-6">
          {/* Status de Conexão */}
          {gateway && (
            <IntegrationStatusBadge
              enabled={isEnabled}
              status={gateway.healthStatus as any}
              healthMessage={gateway.healthMessage}
              lastCheckedAt={gateway.lastCheckedAt}
              lastTestedAt={gateway.lastTestedAt}
            />
          )}

          {/* Resultado do Teste de Conexão */}
          {testResult && (
            <Alert
              variant={testResult.success ? "success" : "destructive"}
              className="text-xs py-2.5"
            >
              {testResult.message}
            </Alert>
          )}

          {/* Descrição Detalhada */}
          <div className="p-4 bg-slate-50/70 dark:bg-[#1E1E1E] border border-slate-200/80 dark:border-[#2C2C2C] rounded-xl text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{meta.fullDesc}</span>
            {meta.docUrl && (
              <a
                href={meta.docUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline shrink-0"
              >
                <span>Painel / Docs</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* Tabela de Taxas Oficiais e Prazos Atualizados (2025/2026) */}
          <GatewayFeeCard providerKey={providerKey} />

          {/* Guia Passo a Passo com Links Diretos Oficiais */}
          <GatewayConnectionGuide providerKey={providerKey} />

          {/* Opções específicas por tipo de provedor */}
          {providerKey === "PIX_DIRECT" ? (
            /* PIX DIRETO (TAXA 0% - BR CODE EMVCo) */
            <div className="space-y-5">
              <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Pix direto na sua conta com taxa 0% (padrão oficial Banco Central)</span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  Compatível com <strong>qualquer banco brasileiro</strong> (Nubank, Inter, Itaú, Bradesco, Caixa, Sicredi, C6, Santander, PagBank, Mercado Pago, etc.). O PSI gera o <strong>QR Code EMVCo + Pix Copia e Cola</strong> com o valor exato da sessão e identificador único. Após conferir o recebimento no extrato do seu banco, confirme o pagamento em <strong>Admin → Financeiro</strong>.
                </p>
              </div>

              <div className="p-4 bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2C2C2C] rounded-xl">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  <span>Definir Pix Direto como forma de pagamento padrão no agendamento</span>
                </label>
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Dados da Chave Pix Recebedora
                </h3>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Chave Pix (CPF, CNPJ, E-mail, Telefone +55 ou Chave Aleatória) *
                    </label>
                    {gateway?.pixKeyMasked && (
                      <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                        <Check className="h-3 w-3" /> Configurada: {gateway.pixKeyMasked}
                      </span>
                    )}
                  </div>
                  <Input
                    type="text"
                    placeholder={
                      gateway?.pixKeyMasked
                        ? "Digite uma nova Chave Pix (ou deixe em branco para manter a atual)"
                        : "Ex: seuemail@consultorio.com.br, 12345678900 ou +5511999999999"
                    }
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    className="h-10 text-xs rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nome do Titular / Consultório (até 25 caracteres) *
                    </label>
                    <Input
                      type="text"
                      maxLength={25}
                      placeholder="Ex: CONSULTORIO DR ROMULO"
                      value={pixMerchantName}
                      onChange={(e) => setPixMerchantName(e.target.value)}
                      className="h-10 text-xs rounded-xl"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Cidade do Recebedor (até 15 caracteres) *
                    </label>
                    <Input
                      type="text"
                      maxLength={15}
                      placeholder="Ex: SAO PAULO"
                      value={pixMerchantCity}
                      onChange={(e) => setPixMerchantCity(e.target.value)}
                      className="h-10 text-xs rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Banco / Instituição (opcional — exibido ao paciente para conferência)
                  </label>
                  <Input
                    type="text"
                    placeholder="Ex: Nubank, Banco Inter, Itaú, Sicredi, Caixa..."
                    value={pixBankName}
                    onChange={(e) => setPixBankName(e.target.value)}
                    className="h-10 text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    Instruções exibidas ao Paciente
                  </label>
                  <textarea
                    rows={3}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Ex: Faça o pagamento via QR Code ou Pix Copia e Cola e envie o comprovante pelo WhatsApp do consultório para agilizar a confirmação."
                    className="w-full text-xs p-3 border border-slate-200 dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A] rounded-xl focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>
              </div>
            </div>
          ) : providerKey !== "IN_PERSON" ? (
            <div className="space-y-6">
              {/* Ambiente & Padrão */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#2C2C2C] rounded-xl">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    Ambiente de Execução
                  </label>
                  {providerKey === "INFINITEPAY" ? (
                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-500/30 space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        Produção Oficial (Sem Sandbox separado)
                      </span>
                      <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
                        A InfinitePay <strong>não possui modo Sandbox (testes)</strong>. Os dados informados abaixo são da sua conta <strong>real</strong> e geram links oficiais (nada é cobrado se o pagamento não for concluído).
                      </p>
                      <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 leading-relaxed border-t border-amber-200/60 dark:border-amber-500/20 pt-2">
                        <strong>Atenção sobre estornos:</strong> a InfinitePay <strong>não faz estorno automático pelo Chamada PSI</strong>. Caso precise devolver algum valor, solicite o estorno manualmente no aplicativo/painel da InfinitePay e use a opção de estorno em <strong>Financeiro</strong> apenas para confirmar e registrar no histórico.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-4">
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="radio"
                          name="prov_env"
                          value="SANDBOX"
                          checked={environment === "SANDBOX"}
                          onChange={() => setEnvironment("SANDBOX")}
                          className="accent-[var(--primary)]"
                        />
                        <span>Sandbox (Testes)</span>
                      </label>

                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="radio"
                          name="prov_env"
                          value="PRODUCTION"
                          checked={environment === "PRODUCTION"}
                          onChange={() => setEnvironment("PRODUCTION")}
                          className="accent-[var(--primary)]"
                        />
                        <span>Produção (Real)</span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="flex items-center">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isDefault}
                      onChange={(e) => setIsDefault(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    <span>Definir como gateway padrão para pagamentos online</span>
                  </label>
                </div>
              </div>

              {/* Informação de Checkout Oficial (Pix + Cartão) para Mercado Pago e PagBank */}
              {(providerKey === "MERCADO_PAGO" || providerKey === "PAGBANK") && (
                <div className="p-3.5 bg-slate-50/70 dark:bg-[#181818] border border-slate-200 dark:border-[#2C2C2C] rounded-xl flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <CreditCard className="h-4 w-4 text-[var(--primary)] shrink-0" />
                  <span>
                    <strong>
                      {providerKey === "MERCADO_PAGO"
                        ? "Checkout Pro (Pix + Cartão)"
                        : "Checkout PagBank (Pix + Cartão)"}
                    </strong>{" "}
                    ativo automaticamente — o paciente é levado direto para a tela oficial do provedor.
                  </span>
                </div>
              )}

              {/* Formulário de Credenciais Específicas */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Credenciais de Conexão ({environment === "SANDBOX" ? "Sandbox / Testes" : "Produção / Real"})
                </h3>

                {/* MERCADO PAGO */}
                {providerKey === "MERCADO_PAGO" && (() => {
                  const hasEnvCred =
                    environment === "PRODUCTION"
                      ? Boolean(gateway?.hasProductionCredentials)
                      : Boolean(gateway?.hasSandboxCredentials);
                  const maskedEnvToken =
                    environment === "PRODUCTION"
                      ? gateway?.maskedProductionToken
                      : gateway?.maskedSandboxToken;
                  return (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Access Token ({environment === "SANDBOX" ? "Sandbox: TEST-..." : "Produção: APP_USR-..."})
                        </label>
                        {hasEnvCred ? (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="h-3 w-3" /> Configurado ({environment === "SANDBOX" ? "Sandbox" : "Produção"}): {maskedEnvToken}
                          </span>
                        ) : (
                          <span className="text-[11px] text-amber-600 font-medium">
                            Nenhum token salvo para {environment === "SANDBOX" ? "Sandbox" : "Produção"}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecret1 ? "text" : "password"}
                          placeholder={
                            hasEnvCred
                              ? "•••••••••••••••• (deixe em branco para manter o deste ambiente)"
                              : environment === "SANDBOX"
                              ? "Cole seu Access Token de Teste (TEST-...)"
                              : "Cole seu Access Token de Produção (APP_USR-...)"
                          }
                          value={accessToken}
                          onChange={(e) => setAccessToken(e.target.value)}
                          className="h-10 text-xs pr-10 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret1((p) => !p)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showSecret1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Chave Secreta do Webhook (opcional em localhost — recomendada em HTTPS)
                        </label>
                        {gateway?.maskedWebhookSecret && (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="h-3 w-3" /> Configurado: {gateway.maskedWebhookSecret}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecret2 ? "text" : "password"}
                          placeholder={gateway?.maskedWebhookSecret ? "•••••••• (deixe em branco para manter)" : "Assinatura secreta do Webhook no Mercado Pago"}
                          value={webhookSecret}
                          onChange={(e) => setWebhookSecret(e.target.value)}
                          className="h-10 text-xs pr-10 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret2((p) => !p)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showSecret2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })()}

                {/* ASAAS */}
                {providerKey === "ASAAS" && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Chave de API do Asaas ($aact_...)
                        </label>
                        {gateway?.hasCredentials && (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="h-3 w-3" /> Configurado: {gateway.maskedAccessToken}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecret1 ? "text" : "password"}
                          placeholder={gateway?.hasCredentials ? "•••••••••••••••• (deixe em branco para manter)" : "Cole sua chave de API gerada no Asaas"}
                          value={apiKey}
                          onChange={(e) => setApiKey(e.target.value)}
                          className="h-10 text-xs pr-10 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret1((p) => !p)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showSecret1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Token de Autenticação do Webhook (asaas-access-token)
                        </label>
                        {gateway?.maskedWebhookSecret && (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="h-3 w-3" /> Configurado: {gateway.maskedWebhookSecret}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecret2 ? "text" : "password"}
                          placeholder={gateway?.maskedWebhookSecret ? "•••••••• (deixe em branco para manter)" : "Token definido no cadastro do Webhook no Asaas"}
                          value={webhookSecret}
                          onChange={(e) => setWebhookSecret(e.target.value)}
                          className="h-10 text-xs pr-10 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret2((p) => !p)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showSecret2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* PAGBANK / PAGSEGURO */}
                {providerKey === "PAGBANK" && (() => {
                  const hasEnvCred =
                    environment === "PRODUCTION"
                      ? Boolean(gateway?.hasProductionCredentials)
                      : Boolean(gateway?.hasSandboxCredentials);
                  const maskedEnvToken =
                    environment === "PRODUCTION"
                      ? gateway?.maskedProductionToken
                      : gateway?.maskedSandboxToken;
                  return (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Token PagBank ({environment === "SANDBOX" ? "Sandbox / Testes" : "Produção / Real"})
                        </label>
                        {hasEnvCred ? (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="h-3 w-3" /> Configurado ({environment === "SANDBOX" ? "Sandbox" : "Produção"}): {maskedEnvToken}
                          </span>
                        ) : (
                          <span className="text-[11px] text-amber-600 font-medium">
                            Nenhum token salvo para {environment === "SANDBOX" ? "Sandbox" : "Produção"}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecret1 ? "text" : "password"}
                          placeholder={
                            hasEnvCred
                              ? "•••••••••••••••• (deixe em branco para manter o deste ambiente)"
                              : environment === "SANDBOX"
                              ? "Cole o token do Portal Sandbox PagBank"
                              : "Cole o token de Produção enviado ao seu e-mail"
                          }
                          value={token}
                          onChange={(e) => setToken(e.target.value)}
                          className="h-10 text-xs pr-10 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret1((p) => !p)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showSecret1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Segredo de Webhook (opcional — se vazio, usa o próprio Token)
                        </label>
                        {gateway?.maskedWebhookSecret && (
                          <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                            <Check className="h-3 w-3" /> Configurado: {gateway.maskedWebhookSecret}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          type={showSecret2 ? "text" : "password"}
                          placeholder={gateway?.maskedWebhookSecret ? "•••••••• (deixe em branco para manter)" : "Opcional"}
                          value={webhookSecret}
                          onChange={(e) => setWebhookSecret(e.target.value)}
                          className="h-10 text-xs pr-10 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret2((p) => !p)}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showSecret2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })()}

                {/* INFINITEPAY — Configuração Ultra-Simplificada */}
                {providerKey === "INFINITEPAY" && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2C2C2C] bg-white dark:bg-[#181818] space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label
                          htmlFor="infinitepay-handle-input"
                          className="text-xs font-bold text-slate-800 dark:text-slate-100"
                        >
                          Sua InfiniteTag (sem o símbolo $) *
                        </label>
                        {gateway?.infiniteTag && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <Check className="h-3 w-3" /> Conectada: ${gateway.infiniteTag}
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400 select-none">
                          $
                        </span>
                        <Input
                          id="infinitepay-handle-input"
                          type="text"
                          placeholder="Ex: kelvynkhrystian (digite sem o $)"
                          value={infiniteHandle}
                          onChange={(e) => setInfiniteHandle(e.target.value.replace(/^[$@]+/, ""))}
                          className="h-10 text-xs pl-8 rounded-xl"
                        />
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        <strong>É só isso!</strong> Basta informar sua InfiniteTag (encontrada no app InfinitePay em <strong>Perfil</strong>) e ativar o{" "}
                        <a
                          href="https://app.infinitepay.io/external-checkout#configuracoes"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--primary)] font-semibold hover:underline"
                        >
                          Checkout Integrado
                        </a>{" "}
                        na sua conta para receber via <strong>Pix (0%)</strong>, <strong>Cartão até 12x</strong>, <strong>Apple Pay</strong> e <strong>Google Pay</strong>.
                      </p>
                    </div>

                    {/* Opções Avançadas Colapsáveis (Apenas para quem quiser usar API Key) */}
                    <div className="rounded-xl border border-slate-200 dark:border-[#2C2C2C] bg-slate-50/50 dark:bg-[#161616] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setIsInfiniteAdvancedOpen((prev) => !prev)}
                        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-100/60 dark:hover:bg-[#1C1C1C] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                          <div>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                              Opções Avançadas (Opcional — requer API Key)
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Assumir parcelas sem juros, desconto no Pix/Cartão ou pagamento único por link
                            </span>
                          </div>
                        </div>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 text-slate-400 transition-transform duration-200 shrink-0",
                            isInfiniteAdvancedOpen && "rotate-180"
                          )}
                        />
                      </button>

                      {isInfiniteAdvancedOpen && (
                        <div className="p-4 pt-3 border-t border-slate-200 dark:border-[#262626] space-y-4">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                API Key InfinitePay (Header X-Api-Key)
                              </label>
                              {gateway?.maskedAccessToken && (
                                <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                                  <Check className="h-3 w-3" /> Configurada: {gateway.maskedAccessToken}
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <Input
                                type={showSecret1 ? "text" : "password"}
                                placeholder={
                                  gateway?.maskedAccessToken
                                    ? "•••••••••••••••• (deixe em branco para manter)"
                                    : "Cole sua API Key gerada em Configurações do Checkout"
                                }
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                                className="h-10 text-xs pr-10 rounded-xl"
                              />
                              <button
                                type="button"
                                onClick={() => setShowSecret1((p) => !p)}
                                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                {showSecret1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Crie sua chave em{" "}
                              <a
                                href="https://app.infinitepay.io/external-checkout#configuracoes"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--primary)] hover:underline font-medium"
                              >
                                Configurações do Checkout Integrado
                              </a>
                              . Com a API Key preenchida, as opções abaixo passam a valer em cada link gerado.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Parcelas sem juros (0 a 12)
                              </label>
                              <Input
                                type="number"
                                min={0}
                                max={12}
                                value={infiniteAssuredInstallments}
                                onChange={(e) =>
                                  setInfiniteAssuredInstallments(
                                    Math.max(0, Math.min(12, parseInt(e.target.value, 10) || 0))
                                  )
                                }
                                className="h-9 text-xs rounded-xl"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                0 = paciente assume taxas
                              </span>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Desconto no Pix (%)
                              </label>
                              <Input
                                type="number"
                                min={0}
                                max={99}
                                step="0.5"
                                placeholder="Ex: 5"
                                value={infinitePixDiscount}
                                onChange={(e) => setInfinitePixDiscount(e.target.value)}
                                className="h-9 text-xs rounded-xl"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                Deixe vazio para sem desconto
                              </span>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Desconto no Cartão (%)
                              </label>
                              <Input
                                type="number"
                                min={0}
                                max={99}
                                step="0.5"
                                placeholder="Ex: 2.5"
                                value={infiniteCardDiscount}
                                onChange={(e) => setInfiniteCardDiscount(e.target.value)}
                                className="h-9 text-xs rounded-xl"
                              />
                              <span className="text-[10px] text-slate-500 block">
                                Deixe vazio para sem desconto
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <div>
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                Pagamento único por link (recomendado)
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Impede que o mesmo link de consulta seja pago duas vezes.
                              </span>
                            </div>
                            <ToggleSwitch
                              checked={infiniteSinglePayment}
                              onChange={setInfiniteSinglePayment}
                              label="Ativar pagamento único por link na InfinitePay"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Caixa de Configuração do Webhook (InfinitePay envia automaticamente!) */}
              {providerKey === "INFINITEPAY" ? (
                <div className="p-3.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-xl flex items-start gap-2.5 text-xs">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-emerald-900 dark:text-emerald-200 block">
                      Confirmação Automática Configurada (Zero Setup de Webhook)
                    </span>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                      O Chamada PSI envia a URL de notificação (<code>webhook_url</code>) automaticamente em cada cobrança em produção e revalida cada pagamento em tempo real via <code>/payment_check</code>. Você não precisa cadastrar nenhum webhook manualmente.
                    </p>
                  </div>
                </div>
              ) : (
              <div className="p-4 bg-slate-50 dark:bg-[#161616] border border-slate-200 dark:border-[#2C2C2C] rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      URL do Webhook para Notificações Automáticas
                    </span>
                  </div>
                  {gateway?.lastWebhookReceivedAt && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      Último webhook: {new Date(gateway.lastWebhookReceivedAt).toLocaleString("pt-BR")}
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={gateway?.webhookUrl || ""}
                    className="h-9 text-xs font-mono bg-white dark:bg-[#202020] rounded-xl"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => gateway?.webhookUrl && copyWebhookUrl(gateway.webhookUrl)}
                    className="h-9 px-3 gap-1.5 shrink-0 rounded-xl"
                  >
                    {copiedWebhook ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copiar URL</span>
                      </>
                    )}
                  </Button>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Cadastre esta URL no painel de desenvolvedores do provedor para que o PSI receba as confirmações de pagamento em tempo real e confirme as consultas de forma 100% automática.
                </p>
              </div>
              )}
            </div>
          ) : (
            /* PAGAMENTO PRESENCIAL */
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <Check className="h-4 w-4 text-emerald-600" />
                  <span>Sem necessidade de API externa</span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  O Pagamento Presencial funciona de forma nativa e não exige chaves de API, tokens nem webhooks. Quando selecionado no agendamento, o pagamento é registrado como <strong>Pendente</strong> e o profissional faz a confirmação do recebimento diretamente em <strong>Admin → Financeiro</strong>.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  Instruções exibidas ao Paciente
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Ex: O pagamento poderá ser realizado diretamente na recepção em dinheiro, cartão ou Pix no dia do atendimento."
                  className="w-full text-xs p-3 border border-slate-200 dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A] rounded-xl focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
            </div>
          )}

          {/* Botões de Ação */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#2C2C2C] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              {providerKey !== "IN_PERSON" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={isTesting || isSaving}
                  className="h-10 px-4 text-xs gap-2 rounded-xl"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", isTesting && "animate-spin")} />
                  <span>
                    {isTesting
                      ? providerKey === "PIX_DIRECT"
                        ? "Validando Chave Pix..."
                        : "Testando Conexão..."
                      : providerKey === "PIX_DIRECT"
                        ? "Validar Chave Pix e BR Code"
                        : "Testar Conexão com a API"}
                  </span>
                </Button>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Conexão sempre ativa e operacional
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <Link href="/admin/integracoes?tab=pagamentos" className="w-full sm:w-auto">
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full sm:w-auto h-10 px-4 text-xs rounded-xl"
                >
                  Cancelar
                </Button>
              </Link>

              <Button
                type="button"
                onClick={handleSave}
                disabled={isSaving || isTesting}
                className="w-full sm:w-auto h-10 px-5 text-xs font-semibold gap-2 rounded-xl shadow-xs"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>Salvar Alterações</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

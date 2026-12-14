"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import {
  normalizeBrazilianPhoneInput,
  evaluatePasswordStrength,
} from "@/lib/ux-helpers";
import {
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
} from "pulsoicon-react";

export interface PatientUser {
  id: string;
  name?: string;
  fullName?: string;
  email: string;
  phone?: string | null;
  role?: string;
}

export interface PatientRegisterFormProps {
  onSuccess?: (user: PatientUser) => void;
  redirectTo?: string;
  submitLabel?: string;
  loginUrl?: string;
  className?: string;
}

export function PatientRegisterForm({
  onSuccess,
  redirectTo = "/paciente",
  submitLabel = "Criar Minha Conta",
  loginUrl,
  className = "",
}: PatientRegisterFormProps) {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Menor de Idade
  const [isMinor, setIsMinor] = useState(false);
  const [guardianFullName, setGuardianFullName] = useState("");
  const [guardianCpf, setGuardianCpf] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("Mãe");

  const [acceptTerms, setAcceptTerms] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [retryEmail, setRetryEmail] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [verificationLocked, setVerificationLocked] = useState(false);

  useEffect(() => {
    if (!retryAt) return;
    const update = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setSecondsRemaining(seconds);
      if (seconds === 0) setRetryAt(0);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  function applyCooldown(seconds?: number) {
    if (seconds && seconds > 0) {
      setRetryEmail(email.trim().toLowerCase());
      setSecondsRemaining(seconds);
      setRetryAt(Date.now() + seconds * 1000);
    }
  }

  const resendDelay = retryEmail === email.trim().toLowerCase() ? secondsRemaining : 0;

  async function requestCode() {
    setError(null);
    setIsLoading(true);
    try {
      const response = await fetch("/api/auth/register-patient/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      applyCooldown(data.retryAfterSeconds);
      if (!response.ok) {
        setError(data.error || "Não foi possível enviar o código.");
        return;
      }
      setChallengeId(data.challengeId);
      setCode("");
      setVerificationLocked(false);
    } catch {
      setError("Erro de comunicação ao solicitar o código. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }

  const passwordStrength = evaluatePasswordStrength(password);
  const confirmMatches = confirmPassword.length > 0 && password === confirmPassword;
  const confirmMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("As senhas informadas não coincidem.");
      return;
    }

    if (password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }

    if (isMinor) {
      if (!guardianFullName.trim() || !guardianPhone.trim() || guardianCpf.length !== 11) {
        setError("Para pacientes menores de 18 anos, informe nome, CPF e telefone do responsável legal.");
        return;
      }
    }

    if (!acceptTerms) {
      setError("Você deve concordar com os Termos de Uso e Política de Privacidade.");
      return;
    }

    if (!challengeId) {
      await requestCode();
      return;
    }

    setIsLoading(true);

    try {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim(),
        isMinor,
        acceptTerms: true,
        challengeId,
        code,
      };

      if (isMinor) {
        payload.guardianFullName = guardianFullName.trim();
        payload.guardianCpf = guardianCpf;
        payload.guardianPhone = guardianPhone.trim();
        payload.guardianRelationship = guardianRelationship;
      }

      const res = await fetch("/api/auth/register-patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Não foi possível concluir o cadastro.");
        applyCooldown(data.retryAfterSeconds);
        if (res.status === 429 && data.retryAfterSeconds) setVerificationLocked(true);
        setIsLoading(false);
        return;
      }

      setIsLoading(false);

      if (onSuccess) {
        onSuccess(data.user);
      } else {
        router.push(data.redirectTo || redirectTo);
        router.refresh();
      }
    } catch {
      setError("Erro de comunicação ao realizar cadastro. Tente novamente.");
      setIsLoading(false);
    }
  };

  if (challengeId) {
    return (
      <form onSubmit={handleSubmit} className={`space-y-4 ${className}`}>
        <Alert variant="info" title="Confirme seu e-mail">
          <p>Enviamos um código de 6 dígitos para <strong className="break-all">{email.trim()}</strong>. Ele é válido por 10 minutos.</p>
          <p className="mt-2">Se não encontrar a mensagem na caixa de entrada, verifique as pastas Spam e Lixo Eletrônico.</p>
        </Alert>
        {error && <Alert variant="destructive">{error}</Alert>}
        <Input
          label="Código de confirmação"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          autoFocus
          className="h-11"
        />
        <Button type="submit" isLoading={isLoading} disabled={code.length !== 6 || verificationLocked} className="h-11 w-full">
          {submitLabel}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" disabled={isLoading} onClick={() => {
            setChallengeId(null);
            setCode("");
            setError(null);
          }}>
            Alterar e-mail
          </Button>
          <Button type="button" variant="outline" disabled={isLoading || resendDelay > 0} onClick={() => void requestCode()}>
            {resendDelay > 0
              ? `Reenviar em ${resendDelay < 60 ? `${resendDelay}s` : `${Math.ceil(resendDelay / 60)} min`}`
              : "Reenviar código"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`space-y-4 ${className}`}>
      {error && (
        <Alert variant="destructive" className="flex items-center gap-2 text-xs py-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {/* Nome Completo */}
      <div className="space-y-1">
        <label className="block text-xs font-semibold text-slate-700">
          Nome Completo *
        </label>
        <div className="relative">
          <Input
            required
            placeholder="Ex: Maria dos Santos"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-11 rounded-xl text-xs pl-9"
            autoComplete="name"
          />
          <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
        </div>
      </div>

      {/* E-mail */}
      <div className="space-y-1">
        <label className="block text-xs font-semibold text-slate-700">
          E-mail *
        </label>
        <div className="relative">
          <Input
            type="email"
            required
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 rounded-xl text-xs pl-9"
            autoComplete="email"
          />
          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
        </div>
      </div>

      {/* Telefone / WhatsApp */}
      <div className="space-y-1">
        <label className="block text-xs font-semibold text-slate-700">
          Telefone / WhatsApp *
        </label>
        <div className="relative">
          <Input
            type="tel"
            required
            placeholder="(11) 99999-9999"
            value={phone}
            onChange={(e) => setPhone(normalizeBrazilianPhoneInput(e.target.value))}
            className="h-11 rounded-xl text-xs pl-9"
            autoComplete="tel"
          />
          <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
        </div>
      </div>

      {/* Paciente Menor de Idade (Proteção de Menores e LGPD) */}
      <div className="pt-1 pb-1">
        <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700">
          <input
            type="checkbox"
            checked={isMinor}
            onChange={(e) => setIsMinor(e.target.checked)}
            className="rounded accent-[var(--primary)]"
          />
          <span className="font-medium">O paciente é menor de 18 anos?</span>
        </label>

        {isMinor && (
          <div className="mt-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
            <span className="text-[11px] font-bold text-slate-800 block">
              Dados do Responsável Legal (Obrigatório)
            </span>

            <Input
              label="Nome do Responsável *"
              required
              placeholder="Nome completo do responsável"
              value={guardianFullName}
              onChange={(e) => setGuardianFullName(e.target.value)}
              className="h-10 text-xs"
            />

            <Input
              label="CPF do Responsável *"
              inputMode="numeric"
              required
              placeholder="11 dígitos"
              value={guardianCpf}
              onChange={(event) => setGuardianCpf(event.target.value.replace(/\D/g, "").slice(0, 11))}
              className="h-10 text-xs"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input
                label="WhatsApp do Responsável *"
                type="tel"
                required
                placeholder="(11) 99999-9999"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(normalizeBrazilianPhoneInput(e.target.value))}
                className="h-10 text-xs"
              />

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-700">
                  Grau de Parentesco
                </label>
                <select
                  value={guardianRelationship}
                  onChange={(e) => setGuardianRelationship(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                >
                  <option value="Mãe">Mãe</option>
                  <option value="Pai">Pai</option>
                  <option value="Tutor Legal">Tutor Legal</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Senhas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">
            Senha * (mín. 8 caracteres)
          </label>
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              required
              placeholder="Mínimo 8 dígitos"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-xl text-xs pl-9 pr-9"
              autoComplete="new-password"
            />
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute right-2.5 top-3 text-slate-400 hover:text-slate-600 p-1"
              aria-label={showPassword ? "Ocultar senha" : "Exibir senha"}
            >
              {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          {password.length > 0 && (
            <div className="pt-1 space-y-1">
              <div className="grid grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((lvl) => (
                  <div
                    key={lvl}
                    className={`h-1 rounded-full transition-colors ${
                      passwordStrength.score >= lvl ? passwordStrength.barClass : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
              <p className={`text-[11px] font-medium ${passwordStrength.textClass}`}>
                {passwordStrength.label}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">
            Confirmar Senha *
          </label>
          <div className="relative">
            <Input
              type={showConfirmPassword ? "text" : "password"}
              required
              placeholder="Repita a senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-11 rounded-xl text-xs pl-9 pr-9"
              autoComplete="new-password"
            />
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((p) => !p)}
              className="absolute right-2.5 top-3 text-slate-400 hover:text-slate-600 p-1"
              aria-label={showConfirmPassword ? "Ocultar confirmação de senha" : "Exibir confirmação de senha"}
            >
              {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          {confirmMatches && (
            <p className="text-[11px] font-medium text-emerald-700 flex items-center gap-1 pt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>As senhas coincidem</span>
            </p>
          )}
          {confirmMismatch && (
            <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1 pt-0.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>As senhas não coincidem</span>
            </p>
          )}
        </div>
      </div>

      {/* Termos e Privacidade */}
      <label className="flex items-start gap-2 pt-1 cursor-pointer select-none text-[11px] text-slate-500">
        <input
          type="checkbox"
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          required
          className="mt-0.5 rounded accent-[var(--primary)] shrink-0"
        />
        <span>
          Li e concordo com os{" "}
          <Link
            href="/termos"
            target="_blank"
            className="text-[var(--primary)] hover:underline font-semibold"
          >
            Termos de Uso
          </Link>{" "}
          e com a{" "}
          <Link
            href="/privacidade"
            target="_blank"
            className="text-[var(--primary)] hover:underline font-semibold"
          >
            Política de Privacidade
          </Link>
          .
        </span>
      </label>

      {/* Botão de Envio */}
      <Button
        type="submit"
        isLoading={isLoading}
        disabled={resendDelay > 0}
        className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs mt-2"
        style={{
          backgroundColor: "var(--button-bg, var(--primary))",
          color: "var(--button-fg, #ffffff)",
        }}
      >
        {resendDelay > 0 ? "Aguarde para solicitar outro código" : "Enviar código por e-mail"}
      </Button>

      {/* Link para Login */}
      {loginUrl && (
        <p className="text-center text-xs text-slate-500 pt-2">
          Já possui cadastro?{" "}
          <Link
            href={loginUrl}
            className="text-[var(--primary)] font-semibold hover:underline"
          >
            Fazer login
          </Link>
        </p>
      )}
    </form>
  );
}

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { normalizeBrazilianPhoneInput, normalizeCpfInput } from "@/lib/ux-helpers";
import { User, Phone, Mail, ShieldCheck, Eye, EyeOff, Lock, Send, UserPlus } from "pulsoicon-react";

export interface RegisteredPatient {
  id: string;
  fullName: string;
  email: string;
  emailSent: boolean;
  emailError: string | null;
  setupLink: string | null;
}

interface AdminPatientRegistrationFormProps {
  onCreated: (patient: RegisteredPatient) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSubmittingChange?: (submitting: boolean) => void;
  embedded?: boolean;
}

export function AdminPatientRegistrationForm({
  onCreated, onCancel, onDirtyChange, onSubmittingChange, embedded = false,
}: AdminPatientRegistrationFormProps) {
  const submitting = useRef(false);
  // Campos essenciais no cadastro rápido dentro da plataforma
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Toggle: enviar e-mail de cadastro com acesso à plataforma e link para criar senha
  const [sendAccessEmail, setSendAccessEmail] = useState(true);

  // Proteção ao menor de 18 anos (LGPD)
  const [isMinor, setIsMinor] = useState(false);
  const [guardianFullName, setGuardianFullName] = useState("");
  const [guardianCpf, setGuardianCpf] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("Mãe");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isDirty = Boolean(fullName || email || phone || password || guardianFullName || guardianCpf || guardianPhone);
  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    setErrorMessage(null);

    if (fullName.trim().length < 3) {
      setErrorMessage("Informe o nome completo do paciente.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Informe um endereço de e-mail válido.");
      return;
    }
    if (phone.trim().length < 8) {
      setErrorMessage("Informe o WhatsApp / telefone do paciente.");
      return;
    }
    if (!sendAccessEmail && password.trim().length < 8) {
      setErrorMessage(
        "Crie uma senha de no mínimo 8 caracteres ou ative o envio de e-mail com link para o paciente criar a senha."
      );
      return;
    }
    if (password.trim().length > 0 && password.trim().length < 8) {
      setErrorMessage("A senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (isMinor && (!guardianFullName.trim() || guardianCpf.replace(/\D/g, "").length !== 11 || !guardianPhone.trim())) {
      setErrorMessage(
        "Para menores de 18 anos, informe nome, CPF e telefone do responsável legal."
      );
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    onSubmittingChange?.(true);

    try {
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password: password.trim() || undefined,
          sendAccessEmail,
          isMinor,
          guardianFullName: isMinor ? guardianFullName.trim() : undefined,
          guardianCpf: isMinor ? guardianCpf : undefined,
          guardianPhone: isMinor ? guardianPhone.trim() : undefined,
          guardianRelationship: isMinor ? guardianRelationship : undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.error || "Não foi possível cadastrar o paciente.");
        return;
      }

      onCreated({
        id: data.patient.id,
        fullName: data.patient.fullName,
        email: data.patient.email,
        emailSent: Boolean(data.emailSent),
        emailError: data.emailError || null,
        setupLink: data.setupLink || null,
      });
    } catch {
      setErrorMessage("Erro de comunicação com o servidor ao cadastrar o paciente.");
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
      onSubmittingChange?.(false);
    }
  };

  const fields = (
    <fieldset disabled={isSubmitting} className="space-y-4">
      {/* Nome Completo */}
      <Input
        label="Nome Completo *"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        placeholder="Ex: Maria Carolina da Silva"
        leftIcon={<User className="h-4 w-4" />}
        required
      />

      {/* E-mail e WhatsApp */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="E-mail *"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="paciente@email.com"
          leftIcon={<Mail className="h-4 w-4" />}
          required
        />

        <Input
          label="WhatsApp / Telefone *"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(normalizeBrazilianPhoneInput(e.target.value))}
          placeholder="(11) 99999-9999"
          leftIcon={<Phone className="h-4 w-4" />}
          required
        />
      </div>

      {/* Toggle: Enviar e-mail de cadastro com acesso e link para criar senha */}
      <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#191919] p-4 flex items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
            <Send className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
            <span>Enviar e-mail de cadastro com acesso à plataforma</span>
          </p>
          <p className="text-[11px] text-[#666666] dark:text-[#999999] leading-relaxed">
            Avisa por e-mail que o paciente foi cadastrado e envia um link direto (válido por 48h) para ele criar a própria senha.
          </p>
        </div>
        <ToggleSwitch
          checked={sendAccessEmail}
          onChange={setSendAccessEmail}
          label="Enviar e-mail de cadastro com acesso à plataforma"
        />
      </div>

      {/* Criar Senha */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block">
          {sendAccessEmail
            ? "Criar Senha Inicial (Opcional — o paciente também recebe o link)"
            : "Criar Senha de Acesso (mín. 8 caracteres) *"}
        </label>
        <div className="relative">
          <Input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              sendAccessEmail
                ? "Opcional: deixe em branco para o paciente criar pelo link do e-mail"
                : "Digite uma senha de no mínimo 8 caracteres"
            }
            leftIcon={<Lock className="h-4 w-4" />}
            required={!sendAccessEmail}
            minLength={password.length > 0 ? 8 : undefined}
            autoComplete="new-password"
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#171717] dark:hover:text-white cursor-pointer"
            aria-label="Mostrar ou ocultar senha"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p className="text-[11px] text-[#737373] dark:text-[#999999]">
          A senha é protegida com hash criptográfico — depois do cadastro ela não pode ser visualizada, apenas substituída ou redefinida por e-mail.
        </p>
      </div>

      {/* Proteção ao Menor de Idade (LGPD) */}
      <div className="pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-3">
        <label className="flex items-center gap-2.5 cursor-pointer text-xs text-[#404040] dark:text-[#D0D0D0]">
          <input
            type="checkbox"
            checked={isMinor}
            onChange={(e) => setIsMinor(e.target.checked)}
            className="rounded border-[#D4D4D4] dark:border-[#525252] accent-[var(--primary)] h-4 w-4 cursor-pointer"
          />
          <span className="font-semibold">
            O paciente é menor de 18 anos? (Proteção ao Menor de Idade — LGPD)
          </span>
        </label>

        {isMinor && (
          <div className="p-4 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-3">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" />
              <span>Dados do Responsável Legal (Obrigatório para menores)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <Input
                  label="Nome do Responsável *"
                  value={guardianFullName}
                  onChange={(e) => setGuardianFullName(e.target.value)}
                  placeholder="Nome completo do responsável"
                  required={isMinor}
                />
              </div>
              <Input
                label="CPF do Responsável *"
                inputMode="numeric"
                value={guardianCpf}
                onChange={(e) => setGuardianCpf(normalizeCpfInput(e.target.value))}
                placeholder="000.000.000-00"
                required
              />
              <Input
                label="Telefone do Responsável *"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(normalizeBrazilianPhoneInput(e.target.value))}
                placeholder="(11) 99999-9999"
                required={isMinor}
              />
              <Select
                label="Grau de Parentesco"
                value={guardianRelationship}
                onChange={(e) => setGuardianRelationship(e.target.value)}
              >
                <option value="Mãe">Mãe</option>
                <option value="Pai">Pai</option>
                <option value="Tutor Legal">Tutor Legal</option>
                <option value="Outro">Outro</option>
              </Select>
            </div>
          </div>
        )}
      </div>
    </fieldset>
  );

  return (
    <div className="space-y-4">
      {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}
      <form onSubmit={handleSubmit} className="space-y-5">
        {embedded ? fields : (
          <Card className="shadow-xs">
            <CardHeader className="p-5 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <User className="h-4 w-4 text-[var(--primary)]" />
                <span>Dados de Cadastro e Acesso</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Sem necessidade de confirmação de e-mail — o paciente fica ativo imediatamente.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5">{fields}</CardContent>
          </Card>
        )}

        {/* Ações */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {embedded ? "Voltar" : "Cancelar"}
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            className="w-full sm:w-auto px-6 gap-2"
          >
            <UserPlus className="h-4 w-4" />
            <span>{embedded ? "Cadastrar e continuar" : "Cadastrar Paciente"}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}

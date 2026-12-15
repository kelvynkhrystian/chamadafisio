"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { normalizeBrazilianPhoneInput, normalizeCpfInput } from "@/lib/ux-helpers";
import { User, Phone, Mail, ShieldCheck, UserPlus } from "pulsoicon-react";

export interface RegisteredPatient {
  id: string;
  fullName: string;
  email: string | null;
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
  const [isMinor, setIsMinor] = useState(false);
  const [guardianFullName, setGuardianFullName] = useState("");
  const [guardianCpf, setGuardianCpf] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("Mãe");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isDirty = Boolean(fullName || email || phone || guardianFullName || guardianCpf || guardianPhone);
  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    setErrorMessage(null);

    if (!fullName.trim()) {
      setErrorMessage("Informe o nome do paciente.");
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
        label="Nome do paciente *"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        placeholder="Ex: Maria Carolina da Silva"
        leftIcon={<User className="h-4 w-4" />}
        maxLength={160}
        required
      />

      {/* E-mail e WhatsApp */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="E-mail (opcional)"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="paciente@email.com"
          leftIcon={<Mail className="h-4 w-4" />}
        />

        <Input
          label="WhatsApp / Telefone (opcional)"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(normalizeBrazilianPhoneInput(e.target.value))}
          placeholder="(11) 99999-9999"
          leftIcon={<Phone className="h-4 w-4" />}
        />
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

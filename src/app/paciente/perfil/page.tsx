"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/feedback-provider";
import { User, KeyRound, CheckCircle2, AlertTriangle, ShieldCheck, Info } from "pulsoicon-react";

interface GuardianInfo {
  id: string;
  fullName: string;
  phone: string;
  relationship?: string;
}

interface PatientProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  isMinor: boolean;
  guardians?: GuardianInfo[];
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits.length > 0 ? `(${digits}` : "";
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export default function PatientProfilePage() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Campos essenciais do perfil: somente Nome, Telefone e E-mail
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  // Estados de feedback do Perfil
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);

  // Estados do Modal de Alteração de Senha
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordSuccessMessage, setPasswordSuccessMessage] = useState<string | null>(null);
  const [passwordErrorMessage, setPasswordErrorMessage] = useState<string | null>(null);

  const fetchProfile = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/patient/profile");
      if (res.ok) {
        const data = await res.json();
        if (data.patient) {
          setProfile(data.patient);
          setFullName(data.patient.fullName || "");
          setPhone(data.patient.phone ? maskPhone(data.patient.phone) : "");
        }
      }
    } catch (e) {
      console.error("Falha ao carregar perfil:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaveError(null);
    setProfileSaveSuccess(false);
    setIsSavingProfile(true);

    try {
      const res = await fetch("/api/patient/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = data.error || "Erro ao salvar informações do perfil.";
        setProfileSaveError(msg);
        toast.error(msg);
        setIsSavingProfile(false);
        return;
      }

      setProfile(data.patient);
      setProfileSaveSuccess(true);
      toast.success("Perfil atualizado com sucesso!");
      setTimeout(() => setProfileSaveSuccess(false), 4000);
    } catch {
      const msg = "Erro de comunicação com o servidor.";
      setProfileSaveError(msg);
      toast.error(msg);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordErrorMessage(null);
    setPasswordSuccessMessage(null);

    if (newPassword.length < 8) {
      setPasswordErrorMessage("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordErrorMessage("A confirmação de senha não confere.");
      return;
    }

    setIsSubmittingPassword(true);

    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = data.error || "Não foi possível alterar a senha.";
        setPasswordErrorMessage(msg);
        toast.error(msg);
        setIsSubmittingPassword(false);
        return;
      }

      setPasswordSuccessMessage("Senha alterada com sucesso!");
      toast.success("Senha alterada com sucesso!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordSuccessMessage(null);
      }, 1500);
    } catch {
      const msg = "Erro de comunicação ao alterar senha.";
      setPasswordErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  if (isLoading || !profile) {
    return (
      <div className="space-y-6 w-full">
        <div className="h-8 w-60 bg-[#E5E5E5] dark:bg-[#242424] rounded animate-pulse" />
        <div className="h-64 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
          Meu Perfil de Paciente
        </h1>
        <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">
          Gerencie seu nome, telefone de contato, e-mail e senha de acesso.
        </p>
      </div>

      {profileSaveSuccess && (
        <Alert variant="success" className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Perfil atualizado com sucesso.</span>
        </Alert>
      )}

      {profileSaveError && (
        <Alert variant="destructive" className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{profileSaveError}</span>
        </Alert>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">Dados da Conta</CardTitle>
            </div>
            <CardDescription>
              Suas informações essenciais de identificação e contato
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Nome Completo *"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome completo"
                required
              />

              <Input
                label="Telefone / WhatsApp *"
                value={phone}
                onChange={(e) => setPhone(maskPhone(e.target.value))}
                placeholder="(00) 00000-0000"
                required
                maxLength={15}
              />
            </div>

            <Input
              label="E-mail de Cadastro"
              type="email"
              value={profile.email}
              disabled
              readOnly
              helperText="Utilizado para acesso à sua conta. Caso precise alterar o e-mail, solicite ao profissional."
            />

            {profile.isMinor && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                  <Info className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>Paciente Menor de Idade</span>
                </div>
                {profile.guardians && profile.guardians.length > 0 && (
                  <div className="text-[11px] text-amber-900 dark:text-amber-200">
                    <strong>Responsável:</strong> {profile.guardians[0].fullName} (
                    {profile.guardians[0].relationship || "Responsável"}) •{" "}
                    <strong>Tel:</strong> {maskPhone(profile.guardians[0].phone || "")}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
              <Button type="submit" size="md" isLoading={isSavingProfile} className="w-full sm:w-auto">
                Salvar alterações
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* SEGURANÇA E ACESSO DA CONTA */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Acesso e Segurança da Conta</CardTitle>
          </div>
          <CardDescription>
            Credenciais utilizadas para entrar no portal do paciente
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="p-4 bg-[#F8F8F8] dark:bg-[#141414] rounded-xl space-y-4 border border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5]">
                    E-mail de Login:
                  </span>
                  <Badge variant="outline" className="font-mono text-[11px] break-all max-w-full">
                    {profile.email}
                  </Badge>
                </div>
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Identificador principal da sua conta no consultório.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5]">
                  Senha de Acesso:
                </span>
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Você pode definir uma nova senha a qualquer momento confirmando sua senha atual.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto gap-1.5 shrink-0"
                onClick={() => {
                  setPasswordErrorMessage(null);
                  setPasswordSuccessMessage(null);
                  setIsPasswordModalOpen(true);
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Alterar Senha</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* MODAL: ALTERAR SENHA */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        title="Alterar Senha de Acesso"
        description="Mantenha sua conta protegida fornecendo sua senha atual"
      >
        <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
          {passwordErrorMessage && <Alert variant="destructive">{passwordErrorMessage}</Alert>}
          {passwordSuccessMessage && <Alert variant="success">{passwordSuccessMessage}</Alert>}

          <Input
            label="Senha Atual *"
            type="password"
            placeholder="Digite sua senha atual"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />

          <Input
            label="Nova Senha (mínimo 8 caracteres) *"
            type="password"
            placeholder="Digite a nova senha"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />

          <Input
            label="Confirmar Nova Senha *"
            type="password"
            placeholder="Repita a nova senha"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            required
          />

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-[#E5E5E5] dark:border-[#333333]">
            <Button
              type="button"
              variant="ghost"
              className="w-full sm:w-auto border border-[#E5E5E5] dark:border-[#333333] sm:border-transparent"
              onClick={() => setIsPasswordModalOpen(false)}
              disabled={isSubmittingPassword}
            >
              Cancelar
            </Button>
            <Button type="submit" isLoading={isSubmittingPassword} className="w-full sm:w-auto">
              Salvar Nova Senha
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

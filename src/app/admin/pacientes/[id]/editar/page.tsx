"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import {
  ArrowLeft,
  User,
  ShieldCheck,
  Save,
} from "pulsoicon-react";

interface PatientData {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  isActive: boolean;
}

export default function AdminEditarPacientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [patient, setPatient] = useState<PatientData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Campos Editáveis
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Estados de Envio e Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Proteção de Alterações Não Salvas
  const [initialData, setInitialData] = useState<string>("");
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    fetch(`/api/patients/${id}?view=edit`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Paciente não encontrado.");
        return res.json();
      })
      .then((data: PatientData) => {
        setPatient(data);
        setFullName(data.fullName || "");
        setEmail(data.email || "");
        setPhone(data.phone || "");
        setIsActive(data.isActive ?? true);

        setInitialData(
          JSON.stringify({
            fullName: data.fullName || "",
            email: data.email || "",
            phone: data.phone || "",


            isActive: data.isActive ?? true,
          })
        );
        setIsLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setErrorMessage("Não foi possível carregar os dados deste paciente.");
        setIsLoading(false);
      });
  }, [id]);

  const isDirty = () => {
    const current = JSON.stringify({
      fullName,
      email,
      phone,


      isActive,
    });
    return initialData !== "" && current !== initialData;
  };

  const handleCancel = () => {
    if (isDirty()) {
      setShowExitConfirm(true);
    } else {
      router.push(`/admin/pacientes/${id}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/patients/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email: email.trim(),
          phone,


          isActive,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.error || "Não foi possível atualizar o paciente.");
        setIsSubmitting(false);
        return;
      }

      setSuccessMessage("Cadastro atualizado com sucesso! Redirecionando...");
      setTimeout(() => {
        router.push(`/admin/pacientes/${id}`);
      }, 1200);
    } catch {
      setErrorMessage("Erro de comunicação com o servidor ao atualizar o cadastro.");
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 w-full py-8">
        <div className="h-8 w-48 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
        <div className="h-64 bg-[#E5E5E5] dark:bg-[#242424] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <h2 className="text-xl font-bold">Paciente não encontrado</h2>
        <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
          O registro solicitado não existe ou você não possui autorização para visualizá-lo.
        </p>
        <Link href="/admin/pacientes">
          <Button variant="outline" size="sm">Voltar para Pacientes</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full pb-12">
      {/* ================= BARRA DE TOPO & VOLTAR ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E5E5E5] dark:border-[#333333]">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCancel}
            className="gap-1.5 text-xs px-2 sm:px-3"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar para a Ficha do Paciente</span>
          </Button>

          <span className="hidden sm:inline text-[#D4D4D4] dark:text-[#404040]">|</span>

          <nav className="hidden sm:flex text-xs text-[#737373] dark:text-[#A6A6A6] items-center gap-1.5 truncate">
            <Link href="/admin/pacientes" className="hover:underline">
              Pacientes
            </Link>
            <span>&gt;</span>
            <Link href={`/admin/pacientes/${id}`} className="hover:underline truncate max-w-[150px]">
              {patient.fullName}
            </Link>
            <span>&gt;</span>
            <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Editar Cadastro
            </span>
          </nav>
        </div>
      </div>

      {/* ================= TÍTULO DA PÁGINA ================= */}
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5] break-words">
          Editar Cadastro: {patient.fullName}
        </h1>
        <p className="text-xs sm:text-sm text-[#525252] dark:text-[#A6A6A6] mt-1">
          Atualize os dados de contato e a situação do cadastro.
        </p>
      </div>

      {errorMessage && (
        <Alert variant="destructive" title="Erro na Atualização">
          {errorMessage}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Sucesso">
          {successMessage}
        </Alert>
      )}

      {/* ================= FORMULÁRIO DEDICADO ================= */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SEÇÃO 1: DADOS PESSOAIS */}
        <Card className="shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <User className="h-4 w-4 text-[var(--primary)]" />
              <span>Nome e contato</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Informações usadas para identificar e contatar o paciente
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Nome Completo *"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <Input
                label="E-mail (opcional)"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="WhatsApp (opcional)"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* SEÇÃO 3: SITUAÇÃO CADASTRAL */}
        <Card className="shadow-xs">
          <CardHeader className="p-5 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
              <span>Situação Cadastral</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Controle de status ativo ou inativo do paciente
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-[#E5E5E5] text-[var(--primary)] focus:ring-[var(--primary)] h-4 w-4 cursor-pointer"
              />
              <div>
                <span className="font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] block">
                  Paciente Ativo
                </span>
                <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">
                  Desmarcar esta opção suspende novos agendamentos públicos mantendo prontuários preservados.
                </span>
              </div>
            </label>
          </CardContent>
        </Card>

        {/* BOTÕES DE AÇÃO */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-[#E5E5E5] dark:border-[#333333]">
          <Button
            type="button"
            variant="ghost"
            onClick={handleCancel}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            isLoading={isSubmitting}
            className="w-full sm:w-auto gap-2 shadow-xs"
          >
            <Save className="h-4 w-4" />
            <span>Salvar Alterações</span>
          </Button>
        </div>
      </form>

      {/* SEÇÃO 4: ACESSO E SENHA DO PACIENTE (NUNCA EXIBE A SENHA ANTIGA) */}


      {/* MODAL DE CONFIRMAÇÃO AO SAIR COM DADOS NÃO SALVOS */}
      <Modal
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        title="Descartar Alterações?"
        description="Você realizou modificações nos dados que ainda não foram salvas."
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#737373] dark:text-[#A6A6A6]">
            Se você sair agora, as alterações feitas neste formulário serão descartadas. Deseja continuar editando ou sair sem salvar?
          </p>
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#333333]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowExitConfirm(false)}
              className="w-full sm:w-auto"
            >
              Continuar Editando
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setShowExitConfirm(false);
                router.push(`/admin/pacientes/${id}`);
              }}
              className="w-full sm:w-auto"
            >
              Descartar e Sair
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

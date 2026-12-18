"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { cn, formatDate } from "@/lib/utils";
import { buildWhatsAppLink, formatPhoneDisplay } from "@/lib/phone-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { StepProgress } from "@/components/ui/step-progress";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import styles from "./patient-card.module.css";
import {
  ArrowLeft,
  ArrowRight,
  Users,
  Plus,
  Search,
  Phone,
  Mail,
  ChevronRight,
  Trash2,
  Archive,
  RotateCcw,
  AlertTriangle,
  FileText,
  Calendar,
  DollarSign,
} from "pulsoicon-react";

const patientOutlineAction = "border border-[var(--primary)]/35 bg-white text-[var(--primary-text,var(--primary))] dark:border-[var(--primary)]/35 dark:bg-[#242424] dark:text-[#F5F5F5]";

interface Patient {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  cpf?: string;
  isMinor: boolean;
  isActive: boolean;
  createdAt: string;
  guardians: Array<{
    fullName: string;
    relationship: string;
    phone: string;
  }>;
  _count: {
    appointments: number;
    clinicalRecords: number;
  };
}

interface DeletionCheckResult {
  patient: {
    id: string;
    fullName: string;
    email: string;
  };
  dependencies: {
    clinicalRecordsCount: number;
    appointmentsCount: number;
    paymentsCount: number;
    appointmentPackagesCount: number;
    fileSharesCount: number;
    anamnesisCount: number;
  };
  hasProtectedRecords: boolean;
  canPermanentlyDelete: boolean;
  explanation: string;
}

export default function AdminPatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ARCHIVED" | "ALL">("ACTIVE");
  const [isLoading, setIsLoading] = useState(true);

  // Estados do Modal de Exclusão / Arquivamento
  const [patientToDelete, setPatientToDelete] = useState<Patient | null>(null);
  const [deletionInfo, setDeletionInfo] = useState<DeletionCheckResult | null>(null);
  const [isLoadingCheck, setIsLoadingCheck] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [confirmationInput, setConfirmationInput] = useState("");
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteMode, setDeleteMode] = useState<"ARCHIVE" | "PERMANENT">("ARCHIVE");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchPatients = () => {
    setIsLoading(true);
    fetch(`/api/patients?status=${statusFilter}&search=${encodeURIComponent(search)}`)
      .then((res) => res.json())
      .then((data) => {
        setPatients(Array.isArray(data) ? data : []);
        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("q");
      if (q) setSearch(q);
    }
  }, []);

  useEffect(() => {
    fetchPatients();
  }, [search, statusFilter]);

  // Abre modal e carrega verificação de dependências
  const handleOpenDeleteModal = async (e: React.MouseEvent, patient: Patient) => {
    e.preventDefault();
    e.stopPropagation();
    setPatientToDelete(patient);
    setDeletionInfo(null);
    setConfirmationInput("");
    setDeleteStep(1);
    setDeleteMode("ARCHIVE");
    setIsLoadingCheck(true);

    try {
      const res = await fetch(`/api/patients/${patient.id}/deletion-check`);
      if (res.ok) {
        const data = await res.json();
        setDeletionInfo(data);
      }
    } catch (err) {
      console.error("Erro ao verificar dependências do paciente:", err);
    } finally {
      setIsLoadingCheck(false);
    }
  };

  // Executa arquivamento ou exclusão permanente
  const handleConfirmAction = async (actionMode: "ARCHIVE" | "PERMANENT") => {
    if (!patientToDelete) return;
    setIsProcessing(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/patients/${patientToDelete.id}?action=${actionMode}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionMode }),
      });

      const data = await res.json();

      if (res.ok) {
        setFeedback({
          type: "success",
          message: data.message || "Operação realizada com sucesso.",
        });

        // Atualiza a lista na tela sem precisar recarregar
        if (actionMode === "PERMANENT") {
          setPatients((prev) => prev.filter((p) => p.id !== patientToDelete.id));
        } else if (actionMode === "ARCHIVE") {
          if (statusFilter === "ACTIVE") {
            setPatients((prev) => prev.filter((p) => p.id !== patientToDelete.id));
          } else {
            setPatients((prev) =>
              prev.map((p) => (p.id === patientToDelete.id ? { ...p, isActive: false } : p))
            );
          }
        }

        setPatientToDelete(null);
      } else {
        setFeedback({
          type: "error",
          message: data.error || "Não foi possível concluir a exclusão.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de comunicação com o servidor ao excluir paciente.",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Restaurar paciente arquivado
  const handleRestorePatient = async (e: React.MouseEvent, patientId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setIsLoading(true);
    try {
      const res = await fetch(`/api/patients/${patientId}?action=RESTORE`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        setFeedback({
          type: "success",
          message: data.message || "Paciente restaurado com sucesso.",
        });
        fetchPatients();
      } else {
        setFeedback({
          type: "error",
          message: data.error || "Erro ao restaurar paciente.",
        });
        setIsLoading(false);
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de comunicação ao restaurar paciente.",
      });
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">Gestão de Pacientes</h1>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-1">
            Acesse prontuários clínicos, histórico de sessões, documentos e cadastro de clientes.
          </p>
        </div>

        <Link href="/admin/pacientes/novo" className="w-full sm:w-auto">
          <Button className="w-full sm:w-auto gap-2">
            <Plus className="h-4 w-4" />
            <span>Cadastrar Paciente</span>
          </Button>
        </Link>
      </div>

      {feedback && (
        <Alert
          variant={feedback.type === "success" ? "success" : "destructive"}
        >
          {feedback.message}
        </Alert>
      )}

      {/* Barra de Filtros e Busca */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="w-full sm:max-w-md flex-1">
          <Input
            placeholder="Buscar por nome, e-mail ou telefone..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <HorizontalSubnav fitMobile aria-label="Status dos pacientes" activeValue={statusFilter}>
          {[
            { id: "ACTIVE", label: "Ativos" },
            { id: "ARCHIVED", label: "Arquivados" },
            { id: "ALL", label: "Todos" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
              aria-pressed={statusFilter === tab.id}
              className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg font-medium transition-colors cursor-pointer select-none border text-center ${
                statusFilter === tab.id
                  ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] border-transparent shadow-xs"
                  : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border-[var(--primary)]/25 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#202020] dark:text-[#D0D0D0] dark:border-[#393939] dark:hover:bg-[#292929]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </HorizontalSubnav>
      </div>

      {/* Lista de Pacientes */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : patients.length > 0 ? (
        <div className="grid grid-cols-1 gap-3.5 sm:gap-5">
          {patients.map((patient) => {
            const whatsappUrl = patient.phone ? buildWhatsAppLink(patient.phone) : null;

            return (
              <Card key={patient.id} className={cn(styles.card, "relative isolate grid cursor-pointer transition-colors sm:grid-cols-[minmax(0,1fr)_auto]")}>
                <CardHeader className="min-w-0 pb-3 sm:col-start-1 sm:row-start-1 sm:pr-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <CardTitle className={cn(styles.copy, "text-base font-bold break-words")}>{patient.fullName}</CardTitle>
                      {patient.isMinor && (
                        <Badge variant="warning" className="text-[10px]">
                          Menor de Idade
                        </Badge>
                      )}
                      {!patient.isActive && (
                        <Badge variant="destructive" className="text-[10px]">
                          Arquivado / Inativo
                        </Badge>
                      )}
                    </div>
                    <CardDescription className={cn(styles.copy, "text-xs mt-1")}>
                      Cadastrado em {formatDate(patient.createdAt)}
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="space-y-2.5 pb-3 pt-0 text-xs sm:col-span-2 sm:row-start-2 sm:pb-6">
                  <div className={cn(styles.copy, "flex items-center gap-2 text-[#525252] dark:text-[#A6A6A6]")}>
                    <Phone className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                    <span>{formatPhoneDisplay(patient.phone) || "Sem telefone"}</span>
                  </div>
                  <div className={cn(styles.copy, "flex items-center gap-2 text-[#525252] dark:text-[#A6A6A6] min-w-0")}>
                    <Mail className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                    <span className="break-all">{patient.email || "Sem e-mail"}</span>
                  </div>

                  {patient.isMinor && patient.guardians.length > 0 && (
                    <div className={cn(styles.copy, styles.divider, "pt-2.5 border-t border-[#E5E5E5] dark:border-[#333333] text-[11px] text-amber-700 dark:text-amber-400")}>
                      Responsável: <strong>{patient.guardians[0].fullName}</strong> ({patient.guardians[0].relationship})
                    </div>
                  )}

                  <div className={cn(styles.copy, styles.divider, "flex flex-wrap items-center gap-x-4 gap-y-1 pt-2.5 border-t border-[#E5E5E5] dark:border-[#333333] text-[11px] font-medium text-[#737373] dark:text-[#A6A6A6]")}>
                    <span>{patient._count.appointments} consulta(s)</span>
                    <span>{patient._count.clinicalRecords} nota(s) de prontuário</span>
                  </div>
                </CardContent>
                <div className="flex min-w-0 flex-nowrap items-center gap-1.5 px-5 pb-5 sm:col-start-2 sm:row-start-1 sm:justify-self-end sm:self-start sm:gap-2 sm:px-6 sm:pb-0 sm:pt-6">
                  <Link
                    href={`/admin/pacientes/${patient.id}`}
                    aria-label={`Ver detalhes de ${patient.fullName}`}
                    className={cn(styles.action, patientOutlineAction, "inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-xl px-2 text-xs sm:px-3 font-semibold after:absolute after:inset-0 after:z-10 after:rounded-2xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-[var(--primary)]")}
                  >
                    <span className="truncate">Ver detalhes</span>
                    <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  </Link>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Abrir WhatsApp de ${patient.fullName}`}
                      className={cn(styles.action, "relative z-20 inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-xl bg-[var(--button-bg,var(--primary))] px-2 text-xs sm:px-3 font-semibold text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2")}
                    >
                      <WhatsAppIcon variant="white" className="h-4 w-4 shrink-0" />
                      <span className="truncate">WhatsApp</span>
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={(e) => handleOpenDeleteModal(e, patient)}
                    title="Excluir ou arquivar paciente"
                    aria-label={`Excluir ou arquivar ${patient.fullName}`}
                    className={cn(styles.action, patientOutlineAction, "relative z-20")}
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  </Button>

                  {/* Botão de Restaurar se inativo */}
                  {!patient.isActive && (
                    <button
                      type="button"
                      onClick={(e) => handleRestorePatient(e, patient.id)}
                      title="Restaurar paciente ativo"
                      aria-label="Restaurar paciente ativo"
                      className={cn(styles.action, "relative z-20 shrink-0 p-2 rounded-lg text-[#737373] dark:text-[#A6A6A6] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 transition-colors cursor-pointer")}
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" />
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="p-12 text-center text-[#737373] dark:text-[#A6A6A6]">
          <Users className="h-10 w-10 mx-auto text-[#737373] dark:text-[#A6A6A6] mb-3" />
          <p className="font-medium text-[#171717] dark:text-[#F5F5F5]">Nenhum paciente encontrado.</p>
          <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1">
            {statusFilter === "ARCHIVED"
              ? "Não existem pacientes arquivados no momento."
              : "Cadastre um novo paciente manualmente ou aguarde novos agendamentos públicos."}
          </p>
        </Card>
      )}

      {/* Modal de Exclusão / Arquivamento de Paciente (2 Etapas — Progressive Disclosure) */}
      <Modal
        isOpen={!!patientToDelete}
        onClose={() => !isProcessing && setPatientToDelete(null)}
        title={deletionInfo?.hasProtectedRecords ? "Arquivar ou Excluir Paciente" : "Excluir Paciente"}
      >
        <div className="space-y-4 pt-1">
          {isLoadingCheck ? (
            <div className="py-8 text-center text-xs text-[#737373] dark:text-[#A6A6A6]">
              Verificando histórico clínico e dependências do paciente...
            </div>
          ) : deletionInfo ? (
            <>
              <StepProgress
                variant="compact"
                steps={[
                  { id: 1, label: "Escolher Ação", shortLabel: "Ação" },
                  { id: 2, label: "Confirmação", shortLabel: "Confirmar" },
                ]}
                currentStep={deleteStep}
                onStepClick={(stepId) => {
                  if (stepId < deleteStep) setDeleteStep(1);
                }}
              />

              {deleteStep === 1 && (
                <div className="space-y-4">
                  {/* Identificação do Paciente */}
                  <div className="p-3 bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-xl space-y-1">
                    <div className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                      {deletionInfo.patient.fullName}
                    </div>
                    <div className="text-xs text-[#737373] dark:text-[#A6A6A6]">{deletionInfo.patient.email}</div>
                  </div>

                  {/* Resumo de Dependências */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A]">
                      <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex items-center gap-1">
                        <FileText className="h-3 w-3 shrink-0" />
                        <span>Prontuários</span>
                      </div>
                      <div className="font-bold text-sm mt-0.5 tabular-nums text-[#171717] dark:text-[#F5F5F5]">{deletionInfo.dependencies.clinicalRecordsCount}</div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A]">
                      <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex items-center gap-1">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>Consultas</span>
                      </div>
                      <div className="font-bold text-sm mt-0.5 tabular-nums text-[#171717] dark:text-[#F5F5F5]">{deletionInfo.dependencies.appointmentsCount}</div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#1A1A1A]">
                      <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex items-center gap-1">
                        <DollarSign className="h-3 w-3 shrink-0" />
                        <span>Pagamentos</span>
                      </div>
                      <div className="font-bold text-sm mt-0.5 tabular-nums text-[#171717] dark:text-[#F5F5F5]">{deletionInfo.dependencies.paymentsCount}</div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setDeleteMode("ARCHIVE")}
                      className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        deleteMode === "ARCHIVE"
                          ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40"
                          : "border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#171717] hover:border-amber-400/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <Archive className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>Deixar Conta Inativa (Recomendado)</span>
                        </span>
                        <Badge variant="warning" className="text-[10px]">Preserva Prontuários</Badge>
                      </div>
                      <p className="text-[11px] text-[#525252] dark:text-[#BDBDBD] mt-1 leading-relaxed">
                        Bloqueia acesso e oculta da lista ativa, mantendo prontuários protegidos (guarda legal CFP/CFM).
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteMode("PERMANENT")}
                      className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        deleteMode === "PERMANENT"
                          ? "border-red-500 bg-red-500/10 ring-1 ring-red-500/40"
                          : "border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#171717] hover:border-red-400/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-red-900 dark:text-red-200 flex items-center gap-1.5">
                          <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
                          <span>Apagar Definitivamente a Conta</span>
                        </span>
                        <Badge variant="destructive" className="text-[10px]">Irreversível</Badge>
                      </div>
                      <p className="text-[11px] text-[#525252] dark:text-[#BDBDBD] mt-1 leading-relaxed">
                        Remove permanentemente a conta e todos os registros vinculados sob responsabilidade do titular.
                      </p>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#333333]">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isProcessing}
                      onClick={() => setPatientToDelete(null)}
                      className="w-full sm:w-auto"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setConfirmationInput("");
                        setDeleteStep(2);
                      }}
                      className="w-full sm:w-auto gap-1.5 cursor-pointer"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {deleteStep === 2 && (
                <div className="space-y-4">
                  {deleteMode === "ARCHIVE" ? (
                    <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-500/10 space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-amber-900 dark:text-amber-200">
                        <Archive className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <span>Confirmar Inativação de {deletionInfo.patient.fullName}</span>
                      </div>
                      <p className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                        Bloqueia o login e agendamentos, revoga sessões ativas e oculta da listagem ativa. Todos os prontuários e históricos são mantidos protegidos para guarda legal do CFP/CFM e podem ser reativados a qualquer momento.
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-500/10 space-y-3">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-red-900 dark:text-red-200">
                        <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                        <span>Confirmar Exclusão Definitiva de {deletionInfo.patient.fullName}</span>
                      </div>
                      <p className="text-xs text-red-950 dark:text-red-200 leading-relaxed">
                        Exclui permanentemente a conta do paciente e todos os seus registros do sistema. Esta decisão é irreversível.
                      </p>
                      <div className="space-y-1.5 pt-1">
                        <label className="text-[11px] font-semibold text-red-900 dark:text-red-200 block">
                          Digite <strong>APAGAR</strong> para autorizar:
                        </label>
                        <Input
                          placeholder='Digite "APAGAR"'
                          value={confirmationInput}
                          onChange={(e) => setConfirmationInput(e.target.value)}
                          className="bg-white dark:bg-[#141414] h-9 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#333333]">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isProcessing}
                      onClick={() => setDeleteStep(1)}
                      className="w-full sm:w-auto gap-1.5"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Voltar</span>
                    </Button>
                    {deleteMode === "ARCHIVE" ? (
                      <Button
                        type="button"
                        size="sm"
                        isLoading={isProcessing}
                        onClick={() => handleConfirmAction("ARCHIVE")}
                        className="w-full sm:w-auto gap-1.5 text-xs font-semibold"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        <span>Deixar Conta Inativa</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        isLoading={isProcessing}
                        disabled={
                          confirmationInput.trim().toUpperCase() !== "APAGAR" &&
                          confirmationInput.trim().toUpperCase() !== "EXCLUIR"
                        }
                        onClick={() => handleConfirmAction("PERMANENT")}
                        className="w-full sm:w-auto gap-1.5 text-xs font-semibold"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Apagar Definitivamente</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-4 text-center text-xs text-red-500">
              Não foi possível carregar as informações do paciente.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

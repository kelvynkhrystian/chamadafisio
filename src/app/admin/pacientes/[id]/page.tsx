"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  formatDate,
  formatTime,
  formatBRL,
  formatAppointmentStatus,
  formatModality,
  formatPaymentStatus,
  formatPaymentMethod,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { StepProgress } from "@/components/ui/step-progress";
import {
  ClinicalMoodFace,
  ClinicalMoodPicker,
  getClinicalMoodInfo,
} from "@/components/clinical/clinical-mood-scale";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import {
  ArrowLeft,
  ArrowRight,
  User,
  Calendar,
  FileText,
  DollarSign,
  FolderLock,
  ClipboardList,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ShieldCheck,
  Video,
  Plus,
  Pencil,
  History,
  Share2,
  Sparkles,
  Lock,
  Download,
  Eye,
  Trash2,
  RotateCcw,
  Archive,
  Clock,
  Upload,
  FileCheck2,
  HelpCircle,
} from "pulsoicon-react";

interface ClinicalRecordItem {
  id: string;
  patientId: string;
  sessionDate: string;
  noteRichText: string;
  summary?: string;
  moodRating?: number;
  createdAt: string;
  appointment?: {
    id: string;
    startAt: string;
    service: { name: string };
  };
  revisions?: Array<{
    id: string;
    contentSnapshot: string;
    moodRatingSnapshot?: number;
    revisedAt: string;
    revisedBy: string;
  }>;
}

interface AnamnesisQuestion {
  id: string;
  label: string;
  type?: string;
  options?: string[];
  required?: boolean;
}

interface AnamnesisSubmitItem {
  id: string;
  template: {
    id: string;
    title: string;
    description?: string;
    fieldsJson?: string;
  };
  status: string;
  createdAt: string;
  answersJson: string;
  reviewedAt?: string | null;
  reviewerNotes?: string | null;
}

interface FileShareItem {
  id: string;
  fileId: string;
  patientId: string;
  canDownload: boolean;
  expiresAt?: string | null;
  revokedAt?: string | null;
  sharedAt: string;
  file: {
    id: string;
    title?: string | null;
    originalName: string;
    description?: string | null;
    mimeType: string;
    sizeBytes: number;
    category: string;
  };
}

interface PatientDetail {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
  appointments: Array<{
    id: string;
    startAt: string;
    endAt: string;
    modality: string;
    status: string;
    service: { name: string; durationMinutes: number };
    meetingUrlSnapshot?: string;
  }>;
  profileChanges: Array<{
    id: string;
    field: string;
    oldValue?: string;
    newValue: string;
    status: string;
    createdAt: string;
  }>;
  anamnesisSubmits: AnamnesisSubmitItem[];
  clinicalRecords: ClinicalRecordItem[];
  fileShares: FileShareItem[];
  payments: Array<{
    id: string;
    amountCents: number;
    status: string;
    method: string;
    isSimulated: boolean;
    createdAt: string;
  }>;
}

const clinicalTemplates = [
  {
    name: "Evolução Padrão",
    content:
      "<h3>1. Estado Geral e Apresentação</h3><p>Paciente comparece pontualmente, com higiene adequada e comunicativo.</p><h3>2. Queixa e Conteúdo Abordado</h3><p>Relata avanços no manejo da ansiedade ao longo da semana.</p><h3>3. Intervenções Realizadas</h3><p>Reestruturação cognitiva e treino de habilidades.</p><h3>4. Encaminhamentos e Tarefas</h3><p>Registro de pensamentos automáticos mantido para a próxima sessão.</p>",
  },
  {
    name: "Primeira Sessão de Acolhimento",
    content:
      "<h3>1. Apresentação e Enquadre</h3><p>Alinhamento de sigilo, faltas e contrato terapêutico.</p><h3>2. Queixa Principal e Histórico</h3><p>Demanda inicial focada em transição de carreira e sintomas ansiosos.</p><h3>3. Hipótese Diagnóstica / Compreensão Inicial</h3><p>Quadro adaptativo com humor reativo preservado.</p>",
  },
  {
    name: "Encerramento / Alta",
    content:
      "<h3>1. Avaliação do Processo Terapêutico</h3><p>Paciente alcançou os objetivos terapêuticos estabelecidos.</p><h3>2. Estratégias de Prevenção de Recaída</h3><p>Revisadas as principais ferramentas desenvolvidas no processo.</p>",
  },
];

export default function AdminPatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const confirm = useConfirm();
  const { toast } = useToast();
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [activeTab, setActiveTab] = useState<
    "overview" | "anamnesis" | "records" | "documents" | "forms" | "appointments" | "payments"
  >("overview");
  const [isLoading, setIsLoading] = useState(true);

  // Estados dos Formulários do Paciente
  const [formAssignments, setFormAssignments] = useState<any[]>([]);
  const [isLoadingForms, setIsLoadingForms] = useState(false);
  const [isAssignFormModalOpen, setIsAssignFormModalOpen] = useState(false);
  const [publishedTemplates, setPublishedTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [assignExpiresDays, setAssignExpiresDays] = useState("30");
  const [assignNotes, setAssignNotes] = useState("");
  const [isAssigningForm, setIsAssigningForm] = useState(false);
  const [viewingAssignmentAnswers, setViewingAssignmentAnswers] = useState<any | null>(null);
  const [isLoadingAnswers, setIsLoadingAnswers] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal Exclusão de Documento
  const [docToDelete, setDocToDelete] = useState<{ id: string; title?: string | null; originalName: string; sizeBytes: number } | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  // Modal Exclusão / Arquivamento de Paciente
  const [isDeletePatientModalOpen, setIsDeletePatientModalOpen] = useState(false);
  const [deletionInfo, setDeletionInfo] = useState<{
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
  } | null>(null);
  const [isLoadingCheck, setIsLoadingCheck] = useState(false);
  const [isProcessingPatient, setIsProcessingPatient] = useState(false);
  const [confirmationInput, setConfirmationInput] = useState("");
  const [deletePatientStep, setDeletePatientStep] = useState<1 | 2>(1);
  const [deletePatientMode, setDeletePatientMode] = useState<"ARCHIVE" | "PERMANENT">("ARCHIVE");

  // Modal Novo Prontuário
  const [isNewRecordModalOpen, setIsNewRecordModalOpen] = useState(false);
  const [newRecordStep, setNewRecordStep] = useState<1 | 2 | 3>(1);
  const [newRecordError, setNewRecordError] = useState<string | null>(null);
  const [selectedTemplateName, setSelectedTemplateName] = useState<string | null>(null);
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [selectedAppointmentId, setSelectedAppointmentId] = useState("");
  const [newMood, setNewMood] = useState<number | undefined>(undefined);
  const [newSummary, setNewSummary] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [isSubmittingRecord, setIsSubmittingRecord] = useState(false);

  // Modal Edição de Prontuário
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editRecordStep, setEditRecordStep] = useState<1 | 2>(1);
  const [editRecordError, setEditRecordError] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<ClinicalRecordItem | null>(null);
  const [editMood, setEditMood] = useState<number | undefined>(undefined);
  const [editSummary, setEditSummary] = useState("");
  const [editNoteContent, setEditNoteContent] = useState("");
  const [isUpdatingRecord, setIsUpdatingRecord] = useState(false);

  // Modal Histórico de Revisões de Prontuário
  const [isRevisionsModalOpen, setIsRevisionsModalOpen] = useState(false);
  const [viewingRecord, setViewingRecord] = useState<ClinicalRecordItem | null>(null);

  // Modal Enviar Documento (Task 2)
  const [isUploadDocModalOpen, setIsUploadDocModalOpen] = useState(false);
  const [uploadDocStep, setUploadDocStep] = useState<1 | 2>(1);
  const [uploadDocError, setUploadDocError] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState("");
  const [docDescription, setDocDescription] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docShareDays, setDocShareDays] = useState("30");
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // Reset de etapas ao abrir os modais progressivos
  useEffect(() => {
    if (isNewRecordModalOpen) {
      setNewRecordStep(1);
      setNewRecordError(null);
      setSelectedTemplateName(null);
    }
  }, [isNewRecordModalOpen]);

  useEffect(() => {
    if (isUploadDocModalOpen) {
      setUploadDocStep(1);
      setUploadDocError(null);
    }
  }, [isUploadDocModalOpen]);

  // Modal Visualizar Respostas de Anamnese (Task 5)
  const [isViewAnamnesisModalOpen, setIsViewAnamnesisModalOpen] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<AnamnesisSubmitItem | null>(null);

  // Modal Confirmação de Reset de Anamnese (Task 6)
  const [isResetAnamnesisModalOpen, setIsResetAnamnesisModalOpen] = useState(false);
  const [isResettingAnamnesis, setIsResettingAnamnesis] = useState(false);

  const fetchPatient = () => {
    setIsLoading(true);
    fetch(`/api/patients/${id}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setPatient(data);
        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  };

  const fetchFormAssignments = () => {
    setIsLoadingForms(true);
    fetch(`/api/patients/${id}/forms`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setFormAssignments(data.assignments || []);
        setIsLoadingForms(false);
      })
      .catch((e) => {
        console.error("Erro ao carregar formulários do paciente:", e);
        setIsLoadingForms(false);
      });
  };

  const fetchPublishedTemplates = () => {
    fetch("/api/admin/forms", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        const published = (data.forms || []).filter((f: any) => f.status === "PUBLISHED");
        setPublishedTemplates(published);
        if (published.length > 0) {
          setSelectedTemplateId((prev) => prev || published[0].id);
        }
      })
      .catch((e) => console.error("Erro ao carregar modelos:", e));
  };

  useEffect(() => {
    fetchPatient();
    fetchFormAssignments();
    // Ativa aba via parâmetro ?tab=records na URL se presente
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tab = urlParams.get("tab");
      if (tab && ["overview", "anamnesis", "records", "documents", "forms", "appointments", "payments"].includes(tab)) {
        setActiveTab(tab as typeof activeTab);
      }
    }
  }, [id]);

  const handleOpenAssignModal = (preselectedTemplateId?: string) => {
    fetchPublishedTemplates();
    if (preselectedTemplateId) {
      setSelectedTemplateId(preselectedTemplateId);
    }
    setAssignNotes("");
    setIsAssignFormModalOpen(true);
  };

  const handleAssignForm = async () => {
    if (!selectedTemplateId) {
      toast.warning("Por favor, selecione um modelo de formulário publicado.");
      return;
    }

    setIsAssigningForm(true);
    try {
      let expiresAt: string | null = null;
      if (assignExpiresDays !== "none") {
        const d = new Date();
        d.setDate(d.getDate() + parseInt(assignExpiresDays, 10));
        expiresAt = d.toISOString();
      }

      const res = await fetch(`/api/patients/${id}/forms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplateId,
          expiresAt,
          notes: assignNotes.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao atribuir formulário.");
      }

      setIsAssignFormModalOpen(false);
      const okMsg = "Formulário atribuído e notificação gerada com sucesso!";
      setStatusMessage(okMsg);
      toast.success(okMsg);
      fetchFormAssignments();
    } catch (err: any) {
      toast.error(err.message || "Erro ao atribuir formulário.");
    } finally {
      setIsAssigningForm(false);
    }
  };

  const handleResendFormNotification = async (assignmentId: string) => {
    try {
      const res = await fetch(`/api/admin/forms/assignments/${assignmentId}/resend`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao reenviar notificação.");
      const okMsg = "Lembrete do formulário reenviado com sucesso para o paciente.";
      setStatusMessage(okMsg);
      toast.success(okMsg);
      fetchFormAssignments();
    } catch (err: any) {
      toast.error(err.message || "Erro ao reenviar notificação.");
    }
  };

  const handleCancelFormAssignment = async (assignmentId: string) => {
    const ok = await confirm({
      title: "Cancelar envio de formulário?",
      description:
        "O paciente não poderá mais responder este formulário atribuído e o convite será removido da fila dele.",
      confirmLabel: "Cancelar envio",
      variant: "danger",
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/admin/forms/assignments/${assignmentId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao cancelar atribuição.");
      const okMsg = "Atribuição do formulário cancelada com sucesso.";
      setStatusMessage(okMsg);
      toast.success(okMsg);
      fetchFormAssignments();
    } catch (err: any) {
      toast.error(err.message || "Erro ao cancelar atribuição.");
    }
  };

  const handleOpenAnswersModal = async (assignmentId: string) => {
    setIsLoadingAnswers(true);
    setViewingAssignmentAnswers(null);
    try {
      const res = await fetch(`/api/admin/forms/assignments/${assignmentId}`);
      if (!res.ok) throw new Error("Erro ao buscar detalhes das respostas.");
      const data = await res.json();
      setViewingAssignmentAnswers(data.assignment);
    } catch (err: any) {
      toast.error(err.message || "Não foi possível carregar as respostas.");
    } finally {
      setIsLoadingAnswers(false);
    }
  };

  const handleToggleActive = async () => {
    if (!patient) return;
    const isDeactivating = patient.isActive;
    const ok = await confirm({
      title: isDeactivating ? "Desativar paciente?" : "Reativar paciente?",
      description: isDeactivating
        ? "O paciente perderá acesso ao portal e novos agendamentos serão bloqueados."
        : "O paciente voltará a ter acesso ativo ao portal e poderá realizar agendamentos.",
      details:
        "O prontuário clínico permanecerá preservado em observância às exigências do Conselho Federal de Psicologia / Medicina.",
      confirmLabel: isDeactivating ? "Desativar paciente" : "Reativar paciente",
      variant: isDeactivating ? "warning" : "primary",
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/patients/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !patient.isActive }),
      });
      if (res.ok) {
        const okMsg = `Paciente ${patient.isActive ? "desativado" : "reativado"} com sucesso.`;
        setStatusMessage(okMsg);
        toast.success(okMsg);
        fetchPatient();
      } else {
        toast.error("Não foi possível atualizar o status do paciente.");
      }
    } catch (e) {
      console.error(e);
      toast.error("Erro de comunicação ao atualizar status do paciente.");
    }
  };

  const handleReviewProfileChange = async (requestId: string, decision: "APPROVED" | "REJECTED") => {
    try {
      const res = await fetch(`/api/admin/profile-changes/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        setStatusMessage(`Solicitação ${decision === "APPROVED" ? "aprovada" : "rejeitada"} com sucesso.`);
        fetchPatient();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Exclusão de Documento Compartilhado
  const confirmDeleteDocument = async () => {
    if (!docToDelete) return;
    setIsDeletingDoc(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/files/${docToDelete.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (res.ok) {
        setStatusMessage(data.message || "Documento excluído com sucesso.");
        setPatient((prev) =>
          prev
            ? {
                ...prev,
                fileShares: prev.fileShares.filter((s) => s.file.id !== docToDelete.id),
              }
            : null
        );
        setDocToDelete(null);
      } else {
        setErrorMessage(data.error || "Não foi possível excluir o documento.");
      }
    } catch {
      setErrorMessage("Erro de comunicação ao excluir documento.");
    } finally {
      setIsDeletingDoc(false);
    }
  };

  // Abre modal de exclusão/arquivamento do paciente
  const handleOpenDeletePatientModal = async () => {
    if (!patient) return;
    setDeletionInfo(null);
    setConfirmationInput("");
    setDeletePatientStep(1);
    setDeletePatientMode("ARCHIVE");
    setIsDeletePatientModalOpen(true);
    setIsLoadingCheck(true);

    try {
      const res = await fetch(`/api/patients/${id}/deletion-check`);
      if (res.ok) {
        const data = await res.json();
        setDeletionInfo(data);
      }
    } catch (err) {
      console.error("Erro ao verificar dependências:", err);
    } finally {
      setIsLoadingCheck(false);
    }
  };

  // Confirma exclusão ou arquivamento do paciente
  const handleConfirmDeleteOrArchivePatient = async (actionMode: "ARCHIVE" | "PERMANENT") => {
    if (!patient) return;
    setIsProcessingPatient(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/patients/${id}?action=${actionMode}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionMode }),
      });

      const data = await res.json();

      if (res.ok) {
        if (actionMode === "PERMANENT") {
          setIsDeletePatientModalOpen(false);
          router.push("/admin/pacientes");
          return;
        }

        setStatusMessage(data.message || "Paciente arquivado com sucesso.");
        setPatient((prev) => (prev ? { ...prev, isActive: false } : null));
        setIsDeletePatientModalOpen(false);
      } else {
        setErrorMessage(data.error || "Não foi possível processar a exclusão.");
      }
    } catch {
      setErrorMessage("Erro de comunicação ao processar a ação.");
    } finally {
      setIsProcessingPatient(false);
    }
  };

  // Reativar paciente arquivado
  const handleRestorePatient = async () => {
    if (!patient) return;
    setIsLoading(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/patients/${id}?action=RESTORE`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage(data.message || "Paciente reativado com sucesso.");
        setPatient((prev) => (prev ? { ...prev, isActive: true } : null));
      } else {
        setErrorMessage(data.error || "Erro ao reativar paciente.");
      }
    } catch {
      setErrorMessage("Erro de comunicação ao reativar paciente.");
    } finally {
      setIsLoading(false);
    }
  };

  // Criação de Prontuário
  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteContent.trim()) {
      setErrorMessage("O conteúdo da anotação do prontuário é obrigatório.");
      return;
    }

    setIsSubmittingRecord(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/clinical-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: id,
          appointmentId: selectedAppointmentId || undefined,
          sessionDate: new Date(sessionDate).toISOString(),
          noteRichText: newNoteContent,
          summary: newSummary.trim() || undefined,
          moodRating: newMood,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Erro ao registrar evolução no prontuário.");
        setIsSubmittingRecord(false);
        return;
      }

      setIsNewRecordModalOpen(false);
      setIsSubmittingRecord(false);
      setNewNoteContent("");
      setNewSummary("");
      setNewMood(undefined);
      setSelectedAppointmentId("");
      setStatusMessage("Evolução registrada no prontuário clínico confidencial com sucesso.");
      fetchPatient();
    } catch {
      setErrorMessage("Erro de conexão ao salvar prontuário.");
      setIsSubmittingRecord(false);
    }
  };

  // Abertura do Modal de Edição
  const openEditRecordModal = (record: ClinicalRecordItem) => {
    setEditingRecord(record);
    setEditMood(record.moodRating);
    setEditSummary(record.summary || "");
    setEditNoteContent(record.noteRichText);
    setEditRecordStep(1);
    setEditRecordError(null);
    setIsEditModalOpen(true);
  };

  // Atualização de Prontuário
  const handleUpdateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    if (!editNoteContent.trim()) {
      setErrorMessage("O conteúdo do prontuário não pode ficar vazio.");
      return;
    }

    setIsUpdatingRecord(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/clinical-records/${editingRecord.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteRichText: editNoteContent,
          summary: editSummary.trim() || null,
          moodRating: editMood ?? null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Erro ao atualizar prontuário.");
        setIsUpdatingRecord(false);
        return;
      }

      setIsEditModalOpen(false);
      setIsUpdatingRecord(false);
      setEditingRecord(null);
      setStatusMessage("Prontuário atualizado e revisão histórica auditada com sucesso.");
      fetchPatient();
    } catch {
      setErrorMessage("Erro de conexão ao atualizar prontuário.");
      setIsUpdatingRecord(false);
    }
  };

  // Enviar Documento (Task 2)
  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      setErrorMessage("Selecione um arquivo para envio.");
      return;
    }

    setIsUploadingDoc(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("file", docFile);
      formData.append("patientId", id);
      if (docTitle.trim()) formData.append("title", docTitle.trim());
      if (docDescription.trim()) formData.append("description", docDescription.trim());
      formData.append("shareDays", docShareDays);
      formData.append("category", "PATIENT_DOCUMENT");

      const res = await fetch("/api/files/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Erro ao enviar documento.");
        setIsUploadingDoc(false);
        return;
      }

      setIsUploadDocModalOpen(false);
      setDocFile(null);
      setDocTitle("");
      setDocDescription("");
      setDocShareDays("30");
      setIsUploadingDoc(false);
      setStatusMessage("Documento enviado e liberado para o paciente com sucesso.");
      fetchPatient();
    } catch {
      setErrorMessage("Erro de rede ao enviar documento.");
      setIsUploadingDoc(false);
    }
  };

  // Revogar Acesso a Documento (Task 3)
  const handleRevokeShare = async (shareId: string) => {
    const ok = await confirm({
      title: "Revogar acesso ao documento?",
      description:
        "O paciente não poderá mais visualizar nem baixar este arquivo pelo portal até que o acesso seja reativado.",
      confirmLabel: "Revogar acesso",
      variant: "danger",
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/files/shares/${shareId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REVOKE" }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Erro ao revogar acesso ao documento.";
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }

      const okMsg = "Acesso do paciente ao documento revogado com sucesso.";
      setStatusMessage(okMsg);
      toast.success(okMsg);
      fetchPatient();
    } catch {
      const msg = "Erro ao comunicar com o servidor.";
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  // Reativar Acesso a Documento (Task 3)
  const handleReactivateShare = async (shareId: string) => {
    try {
      const res = await fetch(`/api/files/shares/${shareId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REACTIVATE", days: 30 }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Erro ao reativar acesso.");
        return;
      }

      setStatusMessage("Acesso do paciente reativado por mais 30 dias com sucesso.");
      fetchPatient();
    } catch {
      setErrorMessage("Erro ao reativar documento.");
    }
  };

  // Solicitar Novo Preenchimento de Anamnese (Task 6)
  const handleConfirmResetAnamnesis = async () => {
    setIsResettingAnamnesis(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/admin/patients/${id}/anamnesis-reset`, {
        method: "POST",
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Erro ao solicitar novo preenchimento.");
        setIsResettingAnamnesis(false);
        return;
      }

      setIsResetAnamnesisModalOpen(false);
      setIsResettingAnamnesis(false);
      setStatusMessage("Novo preenchimento solicitado com sucesso. A ficha anterior foi arquivada e o formulário reaberto para o paciente.");
      fetchPatient();
    } catch {
      setErrorMessage("Erro de rede ao solicitar nova anamnese.");
      setIsResettingAnamnesis(false);
    }
  };

  // Cálculo Dinâmico de Expiração para Preview
  const getCalculatedExpirationText = (daysStr: string) => {
    const days = parseInt(daysStr, 10);
    if (days <= 0) return "Acesso permanente (sem data de expiração)";
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `Válido até ${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} (${days} dias)`;
  };

  const getAnamnesisStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return <Badge variant="success">Aprovada</Badge>;
      case "REVISION_REQUESTED":
        return <Badge variant="outline" className="border-amber-300 text-amber-700 dark:text-amber-300">Substituída / Novo Envio Solicitado</Badge>;
      case "PENDING_REVIEW":
      default:
        return <Badge variant="warning">Enviada / Em Análise</Badge>;
    }
  };

  if (isLoading || !patient) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-[#E5E5E5] dark:bg-[#242424] rounded animate-pulse" />
        <div className="h-40 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
      </div>
    );
  }

  const pendingChanges = patient.profileChanges.filter((c) => c.status === "PENDING");
  const hasActiveAnamnesis = patient.anamnesisSubmits.some((s) => s.status === "PENDING_REVIEW" || s.status === "APPROVED");

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <Link
          href="/admin/pacientes"
          className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl bg-white border border-[var(--primary)]/25 text-xs font-semibold text-[var(--button-outline-fg,var(--primary))] hover:border-[var(--primary)]/60 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1A1A1A] dark:border-[#2C2C2C] dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5] transition-colors w-fit"
        >
          <ArrowLeft className="h-4 w-4 text-current shrink-0" />
          <span>Voltar para Lista de Pacientes</span>
        </Link>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <Link href={`/admin/pacientes/${patient.id}/editar`} className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto gap-1.5">
              <Pencil className="h-3.5 w-3.5" />
              <span>Editar Cadastro</span>
            </Button>
          </Link>

          {!patient.isActive && (
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto gap-1.5 text-[var(--primary)] border-[var(--primary)]/30 hover:bg-[var(--primary)]/10 col-span-2 sm:col-span-1"
              onClick={handleRestorePatient}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reativar Cadastro</span>
            </Button>
          )}

          <Button
            variant="destructive"
            size="sm"
            className="w-full sm:w-auto gap-1.5"
            onClick={handleOpenDeletePatientModal}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Excluir / Arquivar</span>
          </Button>
        </div>
      </div>

      {statusMessage && (
        <Alert variant="success">
          {statusMessage}
        </Alert>
      )}
      {errorMessage && (
        <Alert variant="destructive">
          {errorMessage}
        </Alert>
      )}

      {/* Profile Header Card */}
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[var(--primary)]/10 flex items-center justify-center text-[var(--primary)] font-bold text-lg sm:text-xl shrink-0">
                {patient.fullName.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold break-words">{patient.fullName}</h1>

                  <Badge variant={patient.isActive ? "success" : "destructive"}>{patient.isActive ? "Ativo" : "Inativo"}</Badge>
                </div>
                <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1 break-words">
                  <span className="break-all">{patient.email}</span> • {patient.phone} • Cadastrado em {formatDate(patient.createdAt)}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Alerta de Alterações Pendentes de Aprovação */}
      {pendingChanges.length > 0 && (
        <Alert variant="warning" title="Solicitações de Alteração Cadastral Pendentes">
          <div className="mt-2 space-y-2">
            {pendingChanges.map((change) => (
              <div
                key={change.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg bg-white dark:bg-[#1A1A1A] border border-amber-200 dark:border-amber-800/60 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold capitalize">Campo: {change.field}</span>
                  <div className="text-[#737373] dark:text-[#A6A6A6] break-words">
                    De: <span className="line-through">{change.oldValue || "(vazio)"}</span> ➜ Para:{" "}
                    <strong className="text-[#171717] dark:text-[#F5F5F5]">{change.newValue}</strong>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex gap-1.5 w-full sm:w-auto shrink-0">
                  <Button
                    size="sm"
                    className="h-8 sm:h-7 text-xs bg-emerald-600 hover:bg-emerald-700 w-full sm:w-auto"
                    onClick={() => handleReviewProfileChange(change.id, "APPROVED")}
                  >
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Aprovar
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-8 sm:h-7 text-xs w-full sm:w-auto"
                    onClick={() => handleReviewProfileChange(change.id, "REJECTED")}
                  >
                    <XCircle className="h-3 w-3 mr-1" />
                    Rejeitar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Alert>
      )}

      {/* Navegação por Abas Internas */}
      <HorizontalSubnav aria-label="Seções do paciente" activeValue={activeTab} className="text-[11px] sm:text-xs font-medium">
        {[
          { key: "overview", label: "Visão Geral", icon: User },
          { key: "records", label: "Prontuário Clínico", icon: FileText, count: patient.clinicalRecords.length },
          { key: "anamnesis", label: "Anamnese", icon: ClipboardList, count: patient.anamnesisSubmits.length },
          { key: "appointments", label: "Agendamentos", icon: Calendar, count: patient.appointments.length },
          { key: "documents", label: "Documentos", icon: FolderLock, count: patient.fileShares.length },
          { key: "forms", label: "Formulários", icon: ClipboardList, count: formAssignments.length },
          { key: "payments", label: "Financeiro", icon: DollarSign, count: patient.payments.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as typeof activeTab)}
              aria-pressed={isActive}
              className={`flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer min-w-0 ${
                isActive
                  ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
                  : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/20 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1C1C1C] dark:border-transparent dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-current shrink-0" />
              <span className="truncate">{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#292929] dark:text-[#D0D0D0]"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </HorizontalSubnav>

      {/* 1. VISÃO GERAL */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-4">
              <CardTitle className="text-base">Dados Cadastrais do Paciente</CardTitle>
              <Link href={`/admin/pacientes/${patient.id}/editar`} className="shrink-0">
                <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Editar</span>
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-col sm:grid sm:grid-cols-2 gap-0.5 sm:gap-2 pb-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
                <span className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">Nome:</span>
                <span className="font-semibold break-words">{patient.fullName}</span>
              </div>
              <div className="flex flex-col sm:grid sm:grid-cols-2 gap-0.5 sm:gap-2 pb-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
                <span className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">E-mail:</span>
                <span className="font-semibold break-all">{patient.email}</span>
              </div>
              <div className="flex flex-col sm:grid sm:grid-cols-2 gap-0.5 sm:gap-2 pb-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
                <span className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">Telefone:</span>
                <span className="font-semibold">{patient.phone}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sigilo e Guarda de Prontuário</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-[#737373] dark:text-[#A6A6A6]">
              <div className="p-3 bg-[var(--primary)]/10 border border-[var(--primary)]/20 rounded-xl space-y-2 text-[#171717] dark:text-[#F5F5F5]">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
                  <span>Área Privativa e Sigilosa (CFP & CFM)</span>
                </div>
                <p>
                  Os prontuários clínicos deste paciente são restritos estritamente ao profissional titular. Eles nunca aparecem na área do paciente nem no menu geral, sendo acessados, criados e editados exclusivamente nesta aba individual do paciente.
                </p>
              </div>
              <p>
                Em caso de inativação do paciente, o histórico clínico é mantido pelo prazo regulamentar mínimo de 5 anos (Resolução CFP nº 01/2009).
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 2. PRONTUÁRIO CLÍNICO (PRIVADO DO CLIENTE) */}
      {activeTab === "records" && (
        <Card className="border-[#E5E5E5] dark:border-[#2C2C2C] shadow-xs">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-bold">Prontuário & Evolução Clínica</CardTitle>
                <Badge variant="outline" className="text-[10px] text-[var(--primary)] border-[var(--primary)]/30">
                  <Lock className="h-3 w-3 mr-1 inline" /> Privado do Paciente
                </Badge>
              </div>
              <CardDescription className="text-xs mt-1">
                Anotações clínicas e histórico confidencial da terapia de <strong>{patient.fullName}</strong>.
              </CardDescription>
            </div>
            <div className="w-full sm:w-auto">
              <Button
                size="sm"
                onClick={() => setIsNewRecordModalOpen(true)}
                className="w-full sm:w-auto gap-1.5 text-xs bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nova Evolução de Sessão</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-6">
            {patient.clinicalRecords.length > 0 ? (
              <div className="space-y-4">
                {patient.clinicalRecords.map((record) => {
                  const moodInfo = getClinicalMoodInfo(record.moodRating);

                  return (
                    <Card
                      key={record.id}
                      className="border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] shadow-xs"
                    >
                      <CardHeader className="flex flex-col sm:flex-row items-start justify-between gap-3 pb-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                              Sessão em {formatDate(record.sessionDate)} às {formatTime(record.sessionDate)}
                            </span>
                            {record.appointment && (
                              <Badge variant="outline" className="text-[10px]">
                                {record.appointment.service?.name || "Consulta Vinculada"}
                              </Badge>
                            )}
                          </div>
                          {record.summary && (
                            <p className="text-xs text-[#525252] dark:text-[#A6A6A6] font-medium mt-1">
                              Resumo: {record.summary}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {moodInfo && (
                            <div
                              className={`flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 border rounded-full text-xs ${moodInfo.toneBg} ${moodInfo.toneBorder}`}
                            >
                              <ClinicalMoodFace value={moodInfo.val} size={20} />
                              <span className={`font-semibold ${moodInfo.toneText}`}>
                                {record.moodRating}/10 · {moodInfo.label}
                              </span>
                            </div>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 sm:h-7 text-xs gap-1 cursor-pointer"
                            onClick={() => openEditRecordModal(record)}
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Editar</span>
                          </Button>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3 pt-0 text-xs">
                        <div
                          className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#2C2C2C] prose dark:prose-invert max-w-none text-[#404040] dark:text-[#D0D0D0] leading-relaxed"
                          dangerouslySetInnerHTML={{ __html: record.noteRichText }}
                        />

                        {record.revisions && record.revisions.length > 0 && (
                          <div className="flex items-center justify-between pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C] text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                            <div className="flex items-center gap-1.5">
                              <History className="h-3.5 w-3.5" />
                              <span>{record.revisions.length} revisão(ões) anterior(es) registrada(s)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setViewingRecord(record);
                                setIsRevisionsModalOpen(true);
                              }}
                              className="font-semibold text-[var(--button-outline-fg,var(--primary))] dark:text-[var(--dark-accent-vivid,var(--primary))] hover:underline cursor-pointer"
                            >
                              Ver histórico completo
                            </button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="p-12 text-center text-[#737373] dark:text-[#A6A6A6] space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#F4F4F5] dark:bg-[#202020] flex items-center justify-center mx-auto text-[#737373] dark:text-[#A6A6A6]">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Nenhum prontuário registrado para este paciente.
                  </p>
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1">
                    Os apontamentos clínicos são confidenciais e cadastrados privadamente por aqui.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setIsNewRecordModalOpen(true)}
                  className="gap-1.5 text-xs bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white mt-2 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Registrar Primeira Evolução</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 3. ANAMNESE (TASK 5 & 6) */}
      {activeTab === "anamnesis" && (
        <Card className="border-[#E5E5E5] dark:border-[#2C2C2C] shadow-xs">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div>
              <CardTitle className="text-base font-bold">Fichas de Anamnese do Paciente</CardTitle>
              <CardDescription className="text-xs">
                Histórico de questionários enviados e respostas submetidas pelo paciente
              </CardDescription>
            </div>
            {hasActiveAnamnesis && (
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto gap-1.5 text-xs text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-600/40 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                onClick={() => setIsResetAnamnesisModalOpen(true)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Solicitar novo preenchimento</span>
              </Button>
            )}
          </CardHeader>
          <CardContent className="pt-6">
            {patient.anamnesisSubmits.length > 0 ? (
              <div className="space-y-3">
                {patient.anamnesisSubmits.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:border-[var(--primary)]/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                          {sub.template.title}
                        </span>
                        {getAnamnesisStatusBadge(sub.status)}
                      </div>
                      <div className="text-[#737373] dark:text-[#A6A6A6] mt-1 flex flex-wrap items-center gap-2">
                        <span>Enviada em {formatDate(sub.createdAt)} às {formatTime(sub.createdAt)}</span>
                        {sub.reviewedAt && (
                          <>
                            <span>•</span>
                            <span>Revisada em {formatDate(sub.reviewedAt)}</span>
                          </>
                        )}
                      </div>
                      {sub.reviewerNotes && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 italic">
                          Nota: {sub.reviewerNotes}
                        </p>
                      )}
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 sm:h-8 text-xs gap-1.5 cursor-pointer w-full sm:w-auto shrink-0"
                      onClick={() => {
                        setSelectedSubmission(sub);
                        setIsViewAnamnesisModalOpen(true);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5 text-current" />
                      <span>Visualizar respostas</span>
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 sm:p-12 text-center text-[#737373] dark:text-[#A6A6A6] space-y-2">
                <ClipboardList className="h-8 w-8 mx-auto text-[#737373] dark:text-[#A6A6A6]" />
                <p className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Nenhuma anamnese preenchida até o momento.
                </p>
                <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                  Quando o paciente responder à ficha de anamnese na Área do Paciente, ela aparecerá aqui para sua revisão.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. AGENDAMENTOS */}
      {activeTab === "appointments" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Histórico de Consultas</CardTitle>
          </CardHeader>
          <CardContent>
            {patient.appointments.length > 0 ? (
              <div className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                {patient.appointments.map((appt) => (
                  <div key={appt.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-sm block text-[#171717] dark:text-[#F5F5F5]">
                        {formatDate(appt.startAt)} às {formatTime(appt.startAt)}
                      </span>
                      <span className="text-[#737373] dark:text-[#A6A6A6]">
                        {appt.service.name} • {formatModality(appt.modality)}
                      </span>
                    </div>
                    <Badge
                      className="w-fit"
                      variant={
                        appt.status === "CONFIRMED"
                          ? "success"
                          : appt.status === "COMPLETED"
                          ? "default"
                          : "destructive"
                      }
                    >
                      {formatAppointmentStatus(appt.status)}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#737373] dark:text-[#A6A6A6] py-8 text-center">
                Nenhum agendamento registrado.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* 5. DOCUMENTOS COMPARTILHADOS (TASK 2 & 3) */}
      {activeTab === "documents" && (
        <Card className="border-[#E5E5E5] dark:border-[#2C2C2C] shadow-xs">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <FolderLock className="h-4 w-4 text-[var(--primary)] shrink-0" />
                <span>Documentos e Atestados do Paciente</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Arquivos emitidos e compartilhados com <strong>{patient.fullName}</strong> com validade controlada
              </CardDescription>
            </div>
            <Button
              size="sm"
              className="w-full sm:w-auto gap-2 text-xs bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer"
              onClick={() => setIsUploadDocModalOpen(true)}
            >
              <Upload className="h-4 w-4" />
              <span>Enviar documento</span>
            </Button>
          </CardHeader>

          <CardContent className="pt-6">
            {patient.fileShares.length > 0 ? (
              <div className="space-y-3">
                {patient.fileShares.map((share) => {
                  const now = new Date();
                  const isExpired = share.expiresAt ? new Date(share.expiresAt) < now : false;
                  const isRevoked = !share.canDownload || !!share.revokedAt;
                  const isLiberado = !isRevoked && !isExpired;

                  return (
                    <div
                      key={share.id}
                      className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs hover:border-[#D0D0D0] dark:hover:border-[#404040] transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5] break-words">
                            {share.file.title || share.file.originalName}
                          </span>
                          <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6] font-mono break-all">
                            ({share.file.originalName})
                          </span>

                          {isLiberado ? (
                            <Badge variant="success">Liberado</Badge>
                          ) : isRevoked ? (
                            <Badge variant="outline" className="border-amber-400 text-amber-700 dark:text-amber-300">
                              Acesso revogado
                            </Badge>
                          ) : (
                            <Badge variant="destructive">Expirado</Badge>
                          )}
                        </div>

                        {share.file.description && (
                          <p className="text-xs text-[#525252] dark:text-[#A6A6A6]">
                            {share.file.description}
                          </p>
                        )}

                        <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex flex-wrap items-center gap-2 pt-0.5">
                          <span>Liberado em {formatDate(share.sharedAt)}</span>
                          <span>•</span>
                          <span>Tamanho: {(share.file.sizeBytes / 1024).toFixed(1)} KB</span>
                          <span>•</span>
                          <span>
                            {share.expiresAt
                              ? `Expira em: ${formatDate(share.expiresAt)}`
                              : "Sem expiração (Acesso permanente)"}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto">
                        <a
                          href={`/api/files/${share.file.id}/download?view=inline`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full sm:w-auto"
                        >
                          <Button variant="outline" size="sm" className="w-full sm:w-auto h-8 sm:h-7 text-xs gap-1 cursor-pointer">
                            <Eye className="h-3 w-3" />
                            <span>Visualizar</span>
                          </Button>
                        </a>

                        <a href={`/api/files/${share.file.id}/download`} download className="w-full sm:w-auto">
                          <Button variant="outline" size="sm" className="w-full sm:w-auto h-8 sm:h-7 text-xs gap-1 cursor-pointer">
                            <Download className="h-3 w-3" />
                            <span>Baixar</span>
                          </Button>
                        </a>

                        {isLiberado ? (
                          <Button
                            variant="destructive"
                            size="sm"
                            className="w-full sm:w-auto h-8 sm:h-7 text-xs cursor-pointer"
                            onClick={() => handleRevokeShare(share.id)}
                          >
                            Revogar acesso
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full sm:w-auto h-8 sm:h-7 text-xs text-[var(--button-outline-fg,var(--primary))] border-[var(--primary)]/30 hover:bg-[var(--primary)]/10 cursor-pointer"
                            onClick={() => handleReactivateShare(share.id)}
                          >
                            Reativar (+30d)
                          </Button>
                        )}

                        <Button
                          variant="destructive"
                          size="sm"
                          className="w-full sm:w-auto h-8 sm:h-7 text-xs gap-1 cursor-pointer"
                          onClick={() => setDocToDelete(share.file)}
                          title="Excluir documento"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Excluir</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 sm:p-12 text-center text-[#737373] dark:text-[#A6A6A6] space-y-3">
                <FolderLock className="h-8 w-8 mx-auto text-[#737373] dark:text-[#A6A6A6]" />
                <div>
                  <p className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Nenhum documento compartilhado com este paciente.
                  </p>
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1">
                    Utilize o botão acima para enviar relatórios, atestados ou declarações diretamente para a Área do Paciente.
                  </p>
                </div>
                <Button
                  size="sm"
                  className="gap-2 text-xs bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer mt-2"
                  onClick={() => setIsUploadDocModalOpen(true)}
                >
                  <Upload className="h-4 w-4" />
                  <span>Enviar primeiro documento</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 5.1 FORMULÁRIOS E QUESTIONÁRIOS DO PACIENTE */}
      {activeTab === "forms" && (
        <Card className="border-[#E5E5E5] dark:border-[#2C2C2C] shadow-xs">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-[var(--primary)] shrink-0" />
                <span>Formulários e Questionários do Paciente</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Escalas, fichas de acompanhamento e questionários atribuídos a <strong>{patient.fullName}</strong>.
              </CardDescription>
            </div>

            <Button
              size="sm"
              className="gap-2 text-xs bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer w-full sm:w-auto"
              onClick={() => handleOpenAssignModal()}
            >
              <Plus className="h-4 w-4" />
              <span>Atribuir Formulário</span>
            </Button>
          </CardHeader>

          <CardContent className="p-4 sm:p-6">
            {isLoadingForms ? (
              <div className="py-12 text-center text-xs text-[#737373]">
                Carregando formulários do paciente...
              </div>
            ) : formAssignments.length > 0 ? (
              <div className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                {formAssignments.map((a) => {
                  const isCompleted = a.status === "COMPLETED";
                  const isPending = a.status === "PENDING";
                  const isInProgress = a.status === "IN_PROGRESS";
                  const isExpired = a.status === "EXPIRED";
                  const isCancelled = a.status === "CANCELLED";

                  return (
                    <div
                      key={a.id}
                      className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5] truncate">
                            {a.formTitle}
                          </h4>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#F4F4F5] dark:bg-[#2C2C2C] text-[#737373] dark:text-[#A6A6A6]">
                            v{a.formVersion}
                          </span>
                          <Badge
                            className={
                              isCompleted
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[11px]"
                                : isInProgress
                                ? "bg-blue-500/10 text-blue-500 border-blue-500/20 text-[11px]"
                                : isPending
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[11px]"
                                : isExpired
                                ? "bg-zinc-500/10 text-zinc-500 border-zinc-500/20 text-[11px]"
                                : "bg-red-500/10 text-red-500 border-red-500/20 text-[11px]"
                            }
                          >
                            {isCompleted
                              ? "Concluído"
                              : isInProgress
                              ? "Em andamento"
                              : isPending
                              ? "Pendente"
                              : isExpired
                              ? "Expirado"
                              : "Cancelado"}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs text-[#737373] dark:text-[#A6A6A6]">
                          <span>Atribuído em: {formatDate(a.createdAt)}</span>
                          {a.submittedAt && (
                            <>
                              <span>•</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Respondido em: {formatDate(a.submittedAt)}
                              </span>
                            </>
                          )}
                          {a.expiresAt && !isCompleted && (
                            <>
                              <span>•</span>
                              <span className={isExpired ? "text-red-500 font-medium" : ""}>
                                Expira em: {formatDate(a.expiresAt)}
                              </span>
                            </>
                          )}
                          {a.totalQuestions > 0 && (
                            <>
                              <span>•</span>
                              <span>
                                {a.answeredQuestions} de {a.totalQuestions} questões respondidas
                              </span>
                            </>
                          )}
                        </div>

                        {a.notes && (
                          <p className="text-xs text-[#525252] dark:text-[#D0D0D0] bg-[#F9F9F9] dark:bg-[#1E1E1E] p-2 rounded-lg mt-1 border border-[#E5E5E5] dark:border-[#2C2C2C]">
                            <strong>Observações:</strong> {a.notes}
                          </p>
                        )}
                      </div>

                      {/* Ações */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isCompleted && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 sm:h-7 text-xs gap-1 cursor-pointer"
                              onClick={() => handleOpenAnswersModal(a.id)}
                            >
                              <Eye className="h-3 w-3" />
                              <span>Ver Respostas</span>
                            </Button>

                            <a href={`/api/admin/forms/assignments/${a.id}/pdf`} download>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 sm:h-7 text-xs gap-1 text-[var(--button-outline-fg,var(--primary))] border-[var(--primary)]/30 hover:bg-[var(--primary)]/10 cursor-pointer"
                              >
                                <Download className="h-3 w-3" />
                                <span>Baixar PDF</span>
                              </Button>
                            </a>
                          </>
                        )}

                        {(isPending || isInProgress || isExpired) && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 sm:h-7 text-xs gap-1 cursor-pointer"
                            onClick={() => handleResendFormNotification(a.id)}
                            title="Reenviar notificação de lembrete"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reenviar Notificação</span>
                          </Button>
                        )}

                        {!isCompleted && !isCancelled && (
                          <Button
                            variant="destructive"
                            size="sm"
                            className="h-8 sm:h-7 text-xs gap-1 cursor-pointer"
                            onClick={() => handleCancelFormAssignment(a.id)}
                            title="Cancelar atribuição"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Cancelar</span>
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 sm:h-7 text-xs text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                          onClick={() => handleOpenAssignModal(a.templateId)}
                          title="Enviar este mesmo formulário novamente"
                        >
                          <span>Atribuir Novamente</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 sm:p-12 text-center text-[#737373] dark:text-[#A6A6A6] space-y-3">
                <ClipboardList className="h-8 w-8 mx-auto text-[#737373] dark:text-[#A6A6A6]" />
                <div>
                  <p className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Nenhum formulário atribuído a este paciente.
                  </p>
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1">
                    Atribua questionários de avaliação para que o paciente responda diretamente pela sua Área do Paciente.
                  </p>
                </div>
                <Button
                  size="sm"
                  className="gap-2 text-xs bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer mt-2"
                  onClick={() => handleOpenAssignModal()}
                >
                  <Plus className="h-4 w-4" />
                  <span>Atribuir Primeiro Formulário</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 6. FINANCEIRO */}
      {activeTab === "payments" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Histórico Financeiro do Paciente</CardTitle>
          </CardHeader>
          <CardContent>
            {patient.payments.length > 0 ? (
              <div className="divide-y divide-[#E5E5E5] dark:divide-[#2C2C2C]">
                {patient.payments.map((p) => (
                  <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-sm block text-[#171717] dark:text-[#F5F5F5]">
                        {formatBRL(p.amountCents)}
                      </span>
                      <span className="text-[#737373] dark:text-[#A6A6A6]">
                        {formatPaymentMethod(p.method)} • {formatDate(p.createdAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {p.isSimulated && <Badge variant="simulated">Simulado</Badge>}
                      <Badge variant={p.status === "APPROVED" ? "success" : "warning"}>
                        {formatPaymentStatus(p.status)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#737373] dark:text-[#A6A6A6] py-8 text-center">
                Nenhum pagamento registrado.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* MODAL 1: REGISTRAR NOVO PRONTUÁRIO (3 ETAPAS — PROGRESSIVE DISCLOSURE) */}
      <Modal
        isOpen={isNewRecordModalOpen}
        onClose={() => setIsNewRecordModalOpen(false)}
        title="Registrar Nova Evolução Clínica"
        description={`Anotação confidencial no prontuário de ${patient.fullName}.`}
        maxWidth="lg"
      >
        <form onSubmit={handleCreateRecord} className="space-y-4">
          <StepProgress
            variant="compact"
            steps={[
              { id: 1, label: "Contexto", shortLabel: "Contexto" },
              { id: 2, label: "Estado Emocional", shortLabel: "Humor" },
              { id: 3, label: "Evolução Clínica", shortLabel: "Evolução" },
            ]}
            currentStep={newRecordStep}
            allowForwardClick={Boolean(sessionDate)}
            onStepClick={(stepId) => {
              if (stepId > 1 && !sessionDate) {
                setNewRecordError("Informe a data e o horário da sessão para continuar.");
                return;
              }
              setNewRecordError(null);
              setNewRecordStep(stepId as 1 | 2 | 3);
            }}
          />

          {newRecordError && <Alert variant="destructive">{newRecordError}</Alert>}

          {/* ETAPA 1: CONTEXTO DA SESSÃO E MODELO RÁPIDO */}
          {newRecordStep === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block mb-1.5">
                    Data e Horário da Sessão *
                  </label>
                  <Input
                    type="datetime-local"
                    value={sessionDate}
                    onChange={(e) => {
                      setSessionDate(e.target.value);
                      setNewRecordError(null);
                    }}
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block mb-1.5">
                    Vincular a Consulta (Opcional)
                  </label>
                  <select
                    className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] px-3 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs"
                    value={selectedAppointmentId}
                    onChange={(e) => setSelectedAppointmentId(e.target.value)}
                  >
                    <option value="">Sem vínculo direto</option>
                    {patient.appointments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {formatDate(a.startAt)} às {formatTime(a.startAt)} — {a.service.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#404040] dark:text-[#E5E5E5]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                    <span>Estrutura Clínica Rápida (Opcional)</span>
                  </div>
                  {selectedTemplateName && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTemplateName(null);
                        setNewNoteContent("");
                      }}
                      className="text-[11px] font-medium text-[#737373] hover:text-[#171717] dark:text-[#A6A6A6] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      Limpar modelo
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {clinicalTemplates.map((tpl) => {
                    const active = selectedTemplateName === tpl.name;
                    return (
                      <button
                        key={tpl.name}
                        type="button"
                        onClick={() => {
                          setSelectedTemplateName(tpl.name);
                          setNewNoteContent(tpl.content);
                        }}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "border-[var(--primary)] bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                            : "border-[#E5E5E5] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#171717] hover:border-[var(--primary)]/40 hover:bg-white dark:hover:bg-[#1F1F1F]"
                        }`}
                      >
                        <span className="block text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] leading-snug">
                          {tpl.name}
                        </span>
                        <span className="block text-[11px] text-[#737373] dark:text-[#9A9A9A] mt-1">
                          {active ? "Aplicado ao rascunho" : "Preencher estrutura base"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#303030]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsNewRecordModalOpen(false)}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (!sessionDate) {
                      setNewRecordError("Informe a data e o horário da sessão para avançar.");
                      return;
                    }
                    setNewRecordError(null);
                    setNewRecordStep(2);
                  }}
                  className="w-full sm:w-auto gap-1.5 cursor-pointer"
                >
                  <span>Continuar</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* ETAPA 2: ESTADO EMOCIONAL / ESCALA DE HUMOR 1-10 */}
          {newRecordStep === 2 && (
            <div className="space-y-4">
              <ClinicalMoodPicker value={newMood} onChange={setNewMood} />

              <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#303030]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNewRecordStep(1)}
                  className="w-full sm:w-auto gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Voltar</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setNewRecordStep(3)}
                  className="w-full sm:w-auto gap-1.5 cursor-pointer"
                >
                  <span>{newMood ? "Continuar" : "Pular humor"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* ETAPA 3: RESUMO EXECUTIVO E EVOLUÇÃO CLÍNICA */}
          {newRecordStep === 3 && (() => {
            const selectedMoodInfo = getClinicalMoodInfo(newMood);
            return (
              <div className="space-y-4">
                {/* Resumo discreto do contexto e humor definidos */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[#E5E5E5] dark:border-[#303030] bg-[#F8F8F8] dark:bg-[#171717] text-xs">
                  <div className="flex items-center gap-2 text-[#525252] dark:text-[#BDBDBD]">
                    <Calendar className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                    <span className="font-medium tabular-nums">
                      {sessionDate ? formatDate(new Date(sessionDate).toISOString()) : "—"}
                      {sessionDate ? ` às ${formatTime(new Date(sessionDate).toISOString())}` : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewRecordStep(2)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    {selectedMoodInfo ? (
                      <>
                        <ClinicalMoodFace value={selectedMoodInfo.val} size={20} />
                        <span className={selectedMoodInfo.toneText}>
                          {selectedMoodInfo.val}/10 · {selectedMoodInfo.shortLabel}
                        </span>
                      </>
                    ) : (
                      <span className="text-[#737373] dark:text-[#9A9A9A] underline decoration-dotted">
                        + Adicionar humor
                      </span>
                    )}
                  </button>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block mb-1.5">
                    Resumo Executivo da Sessão (Opcional)
                  </label>
                  <Input
                    placeholder="Ex: Manejo de ansiedade e intervenções comportamentais."
                    value={newSummary}
                    onChange={(e) => setNewSummary(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block mb-1.5">
                    Evolução e Anotações Clínicas da Sessão *
                  </label>
                  <textarea
                    className="flex min-h-[190px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] p-3.5 text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#737373] leading-relaxed outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs"
                    placeholder="Descreva as queixas, intervenções realizadas, tarefas e evolução do paciente..."
                    value={newNoteContent}
                    onChange={(e) => {
                      setNewNoteContent(e.target.value);
                      setNewRecordError(null);
                    }}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#303030]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setNewRecordStep(2)}
                    className="w-full sm:w-auto gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar</span>
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full sm:w-auto bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer"
                    disabled={isSubmittingRecord}
                  >
                    {isSubmittingRecord ? "Salvando..." : "Gravar no Prontuário"}
                  </Button>
                </div>
              </div>
            );
          })()}
        </form>
      </Modal>

      {/* MODAL 2: EDITAR PRONTUÁRIO (2 ETAPAS — PROGRESSIVE DISCLOSURE) */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingRecord(null);
        }}
        title="Editar Evolução de Prontuário"
        description="Alterações em prontuário preservam a versão anterior na trilha de auditoria."
        maxWidth="lg"
      >
        <form onSubmit={handleUpdateRecord} className="space-y-4">
          <StepProgress
            variant="compact"
            steps={[
              { id: 1, label: "Humor e Resumo", shortLabel: "Humor" },
              { id: 2, label: "Conteúdo Clínico", shortLabel: "Conteúdo" },
            ]}
            currentStep={editRecordStep}
            allowForwardClick
            onStepClick={(stepId) => {
              setEditRecordError(null);
              setEditRecordStep(stepId as 1 | 2);
            }}
          />

          {editRecordError && <Alert variant="destructive">{editRecordError}</Alert>}

          {editRecordStep === 1 && (
            <div className="space-y-4">
              <div className="px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <p className="leading-relaxed">
                  <strong>Auditoria CFP nº 01/2009:</strong> a versão atual
                  {editingRecord ? ` (sessão de ${formatDate(editingRecord.sessionDate)})` : ""} será
                  preservada no histórico de revisões antes de salvar.
                </p>
              </div>

              <ClinicalMoodPicker value={editMood} onChange={setEditMood} compact />

              <div>
                <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block mb-1.5">
                  Resumo da Sessão
                </label>
                <Input
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  placeholder="Resumo sucinto da sessão..."
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#303030]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingRecord(null);
                  }}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setEditRecordStep(2)}
                  className="w-full sm:w-auto gap-1.5 cursor-pointer"
                >
                  <span>Editar Conteúdo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {editRecordStep === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#404040] dark:text-[#E5E5E5] block mb-1.5">
                  Conteúdo do Prontuário Clínico *
                </label>
                <textarea
                  className="flex min-h-[210px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] p-3.5 text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] leading-relaxed outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs"
                  value={editNoteContent}
                  onChange={(e) => {
                    setEditNoteContent(e.target.value);
                    setEditRecordError(null);
                  }}
                  required
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#303030]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditRecordStep(1)}
                  className="w-full sm:w-auto gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Voltar</span>
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="w-full sm:w-auto bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer"
                  disabled={isUpdatingRecord}
                >
                  {isUpdatingRecord ? "Salvando..." : "Salvar Revisão"}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* MODAL 3: HISTÓRICO DE REVISÕES */}
      <Modal
        isOpen={isRevisionsModalOpen}
        onClose={() => {
          setIsRevisionsModalOpen(false);
          setViewingRecord(null);
        }}
        title="Histórico de Revisões Auditadas"
        description="Cópias de versões anteriores preservadas para integridade do prontuário."
        maxWidth="lg"
      >
        <div className="space-y-4">
          {viewingRecord && viewingRecord.revisions && viewingRecord.revisions.length > 0 ? (
            viewingRecord.revisions.map((rev, idx) => (
              <div
                key={rev.id}
                className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#F8F8F8] dark:bg-[#141414] space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#404040] dark:text-[#D0D0D0]">
                  <span>
                    Versão #{viewingRecord.revisions!.length - idx} arquivada em {formatDate(rev.revisedAt)} às {formatTime(rev.revisedAt)}
                  </span>
                  {rev.moodRatingSnapshot && (
                    <Badge variant="outline">Humor: {rev.moodRatingSnapshot}/10</Badge>
                  )}
                </div>
                <div
                  className="p-3 rounded-lg bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#333333] prose dark:prose-invert max-w-none text-[#525252] dark:text-[#D0D0D0]"
                  dangerouslySetInnerHTML={{ __html: rev.contentSnapshot }}
                />
              </div>
            ))
          ) : (
            <p className="text-xs text-[#737373] dark:text-[#A6A6A6] py-4 text-center">
              Nenhuma revisão anterior encontrada.
            </p>
          )}

          <div className="flex justify-end pt-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIsRevisionsModalOpen(false);
                setViewingRecord(null);
              }}
              className="w-full sm:w-auto"
            >
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL 4: ENVIAR DOCUMENTO (2 ETAPAS — PROGRESSIVE DISCLOSURE) */}
      <Modal
        isOpen={isUploadDocModalOpen}
        onClose={() => setIsUploadDocModalOpen(false)}
        title="Enviar Documento ao Paciente"
        description={`Envie relatórios, atestados ou laudos para ${patient.fullName}.`}
        maxWidth="md"
      >
        <form onSubmit={handleUploadDocument} className="space-y-4 text-xs">
          <StepProgress
            variant="compact"
            steps={[
              { id: 1, label: "Arquivo e Dados", shortLabel: "Arquivo" },
              { id: 2, label: "Vigência e Envio", shortLabel: "Envio" },
            ]}
            currentStep={uploadDocStep}
            allowForwardClick={Boolean(docFile)}
            onStepClick={(stepId) => {
              if (stepId === 2 && !docFile) {
                setUploadDocError("Selecione um arquivo antes de avançar.");
                return;
              }
              setUploadDocError(null);
              setUploadDocStep(stepId as 1 | 2);
            }}
          />

          {uploadDocError && <Alert variant="destructive">{uploadDocError}</Alert>}

          {uploadDocStep === 1 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-[#404040] dark:text-[#E5E5E5] block">
                  Arquivo (.PDF, .JPG, .PNG, .WEBP, .DOCX) *
                </label>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                  onChange={(e) => {
                    setDocFile(e.target.files?.[0] || null);
                    setUploadDocError(null);
                  }}
                  className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] px-3.5 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] file:mr-3.5 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[var(--primary)]/10 file:text-[var(--primary)] hover:file:bg-[var(--primary)]/20 transition-all shadow-2xs"
                />
                <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6] block">
                  {docFile
                    ? `Selecionado: ${docFile.name} (${(docFile.size / 1024).toFixed(0)} KB)`
                    : "Tamanho máximo permitido: 25 MB."}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-[#404040] dark:text-[#E5E5E5] block">
                  Título do Documento (Opcional)
                </label>
                <Input
                  placeholder="Ex: Atestado de Comparecimento, Relatório Clínico..."
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-[#404040] dark:text-[#E5E5E5] block">
                  Observações ao Paciente (Opcional)
                </label>
                <textarea
                  rows={2}
                  className="flex w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] p-3 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#737373] focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] outline-none transition-all shadow-2xs"
                  placeholder="Ex: Declaração para comprovação de presença em sessão."
                  value={docDescription}
                  onChange={(e) => setDocDescription(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#333333]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsUploadDocModalOpen(false)}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (!docFile) {
                      setUploadDocError("Selecione um arquivo para continuar.");
                      return;
                    }
                    setUploadDocError(null);
                    setUploadDocStep(2);
                  }}
                  className="w-full sm:w-auto gap-1.5 cursor-pointer"
                >
                  <span>Continuar</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {uploadDocStep === 2 && (
            <div className="space-y-4">
              {docFile && (
                <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#303030] bg-[#F8F8F8] dark:bg-[#171717] flex items-center gap-2.5">
                  <FileCheck2 className="h-4 w-4 text-[var(--primary)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                      {docTitle.trim() || docFile.name}
                    </p>
                    <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] truncate">
                      {docFile.name} • {(docFile.size / 1024).toFixed(0)} KB
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-semibold text-[#404040] dark:text-[#E5E5E5] block">
                  Prazo de Expiração do Acesso
                </label>
                <select
                  className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] px-3.5 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs cursor-pointer"
                  value={docShareDays}
                  onChange={(e) => setDocShareDays(e.target.value)}
                >
                  <option value="15">15 dias</option>
                  <option value="30">30 dias (Padrão)</option>
                  <option value="60">60 dias</option>
                  <option value="90">90 dias</option>
                  <option value="0">Sem expiração (Acesso permanente)</option>
                </select>
              </div>

              <div className="p-3.5 bg-[var(--primary)]/10 border border-[var(--primary)]/20 rounded-xl text-[#171717] dark:text-[#F5F5F5] text-xs flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span>
                  <strong>Previsão de vigência:</strong> {getCalculatedExpirationText(docShareDays)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-4 border-t border-[#E5E5E5] dark:border-[#333333]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setUploadDocStep(1)}
                  className="w-full sm:w-auto gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Voltar</span>
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="w-full sm:w-auto bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white cursor-pointer"
                  disabled={isUploadingDoc || !docFile}
                >
                  {isUploadingDoc ? "Enviando..." : "Enviar ao Paciente"}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* MODAL 5: VISUALIZAR RESPOSTAS DA ANAMNESE (TASK 5) */}
      <Modal
        isOpen={isViewAnamnesisModalOpen}
        onClose={() => {
          setIsViewAnamnesisModalOpen(false);
          setSelectedSubmission(null);
        }}
        title="Respostas da Ficha de Anamnese"
        description={
          selectedSubmission
            ? `${selectedSubmission.template.title} — Paciente: ${patient.fullName}`
            : ""
        }
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          {selectedSubmission && (
            <>
              <div className="p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[#737373] dark:text-[#A6A6A6]">Data de Envio: </span>
                  <strong className="text-[#171717] dark:text-[#F5F5F5]">
                    {formatDate(selectedSubmission.createdAt)} às {formatTime(selectedSubmission.createdAt)}
                  </strong>
                </div>
                <div>
                  {getAnamnesisStatusBadge(selectedSubmission.status)}
                </div>
              </div>

              {/* Perguntas e Respostas */}
              <div className="space-y-3 pt-2">
                {(() => {
                  let questions: AnamnesisQuestion[] = [];
                  let answers: Record<string, any> = {};

                  try {
                    answers = JSON.parse(selectedSubmission.answersJson || "{}");
                  } catch (e) {
                    console.error("Erro ao analisar answersJson", e);
                  }

                  try {
                    questions = JSON.parse(selectedSubmission.template.fieldsJson || "[]");
                  } catch (e) {
                    console.error("Erro ao analisar fieldsJson", e);
                  }

                  // Se houver campos estruturados no template
                  if (questions.length > 0) {
                    return questions.map((q, idx) => {
                      const ans = answers[q.id];
                      const hasAnswer = ans !== undefined && ans !== null && String(ans).trim() !== "";

                      return (
                        <div
                          key={q.id || idx}
                          className="p-3.5 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] space-y-1.5"
                        >
                          <div className="font-semibold text-[#171717] dark:text-[#F5F5F5] flex items-start gap-1.5">
                            <span className="text-[var(--primary)] font-bold">{idx + 1}.</span>
                            <span>{q.label}</span>
                          </div>
                          <div className="pl-4 text-[#404040] dark:text-[#D0D0D0] leading-relaxed">
                            {hasAnswer ? (
                              <p className="whitespace-pre-wrap font-medium">{String(ans)}</p>
                            ) : (
                              <p className="italic text-[#737373] dark:text-[#A6A6A6]">(Não respondido)</p>
                            )}
                          </div>
                        </div>
                      );
                    });
                  }

                  // Fallback para exibir chaves brutas de answersJson
                  return Object.entries(answers).map(([key, val], idx) => (
                    <div
                      key={key}
                      className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] space-y-1"
                    >
                      <span className="font-semibold text-[#404040] dark:text-[#D0D0D0] capitalize">
                        {idx + 1}. {key}
                      </span>
                      <p className="pl-4 text-[#171717] dark:text-[#F5F5F5] whitespace-pre-wrap">
                        {String(val) || "(Não respondido)"}
                      </p>
                    </div>
                  ));
                })()}
              </div>
            </>
          )}

          <div className="flex justify-end pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIsViewAnamnesisModalOpen(false);
                setSelectedSubmission(null);
              }}
            >
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL 6: CONFIRMAÇÃO DE RESET DE ANAMNESE (TASK 6) */}
      <Modal
        isOpen={isResetAnamnesisModalOpen}
        onClose={() => setIsResetAnamnesisModalOpen(false)}
        title="Solicitar Novo Preenchimento de Anamnese"
        description="Reabrir formulário de anamnese para o paciente."
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-900 dark:text-amber-200 space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>Atenção: Ação Administrativa Controlada</span>
            </div>
            <p>
              Você deseja solicitar que este paciente preencha uma nova ficha de anamnese? A ficha anterior será invalidada para uso ativo e preservada no histórico administrativo.
            </p>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              O paciente receberá uma notificação em seu painel e o formulário em branco será liberado na aba de anamnese dele.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsResetAnamnesisModalOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
              disabled={isResettingAnamnesis}
              onClick={handleConfirmResetAnamnesis}
            >
              {isResettingAnamnesis ? "Solicitando..." : "Confirmar Solicitação"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal de Exclusão de Documento */}
      <Modal
        isOpen={!!docToDelete}
        onClose={() => !isDeletingDoc && setDocToDelete(null)}
        title="Excluir Documento"
      >
        <div className="space-y-4 pt-1">
          <p className="text-xs text-[#525252] dark:text-[#D0D0D0] leading-relaxed">
            Tem certeza que deseja excluir este documento? Esta ação poderá ser irreversível.
          </p>

          {docToDelete && (
            <div className="p-3.5 bg-[#F8F8F8] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#393939] rounded-xl space-y-1">
              <div className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5] break-words">
                {docToDelete.title || docToDelete.originalName}
              </div>
              <div className="text-[11px] text-[#737373] dark:text-[#A6A6A6] font-mono break-all">
                {docToDelete.originalName} • {(docToDelete.sizeBytes / 1024).toFixed(1)} KB
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-3 border-t border-[#E5E5E5] dark:border-[#393939]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeletingDoc}
              onClick={() => setDocToDelete(null)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>

            <Button
              type="button"
              variant="destructive"
              size="sm"
              isLoading={isDeletingDoc}
              onClick={confirmDeleteDocument}
              className="w-full sm:w-auto gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Excluir documento</span>
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal de Exclusão / Arquivamento do Paciente */}
      {/* MODAL EXCLUSÃO / ARQUIVAMENTO DE PACIENTE (2 ETAPAS — PROGRESSIVE DISCLOSURE) */}
      <Modal
        isOpen={isDeletePatientModalOpen}
        onClose={() => !isProcessingPatient && setIsDeletePatientModalOpen(false)}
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
                currentStep={deletePatientStep}
                onStepClick={(stepId) => {
                  if (stepId < deletePatientStep) setDeletePatientStep(1);
                }}
              />

              {deletePatientStep === 1 && (
                <div className="space-y-4">
                  <div className="p-3 bg-[#F8F8F8] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#393939] rounded-xl flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5] truncate">
                        {patient.fullName}
                      </div>
                      <div className="text-xs text-[#737373] dark:text-[#A6A6A6] break-all">{patient.email}</div>
                    </div>
                  </div>

                  {/* Resumo de Dependências */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020]">
                      <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex items-center gap-1">
                        <FileText className="h-3 w-3 shrink-0" />
                        <span>Prontuários</span>
                      </div>
                      <div className="font-bold text-sm mt-0.5 tabular-nums">{deletionInfo.dependencies.clinicalRecordsCount}</div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020]">
                      <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex items-center gap-1">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>Consultas</span>
                      </div>
                      <div className="font-bold text-sm mt-0.5 tabular-nums">{deletionInfo.dependencies.appointmentsCount}</div>
                    </div>

                    <div className="p-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020]">
                      <div className="text-[#737373] dark:text-[#A6A6A6] text-[11px] flex items-center gap-1">
                        <DollarSign className="h-3 w-3 shrink-0" />
                        <span>Pagamentos</span>
                      </div>
                      <div className="font-bold text-sm mt-0.5 tabular-nums">{deletionInfo.dependencies.paymentsCount}</div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setDeletePatientMode("ARCHIVE")}
                      className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        deletePatientMode === "ARCHIVE"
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
                      onClick={() => setDeletePatientMode("PERMANENT")}
                      className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        deletePatientMode === "PERMANENT"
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
                      disabled={isProcessingPatient}
                      onClick={() => setIsDeletePatientModalOpen(false)}
                      className="w-full sm:w-auto"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setConfirmationInput("");
                        setDeletePatientStep(2);
                      }}
                      className="w-full sm:w-auto gap-1.5 cursor-pointer"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {deletePatientStep === 2 && (
                <div className="space-y-4">
                  {deletePatientMode === "ARCHIVE" ? (
                    <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-500/10 space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-amber-900 dark:text-amber-200">
                        <Archive className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <span>Confirmar Inativação de {patient.fullName}</span>
                      </div>
                      <p className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                        O login e novos agendamentos serão bloqueados e as sessões ativas revogadas. Todos os prontuários e históricos permanecem protegidos e a conta pode ser reativada a qualquer momento com 1 clique.
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-500/10 space-y-3">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-red-900 dark:text-red-200">
                        <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                        <span>Confirmar Exclusão Definitiva de {patient.fullName}</span>
                      </div>
                      <p className="text-xs text-red-950 dark:text-red-200 leading-relaxed">
                        Esta ação exclui permanentemente a conta do paciente e todos os seus registros do sistema. Não será possível desfazer.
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
                      disabled={isProcessingPatient}
                      onClick={() => setDeletePatientStep(1)}
                      className="w-full sm:w-auto gap-1.5"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Voltar</span>
                    </Button>
                    {deletePatientMode === "ARCHIVE" ? (
                      <Button
                        type="button"
                        size="sm"
                        isLoading={isProcessingPatient}
                        onClick={() => handleConfirmDeleteOrArchivePatient("ARCHIVE")}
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
                        isLoading={isProcessingPatient}
                        disabled={
                          confirmationInput.trim().toUpperCase() !== "APAGAR" &&
                          confirmationInput.trim().toUpperCase() !== "EXCLUIR"
                        }
                        onClick={() => handleConfirmDeleteOrArchivePatient("PERMANENT")}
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

      {/* MODAL ATRIBUIR FORMULÁRIO AO PACIENTE */}
      <Modal
        isOpen={isAssignFormModalOpen}
        onClose={() => setIsAssignFormModalOpen(false)}
        title={`Atribuir Formulário a ${patient.fullName}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
            Selecione um questionário publicado. O paciente receberá uma notificação na sua área e poderá responder diretamente pela plataforma.
          </p>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] uppercase tracking-wider">
              Modelo de Formulário <span className="text-destructive">*</span>
            </label>
            {publishedTemplates.length === 0 ? (
              <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/10 text-xs text-amber-600 dark:text-amber-400">
                Nenhum formulário publicado encontrado. Acesse <strong>Formulários</strong> no menu lateral para publicar um questionário primeiro.
              </div>
            ) : (
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {publishedTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title} (v{tpl.version} • {tpl.questionsCount} perguntas)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] uppercase tracking-wider">
              Prazo de Validade / Expiração
            </label>
            <select
              value={assignExpiresDays}
              onChange={(e) => setAssignExpiresDays(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="7">7 dias a partir de hoje</option>
              <option value="15">15 dias a partir de hoje</option>
              <option value="30">30 dias a partir de hoje (Padrão)</option>
              <option value="60">60 dias a partir de hoje</option>
              <option value="none">Sem data limite (permanente até resposta)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] uppercase tracking-wider">
              Observações ou Instruções Especiais (Opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ex: Por favor, responda antes da nossa próxima sessão na quinta-feira..."
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAssignFormModalOpen(false)}
              disabled={isAssigningForm}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleAssignForm}
              disabled={isAssigningForm || publishedTemplates.length === 0}
              className="bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white"
            >
              {isAssigningForm ? "Enviando..." : "Confirmar e Atribuir"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL VISUALIZAR RESPOSTAS DO FORMULÁRIO */}
      <Modal
        isOpen={!!viewingAssignmentAnswers}
        onClose={() => setViewingAssignmentAnswers(null)}
        title={
          viewingAssignmentAnswers
            ? (viewingAssignmentAnswers.snapshot as any)?.title || viewingAssignmentAnswers.template?.title || "Respostas do Formulário"
            : "Respostas do Formulário"
        }
      >
        <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1">
          {viewingAssignmentAnswers && (
            <>
              {/* Header do preenchimento */}
              <div className="p-3.5 rounded-xl bg-[#F9F9F9] dark:bg-[#1E1E1E] border border-border/50 text-xs text-[#737373] dark:text-[#A6A6A6] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Paciente:</strong> {viewingAssignmentAnswers.patient?.fullName}
                  </span>
                  <span>
                    <strong>Versão respondida:</strong> v{viewingAssignmentAnswers.formVersion}
                  </span>
                </div>
                <div>
                  <strong>Data de envio:</strong>{" "}
                  {viewingAssignmentAnswers.submittedAt
                    ? new Date(viewingAssignmentAnswers.submittedAt).toLocaleString("pt-BR")
                    : "Pendente"}
                </div>
              </div>

              {/* Lista de perguntas e respostas gravadas */}
              <div className="space-y-4">
                {Array.isArray((viewingAssignmentAnswers.snapshot as any)?.questions) ? (
                  (viewingAssignmentAnswers.snapshot as any).questions.map((q: any, idx: number) => {
                    const ans = (viewingAssignmentAnswers.answers as any)?.[q.id];
                    const hasAnswer =
                      ans !== undefined &&
                      ans !== null &&
                      ans !== "" &&
                      !(Array.isArray(ans) && ans.length === 0);

                    if (q.type === "INFO_SECTION") {
                      return (
                        <div key={q.id} className="pt-2">
                          <h4 className="font-bold text-[var(--primary)] text-sm">{q.label}</h4>
                          {q.description && (
                            <p className="text-xs text-[#737373] mt-0.5">{q.description}</p>
                          )}
                        </div>
                      );
                    }

                    let answerDisplay = "Não respondido";
                    if (hasAnswer) {
                      if (Array.isArray(ans)) {
                        answerDisplay = ans.join(", ");
                      } else if (typeof ans === "boolean") {
                        answerDisplay = ans ? "Sim" : "Não";
                      } else {
                        answerDisplay = String(ans);
                      }
                    }

                    return (
                      <div
                        key={q.id}
                        className="p-3.5 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#161616] space-y-1.5"
                      >
                        <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                          {idx + 1}. {q.label}
                        </p>
                        {q.description && (
                          <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                            {q.description}
                          </p>
                        )}
                        <div className="p-2.5 rounded-lg bg-[#F4F4F5] dark:bg-[#202020] text-xs text-[#171717] dark:text-[#E0E0E0] font-medium mt-1">
                          {answerDisplay}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-center text-[#737373]">
                    Não há perguntas salvas neste formulário.
                  </p>
                )}
              </div>

              {/* Botões do Rodapé */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                <a
                  href={`/api/admin/forms/assignments/${viewingAssignmentAnswers.id}/pdf`}
                  download
                >
                  <Button
                    size="sm"
                    className="gap-2 bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-white text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar Relatório em PDF</span>
                  </Button>
                </a>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setViewingAssignmentAnswers(null)}
                  className="text-xs"
                >
                  Fechar
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}

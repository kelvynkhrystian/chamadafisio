"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Plus,
  FileUp,
  Search,
  Eye,
  Edit,
  Copy,
  Trash2,
  Archive,
  Send,
  AlertCircle,
  FileText,
  Clock,
  Lock,
} from "pulsoicon-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/feedback-provider";
import { formatDate } from "@/lib/utils";

interface FormQuestion {
  id: string;
  type: string;
  label: string;
  description?: string | null;
  placeholder?: string | null;
  isRequired: boolean;
  orderIndex: number;
  options?: string[] | null;
}

interface FormTemplate {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  version: number;
  isSystem?: boolean;
  questionsCount: number;
  assignmentsCount: number;
  createdAt: string;
  updatedAt: string;
  questions?: FormQuestion[];
}

type FormStatusFilter = "ALL" | "PUBLISHED" | "DRAFT" | "ARCHIVED";

function getStatusPresentation(status: FormTemplate["status"]): {
  label: string;
  variant: "success" | "warning" | "secondary";
} {
  if (status === "PUBLISHED") return { label: "Ativo", variant: "success" };
  if (status === "DRAFT") return { label: "Rascunho", variant: "warning" };
  return { label: "Arquivado", variant: "secondary" };
}

export default function AdminFormsPage() {
  const { toast } = useToast();
  const [forms, setForms] = useState<FormTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<FormStatusFilter>("ALL");

  // Modal de Pré-visualização
  const [previewForm, setPreviewForm] = useState<FormTemplate | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  // Modal de Exclusão / Confirmação
  const [deleteTarget, setDeleteTarget] = useState<FormTemplate | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const loadForms = async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      const res = await fetch("/api/admin/forms");
      if (!res.ok) throw new Error("Erro ao buscar formulários.");
      const data = await res.json();
      setForms(data.forms || []);
    } catch (err: any) {
      setActionError(err.message || "Não foi possível carregar a lista de formulários.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadForms();
  }, []);

  const handleDuplicate = async (id: string) => {
    setDuplicatingId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/forms/${id}/duplicate`, { method: "POST" });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Erro ao duplicar formulário.");
      }
      await loadForms();
      toast.success("Formulário duplicado com sucesso!");
    } catch (err: any) {
      const msg = err.message || "Erro ao duplicar formulário.";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.isSystem) {
      const msg = "A Ficha de Anamnese é o modelo padrão permanente do sistema e não pode ser excluída.";
      setActionError(msg);
      toast.warning(msg);
      setDeleteTarget(null);
      return;
    }
    setIsDeleting(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/forms/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao excluir formulário.");
      }
      const wasArchived = deleteTarget.assignmentsCount > 0;
      const formTitle = deleteTarget.title;
      setDeleteTarget(null);
      await loadForms();
      toast.success(
        wasArchived
          ? `Formulário "${formTitle}" arquivado com sucesso.`
          : `Formulário "${formTitle}" excluído permanentemente.`
      );
    } catch (err: any) {
      const msg = err.message || "Erro ao excluir formulário.";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenPreview = async (form: FormTemplate) => {
    setIsLoadingPreview(true);
    setPreviewForm(form);
    try {
      const res = await fetch(`/api/admin/forms/${form.id}`);
      if (res.ok) {
        const data = await res.json();
        setPreviewForm(data.form);
      }
    } catch (err) {
      console.error("Erro ao carregar pré-visualização:", err);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const publishedCount = forms.filter((f) => f.status === "PUBLISHED").length;
  const draftCount = forms.filter((f) => f.status === "DRAFT").length;
  const archivedCount = forms.filter((f) => f.status === "ARCHIVED").length;

  const filterTabs: Array<{ key: FormStatusFilter; label: string; count: number }> = [
    { key: "ALL", label: "Todos", count: forms.length },
    { key: "PUBLISHED", label: "Ativos", count: publishedCount },
    ...(draftCount > 0 ? [{ key: "DRAFT" as FormStatusFilter, label: "Rascunhos", count: draftCount }] : []),
    { key: "ARCHIVED", label: "Arquivados", count: archivedCount },
  ];

  const filteredForms = forms
    .filter((form) => {
      if (statusFilter !== "ALL" && form.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        form.title.toLowerCase().includes(q) ||
        (form.description && form.description.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => (a.isSystem ? -1 : b.isSystem ? 1 : 0));

  return (
    <div className="space-y-6 w-full pb-12">
      {/* CABEÇALHO PRINCIPAL */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Formulários
          </h1>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-0.5">
            Crie questionários clínicos personalizados, importe avaliações via PDF e envie para os pacientes.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 w-full sm:w-auto">
          <Link href="/admin/formularios/importar" className="w-full sm:w-auto">
            <Button
              variant="outline"
              className="w-full sm:w-auto h-10 gap-2 text-xs sm:text-sm font-medium bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#2C2C2C] text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#1E1E1E]"
            >
              <FileUp className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span>Importar PDF</span>
            </Button>
          </Link>
          <Link href="/admin/formularios/novo" className="w-full sm:w-auto">
            <Button className="w-full sm:w-auto h-10 gap-2 text-xs sm:text-sm font-medium">
              <Plus className="w-4 h-4 shrink-0" />
              <span>Novo Formulário</span>
            </Button>
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="p-4 rounded-2xl border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* BARRA DE BUSCA + FILTRO SEGMENTADO */}
      {!isLoading && forms.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 md:max-w-md w-full">
            <Input
              type="text"
              placeholder="Pesquisar formulários por título ou descrição..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4 text-[#737373] dark:text-[#8E8E8E]" />}
              className="h-10 rounded-xl bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#262626] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#8E8E8E]"
            />
          </div>

          <HorizontalSubnav fitMobile aria-label="Status dos formulários" activeValue={statusFilter}>
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                      : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[#E5E5E5] text-[#525252] dark:bg-[#242424] dark:text-[#CCCCCC]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </HorizontalSubnav>
        </div>
      )}

      {/* CATÁLOGO HORIZONTAL DE FORMULÁRIOS */}
      {isLoading ? (
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] divide-y divide-[#E5E5E5] dark:divide-[#242424] overflow-hidden">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-4 sm:p-5 flex items-center gap-3.5 animate-pulse">
              <div className="w-10 h-10 rounded-xl bg-[#E5E5E5] dark:bg-[#242424] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 rounded bg-[#E5E5E5] dark:bg-[#242424]" />
                <div className="h-3 w-72 max-w-full rounded bg-[#EFEFEF] dark:bg-[#202020]" />
              </div>
              <div className="hidden sm:flex gap-2">
                <div className="h-8 w-24 rounded-lg bg-[#E5E5E5] dark:bg-[#242424]" />
                <div className="h-8 w-20 rounded-lg bg-[#E5E5E5] dark:bg-[#242424]" />
              </div>
            </div>
          ))}
        </div>
      ) : forms.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-14 h-14 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mb-4">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-semibold text-[#171717] dark:text-[#F5F5F5]">
            Nenhum formulário criado ainda
          </h3>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] max-w-md mt-1.5 mb-6 leading-relaxed">
            Crie questionários personalizados do zero ou importe um documento PDF para converter automaticamente em formulário clínico.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/admin/formularios/novo">
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                <span>Novo Formulário</span>
              </Button>
            </Link>
            <Link href="/admin/formularios/importar">
              <Button variant="outline" className="gap-2">
                <FileUp className="w-4 h-4 text-[var(--primary)]" />
                <span>Importar PDF</span>
              </Button>
            </Link>
          </div>
        </div>
      ) : filteredForms.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-12 h-12 rounded-2xl bg-[#F2F2F2] dark:bg-[#222222] text-[#737373] dark:text-[#A6A6A6] flex items-center justify-center mb-3.5">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
            Nenhum formulário encontrado
          </h3>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] max-w-md mt-1 mb-4">
            Nenhum modelo corresponde aos filtros selecionados.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("ALL");
            }}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] overflow-hidden shadow-2xs">
          {/* Cabeçalho da Lista */}
          <div className="px-4 sm:px-5 py-2.5 bg-[#F8F8F8] dark:bg-[#141414] border-b border-[#E5E5E5] dark:border-[#242424] flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
            <span>Modelos de Formulário</span>
            <span className="tabular-nums normal-case font-medium text-[#525252] dark:text-[#A6A6A6]">
              {filteredForms.length} {filteredForms.length === 1 ? "modelo" : "modelos"}
            </span>
          </div>

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#242424]">
            {filteredForms.map((form) => {
              const statusInfo = getStatusPresentation(form.status);
              return (
                <div
                  key={form.id}
                  className="group p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-[#FAFAFA] dark:hover:bg-[#1F1F1F] transition-colors"
                >
                  {/* Identidade, Descrição e Métricas */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0">
                      <ClipboardList className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-sm sm:text-base text-[#171717] dark:text-[#F5F5F5] leading-snug break-words group-hover:text-[var(--primary)] transition-colors">
                          {form.title}
                        </h3>
                        {form.isSystem && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30 px-2 py-0.5 rounded-md">
                            <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            Padrão do Sistema
                          </span>
                        )}
                        <Badge variant={statusInfo.variant} className="text-[10px] px-2 py-0.5">
                          {statusInfo.label}
                        </Badge>
                        <span className="text-[10px] font-medium tabular-nums px-1.5 py-0.5 rounded-md bg-[#F2F2F2] dark:bg-[#242424] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#CCCCCC]">
                          v{form.version}
                        </span>
                      </div>

                      {form.description && (
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6] line-clamp-1">
                          {form.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[#737373] dark:text-[#9A9A9A]">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] tabular-nums">
                          <FileText className="w-3 h-3 text-[var(--primary)] shrink-0" />
                          <strong className="text-[#171717] dark:text-[#F5F5F5] font-semibold">
                            {form.questionsCount}
                          </strong>
                          <span>{form.questionsCount === 1 ? "questão" : "questões"}</span>
                        </span>

                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] tabular-nums">
                          <Send className="w-3 h-3 text-[var(--primary)] shrink-0" />
                          <strong className="text-[#171717] dark:text-[#F5F5F5] font-semibold">
                            {form.assignmentsCount}
                          </strong>
                          <span>{form.assignmentsCount === 1 ? "envio" : "envios"}</span>
                        </span>

                        {form.updatedAt && (
                          <span className="inline-flex items-center gap-1 tabular-nums text-[#737373] dark:text-[#8E8E8E]">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Atualizado em {formatDate(form.updatedAt)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ações Diretas e Compactas */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 w-full lg:w-auto pt-2.5 lg:pt-0 border-t lg:border-t-0 border-[#E5E5E5]/70 dark:border-[#242424]">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleOpenPreview(form)}
                      className="flex-1 lg:flex-none h-8 px-3 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#404040] dark:text-[#E5E5E5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] cursor-pointer"
                      title="Pré-visualizar formulário"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>Visualizar</span>
                    </Button>

                    <Link href={`/admin/formularios/${form.id}/editar`} className="flex-1 lg:flex-none">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="w-full lg:w-auto h-8 px-3 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#404040] dark:text-[#E5E5E5] hover:border-[#CCCCCC] dark:hover:border-[#404040] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                        title="Editar formulário"
                      >
                        <Edit className="w-3.5 h-3.5 shrink-0" />
                        <span>Editar</span>
                      </Button>
                    </Link>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDuplicate(form.id)}
                      disabled={duplicatingId === form.id}
                      className="h-8 w-8 p-0 rounded-lg text-[#737373] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F2F2F2] dark:hover:bg-[#262626] shrink-0 cursor-pointer"
                      title="Duplicar formulário"
                      aria-label="Duplicar formulário"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>

                    {form.isSystem ? (
                      <div
                        role="img"
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-[#A3A3A3] dark:text-[#666666] bg-[#F5F5F5] dark:bg-[#1E1E1E] border border-[#E5E5E5]/70 dark:border-[#2C2C2C] shrink-0 cursor-not-allowed opacity-75"
                        title="Formulário padrão do sistema (não pode ser excluído nem arquivado)"
                        aria-label="Bloqueado para exclusão"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(form)}
                        className="h-8 w-8 p-0 rounded-lg text-[#737373] dark:text-[#A6A6A6] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 shrink-0 cursor-pointer"
                        title={form.assignmentsCount > 0 ? "Arquivar formulário" : "Excluir formulário"}
                        aria-label={form.assignmentsCount > 0 ? "Arquivar formulário" : "Excluir formulário"}
                      >
                        {form.assignmentsCount > 0 ? (
                          <Archive className="w-3.5 h-3.5" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL DE PRÉ-VISUALIZAÇÃO */}
      <Modal
        isOpen={!!previewForm}
        onClose={() => setPreviewForm(null)}
        title={previewForm?.title || "Visualização do Formulário"}
      >
        <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-1">
          {previewForm?.description && (
            <p className="text-sm text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
              {previewForm.description}
            </p>
          )}

          {previewForm?.instructions && (
            <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] text-xs text-[#525252] dark:text-[#CCCCCC]">
              <strong className="block text-[#171717] dark:text-[#F5F5F5] mb-1">
                Instruções aos pacientes:
              </strong>
              {previewForm.instructions}
            </div>
          )}

          {isLoadingPreview ? (
            <div className="space-y-3 py-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-[#E5E5E5]/70 dark:bg-[#1B1B1B] animate-pulse" />
              ))}
            </div>
          ) : !previewForm?.questions || previewForm.questions.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#737373] dark:text-[#A6A6A6]">
              Este formulário ainda não possui perguntas adicionadas.
            </div>
          ) : (
            <div className="space-y-3.5">
              {previewForm.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2"
                >
                  {q.type === "INFO_SECTION" ? (
                    <div>
                      <h4 className="font-semibold text-[var(--primary)] text-sm">{q.label}</h4>
                      {q.description && (
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-1">{q.description}</p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <label className="text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                          {idx + 1}. {q.label}
                          {q.isRequired && <span className="text-red-500 ml-1">*</span>}
                        </label>
                      </div>

                      {q.description && (
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-0.5">{q.description}</p>
                      )}

                      <div className="mt-3">
                        {q.type === "SHORT_TEXT" && (
                          <Input
                            disabled
                            placeholder={q.placeholder || "Resposta curta do paciente..."}
                            className="bg-white/60 dark:bg-[#1B1B1B] cursor-not-allowed text-xs"
                          />
                        )}

                        {q.type === "LONG_TEXT" && (
                          <textarea
                            disabled
                            rows={3}
                            placeholder={q.placeholder || "Resposta em parágrafo..."}
                            className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white/60 dark:bg-[#1B1B1B] px-3 py-2 text-xs text-[#737373] dark:text-[#A6A6A6] cursor-not-allowed"
                          />
                        )}

                        {q.type === "NUMBER" && (
                          <Input
                            type="number"
                            disabled
                            placeholder={q.placeholder || "0"}
                            className="bg-white/60 dark:bg-[#1B1B1B] cursor-not-allowed text-xs max-w-xs"
                          />
                        )}

                        {q.type === "DATE" && (
                          <Input
                            type="date"
                            disabled
                            className="bg-white/60 dark:bg-[#1B1B1B] cursor-not-allowed text-xs max-w-xs"
                          />
                        )}

                        {q.type === "YES_NO" && (
                          <div className="flex items-center gap-4 text-xs text-[#525252] dark:text-[#CCCCCC]">
                            <label className="flex items-center gap-2">
                              <input type="radio" disabled /> Sim
                            </label>
                            <label className="flex items-center gap-2">
                              <input type="radio" disabled /> Não
                            </label>
                          </div>
                        )}

                        {(q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") && (
                          <div className="space-y-1.5 pt-1">
                            {(q.options || ["Opção 1", "Opção 2"]).map((opt, optIdx) => (
                              <label
                                key={optIdx}
                                className="flex items-center gap-2 text-xs text-[#525252] dark:text-[#CCCCCC]"
                              >
                                <input
                                  type={q.type === "SINGLE_CHOICE" ? "radio" : "checkbox"}
                                  disabled
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        )}

                        {q.type === "DROPDOWN" && (
                          <select
                            disabled
                            className="w-full max-w-xs rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white/60 dark:bg-[#1B1B1B] px-3 py-2 text-xs text-[#737373] dark:text-[#A6A6A6] cursor-not-allowed"
                          >
                            <option>Selecione uma opção...</option>
                            {(q.options || []).map((opt, optIdx) => (
                              <option key={optIdx}>{opt}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <Button variant="outline" onClick={() => setPreviewForm(null)}>
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO / ARQUIVAMENTO */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={
          deleteTarget && deleteTarget.assignmentsCount > 0
            ? "Arquivar Formulário"
            : "Excluir Formulário"
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-[#404040] dark:text-[#D0D0D0] leading-relaxed">
            {deleteTarget && deleteTarget.assignmentsCount > 0 ? (
              <>
                O formulário <strong className="text-[#171717] dark:text-[#F5F5F5]">&quot;{deleteTarget.title}&quot;</strong> já possui{" "}
                <strong className="text-[#171717] dark:text-[#F5F5F5]">{deleteTarget.assignmentsCount} envio(s)</strong> registrados para pacientes.
                Para garantir a integridade dos históricos clínicos, ele será <strong>arquivado</strong> e
                não poderá mais ser enviado para novos pacientes, mas os preenchimentos anteriores continuarão salvos.
              </>
            ) : (
              <>
                Tem certeza de que deseja excluir permanentemente o formulário{" "}
                <strong className="text-[#171717] dark:text-[#F5F5F5]">&quot;{deleteTarget?.title}&quot;</strong>? Esta ação não pode ser desfeita.
              </>
            )}
          </p>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting
                ? "Processando..."
                : deleteTarget && deleteTarget.assignmentsCount > 0
                ? "Arquivar"
                : "Excluir Permanentemente"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

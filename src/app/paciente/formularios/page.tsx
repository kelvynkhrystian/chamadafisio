"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Download,
  Calendar,
  FileText,
  Eye,
  Search,
} from "pulsoicon-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface PatientFormItem {
  id: string;
  title: string;
  description?: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "EXPIRED" | "CANCELLED";
  totalQuestions: number;
  answeredQuestions: number;
  expiresAt?: string | null;
  submittedAt?: string | null;
  createdAt: string;
}

type PatientFormTab = "ALL" | "PENDING" | "COMPLETED" | "EXPIRED";

function formatShortDate(dateStr?: string | null) {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("pt-BR");
  } catch {
    return "";
  }
}

export default function PatientFormsPage() {
  const [forms, setForms] = useState<PatientFormItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PatientFormTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const loadForms = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/patient/forms", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Erro ao buscar seus formulários.");
      }
      const data = await res.json();
      setForms(data.forms || []);
    } catch (err: any) {
      setErrorMessage(err.message || "Não foi possível carregar os formulários.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadForms();
  }, []);

  const pendingForms = forms.filter(
    (f) => f.status === "PENDING" || f.status === "IN_PROGRESS"
  );
  const completedForms = forms.filter((f) => f.status === "COMPLETED");
  const expiredForms = forms.filter((f) => f.status === "EXPIRED");

  const filterTabs: Array<{ key: PatientFormTab; label: string; count: number }> = [
    { key: "ALL", label: "Todos", count: forms.length },
    { key: "PENDING", label: "Pendentes", count: pendingForms.length },
    { key: "COMPLETED", label: "Respondidos", count: completedForms.length },
    ...(expiredForms.length > 0
      ? [{ key: "EXPIRED" as PatientFormTab, label: "Expirados", count: expiredForms.length }]
      : []),
  ];

  const baseForms =
    activeTab === "PENDING"
      ? pendingForms
      : activeTab === "COMPLETED"
      ? completedForms
      : activeTab === "EXPIRED"
      ? expiredForms
      : forms;

  const displayedForms = baseForms.filter((form) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      form.title.toLowerCase().includes(q) ||
      Boolean(form.description && form.description.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 w-full pb-12">
      {/* CABEÇALHO PRINCIPAL */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Formulários
          </h1>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-0.5">
            Responda às escalas, fichas de acompanhamento e avaliações enviadas pelo seu profissional.
          </p>
        </div>

        {!isLoading && forms.length > 0 && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {pendingForms.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {pendingForms.length}{" "}
                  {pendingForms.length === 1 ? "pendente" : "pendentes"}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Tudo em dia</span>
              </span>
            )}
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="p-4 rounded-2xl border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* BARRA DE BUSCA + FILTRO SEGMENTADO (MESMO PADRÃO DO PAINEL ADMIN) */}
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

          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFEFEF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] w-full md:w-auto">
            {filterTabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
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
          </div>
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
                <div className="h-8 w-28 rounded-lg bg-[#E5E5E5] dark:bg-[#242424]" />
              </div>
            </div>
          ))}
        </div>
      ) : forms.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-14 h-14 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mb-4">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-semibold text-[#171717] dark:text-[#F5F5F5]">
            Você não possui formulários no momento
          </h2>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] max-w-md mt-1.5 leading-relaxed">
            Quando seu profissional de saúde disponibilizar um formulário, escala ou ficha para você responder, ele aparecerá aqui.
          </p>
        </div>
      ) : displayedForms.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-12 h-12 rounded-2xl bg-[#F2F2F2] dark:bg-[#222222] text-[#737373] dark:text-[#A6A6A6] flex items-center justify-center mb-3.5">
            {searchQuery.trim() ? (
              <Search className="w-6 h-6" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            )}
          </div>
          <h2 className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
            {searchQuery.trim()
              ? "Nenhum formulário encontrado"
              : activeTab === "PENDING"
              ? "Nenhum formulário pendente"
              : activeTab === "COMPLETED"
              ? "Nenhum formulário respondido ainda"
              : "Nenhum formulário nesta categoria"}
          </h2>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] max-w-md mt-1 mb-4">
            {searchQuery.trim()
              ? "Nenhum formulário corresponde à pesquisa ou filtro selecionado."
              : activeTab === "PENDING"
              ? "Parabéns! Você já respondeu a todos os questionários atribuídos."
              : "Os formulários respondidos ficam salvos aqui para consulta e download em PDF."}
          </p>
          {(searchQuery.trim() || activeTab !== "ALL") && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setActiveTab("ALL");
              }}
            >
              Ver todos os formulários
            </Button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] overflow-hidden shadow-2xs">
          {/* Cabeçalho da Lista */}
          <div className="px-4 sm:px-5 py-2.5 bg-[#F8F8F8] dark:bg-[#141414] border-b border-[#E5E5E5] dark:border-[#242424] flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
            <span>Seus Formulários</span>
            <span className="tabular-nums normal-case font-medium text-[#525252] dark:text-[#A6A6A6]">
              {displayedForms.length}{" "}
              {displayedForms.length === 1 ? "formulário" : "formulários"}
            </span>
          </div>

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#242424]">
            {displayedForms.map((item) => {
              const isCompleted = item.status === "COMPLETED";
              const isInProgress = item.status === "IN_PROGRESS";
              const isExpired = item.status === "EXPIRED";
              const progressPct =
                item.totalQuestions > 0
                  ? Math.min(100, Math.round((item.answeredQuestions / item.totalQuestions) * 100))
                  : 0;

              return (
                <div
                  key={item.id}
                  className="group p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-[#FAFAFA] dark:hover:bg-[#1F1F1F] transition-colors"
                >
                  {/* Identidade, Descrição e Métricas */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isCompleted
                          ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                          : isExpired
                          ? "bg-[#F2F2F2] dark:bg-[#222222] border-[#E5E5E5] dark:border-[#303030] text-[#737373] dark:text-[#8E8E8E]"
                          : "bg-[var(--primary)]/12 border-[var(--primary)]/20 text-[var(--primary)]"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : isExpired ? (
                        <Clock className="w-5 h-5" />
                      ) : (
                        <ClipboardList className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-semibold text-sm sm:text-base text-[#171717] dark:text-[#F5F5F5] leading-snug break-words group-hover:text-[var(--primary)] transition-colors">
                          {item.title}
                        </h2>

                        <Badge
                          variant={
                            isCompleted
                              ? "success"
                              : isInProgress
                              ? "secondary"
                              : isExpired
                              ? "default"
                              : "warning"
                          }
                          className={`text-[10px] px-2 py-0.5 ${
                            isInProgress
                              ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25"
                              : ""
                          }`}
                        >
                          {isCompleted
                            ? "Concluído"
                            : isInProgress
                            ? "Em andamento"
                            : isExpired
                            ? "Expirado"
                            : "Pendente"}
                        </Badge>
                      </div>

                      {item.description && (
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6] line-clamp-1">
                          {item.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[#737373] dark:text-[#9A9A9A]">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] tabular-nums">
                          <FileText className="w-3 h-3 text-[var(--primary)] shrink-0" />
                          <strong className="text-[#171717] dark:text-[#F5F5F5] font-semibold">
                            {item.answeredQuestions}/{item.totalQuestions}
                          </strong>
                          <span>{item.totalQuestions === 1 ? "questão" : "questões"}</span>
                        </span>

                        {isInProgress && item.totalQuestions > 0 && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] tabular-nums">
                            <span className="w-12 h-1.5 rounded-full bg-[#E5E5E5] dark:bg-[#2A2A2A] overflow-hidden inline-block">
                              <span
                                className="block h-full bg-[var(--primary)] rounded-full"
                                style={{ width: `${progressPct}%` }}
                              />
                            </span>
                            <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                              {progressPct}%
                            </span>
                          </span>
                        )}

                        {item.submittedAt ? (
                          <span className="inline-flex items-center gap-1 tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>Respondido em {formatShortDate(item.submittedAt)}</span>
                          </span>
                        ) : item.expiresAt ? (
                          <span
                            className={`inline-flex items-center gap-1 tabular-nums ${
                              isExpired
                                ? "text-red-600 dark:text-red-400 font-medium"
                                : "text-amber-700 dark:text-amber-400 font-medium"
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {isExpired ? "Expirou em " : "Prazo até "}
                              {formatShortDate(item.expiresAt)}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 tabular-nums text-[#737373] dark:text-[#8E8E8E]">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Recebido em {formatShortDate(item.createdAt)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ações Diretas e Compactas */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 w-full lg:w-auto pt-2.5 lg:pt-0 border-t lg:border-t-0 border-[#E5E5E5]/70 dark:border-[#242424]">
                    {isCompleted ? (
                      <>
                        <Link href={`/paciente/formularios/${item.id}`} className="flex-1 lg:flex-none">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="w-full lg:w-auto h-9 px-3.5 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#404040] dark:text-[#E5E5E5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Ver Respostas</span>
                          </Button>
                        </Link>
                        <a href={`/api/patient/forms/${item.id}/pdf`} download className="flex-1 lg:flex-none">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="w-full lg:w-auto h-9 px-3.5 text-xs gap-1.5 rounded-lg bg-[var(--primary)]/10 border border-[var(--primary)]/25 text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white cursor-pointer transition-colors"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>Baixar PDF</span>
                          </Button>
                        </a>
                      </>
                    ) : isExpired ? (
                      <span className="inline-flex items-center justify-center w-full lg:w-auto h-8 px-3 rounded-lg bg-[#F4F4F5] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-xs font-medium text-[#737373] dark:text-[#8E8E8E]">
                        Prazo encerrado
                      </span>
                    ) : (
                      <Link href={`/paciente/formularios/${item.id}`} className="w-full lg:w-auto">
                        <Button
                          size="sm"
                          className="w-full lg:w-auto h-9 px-4 gap-1.5 rounded-xl text-xs font-semibold shadow-xs"
                        >
                          <span>{isInProgress ? "Continuar" : "Responder"}</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

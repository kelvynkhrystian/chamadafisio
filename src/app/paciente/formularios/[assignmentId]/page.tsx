"use client";

import React, { useEffect, useState, useRef, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Save,
  Download,
  Send,
  Lock,
  Info,
  Clock,
  Check,
} from "pulsoicon-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface QuestionItem {
  id: string;
  type: string;
  label: string;
  description?: string;
  placeholder?: string;
  isRequired: boolean;
  orderIndex: number;
  options?: string[];
}

interface FormAssignmentDetail {
  id: string;
  title: string;
  description?: string;
  instructions?: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "EXPIRED" | "CANCELLED";
  expiresAt?: string | null;
  submittedAt?: string | null;
  questions: QuestionItem[];
  answers: Record<string, any>;
}

export default function PatientFillFormPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = use(params);

  const [form, setForm] = useState<FormAssignmentDetail | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [missingQuestionIds, setMissingQuestionIds] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const debounceTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    async function loadForm() {
      try {
        const res = await fetch(`/api/patient/forms/${assignmentId}`, { cache: "no-store" });
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Erro ao carregar o formulário.");
        }
        const data = await res.json();
        setForm(data.form);
        setAnswers(data.form.answers || {});
      } catch (err: any) {
        setErrorMessage(err.message || "Não foi possível carregar este formulário.");
      } finally {
        setIsLoading(false);
      }
    }

    loadForm();
    return () => {
      if (debounceTimeout.current) clearTimeout(debounceTimeout.current);
    };
  }, [assignmentId]);

  const saveDraft = async (currentAnswers: Record<string, any>, silent = false) => {
    if (!form || form.status === "COMPLETED") return;
    if (!silent) setIsSavingDraft(true);
    setSaveStatus("saving");

    try {
      const res = await fetch(`/api/patient/forms/${assignmentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: currentAnswers,
          isDraft: true,
        }),
      });

      if (res.ok) {
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2500);
      }
    } catch (err) {
      console.error("Falha ao salvar rascunho:", err);
      setSaveStatus("idle");
    } finally {
      if (!silent) setIsSavingDraft(false);
    }
  };

  const handleAnswerChange = (questionId: string, value: any) => {
    const updated = { ...answers, [questionId]: value };
    setAnswers(updated);
    if (missingQuestionIds.has(questionId)) {
      const nextSet = new Set(missingQuestionIds);
      nextSet.delete(questionId);
      setMissingQuestionIds(nextSet);
      if (nextSet.size === 0) setValidationErrors([]);
    }

    if (form?.status !== "COMPLETED") {
      if (debounceTimeout.current) clearTimeout(debounceTimeout.current);
      debounceTimeout.current = setTimeout(() => {
        saveDraft(updated, true);
      }, 1200);
    }
  };

  const handleCheckboxChange = (questionId: string, option: string, isChecked: boolean) => {
    const current = Array.isArray(answers[questionId]) ? [...answers[questionId]] : [];
    const updatedOptions = isChecked
      ? [...current, option]
      : current.filter((o) => o !== option);
    handleAnswerChange(questionId, updatedOptions);
  };

  const handleRequestSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form) return;

    setValidationErrors([]);
    setErrorMessage(null);

    const missingLabels: string[] = [];
    const missingIds = new Set<string>();
    for (const q of form.questions) {
      if (q.type === "INFO_SECTION") continue;
      if (q.isRequired) {
        const val = answers[q.id];
        const isEmpty =
          val === undefined ||
          val === null ||
          val === "" ||
          (Array.isArray(val) && val.length === 0);

        if (isEmpty) {
          missingLabels.push(q.label);
          missingIds.add(q.id);
        }
      }
    }

    if (missingLabels.length > 0) {
      setValidationErrors(missingLabels);
      setMissingQuestionIds(missingIds);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    if (!form) return;
    setShowConfirmModal(false);
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/patient/forms/${assignmentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          isDraft: false,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Erro ao enviar respostas.");
      }

      setSuccessMessage("Formulário respondido e enviado com sucesso!");
      setForm((prev) =>
        prev ? { ...prev, status: "COMPLETED", submittedAt: new Date().toISOString() } : null
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setErrorMessage(err.message || "Erro ao processar envio.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 w-full pb-16">
        <div className="h-20 rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] animate-pulse" />
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-36 rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (errorMessage && !form) {
    return (
      <div className="p-6 max-w-xl mx-auto rounded-2xl border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start gap-3">
        <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
        <div className="space-y-3">
          <div>
            <h1 className="font-semibold text-base">Não foi possível abrir o formulário</h1>
            <p className="text-xs mt-1 opacity-90">{errorMessage}</p>
          </div>
          <Link href="/paciente/formularios" className="inline-block">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar aos Formulários</span>
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!form) return null;

  const isCompleted = form.status === "COMPLETED";
  const isExpired = form.status === "EXPIRED";
  const isReadOnly = isCompleted || isExpired;

  const totalQuestions = form.questions.filter((q) => q.type !== "INFO_SECTION").length;
  const answeredQuestions = form.questions.filter((q) => {
    if (q.type === "INFO_SECTION") return false;
    const v = answers[q.id];
    return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);
  }).length;
  const progressPercent =
    totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;

  let questionCounter = 0;

  return (
    <div className="space-y-5 w-full pb-16">
      {/* CABEÇALHO FIXO COMPACTO */}
      <div className="sticky top-2 z-20 rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white/95 dark:bg-[#191919]/95 backdrop-blur-md shadow-xs overflow-hidden">
        <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Link
              href="/paciente/formularios"
              className="h-9 w-9 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#F8F8F8] dark:bg-[#141414] hover:bg-[#EFEFEF] dark:hover:bg-[#222222] text-[#525252] dark:text-[#CCCCCC] flex items-center justify-center shrink-0 transition-colors"
              aria-label="Voltar aos formulários"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-snug break-words">
                  {form.title}
                </h1>
                {isCompleted ? (
                  <Badge variant="success" className="text-[10px] px-2 py-0.5">
                    Concluído
                  </Badge>
                ) : isExpired ? (
                  <Badge variant="default" className="text-[10px] px-2 py-0.5">
                    Expirado
                  </Badge>
                ) : (
                  <Badge
                    variant="secondary"
                    className="text-[10px] px-2 py-0.5 tabular-nums bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/25"
                  >
                    {progressPercent}%
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-xs text-[#737373] dark:text-[#A6A6A6]">
                <span>
                  {isCompleted
                    ? `Enviado em ${new Date(form.submittedAt || "").toLocaleString("pt-BR")}`
                    : `${answeredQuestions} de ${totalQuestions} ${
                        totalQuestions === 1 ? "questão respondida" : "questões respondidas"
                      }`}
                </span>
                {saveStatus === "saving" && (
                  <span className="text-[var(--primary)] font-medium">• Salvando rascunho...</span>
                )}
                {saveStatus === "saved" && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                    • Rascunho salvo
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isReadOnly && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => saveDraft(answers)}
                  disabled={isSavingDraft || isSubmitting}
                  className="flex-1 sm:flex-none h-9 px-3 rounded-xl gap-1.5 text-xs bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#2C2C2C]"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleRequestSubmit()}
                  disabled={isSubmitting || isSavingDraft}
                  className="flex-1 sm:flex-none h-9 px-4 rounded-xl gap-1.5 text-xs font-semibold shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? "Enviando..." : "Finalizar"}</span>
                </Button>
              </>
            )}

            {isCompleted && (
              <a href={`/api/patient/forms/${form.id}/pdf`} download className="w-full sm:w-auto">
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full sm:w-auto h-9 px-3.5 rounded-xl gap-1.5 text-xs text-[var(--primary)] border-[var(--primary)]/30 hover:bg-[var(--primary)]/10"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar PDF</span>
                </Button>
              </a>
            )}
          </div>
        </div>

        {/* Barra de progresso integrada na base do header */}
        {!isReadOnly && (
          <div className="w-full h-1 bg-[#EFEFEF] dark:bg-[#242424]">
            <div
              className="h-full bg-[var(--primary)] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </div>

      {/* FEEDBACKS */}
      {successMessage && (
        <div className="p-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-2xl border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {validationErrors.length > 0 && (
        <div className="p-4 rounded-2xl border border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300 text-sm space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>Responda às perguntas obrigatórias abaixo antes de enviar:</span>
          </div>
          <ul className="text-xs list-disc pl-6 space-y-1">
            {validationErrors.map((label, i) => (
              <li key={i}>{label}</li>
            ))}
          </ul>
        </div>
      )}

      {/* DESCRIÇÃO / INSTRUÇÕES */}
      {(form.description || form.instructions) && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#F8F8F8] dark:bg-[#161616] border border-[#E5E5E5] dark:border-[#262626] flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
            <Info className="w-4 h-4" />
          </div>
          <div className="space-y-1 text-xs text-[#525252] dark:text-[#B5B5B5] leading-relaxed">
            {form.instructions ? (
              <>
                <strong className="block text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Instruções para preenchimento
                </strong>
                <p>{form.instructions}</p>
              </>
            ) : (
              <p>{form.description}</p>
            )}
          </div>
        </div>
      )}

      {/* AVISO DE SOMENTE LEITURA */}
      {isCompleted && (
        <div className="p-3.5 sm:px-4 rounded-2xl bg-white dark:bg-[#191919] border border-[#E5E5E5] dark:border-[#2A2A2A] text-xs text-[#525252] dark:text-[#A6A6A6] flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <span>
            Este formulário foi finalizado e enviado. Suas respostas ficam registradas abaixo para consulta e download.
          </span>
        </div>
      )}

      {isExpired && (
        <div className="p-3.5 sm:px-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2.5">
          <Clock className="w-4 h-4 shrink-0" />
          <span>O prazo para preenchimento deste formulário foi encerrado.</span>
        </div>
      )}

      {/* LISTAGEM DE QUESTÕES */}
      <form onSubmit={handleRequestSubmit} className="space-y-4">
        {form.questions.map((q) => {
          const answerValue = answers[q.id];

          if (q.type === "INFO_SECTION") {
            return (
              <div
                key={q.id}
                className="p-5 rounded-2xl bg-[var(--primary)]/[0.06] dark:bg-[var(--primary)]/10 border border-[var(--primary)]/20 space-y-1.5"
              >
                <h2 className="font-heading font-bold text-[var(--primary)] text-base">
                  {q.label}
                </h2>
                {q.description && (
                  <p className="text-xs sm:text-sm text-[#525252] dark:text-[#CCCCCC] leading-relaxed">
                    {q.description}
                  </p>
                )}
              </div>
            );
          }

          questionCounter += 1;
          const displayNumber = String(questionCounter).padStart(2, "0");
          const hasError = missingQuestionIds.has(q.id);

          return (
            <div
              key={q.id}
              className={`rounded-2xl border p-5 sm:p-6 space-y-4 transition-all ${
                hasError
                  ? "border-red-500/60 bg-red-500/[0.03] dark:bg-red-500/[0.06]"
                  : isReadOnly
                  ? "border-[#E5E5E5]/80 dark:border-[#242424] bg-white/70 dark:bg-[#171717]"
                  : "border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] shadow-2xs"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                  {displayNumber}
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <label className="text-sm sm:text-[15px] font-semibold text-[#171717] dark:text-[#F5F5F5] leading-snug">
                      {q.label}
                    </label>
                    {q.isRequired && !isReadOnly && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 shrink-0">
                        Obrigatória
                      </span>
                    )}
                  </div>

                  {q.description && (
                    <p className="text-xs text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
                      {q.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="sm:pl-10">
                {/* RESPOSTA CURTA */}
                {q.type === "SHORT_TEXT" && (
                  <Input
                    disabled={isReadOnly}
                    placeholder={q.placeholder || "Digite sua resposta..."}
                    value={answerValue || ""}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    className="h-11 rounded-xl bg-[#FAFAFA] dark:bg-[#121212] border-[#E5E5E5] dark:border-[#2C2C2C] text-sm"
                  />
                )}

                {/* PARÁGRAFO / RESPOSTA LONGA */}
                {q.type === "LONG_TEXT" && (
                  <textarea
                    disabled={isReadOnly}
                    rows={4}
                    placeholder={q.placeholder || "Descreva detalhadamente..."}
                    value={answerValue || ""}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#121212] px-3.5 py-2.5 text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#8E8E8E] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] disabled:opacity-75 disabled:cursor-not-allowed transition-colors"
                  />
                )}

                {/* NÚMERO */}
                {q.type === "NUMBER" && (
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    placeholder={q.placeholder || "0"}
                    value={answerValue !== undefined ? answerValue : ""}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    className="h-11 rounded-xl bg-[#FAFAFA] dark:bg-[#121212] border-[#E5E5E5] dark:border-[#2C2C2C] text-sm max-w-xs"
                  />
                )}

                {/* DATA */}
                {q.type === "DATE" && (
                  <Input
                    type="date"
                    disabled={isReadOnly}
                    value={answerValue ? String(answerValue).split("T")[0] : ""}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    className="h-11 rounded-xl bg-[#FAFAFA] dark:bg-[#121212] border-[#E5E5E5] dark:border-[#2C2C2C] text-sm max-w-xs"
                  />
                )}

                {/* SIM OU NÃO */}
                {q.type === "YES_NO" && (
                  <div className="grid grid-cols-2 gap-2.5 max-w-sm">
                    {[
                      { label: "Sim", value: true },
                      { label: "Não", value: false },
                    ].map((choice) => {
                      const selected = answerValue === choice.value;
                      return (
                        <label
                          key={choice.label}
                          className={`flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border text-sm transition-all ${
                            isReadOnly ? "cursor-default" : "cursor-pointer"
                          } ${
                            selected
                              ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] font-semibold shadow-2xs"
                              : "border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] text-[#404040] dark:text-[#D4D4D4] hover:border-[var(--primary)]/40"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            disabled={isReadOnly}
                            checked={selected}
                            onChange={() => handleAnswerChange(q.id, choice.value)}
                            className="sr-only"
                          />
                          {selected && <Check className="w-4 h-4 shrink-0" />}
                          <span>{choice.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* ESCOLHA ÚNICA (RÁDIO) */}
                {q.type === "SINGLE_CHOICE" && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt, optIdx) => {
                      const selected = answerValue === opt;
                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm transition-all ${
                            isReadOnly ? "cursor-default" : "cursor-pointer"
                          } ${
                            selected
                              ? "border-[var(--primary)] bg-[var(--primary)]/[0.07] dark:bg-[var(--primary)]/12 text-[#171717] dark:text-[#F5F5F5] font-medium"
                              : "border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FAFAFA] dark:bg-[#141414] text-[#404040] dark:text-[#D4D4D4] hover:border-[var(--primary)]/40"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            disabled={isReadOnly}
                            checked={selected}
                            onChange={() => handleAnswerChange(q.id, opt)}
                            className="accent-[var(--primary)] h-4 w-4 shrink-0"
                          />
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* MÚLTIPLA ESCOLHA (CHECKBOX) */}
                {q.type === "MULTIPLE_CHOICE" && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt, optIdx) => {
                      const isChecked = Array.isArray(answerValue) && answerValue.includes(opt);
                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm transition-all ${
                            isReadOnly ? "cursor-default" : "cursor-pointer"
                          } ${
                            isChecked
                              ? "border-[var(--primary)] bg-[var(--primary)]/[0.07] dark:bg-[var(--primary)]/12 text-[#171717] dark:text-[#F5F5F5] font-medium"
                              : "border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FAFAFA] dark:bg-[#141414] text-[#404040] dark:text-[#D4D4D4] hover:border-[var(--primary)]/40"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={isChecked}
                            onChange={(e) => handleCheckboxChange(q.id, opt, e.target.checked)}
                            className="accent-[var(--primary)] rounded h-4 w-4 shrink-0"
                          />
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* LISTA SUSPENSA (DROPDOWN) */}
                {q.type === "DROPDOWN" && (
                  <select
                    disabled={isReadOnly}
                    value={answerValue || ""}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    className="w-full max-w-md h-11 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#121212] px-3.5 text-sm text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] disabled:opacity-75"
                  >
                    <option value="">Selecione uma opção...</option>
                    {(q.options || []).map((opt, optIdx) => (
                      <option key={optIdx} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}

        {/* RODAPÉ DE ENVIO */}
        {!isReadOnly && (
          <div className="p-4 sm:p-5 rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
            <Button
              type="button"
              variant="outline"
              onClick={() => saveDraft(answers)}
              disabled={isSavingDraft || isSubmitting}
              className="w-full sm:w-auto h-11 px-5 rounded-xl gap-2 text-xs sm:text-sm bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#2C2C2C]"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingDraft ? "Salvando..." : "Salvar Rascunho"}</span>
            </Button>

            <Button
              type="submit"
              disabled={isSubmitting || isSavingDraft}
              className="w-full sm:w-auto h-11 px-6 rounded-xl gap-2 text-xs sm:text-sm font-semibold shadow-xs"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmitting ? "Enviando Respostas..." : "Finalizar e Enviar Formulário"}</span>
            </Button>
          </div>
        )}
      </form>

      {/* MODAL DE CONFIRMAÇÃO DE ENVIO */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-form-submit-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#191919] p-6 shadow-xl space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2
                  id="confirm-form-submit-title"
                  className="text-base font-bold text-[#171717] dark:text-[#F5F5F5]"
                >
                  Confirmar envio das respostas?
                </h2>
                <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
                  Você respondeu{" "}
                  <strong className="text-[#171717] dark:text-[#F5F5F5]">
                    {answeredQuestions} de {totalQuestions}
                  </strong>{" "}
                  questões. Após o envio, o formulário será finalizado e ficará disponível ao seu profissional.
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowConfirmModal(false)}
                className="w-full sm:w-auto h-10 px-4 rounded-xl text-xs sm:text-sm"
              >
                Revisar respostas
              </Button>
              <Button
                type="button"
                onClick={handleConfirmSubmit}
                className="w-full sm:w-auto h-10 px-5 rounded-xl gap-1.5 text-xs sm:text-sm font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar e Enviar</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

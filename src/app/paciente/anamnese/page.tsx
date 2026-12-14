"use client";

import React, { useEffect, useState } from "react";
import { formatDate, formatTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { StepProgress } from "@/components/ui/step-progress";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
  Send,
  ArrowLeft,
  ArrowRight,
} from "pulsoicon-react";

interface QuestionField {
  id: string;
  label: string;
  type: "text" | "textarea" | "radio";
  options?: string[];
  required?: boolean;
}

interface Template {
  id: string;
  title: string;
  description?: string;
  fieldsJson: string;
  version: number;
  completed?: boolean;
  submission?: {
    id: string;
    createdAt: string;
    status: string;
  } | null;
}

export default function PatientAnamnesisPage() {
  const [template, setTemplate] = useState<Template | null>(null);
  const [fields, setFields] = useState<QuestionField[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isCompleted, setIsCompleted] = useState(false);
  const [submissionDate, setSubmissionDate] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(1);

  // Lei da Conectividade Uniforme + Lei de Miller: divide em blocos de 3 perguntas + revisão final
  const QUESTIONS_PER_STEP = 3;
  const questionGroups: QuestionField[][] = [];
  for (let i = 0; i < fields.length; i += QUESTIONS_PER_STEP) {
    questionGroups.push(fields.slice(i, i + QUESTIONS_PER_STEP));
  }
  const totalQuestionSteps = Math.max(1, questionGroups.length);
  const reviewStepId = totalQuestionSteps + 1;
  const wizardSteps = [
    ...Array.from({ length: totalQuestionSteps }, (_, idx) => ({
      id: idx + 1,
      label: totalQuestionSteps === 1 ? "Perguntas" : `Parte ${idx + 1}`,
      shortLabel: totalQuestionSteps === 1 ? "Ficha" : `P.${idx + 1}`,
    })),
    { id: reviewStepId, label: "Revisão e Envio", shortLabel: "Enviar" },
  ];
  const answeredCount = fields.filter((f) => (answers[f.id] || "").trim().length > 0).length;

  const handleAdvanceStep = () => {
    setError(null);
    const groupFields = questionGroups[currentStep - 1] || [];
    const missingRequired = groupFields.find(
      (f) => f.required && !(answers[f.id] || "").trim()
    );
    if (missingRequired) {
      setError(`Por favor, responda a questão obrigatória: "${missingRequired.label}".`);
      return;
    }
    setCurrentStep((prev) => Math.min(reviewStepId, prev + 1));
  };

  const fetchAnamnesis = () => {
    setIsLoading(true);
    fetch("/api/anamnesis", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data.id) {
          setTemplate(data);
          if (data.completed && data.submission) {
            setIsCompleted(true);
            setSubmissionDate(data.submission.createdAt);
          } else {
            setIsCompleted(false);
            setSubmissionDate(null);
            try {
              const parsed = JSON.parse(data.fieldsJson);
              setFields(Array.isArray(parsed) ? parsed : []);
            } catch (e) {
              console.error("Erro ao analisar campos de anamnese:", e);
            }
          }
        }
        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  };

  useEffect(() => {
    fetchAnamnesis();
  }, []);

  const handleAnswerChange = (fieldId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template || isCompleted) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/anamnesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: template.id,
          answers,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível enviar a anamnese.");
        setIsSubmitting(false);
        return;
      }

      setIsCompleted(true);
      setSubmissionDate(data.submission?.createdAt || new Date().toISOString());
      setIsSubmitting(false);
    } catch {
      setError("Erro de conexão ao enviar respostas.");
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 w-full py-8">
        <div className="h-8 w-48 bg-[#E5E5E5] dark:bg-[#202020] rounded animate-pulse" />
        <div className="h-64 bg-[#E5E5E5] dark:bg-[#202020] rounded-xl animate-pulse" />
      </div>
    );
  }

  // TASK 7: Se a anamnese foi concluída, o formulário desaparece e exibe exclusivamente o card de confirmação
  if (isCompleted) {
    return (
      <div className="space-y-6 w-full py-6">
        <Card className="border-emerald-200 dark:border-[#393939] bg-gradient-to-b from-white to-emerald-50/30 dark:from-[#202020] dark:to-[#202020] shadow-sm">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-[#292929] mb-3 text-emerald-600 dark:text-[#F5F5F5]">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <CardTitle className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              Anamnese concluída
            </CardTitle>
            <CardDescription className="text-sm text-[#737373] dark:text-[#A6A6A6] max-w-md mx-auto mt-2">
              Sua ficha foi enviada com sucesso ao profissional responsável.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6 pt-2">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl bg-white dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#393939] gap-3">
              <div className="flex items-center gap-3">
                <FileCheck2 className="h-5 w-5 text-emerald-600 dark:text-[#C0C0C0] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Ficha de Anamnese
                  </p>
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                    {submissionDate ? `Enviada em ${formatDate(submissionDate)} às ${formatTime(submissionDate)}` : "Enviada com sucesso"}
                  </p>
                </div>
              </div>

              <Badge variant="success" className="px-3 py-1 gap-1.5 text-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Enviada</span>
              </Badge>
            </div>

            <div className="rounded-lg bg-[#F8F8F8] dark:bg-[#141414] p-4 border border-[#E5E5E5] dark:border-[#393939] text-xs text-[#737373] dark:text-[#A6A6A6] space-y-2">
              <div className="flex items-center gap-2 font-medium text-[#171717] dark:text-[#F5F5F5]">
                <Clock className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0]" />
                <span>Sigilo Ético e Confidencialidade</span>
              </div>
              <p>
                Suas informações foram salvas com segurança e são confidenciais. O profissional utilizará as respostas durante seus atendimentos clínicos.
              </p>
              <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                Caso o profissional solicite uma nova atualização ou preenchimento de ficha, o formulário será reaberto automaticamente nesta mesma tela.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">Ficha de Anamnese</h1>
        <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">
          Por favor, preencha as questões abaixo com sinceridade para auxiliar o profissional a compreender seu histórico e necessidades clínicas.
        </p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {template ? (
        <Card className="border-[#E5E5E5] dark:border-[#393939] shadow-xs">
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#393939] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-bold">{template.title}</CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {template.description || "Responda com sinceridade. Todas as informações estão protegidas por sigilo profissional."}
                </CardDescription>
              </div>
              {fields.length > 0 && (
                <Badge variant="default" className="text-[11px] tabular-nums">
                  {answeredCount} de {fields.length} respondidas
                </Badge>
              )}
            </div>

            {fields.length > 0 && (
              <StepProgress
                steps={wizardSteps}
                currentStep={currentStep}
                onStepClick={(stepId) => {
                  if (stepId < currentStep) {
                    setError(null);
                    setCurrentStep(stepId);
                  }
                }}
                variant="compact"
                className="mb-0 pt-1"
              />
            )}
          </CardHeader>

          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-6 text-xs">
              {currentStep < reviewStepId ? (
                <>
                  {(questionGroups[currentStep - 1] || []).map((field) => (
                    <div
                      key={field.id}
                      className="space-y-3 p-4 sm:p-5 rounded-2xl border border-[#E5E5E5] dark:border-[#393939] bg-[#F8F8F8]/60 dark:bg-[#141414]/60"
                    >
                      <label className="block font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </label>

                      {field.type === "textarea" ? (
                        <textarea
                          rows={4}
                          className="flex w-full rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#1B1B1B] p-3.5 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#737373] focus:ring-2 focus:ring-[#525252]/40 focus:border-[#525252] outline-none leading-relaxed transition-all shadow-2xs"
                          placeholder="Sua resposta..."
                          value={answers[field.id] || ""}
                          onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                          required={field.required}
                        />
                      ) : field.type === "radio" && field.options ? (
                        <div className="space-y-2.5 pt-1">
                          {field.options.map((opt) => (
                            <label
                              key={opt}
                              className="flex items-center gap-2.5 cursor-pointer text-[#404040] dark:text-[#CCCCCC] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors"
                            >
                              <input
                                type="radio"
                                name={field.id}
                                value={opt}
                                checked={answers[field.id] === opt}
                                onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                                required={field.required}
                                className="accent-[var(--primary)]"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <input
                          type="text"
                          className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#1B1B1B] px-3.5 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#737373] focus:ring-2 focus:ring-[#525252]/40 focus:border-[#525252] outline-none transition-all shadow-2xs"
                          placeholder="Sua resposta..."
                          value={answers[field.id] || ""}
                          onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                          required={field.required}
                        />
                      )}
                    </div>
                  ))}

                  <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#393939] flex items-center justify-between gap-3">
                    {currentStep > 1 ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setError(null);
                          setCurrentStep((prev) => Math.max(1, prev - 1));
                        }}
                        className="gap-1.5 text-xs"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Voltar</span>
                      </Button>
                    ) : (
                      <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                        Etapa {currentStep} de {wizardSteps.length}
                      </span>
                    )}

                    <Button
                      type="button"
                      onClick={handleAdvanceStep}
                      className="gap-1.5 text-xs"
                    >
                      <span>{currentStep === totalQuestionSteps ? "Revisar respostas" : "Próxima etapa"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl border border-[#E5E5E5] dark:border-[#393939] bg-[#F8F8F8] dark:bg-[#141414] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5]">
                        Resumo das suas respostas
                      </span>
                      <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                        {answeredCount}/{fields.length} preenchidas
                      </span>
                    </div>
                    <div className="divide-y divide-[#E5E5E5] dark:divide-[#2A2A2A]">
                      {fields.map((field) => (
                        <div key={field.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                          <p className="text-[11px] font-semibold text-[#525252] dark:text-[#A6A6A6]">
                            {field.label}
                          </p>
                          <p className="text-xs text-[#171717] dark:text-[#F5F5F5] whitespace-pre-wrap">
                            {(answers[field.id] || "").trim() || (
                              <span className="italic text-[#737373]">Não respondida</span>
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#393939] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setError(null);
                        setCurrentStep(totalQuestionSteps);
                      }}
                      className="w-full sm:w-auto gap-1.5 text-xs"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Editar respostas</span>
                    </Button>

                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full sm:w-auto gap-2 text-xs shrink-0"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{isSubmitting ? "Enviando..." : "Enviar Ficha de Anamnese"}</span>
                    </Button>
                  </div>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] text-center sm:text-right">
                    Após o envio, as respostas ficam protegidas por sigilo profissional.
                  </p>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card className="p-8 text-center text-[#737373] dark:text-[#A6A6A6]">
          <p className="text-xs">Nenhum formulário de anamnese ativo configurado no momento.</p>
        </Card>
      )}
    </div>
  );
}

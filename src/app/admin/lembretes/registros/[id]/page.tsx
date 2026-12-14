"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import { formatDate, formatTime } from "@/lib/utils";
import {
  ArrowLeft,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Send,
  Calendar,
  Info,
} from "pulsoicon-react";

interface MessageDetailData {
  id: string;
  recipient: string;
  maskedRecipient: string;
  channel: "EMAIL" | "WHATSAPP" | "SMS";
  templateType: string;
  messageType: string;
  subjectOrCategory: string;
  status: string;
  simulated: boolean;
  provider: string;
  providerMessageId?: string | null;
  attemptCount: number;
  sentAt: string;
  createdAt: string;
  attemptedAt?: string | null;
  acceptedAt?: string | null;
  deliveredAt?: string | null;
  failedAt?: string | null;
  errorCode?: string | null;
  errorDetails?: string | null;
  idempotencyKey?: string | null;
  bodyPreview?: string | null;
  titlePreview?: string | null;
  relatedAppointment?: {
    id: string;
    startAt: string;
    endAt: string;
    status: string;
    modality: string;
    serviceName?: string;
    patientName?: string;
  } | null;
}

export default function AdminMessageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const confirm = useConfirm();
  const { toast } = useToast();

  const [log, setLog] = useState<MessageDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchDetail = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/message-logs/${id}`);
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || "Registro de mensagem não encontrado.");
        return;
      }
      const data = await res.json();
      setLog(data.log);
    } catch {
      setError("Falha ao comunicar com o servidor.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const handleResend = async () => {
    const ok = await confirm({
      title: "Reenviar mensagem agora?",
      description: "Uma nova tentativa de envio será registrada imediatamente para este destinatário.",
      confirmLabel: "Reenviar agora",
      variant: "primary",
    });
    if (!ok) return;

    setResending(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/message-logs/${id}/resend`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        const msg = data.error || "Erro ao reenviar mensagem.";
        setFeedback({ type: "error", text: msg });
        toast.error(msg);
      } else {
        const msg = data.message || "Mensagem reenviada com sucesso!";
        setFeedback({ type: "success", text: msg });
        toast.success(msg);
        fetchDetail();
      }
    } catch {
      const msg = "Falha de comunicação com o servidor ao reenviar.";
      setFeedback({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "ACCEPTED":
        return (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 text-xs gap-1.5 py-1 px-3">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Aceito pelo provedor</span>
          </Badge>
        );
      case "DELIVERED":
        return (
          <Badge variant="outline" className="bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/30 text-xs gap-1.5 py-1 px-3 font-bold">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Entregue na Caixa de Entrada</span>
          </Badge>
        );
      case "FAILED":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400 border-red-200 dark:border-red-800 text-xs gap-1.5 py-1 px-3">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Falhou</span>
          </Badge>
        );
      case "PENDING":
      case "QUEUED":
      case "PROCESSING":
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 border-amber-200 dark:border-amber-800 text-xs gap-1.5 py-1 px-3">
            <Clock className="h-3.5 w-3.5" />
            <span>Na fila de envio</span>
          </Badge>
        );
      case "SIMULATED":
        return (
          <Badge variant="outline" className="bg-[#F8F8F8] text-[#404040] dark:bg-[#242424] dark:text-[#D0D0D0] border-[#E5E5E5] dark:border-[#393939] text-xs gap-1.5 py-1 px-3">
            <Info className="h-3.5 w-3.5" />
            <span>Simulado no Sistema</span>
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-xs py-1 px-3">
            <span>{status}</span>
          </Badge>
        );
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 w-full">
        <div className="h-8 w-40 bg-[#E5E5E5] dark:bg-[#242424] rounded animate-pulse" />
        <div className="h-64 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !log || log.channel !== "EMAIL") {
    return (
      <div className="space-y-6 w-full">
        <Link href="/admin/lembretes/registros">
          <Button variant="outline" size="sm" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar aos Registros</span>
          </Button>
        </Link>
        <Alert variant="destructive">{error || "Registro não localizado."}</Alert>
      </div>
    );
  }


  return (
    <div className="space-y-6 w-full">
      {/* Botão de Voltar e Ações Superiores */}
      <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <Link href="/admin/lembretes/registros" className="w-full sm:w-auto">
          <Button variant="outline" size="sm" className="w-full sm:w-auto gap-1.5 sm:gap-2 text-xs">
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Voltar aos Registros</span>
          </Button>
        </Link>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            disabled={resending || log.templateType === "REGISTRATION_CODE" || (log.templateType === "BULK_EMAIL" && log.status === "PROCESSING")}
            onClick={handleResend}
            className="w-full sm:w-auto gap-1.5 text-xs"
          >
            <Send className="h-3.5 w-3.5 shrink-0" />
            <span>{resending ? "Reenviando..." : "Reenviar Mensagem"}</span>
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
          {feedback.text}
        </Alert>
      )}

      {/* Cartão Principal: Detalhes do Disparo */}
      <Card>
        <CardHeader className="border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Mail className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <CardTitle className="text-lg">
                  {log.subjectOrCategory || "Disparo de Mensagem"}
                </CardTitle>
              </div>
              <CardDescription className="text-xs mt-1">
                Identificador: <span className="font-mono">{log.id}</span>
              </CardDescription>
            </div>

            <div>{renderStatusBadge(log.status)}</div>
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6 text-xs">
          {/* Grid de Metadados de Envio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div>
              <span className="text-[#737373] dark:text-[#A6A6A6] font-medium block">Canal</span>
              <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] text-sm mt-0.5 block">
                E-mail
              </span>
            </div>

            <div>
              <span className="text-[#737373] dark:text-[#A6A6A6] font-medium block">Destinatário (Mascarado)</span>
              <span className="font-mono text-[#171717] dark:text-[#F5F5F5] text-sm mt-0.5 block">
                {log.maskedRecipient}
              </span>
            </div>

            <div>
              <span className="text-[#737373] dark:text-[#A6A6A6] font-medium block">Provedor</span>
              <span className="font-mono text-[#171717] dark:text-[#F5F5F5] text-sm mt-0.5 block">
                {log.provider}
              </span>
            </div>

            <div>
              <span className="text-[#737373] dark:text-[#A6A6A6] font-medium block">Tipo da Mensagem</span>
              <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] mt-0.5 block">
                {log.messageType || log.templateType}
              </span>
            </div>

            <div>
              <span className="text-[#737373] dark:text-[#A6A6A6] font-medium block">Tentativas de Envio</span>
              <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] mt-0.5 block tabular-nums">
                {log.attemptCount} tentativa(s)
              </span>
            </div>

            <div>
              <span className="text-[#737373] dark:text-[#A6A6A6] font-medium block">Data de Registro</span>
              <span className="font-mono text-[#171717] dark:text-[#F5F5F5] mt-0.5 block tabular-nums">
                {formatDate(log.sentAt)} às {formatTime(log.sentAt)}
              </span>
            </div>
          </div>

          {/* Message-ID do Provedor (se disponível) */}
          {log.providerMessageId && (
            <div className="p-3 rounded-lg bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] font-mono text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
              <span className="text-[#737373] dark:text-[#A6A6A6] shrink-0">ID de Rastreio do Provedor:</span>
              <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] break-all">
                {log.providerMessageId}
              </span>
            </div>
          )}

          {/* Conteúdo do E-mail / Mensagem Enviada */}
          <div className="space-y-2.5 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <h3 className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] flex items-center gap-2">
              <Mail className="h-4 w-4 text-[var(--primary)]" />
              <span>E-mail enviado</span>
            </h3>
            <div className="rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-[#1A1A1A] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Assunto: {log.titlePreview || log.subjectOrCategory}
                </span>
                <span className="font-mono text-[#737373] dark:text-[#A6A6A6]">
                  Para: {log.recipient}
                </span>
              </div>
              <div className="p-4">
                {log.bodyPreview ? (
                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                    {log.bodyPreview}
                  </pre>
                ) : (
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6] italic">
                    Prévia de conteúdo indisponível para este registro legado. Todos os novos disparos salvam o texto completo.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Linha do Tempo de Eventos de Entrega */}
          <div className="space-y-3 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <h3 className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--primary)]" />
              <span>Linha do Tempo de Entrega</span>
            </h3>

            <div className="space-y-2 pl-2 border-l border-[#E5E5E5] dark:border-[#333333] ml-2">
              <div className="relative pl-4 pb-2">
                <div className="absolute -left-[6px] top-1 h-3 w-3 rounded-full bg-[#A3A3A3] dark:bg-[#737373] border-2 border-white dark:border-[#1A1A1A]" />
                <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Disparo registrado no sistema
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                  {formatDate(log.sentAt)} às {formatTime(log.sentAt)}
                </p>
              </div>

              {log.attemptedAt && (
                <div className="relative pl-4 pb-2">
                  <div className="absolute -left-[6px] top-1 h-3 w-3 rounded-full bg-blue-500 border-2 border-white dark:border-[#1A1A1A]" />
                  <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Tentativa de envio processada
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                    {formatDate(log.attemptedAt)} às {formatTime(log.attemptedAt)}
                  </p>
                </div>
              )}

              {log.acceptedAt && (
                <div className="relative pl-4 pb-2">
                  <div className="absolute -left-[6px] top-1 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#1A1A1A]" />
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Aceito pelo servidor / provedor ({log.provider})
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                    {formatDate(log.acceptedAt)} às {formatTime(log.acceptedAt)} — Submissão concluída com sucesso.
                  </p>
                </div>
              )}

              {log.deliveredAt && (
                <div className="relative pl-4 pb-2">
                  <div className="absolute -left-[6px] top-1 h-3 w-3 rounded-full bg-[var(--primary)] border-2 border-white dark:border-[#1A1A1A]" />
                  <p className="font-semibold text-[var(--primary)]">
                    Entrega confirmada no destino (Webhook verificado)
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                    {formatDate(log.deliveredAt)} às {formatTime(log.deliveredAt)}
                  </p>
                </div>
              )}

              {log.failedAt && (
                <div className="relative pl-4 pb-2">
                  <div className="absolute -left-[6px] top-1 h-3 w-3 rounded-full bg-red-500 border-2 border-white dark:border-[#1A1A1A]" />
                  <p className="font-semibold text-red-700 dark:text-red-400">
                    Falha na entrega
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] tabular-nums">
                    {formatDate(log.failedAt)} às {formatTime(log.failedAt)}
                  </p>
                </div>
              )}
            </div>
          </div>

          {log.errorDetails && (
            <div className="space-y-1.5 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
              <span className="font-semibold text-red-700 dark:text-red-400 block">
                Detalhes Técnicos da Falha
              </span>
              <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 font-mono text-[11px] text-red-800 dark:text-red-300">
                {log.errorCode && <p className="font-bold mb-1">Código: {log.errorCode}</p>}
                <p>{log.errorDetails}</p>
              </div>
            </div>
          )}

          {log.relatedAppointment && (
            <div className="space-y-2 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
              <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                Consulta Relacionada
              </span>
              <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    {log.relatedAppointment.patientName} — {log.relatedAppointment.serviceName}
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-0.5 tabular-nums">
                    Data da Consulta: {formatDate(log.relatedAppointment.startAt)} às {formatTime(log.relatedAppointment.startAt)} ({log.relatedAppointment.modality})
                  </p>
                </div>

                <Link href="/admin/agenda">
                  <Button variant="outline" size="sm" className="text-xs gap-1 h-8">
                    <Calendar className="h-3 w-3" />
                    <span>Ver na Agenda</span>
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

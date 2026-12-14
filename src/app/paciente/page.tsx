"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { animatePageEnter, animateKpiEntrance } from "@/lib/animation/gsap";
import {
  formatDate,
  formatTime,
  formatAppointmentStatus,
  formatBRL,
  resolveMeetingEntryHref,
} from "@/lib/utils";
import { buildGoogleCalendarUrl } from "@/lib/ux-helpers";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Calendar,
  Clock,
  Video,
  Plus,
  AlertTriangle,
  FileCheck2,
  MapPin,
  Building2,
  User,
  ExternalLink,
  Info,
  CalendarCheck,
  FileText,
  Boxes,
  FolderLock,
  ArrowRight,
  ShieldCheck,
  HeartHandshake,
  CalendarPlus,
  ClipboardList,
} from "pulsoicon-react";

interface Appointment {
  id: string;
  startAt: string;
  endAt: string;
  modality: string;
  status: string;
  meetingUrlSnapshot?: string | null;
  isLateCancellation?: boolean;
  service: {
    name: string;
    durationMinutes: number;
    cancellationNoticeDays: number;
  };
  establishment?: {
    name: string;
    address: string | null;
    professionalName: string;
  };
  payment?: {
    id: string;
    status: string;
    amountCents: number;
    method: string;
  } | null;
}

export default function PatientAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cancellingAppt, setCancellingAppt] = useState<Appointment | null>(null);
  const [selectedInPersonAppt, setSelectedInPersonAppt] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [anamnesisPending, setAnamnesisPending] = useState(false);
  const [pendingForms, setPendingForms] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const pageRef = useRef<HTMLDivElement>(null);
  const cardsGridRef = useRef<HTMLDivElement>(null);

  const fetchAppointments = () => {
    setIsLoading(true);
    fetch("/api/appointments")
      .then((r) => r.json())
      .then((d) => {
        setAppointments(Array.isArray(d) ? d : []);
        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  };

  useEffect(() => {
    fetchAppointments();

    // Efeito Zeigarnik: detecta anamnese e formulários pendentes antes da sessão
    fetch("/api/anamnesis", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.id && !data.completed) {
          setAnamnesisPending(true);
        }
      })
      .catch(() => {});

    fetch("/api/patient/forms", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.forms)) {
          const open = data.forms.filter(
            (f: { status: string }) => f.status === "PENDING" || f.status === "IN_PROGRESS"
          );
          setPendingForms(open);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isLoading) {
      animatePageEnter(pageRef.current);
      if (cardsGridRef.current) {
        animateKpiEntrance(cardsGridRef.current.children);
      }
    }
  }, [isLoading]);

  const now = new Date();
  const upcomingAppointments = appointments.filter(
    (a) => new Date(a.startAt) >= now && a.status !== "CANCELLED" && a.status !== "LATE_CANCELLED"
  );
  const pastAppointments = appointments.filter(
    (a) => new Date(a.startAt) < now || a.status === "CANCELLED" || a.status === "LATE_CANCELLED"
  );

  const nextAppointment = upcomingAppointments[0] || null;

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingAppt) return;
    setIsSubmitting(true);
    setCancelError(null);

    try {
      const res = await fetch(`/api/appointments/${cancellingAppt.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CANCELLED",
          reason: cancelReason || "Cancelamento solicitado pelo paciente",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCancelError(data.error || "Não foi possível cancelar o agendamento.");
        setIsSubmitting(false);
        return;
      }

      setCancellingAppt(null);
      setIsSubmitting(false);
      if (data.isLateCancellation) {
        setStatusMessage(
          `Consulta cancelada com sucesso. Atenção: cancelamentos com menos de ${data.noticeDaysRequired} dias de antecedência são registrados como cancelamento tardio conforme o contrato terapêutico.`
        );
      } else {
        setStatusMessage("Consulta cancelada com sucesso dentro do prazo estabelecido.");
      }
      fetchAppointments();
    } catch {
      setCancelError("Erro de comunicação com o servidor.");
      setIsSubmitting(false);
    }
  };

  return (
    <div ref={pageRef} className="space-y-8">
      {/* ================= 1. WELCOME HEADER ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E5E5E5] dark:border-[#333333]">
        <div className="space-y-1">
          <h1 className="font-heading text-xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Minhas Consultas
          </h1>
          <p className="text-xs sm:text-sm text-[#525252] dark:text-[#A6A6A6] leading-relaxed">
            Acompanhe suas sessões presenciais ou online, confira a localização e acesse a teleconsulta.
          </p>
        </div>

        <Link href="/agendar" className="w-full sm:w-auto">
          <Button size="md" className="w-full sm:w-auto gap-2 shadow-xs">
            <Plus className="h-4 w-4" />
            <span>Agendar Nova Consulta</span>
          </Button>
        </Link>
      </div>

      {statusMessage && <Alert variant="info">{statusMessage}</Alert>}

      {/* ================= 2. NEXT APPOINTMENT HIGHLIGHT (Efeito de Posição Serial — 1º bloco da tela) ================= */}
      {nextAppointment && !isLoading && (
        <Card className="border-[var(--primary)]/30 bg-gradient-to-br from-white via-white to-[var(--primary)]/5 dark:from-[#202020] dark:via-[#202020] dark:to-[#202020] dark:border-[#393939] shadow-sm">
          <CardHeader className="p-5 sm:p-6 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-heading font-semibold bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20 dark:bg-[#292929] dark:text-[#F5F5F5] dark:border-[#393939]">
                <CalendarCheck className="h-3.5 w-3.5" />
                Seu Próximo Atendimento
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {nextAppointment.payment && (
                  <Link href="/paciente/financeiro">
                    <Badge
                      variant={nextAppointment.payment.status === "APPROVED" ? "success" : "warning"}
                      className="cursor-pointer hover:opacity-85 transition-opacity"
                    >
                      {nextAppointment.payment.status === "APPROVED"
                        ? nextAppointment.payment.amountCents === 0
                          ? "Cortesia (Gratuito)"
                          : "Pago"
                        : nextAppointment.payment.method === "WHATSAPP_ARRANGED"
                        ? `Em espera • ${formatBRL(nextAppointment.payment.amountCents)}`
                        : `A pagar • ${formatBRL(nextAppointment.payment.amountCents)}`}
                    </Badge>
                  </Link>
                )}
                <Badge variant={nextAppointment.status === "CONFIRMED" ? "success" : "warning"}>
                  {formatAppointmentStatus(nextAppointment.status)}
                </Badge>
              </div>
            </div>
            <CardTitle className="text-lg sm:text-xl font-bold mt-2">
              {nextAppointment.service.name}
            </CardTitle>
            <CardDescription>
              {nextAppointment.modality === "PRESENTIAL" ? "Atendimento Presencial no Consultório" : "Teleconsulta Online Criptografada"} • {nextAppointment.service.durationMinutes} minutos
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 pt-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#393939] text-xs">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] dark:bg-[#292929] dark:text-[#C0C0C0] flex items-center justify-center shrink-0">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[#737373] dark:text-[#A6A6A6] block text-[11px]">Data</span>
                  <span className="font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
                    {formatDate(nextAppointment.startAt)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] dark:bg-[#292929] dark:text-[#C0C0C0] flex items-center justify-center shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[#737373] dark:text-[#A6A6A6] block text-[11px]">Horário</span>
                  <span className="font-mono font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                    {formatTime(nextAppointment.startAt)} às {formatTime(nextAppointment.endAt)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-center justify-between gap-2.5 sm:gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2 col-span-full sm:col-span-1">
                {nextAppointment.modality === "PRESENTIAL" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedInPersonAppt(nextAppointment)}
                    className="w-full sm:w-auto gap-2 text-xs"
                  >
                    <Info className="h-3.5 w-3.5 text-current shrink-0" />
                    <span>Informações da consulta</span>
                  </Button>
                ) : resolveMeetingEntryHref(nextAppointment.meetingUrlSnapshot) ? (
                  <Link href={resolveMeetingEntryHref(nextAppointment.meetingUrlSnapshot)!} target="_blank" className="w-full sm:w-auto">
                    <Button size="sm" className="w-full sm:w-auto gap-2 text-xs shadow-xs">
                      <Video className="h-3.5 w-3.5 shrink-0" />
                      <span>Entrar na sala virtual</span>
                    </Button>
                  </Link>
                ) : (
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] italic">
                    Link da sala sendo preparado pelo profissional
                  </span>
                )}

                <a
                  href={buildGoogleCalendarUrl({
                    title: `${nextAppointment.service.name} — ${nextAppointment.establishment?.name || "Consultório"}`,
                    location:
                      nextAppointment.modality === "PRESENTIAL"
                        ? nextAppointment.establishment?.address || "Consultório Presencial"
                        : "Teleconsulta Online",
                    description: "Consulta agendada no Portal do Paciente.",
                    startAtIso: nextAppointment.startAt,
                    endAtIso: nextAppointment.endAt,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto"
                >
                  <Button size="sm" variant="outline" className="w-full sm:w-auto gap-1.5 text-xs">
                    <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
                    <span>Google Calendar</span>
                  </Button>
                </a>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCancellingAppt(nextAppointment)}
                className="w-full sm:w-auto text-xs text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 border border-red-200/70 dark:border-red-900/40 sm:border-transparent"
              >
                Cancelar Consulta
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ================= 3. PENDÊNCIAS ANTES DA SESSÃO (Efeito Zeigarnik) ================= */}
      {(anamnesisPending || pendingForms.length > 0) && (
        <div className="rounded-2xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <h2 className="font-heading text-sm font-bold text-amber-950 dark:text-amber-200">
                Antes da sua consulta
              </h2>
            </div>
            <Badge variant="warning" className="text-[11px]">
              {(anamnesisPending ? 1 : 0) + pendingForms.length}{" "}
              {(anamnesisPending ? 1 : 0) + pendingForms.length === 1 ? "pendência" : "pendências"}
            </Badge>
          </div>

          <div className="space-y-2">
            {anamnesisPending && (
              <Link
                href="/paciente/anamnese"
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-amber-200/80 dark:border-[#333333] hover:border-[var(--primary)] transition-colors group"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] group-hover:text-[var(--primary)] transition-colors">
                    Preencher Ficha de Anamnese
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                    Ajuda o profissional a preparar seu atendimento inicial
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] shrink-0">
                  Responder <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            )}

            {pendingForms.slice(0, 3).map((pf) => (
              <Link
                key={pf.id}
                href={`/paciente/formularios/${pf.id}`}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-amber-200/80 dark:border-[#333333] hover:border-[var(--primary)] transition-colors group"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] group-hover:text-[var(--primary)] transition-colors truncate">
                    {pf.title}
                  </p>
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                    {pf.status === "IN_PROGRESS" ? "Rascunho em andamento — continue de onde parou" : "Questionário enviado pelo profissional"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] shrink-0">
                  {pf.status === "IN_PROGRESS" ? "Continuar" : "Responder"} <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ================= 4. ATALHOS RÁPIDOS DO PACIENTE ================= */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        <Link href="/paciente/anamnese" className="block group col-span-1">
          <Card className="p-4 sm:p-5 h-full rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1E1E1E] hover:border-[var(--primary)]/60 dark:hover:border-[#525252] hover:shadow-xs transition-all flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] dark:bg-[#292929] dark:text-[#C0C0C0] flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-heading font-semibold text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] group-hover:text-[var(--primary)] transition-colors truncate">
                  Ficha de Anamnese
                </h4>
                <p className="text-[11px] sm:text-xs text-[#737373] dark:text-[#A6A6A6] line-clamp-1 sm:line-clamp-2 mt-0.5">
                  Histórico de saúde e hábitos
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#A3A3A3] group-hover:text-[var(--primary)] group-hover:translate-x-0.5 transition-all shrink-0 hidden sm:block mt-1" />
            </div>
          </Card>
        </Link>

        <Link href="/paciente/documentos" className="block group col-span-1">
          <Card className="p-4 sm:p-5 h-full rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1E1E1E] hover:border-purple-400 dark:hover:border-purple-600/50 hover:shadow-xs transition-all flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-purple-500/10 text-purple-600 dark:bg-purple-950/30 dark:text-purple-400 flex items-center justify-center shrink-0">
                <FolderLock className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-heading font-semibold text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors truncate">
                  Documentos Liberados
                </h4>
                <p className="text-[11px] sm:text-xs text-[#737373] dark:text-[#A6A6A6] line-clamp-1 sm:line-clamp-2 mt-0.5">
                  Declarações e atestados
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#A3A3A3] group-hover:text-purple-600 dark:group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all shrink-0 hidden sm:block mt-1" />
            </div>
          </Card>
        </Link>

        <Link href="/paciente/financeiro" className="block group col-span-2 md:col-span-1">
          <Card className="p-4 sm:p-5 h-full rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1E1E1E] hover:border-emerald-400 dark:hover:border-emerald-600/50 hover:shadow-xs transition-all flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Boxes className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-heading font-semibold text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                  Pacotes & Faturas
                </h4>
                <p className="text-[11px] sm:text-xs text-[#737373] dark:text-[#A6A6A6] line-clamp-1 sm:line-clamp-2 mt-0.5">
                  Sessões contratadas e recibos
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#A3A3A3] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 hidden sm:block mt-1" />
            </div>
          </Card>
        </Link>
      </div>

      {/* ================= 3. TODAS AS PRÓXIMAS CONSULTAS ================= */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
            Próximos Atendimentos
          </h2>
          <span className="text-xs text-[#737373] dark:text-[#A6A6A6]">
            {upcomingAppointments.length} agendado(s)
          </span>
        </div>

        {isLoading ? (
          <div className="h-36 bg-[#E5E5E5] dark:bg-[#202020] rounded-2xl animate-pulse" />
        ) : upcomingAppointments.length > 0 ? (
          <div ref={cardsGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingAppointments.map((appt) => {
              const isPresential = appt.modality === "PRESENTIAL";

              return (
                <Card key={appt.id} className="shadow-xs flex flex-col justify-between hover:border-[var(--primary)]/40 dark:hover:border-[#525252] transition-all">
                  <div>
                    <CardHeader className="flex flex-col min-[380px]:flex-row items-start justify-between gap-2 pb-2 p-4 sm:p-5">
                      <div className="min-w-0">
                        <CardTitle className="text-base font-semibold break-words">{appt.service.name}</CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          {isPresential ? "Atendimento Presencial" : "Teleconsulta Online"} • {appt.service.durationMinutes} minutos
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        {appt.payment && (
                          <Link href="/paciente/financeiro">
                            <Badge
                              variant={appt.payment.status === "APPROVED" ? "success" : "warning"}
                              className="cursor-pointer hover:opacity-85 transition-opacity text-[10px]"
                            >
                              {appt.payment.status === "APPROVED"
                                ? appt.payment.amountCents === 0
                                  ? "Cortesia"
                                  : "Pago"
                                : appt.payment.method === "WHATSAPP_ARRANGED"
                                ? "Em espera"
                                : `A pagar • ${formatBRL(appt.payment.amountCents)}`}
                            </Badge>
                          </Link>
                        )}
                        <Badge variant={appt.status === "CONFIRMED" ? "success" : "warning"}>
                          {formatAppointmentStatus(appt.status)}
                        </Badge>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 p-4 sm:p-5 pt-0">
                      <div className="p-3 bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#393939] rounded-xl space-y-1.5 text-xs">
                        <div className="flex items-center gap-2 font-heading font-semibold text-[#171717] dark:text-[#F5F5F5]">
                          <Calendar className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0]" />
                          <span>{formatDate(appt.startAt)}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[#525252] dark:text-[#A6A6A6]">
                          <Clock className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0]" />
                          <span>
                            {formatTime(appt.startAt)} às {formatTime(appt.endAt)}
                          </span>
                        </div>
                        {isPresential && appt.establishment?.address && (
                          <div className="flex items-start gap-2 text-[#737373] dark:text-[#A6A6A6] pt-1.5 border-t border-[#E5E5E5] dark:border-[#393939]">
                            <MapPin className="h-4 w-4 text-[#737373] dark:text-[#C0C0C0] shrink-0 mt-0.5" />
                            <span className="truncate">{appt.establishment.address}</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </div>

                  {/* Actions Bar */}
                  <div className="p-4 sm:p-5 pt-0">
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E5E5] dark:border-[#393939]">
                      {isPresential ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedInPersonAppt(appt)}
                          className="w-full sm:w-auto gap-1.5 text-xs"
                        >
                          <Info className="h-3.5 w-3.5 text-current shrink-0" />
                          <span>Informações da consulta</span>
                        </Button>
                      ) : resolveMeetingEntryHref(appt.meetingUrlSnapshot) ? (
                        <Link href={resolveMeetingEntryHref(appt.meetingUrlSnapshot)!} target="_blank" className="w-full sm:w-auto">
                          <Button size="sm" className="w-full sm:w-auto gap-1.5 text-xs shadow-xs">
                            <Video className="h-3.5 w-3.5 shrink-0" />
                            <span>Entrar na sala</span>
                          </Button>
                        </Link>
                      ) : (
                        <span className="text-xs text-[#737373] dark:text-[#A6A6A6] italic col-span-full sm:col-span-1">Link sendo preparado</span>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setCancellingAppt(appt)}
                        className="w-full sm:w-auto text-xs text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 border border-red-200/70 dark:border-red-900/40 sm:border-transparent"
                      >
                        Cancelar Consulta
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Calendar className="h-6 w-6 text-[var(--primary)]" />}
            title="Você não possui consultas agendadas no momento"
            description="Escolha uma modalidade e horário com facilidade para iniciar ou continuar seu acompanhamento."
            action={{
              label: "Escolher Horário e Agendar",
              href: "/agendar",
              icon: <Plus className="h-4 w-4" />,
            }}
            className="py-10"
          />
        )}
      </div>

      {/* ================= 5. HISTÓRICO DE CONSULTAS PASSADAS ================= */}
      {pastAppointments.length > 0 && (
        <div className="space-y-4 pt-4">
          <h2 className="font-heading text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
            Histórico de Atendimentos
          </h2>
          <div className="divide-y divide-[#E5E5E5] dark:divide-[#393939] bg-white dark:bg-[#202020] rounded-2xl border border-[#E5E5E5] dark:border-[#393939] p-4 sm:p-5">
            {pastAppointments.map((appt) => (
              <div
                key={appt.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-[#F3F4F6]/50 dark:hover:bg-[#292929]/50 p-2 rounded-xl transition-colors"
              >
                <div>
                  <span className="font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] block">
                    {appt.service.name}
                  </span>
                  <span className="text-[#737373] dark:text-[#A6A6A6] block mt-0.5">
                    {formatDate(appt.startAt)} às {formatTime(appt.startAt)} •{" "}
                    {appt.modality === "PRESENTIAL" ? "Presencial" : "Online"}
                  </span>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  <Badge
                    variant={
                      appt.status === "COMPLETED"
                        ? "default"
                        : appt.status === "CONFIRMED"
                        ? "success"
                        : "destructive"
                    }
                  >
                    {formatAppointmentStatus(appt.status)}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= MODAL: INFORMAÇÕES DA CONSULTA PRESENCIAL ================= */}
      {selectedInPersonAppt && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedInPersonAppt(null)}
          title="Informações da Consulta Presencial"
        >
          <div className="space-y-5 text-xs">
            {/* Header com serviço e profissional */}
            <div className="p-4 rounded-xl bg-[var(--primary)]/10 dark:bg-[#292929] border border-[var(--primary)]/20 dark:border-[#393939] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-heading font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                  {selectedInPersonAppt.service.name}
                </span>
                <Badge variant="outline" className="text-[10px]">Presencial</Badge>
              </div>

              <div className="flex items-center gap-2 text-[#525252] dark:text-[#D0D0D0]">
                <User className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0] shrink-0" />
                <span>Profissional: <strong>{selectedInPersonAppt.establishment?.professionalName || "Dr(a). Profissional PSI"}</strong></span>
              </div>
            </div>

            {/* Data e Horário */}
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#393939]">
              <div className="space-y-1">
                <span className="text-[#737373] dark:text-[#A6A6A6] block text-[11px]">Data da Sessão</span>
                <span className="font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[var(--primary)] dark:text-[#C0C0C0]" />
                  {formatDate(selectedInPersonAppt.startAt)}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-[#737373] dark:text-[#A6A6A6] block text-[11px]">Horário e Duração</span>
                <span className="font-mono font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[var(--primary)] dark:text-[#C0C0C0]" />
                  {formatTime(selectedInPersonAppt.startAt)} ({selectedInPersonAppt.service.durationMinutes} min)
                </span>
              </div>
            </div>

            {/* Estabelecimento e Endereço */}
            <div className="space-y-2 p-4 rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020]">
              <div className="flex items-center gap-2 font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
                <Building2 className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0]" />
                <span>{selectedInPersonAppt.establishment?.name || "Consultório"}</span>
              </div>

              {selectedInPersonAppt.establishment?.address ? (
                <div className="space-y-3 pt-2">
                  <div className="flex items-start gap-2 text-[#525252] dark:text-[#D0D0D0]">
                    <MapPin className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{selectedInPersonAppt.establishment.address}</p>
                  </div>

                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      selectedInPersonAppt.establishment.address
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block sm:inline-block"
                  >
                    <Button size="sm" className="w-full sm:w-auto gap-2 text-xs">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Ver localização no Google Maps</span>
                      <ExternalLink className="h-3 w-3 ml-0.5" />
                    </Button>
                  </a>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs leading-relaxed">
                  O profissional ainda não cadastrou o endereço físico completo nas configurações do consultório. Por gentileza, entre em contato via mensagem para confirmar o local de atendimento.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => setSelectedInPersonAppt(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ================= MODAL: CONFIRMAÇÃO DE CANCELAMENTO ================= */}
      {cancellingAppt && (
        <Modal
          isOpen={true}
          onClose={() => setCancellingAppt(null)}
          title="Confirmar Cancelamento de Consulta"
        >
          <form onSubmit={handleConfirmCancel} className="space-y-4 text-xs">
            <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl space-y-1 text-red-700 dark:text-red-300">
              <div className="flex items-center gap-2 font-heading font-semibold text-sm">
                <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                <span>Atenção à Política de Cancelamento</span>
              </div>
              <p className="text-xs leading-relaxed">
                Cancelamentos informados com menos de{" "}
                <strong>{cancellingAppt.service.cancellationNoticeDays} dias</strong> de antecedência são
                registrados como cancelamento tardio no histórico terapêutico.
              </p>
            </div>

            {cancelError && <Alert variant="destructive">{cancelError}</Alert>}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#404040] dark:text-[#E5E7EB]">
                Motivo do cancelamento (opcional):
              </label>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#1B1B1B] p-3 text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#737373] outline-none focus:ring-2 focus:ring-[#525252]/40 focus:border-[#525252] transition-all"
                placeholder="Informe o motivo do imprevisto se desejar..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="ghost"
                className="w-full sm:w-auto border border-[#E5E5E5] dark:border-[#333333] sm:border-transparent"
                onClick={() => setCancellingAppt(null)}
                disabled={isSubmitting}
              >
                Voltar
              </Button>
              <Button type="submit" variant="destructive" className="w-full sm:w-auto" disabled={isSubmitting}>
                {isSubmitting ? "Cancelando..." : "Confirmar Cancelamento"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

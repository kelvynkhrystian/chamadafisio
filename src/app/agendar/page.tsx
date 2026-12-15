"use client";

import React, { Suspense, useEffect, useState, useRef, useTransition } from "react";
import Link from "next/link";
import { BookingPageTransition } from "@/components/minisite/booking-page-transition";
import { PublicFlowMotion } from "@/components/minisite/public-flow-motion";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { buildWhatsAppLink } from "@/lib/phone-utils";
import { formatBRL, formatDate } from "@/lib/utils";
import { getServicePortraits, orderSiteServices, type SiteSectionsConfig } from "@/lib/site-sections";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import serviceCardStyles from "../atendimentos.module.css";
import { formatCountdown } from "@/lib/ux-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { BookingHeader } from "@/components/booking/booking-header";
import { BookingStepper } from "@/components/booking/booking-stepper";
import { SiteFooter } from "@/components/minisite/site-footer";
import {
  BookingDateTimePicker,
  Slot,
} from "@/components/booking/booking-date-time-picker";
import {
  Clock,
  CheckCircle2,
  ArrowRight,
  Check,
  Video,
  MapPin,
  Sparkles,
  Heart,
  Brain,
  MessageSquare,
  Star,
} from "pulsoicon-react";

export const dynamic = "force-dynamic";

interface Service {
  id: string;
  name: string;
  description?: string | null;
  priceCents: number;
  isFree: boolean;
  durationMinutes: number;
  modality: "PRESENTIAL" | "ONLINE" | "BOTH";
}

interface SiteSettingsData {
  clinicName?: string;
  logoUrl?: string | null;
  logoHorizontalUrl?: string | null;
  showLocation?: boolean;
  themeName?: string;
  primaryColor?: string;
  whatsappNumber?: string;
  address?: string | null;
}

interface ProfileData {
  fullName?: string;
  displayName?: string;
  title?: string;
  crpCrm?: string | null;
}

function formatPhoneInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatCPFInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function formatBookingDate(date: string): string {
  return formatDate(date + "T00:00:00Z", "UTC");
}

function getServiceIcon(service: Service) {
  const nameLower = service.name.toLowerCase();
  if (nameLower.includes("casal") || nameLower.includes("família")) {
    return Heart;
  }
  if (nameLower.includes("avaliação") || nameLower.includes("neuro")) {
    return Brain;
  }
  if (service.modality === "ONLINE") {
    return Video;
  }
  if (service.modality === "PRESENTIAL") {
    return MapPin;
  }
  return Sparkles;
}

function BookingPageContent() {
  const searchParams = useSearchParams();

  // Etapa do wizard: 1 = Serviço, 2 = Data e Horário, 3 = Identificação, 4 = Resumo
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Dados do consultório e profissional
  const [site, setSite] = useState<SiteSettingsData | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [sectionsConfig, setSectionsConfig] = useState<SiteSectionsConfig | null>(null);
  const [publishedLegalPageIds, setPublishedLegalPageIds] = useState<string[] | null>(null);

  // Estados de seleção do agendamento
  const [services, setServices] = useState<Service[]>([]);
  const [isLoadingServices, setIsLoadingServices] = useState(true);
  const [modalityFilter, setModalityFilter] = useState<"ALL" | "ONLINE" | "PRESENTIAL">("ALL");
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedModality, setSelectedModality] = useState<"PRESENTIAL" | "ONLINE" | "BOTH">("ONLINE");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [autoSelectedNotice, setAutoSelectedNotice] = useState<string | null>(null);
  const autoAdvancedForServiceRef = useRef<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [holdToken, setHoldToken] = useState<string>("");
  const holdAttemptToken = useRef("");
  const isReservingSlot = useRef(false);
  const [slotsReload, setSlotsReload] = useState(0);
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(null);
  const [holdRemainingMs, setHoldRemainingMs] = useState<number | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [isMinor, setIsMinor] = useState(false);
  const [guardian, setGuardian] = useState({ fullName: "", cpf: "", phone: "" });
  const submitting = useRef(false);
  const clinicWhatsApp = buildWhatsAppLink(site?.whatsappNumber || "");

  // Estados de carregamento e feedback
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorNoticeRef = useRef<HTMLDivElement>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<{ whatsappUrl: string | null } | null>(null);
  const isConfirmed = bookingResult !== null;

  // Carrega configurações do site, perfil e serviços públicos
  useEffect(() => {
    fetch("/api/site/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.site) setSite(data.site);
        if (data.profile) setProfile(data.profile);
        if (data.sectionsConfig) setSectionsConfig(data.sectionsConfig);
        if (Array.isArray(data.publishedLegalPageIds)) {
          setPublishedLegalPageIds(data.publishedLegalPageIds);
        }
        if (Array.isArray(data.services) && data.services.length > 0) {
          setServices(data.services);
        }
      })
      .catch((err) => console.error("Erro ao buscar dados do site:", err));

    fetch("/api/services?public=true")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setServices(data);
        }
      })
      .catch((err) => console.error("Erro ao buscar serviços:", err))
      .finally(() => setIsLoadingServices(false));

    // Recupera rascunho de agendamento salvo no sessionStorage (se houver)
    try {
      const savedDraft = sessionStorage.getItem("psi_booking_draft");
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed.service) setSelectedService(parsed.service);
        if (parsed.modality) setSelectedModality(parsed.modality);
        if (parsed.date) setSelectedDate(parsed.date);
        if (parsed.slot) setSelectedSlot(parsed.slot);
        if (typeof parsed.holdExpiresAt === "number" && parsed.holdExpiresAt > Date.now() && typeof parsed.holdToken === "string") {
          setHoldToken(parsed.holdToken);
          holdAttemptToken.current = parsed.holdToken;
          setHoldExpiresAt(parsed.holdExpiresAt);
        }
      }
    } catch (e) {
      console.error("Falha ao recuperar rascunho:", e);
    }
  }, []);

  // Contador regressivo da reserva temporária (Efeito Zeigarnik + Lei de Parkinson)
  useEffect(() => {
    if (!holdExpiresAt || isConfirmed || (step !== 3 && step !== 4)) {
      setHoldRemainingMs(null);
      return;
    }

    const updateTimer = () => {
      const remaining = Math.max(0, holdExpiresAt - Date.now());
      setHoldRemainingMs(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [holdExpiresAt, isConfirmed, step]);

  // Pré-seleciona o serviço se fornecido via query param (?serviceId=...)
  useEffect(() => {
    const serviceIdQuery = searchParams.get("serviceId");
    if (serviceIdQuery && services.length > 0) {
      const match = services.find((s) => s.id === serviceIdQuery);
      if (match) {
        setSelectedService(match);
        setSelectedModality(match.modality === "BOTH" ? "ONLINE" : match.modality);
      }
    }
  }, [searchParams, services]);

  // Ao trocar de etapa, volta ao topo para mostrar o indicador de progresso.
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [step, isConfirmed]);

  useEffect(() => {
    if (!error) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    errorNoticeRef.current?.scrollIntoView({
      block: "start",
      behavior: reduceMotion ? "instant" : "smooth",
    });
  }, [error]);

  // Consulta horários disponíveis quando serviço e data forem selecionados
  // Lei de Tesler: se hoje não tiver horários livres, avança automaticamente para o 1º dia livre (até 7 dias)
  useEffect(() => {
    // Apenas consulta e atualiza horários enquanto estiver na etapa 2 (Data e Horário)
    if (step !== 2) return;

    if (selectedService && selectedDate) {
      const controller = new AbortController();
      setIsLoadingSlots(true);
      setSlotError(null);

      const fetchSlots = (date: string) => {
        const params = new URLSearchParams({ date, serviceId: selectedService.id });
        return fetch(`/api/availability/slots?${params}`, { signal: controller.signal });
      };

      fetchSlots(selectedDate)
        .then(async (r) => {
          const data = await r.json();
          if (controller.signal.aborted) return;
          if (!r.ok) {
            setSlotError(data.error || "Não foi possível verificar a disponibilidade para esta data.");
            setSlots([]);
            setSelectedSlot(null);
            setIsLoadingSlots(false);
            return;
          }

          const fetchedSlots: Slot[] = Array.isArray(data) ? data : [];
          const hasAvailable = fetchedSlots.some((s) => s.available);

          if (
            !hasAvailable &&
            step === 2 &&
            autoAdvancedForServiceRef.current !== selectedService.id
          ) {
            autoAdvancedForServiceRef.current = selectedService.id;
            const base = new Date(`${selectedDate}T00:00:00Z`);

            for (let offset = 1; offset <= 7 && !controller.signal.aborted; offset++) {
              const probe = new Date(base);
              probe.setUTCDate(base.getUTCDate() + offset);
              const probeStr = probe.toISOString().slice(0, 10);
              try {
                const probeRes = await fetchSlots(probeStr);
                if (!probeRes.ok) continue;
                const probeData: Slot[] = await probeRes.json();
                if (controller.signal.aborted) return;
                if (Array.isArray(probeData) && probeData.some((s) => s.available)) {
                  setAutoSelectedNotice(
                    "Sem horários nesta data. Selecionamos automaticamente o próximo dia disponível."
                  );
                  setSelectedSlot(null);
                  setSelectedDate(probeStr);
                  return;
                }
              } catch {
                // ignora falha individual de busca antecipada
              }
            }
          }

          if (!controller.signal.aborted) {
            setSlots(fetchedSlots);
            setSelectedSlot((slot) =>
              slot ? fetchedSlots.find((candidate) => candidate.available && candidate.startAt === slot.startAt) ?? null : null
            );
            setIsLoadingSlots(false);
          }
        })
        .catch((e) => {
          if (controller.signal.aborted) return;
          console.error(e);
          setSlotError("Erro de comunicação com o servidor ao consultar horários.");
          setSlots([]);
          setSelectedSlot(null);
          setIsLoadingSlots(false);
        });

      return () => controller.abort();
    } else {
      setSlots([]);
      setSlotError(null);
    }
  }, [selectedService?.id, selectedDate, step, slotsReload]);

  // Comportamento do botão Voltar do cabeçalho
  const handleBack = () => {
    setError(null);
    setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
  };

  // Seleção de Serviço (Etapa 1)
  const handleSelectService = (s: Service) => {
    if (s.id !== selectedService?.id) {
      setSelectedSlot(null);
      setSlots([]);
    }
    setSelectedService(s);
    setSelectedModality(s.modality === "BOTH" ? "ONLINE" : s.modality);
    setError(null);
  };

  // Avança para a Etapa 2
  const handleProceedToStep2 = () => {
    if (!selectedService) return;
    setError(null);
    setStep(2);
  };

  // Cria Hold seguro e avança para a Etapa 3 (Identificação)
  const handleProceedToStep3 = async () => {
    if (!selectedService || !selectedSlot || !selectedDate || isReservingSlot.current) return;
    isReservingSlot.current = true;
    setError(null);
    setIsLoading(true);

    try {
      const token = holdAttemptToken.current || Array.from(
        crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")
      ).join("");
      holdAttemptToken.current = token;

      const res = await fetch("/api/booking/draft-hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: selectedService.id,
          startAt: selectedSlot.startAt,
          endAt: selectedSlot.endAt,
          holdToken: token,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "Não conseguimos reservar este horário agora. Tente de novo.");
        if (res.status === 409 || res.status === 403) {
          if (res.status === 403) holdAttemptToken.current = "";
          setSelectedSlot(null);
          setSlots([]);
          setSlotsReload((version) => version + 1);
        }
        return;
      }

      const expiresAtMs = Math.min(Date.parse(data?.expiresAt), Date.now() + 15 * 60 * 1000);
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now() || data?.holdToken !== token) {
        setError("A reserva não foi confirmada. Tente reservar o horário novamente.");
        return;
      }

      setHoldToken(token);
      setHoldExpiresAt(expiresAtMs);
      try {
        sessionStorage.setItem("psi_booking_draft", JSON.stringify({
          service: selectedService, date: selectedDate, slot: selectedSlot, modality: selectedModality,
          holdToken: token, holdExpiresAt: expiresAtMs,
        }));
      } catch {
        // A reserva continua disponível nesta página se o navegador bloquear o armazenamento.
      }
      setStep(3);
    } catch {
      setError("Não foi possível conectar para reservar o horário. Tente de novo.");
    } finally {
      isReservingSlot.current = false;
      setIsLoading(false);
    }
  };

  const handleBookingRequest = async () => {
    if (!holdToken || submitting.current || !selectedService || !selectedSlot) return;
    submitting.current = true;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/booking/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdToken, modality: selectedModality, fullName, email: email.trim(), phone, guardian: isMinor ? guardian : undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível registrar a solicitação.");
        if (res.status === 410 || res.status === 409) setStep(2);
        return;
      }

      const message = [
        "Olá! Enviei uma solicitação de agendamento pelo site.",
        `Paciente: ${fullName.trim()}`,
        `Atendimento: ${selectedService.name}`,
        `Horário: ${formatBookingDate(selectedDate)} às ${selectedSlot.formattedTime}`,
        `Modalidade: ${selectedModality === "ONLINE" ? "On-line" : "Presencial"}`,
        `Protocolo: ${data.reference}`,
      ].join("\n");
      const whatsappUrl = buildWhatsAppLink(site?.whatsappNumber || "", message);
      sessionStorage.removeItem("psi_booking_draft");
      setBookingResult({ whatsappUrl });
      if (whatsappUrl) window.location.assign(whatsappUrl);
    } catch {
      setError("Não foi possível enviar a solicitação. Tente novamente.");
    } finally {
      submitting.current = false;
      setIsLoading(false);
    }
  };

  // Contato via WhatsApp em caso de dúvidas
  const handleWhatsAppInquiry = () => {
    const rawNumber = site?.whatsappNumber;
    if (!rawNumber) return;
    const cleanNumber = rawNumber.replace(/\D/g, "");
    const svcName = selectedService ? selectedService.name : "atendimento";
    const dateText = selectedDate && selectedSlot ? ` na data ${selectedDate} às ${selectedSlot.formattedTime}` : "";
    const msg = `Olá! Gostaria de tirar dúvidas sobre o agendamento de ${svcName}${dateText}.`;
    const url = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
  };

  return (
    <div
      data-theme="light"
      className="public-flow-root min-h-screen flex flex-col justify-between public-floral-background text-slate-900 selection:bg-[var(--primary)] selection:text-white relative overflow-x-hidden"
    >
      <PublicFlowMotion />
      {/* 1. Cabeçalho Oficial Dedicado e Minimalista */}
      <BookingHeader
        siteLayout
        logoHorizontalUrl={site?.logoHorizontalUrl}
        logoUrl={site?.logoUrl}
        clinicName={site?.clinicName}
        professionalName={profile?.displayName || profile?.fullName}
        crpCrm={profile?.crpCrm}
        shouldShowLocation={site?.showLocation}
        visibleSections={{
          atendimentos: sectionsConfig ? sectionsConfig.atendimentos?.isVisible !== false : true,
          diferenciais: sectionsConfig
            ? sectionsConfig.diferenciais?.isVisible !== false &&
              (sectionsConfig.diferenciais?.items?.length ?? 1) > 0
            : true,
          comoFunciona: sectionsConfig ? sectionsConfig.comoFunciona?.isVisible !== false : true,
        }}
        onBack={handleBack}
        backLink={isConfirmed || step === 1 ? { href: "/", transitionTypes: ["booking-back"] } : undefined}
      />

      {/* 2. Container Principal de Agendamento (Mobile-First, expande para 2 colunas na etapa de serviços) */}
      <main
        className={`pt-24 sm:pt-28 pb-28 sm:pb-16 px-3.5 sm:px-6 mx-auto w-full flex-1 relative z-10 flex flex-col justify-start transition-all ${
          !isConfirmed && step === 1 ? "max-w-4xl" : "max-w-xl"
        }`}
      >
        {!isConfirmed && (
          <BookingStepper
            currentStep={step}
            onStepClick={(target) => {
              if (target < step) {
                setError(null);
                setStep(target);
              }
            }}
          />
        )}

        {/* Contador regressivo de reserva temporária nas etapas 3 e 4 (Zeigarnik + Parkinson) */}
        {!isConfirmed && (step === 3 || step === 4) && holdRemainingMs !== null && (
          <div
            className={`mb-5 px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-xs transition-colors ${
              holdRemainingMs === 0
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : holdRemainingMs <= 3 * 60 * 1000
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-slate-50 border-slate-200/90 text-slate-700"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock
                className={`w-4 h-4 shrink-0 ${
                  holdRemainingMs === 0
                    ? "text-rose-600"
                    : holdRemainingMs <= 3 * 60 * 1000
                    ? "text-amber-600"
                    : "text-[var(--primary)]"
                }`}
              />
              {holdRemainingMs === 0 ? (
                <span className="font-medium">A reserva temporária expirou.</span>
              ) : (
                <span>
                  Horário reservado para você por{" "}
                  <strong className="font-mono tabular-nums">
                    {formatCountdown(holdRemainingMs)}
                  </strong>
                </span>
              )}
            </div>
            {holdRemainingMs === 0 && (
              <button
                type="button"
                onClick={() => {
                  setHoldExpiresAt(null);
                  setStep(2);
                }}
                className="public-action font-semibold text-rose-700 hover:underline shrink-0 cursor-pointer"
              >
                Escolher novamente
              </button>
            )}
          </div>
        )}

        {/* Mensagem de Erro Global */}
        {error && (
          <div ref={errorNoticeRef} className="scroll-mt-[calc(6rem+env(safe-area-inset-top))] sm:scroll-mt-28">
            <Alert variant="destructive" className="mb-5 rounded-2xl shadow-xs text-xs animate-fade-in">
              {error}
            </Alert>
          </div>
        )}

        {/* Conteúdo Dinâmico do Passo com Animação GSAP */}
        <div className="w-full">
          {/* ================= TELA DE SUCESSO ================= */}
          {bookingResult ? (
            <Card>
              <CardContent className="space-y-5 p-6 text-center">
                <CheckCircle2 className="mx-auto size-10 text-[var(--primary)]" aria-hidden="true" />
                <h1 className="text-2xl font-bold">Solicitação registrada</h1>
                <p className="text-sm text-slate-600">O consultório recebeu seu pedido. O horário aguarda confirmação.</p>
                {bookingResult.whatsappUrl && (
                  <a href={bookingResult.whatsappUrl} className="block font-semibold text-[var(--primary)]">Abrir conversa no WhatsApp</a>
                )}
                <Link href="/" className="block text-sm underline">Voltar ao início</Link>
              </CardContent>
            </Card>
          ) : step === 1 ? (
            /* ================= ETAPA 1: ESCOLHA O SERVIÇO ================= */
            <div className="space-y-6">
              <div className="text-center space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Escolha o serviço
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Selecione o tipo de atendimento que deseja agendar.
                </p>
              </div>

              {/* Filtro por modalidade quando houver muitos serviços (Lei de Hick) */}
              {(() => {
                const hasOnline = services.some((s) => s.modality === "ONLINE" || s.modality === "BOTH");
                const hasPresential = services.some((s) => s.modality === "PRESENTIAL" || s.modality === "BOTH");
                const showModalityFilter = services.length > 3 && hasOnline && hasPresential;

                const orderedServices = orderSiteServices(services, sectionsConfig?.siteServiceOrder ?? []);
                const servicePortraits = getServicePortraits(
                  sectionsConfig?.diferenciais?.items ?? [],
                  profile?.displayName || profile?.fullName || ""
                );
                const servicePositions = new Map(orderedServices.map((service, index) => [service.id, index]));
                const filteredServices =
                  modalityFilter === "ALL"
                    ? orderedServices
                    : orderedServices.filter(
                        (s) => s.modality === modalityFilter || s.modality === "BOTH"
                      );

                const featuredServiceId =
                  services.length >= 2
                    ? (
                        services.find((s) => /primeira|avalia|acolhimento/i.test(s.name)) ||
                        services.find((s) => !s.isFree && s.priceCents > 0) ||
                        services[0]
                      )?.id
                    : null;

                return (
                  <div className="space-y-3.5">
                    {showModalityFilter && (
                      <div className="flex items-center justify-center gap-1.5 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl w-fit mx-auto">
                        {(
                          [
                            { id: "ALL", label: "Todos" },
                            { id: "ONLINE", label: "Online" },
                            { id: "PRESENTIAL", label: "Presencial" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setModalityFilter(opt.id)}
                            className={`public-action px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                              modalityFilter === opt.id
                                ? "bg-white text-slate-900 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Skeleton inicial (Limiar de Doherty) */}
                    {isLoadingServices && services.length === 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
                        {[1, 2, 3, 4].map((idx) => (
                          <div
                            key={idx}
                            className="h-44 rounded-2xl bg-slate-100 animate-pulse border border-slate-200/60"
                          />
                        ))}
                      </div>
                    ) : (
                      /* Grade de Cards de Serviço (2 colunas no desktop) */
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredServices.map((service, index) => {
                          const isSelected = selectedService?.id === service.id;
                          const isFeatured = featuredServiceId === service.id;
                          const ServiceIcon = getServiceIcon(service);
                          const media = sectionsConfig?.atendimentos?.cardMedia?.[service.id];
                          const position = servicePositions.get(service.id) ?? index;
                          const portrait = media?.mediaMode === "icon"
                            ? null
                            : media?.portraitUrl ?? servicePortraits[position % servicePortraits.length];
                          const modality = service.modality === "ONLINE"
                            ? "Online"
                            : service.modality === "PRESENTIAL" ? "Presencial" : "Online ou presencial";

                          return (
                            <button
                              key={service.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => handleSelectService(service)}
                              data-flow-reveal
                              className={`${serviceCardStyles.card} ${serviceCardStyles.bookingCard} flex h-full w-full cursor-pointer flex-col justify-between gap-3 px-5 py-5 text-left motion-safe:hover:brightness-105`}
                            >
                              <span className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                                {portrait ? (
                                  <span className="relative block h-24 w-12 shrink-0 sm:w-14">
                                    <Image src={portrait} alt="" fill sizes="56px" className="object-contain" />
                                  </span>
                                ) : (
                                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--service-icon-bg)] text-[var(--service-icon)]">
                                    {media?.icon ? <ThemeIcon iconName={media.icon} className="size-6" alt="" /> : <ServiceIcon className="size-6" aria-hidden="true" />}
                                  </span>
                                )}
                                <span className="min-w-0 space-y-1.5 border-s border-[var(--service-line)] ps-3">
                                  <span className="flex items-start justify-between gap-2">
                                    <span className="min-w-0 font-heading text-base font-extrabold leading-tight [overflow-wrap:anywhere] sm:text-lg">
                                      {service.name}
                                    </span>
                                    <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border border-current ${isSelected ? "bg-[var(--service-free-text)] text-[var(--service-check-text)]" : ""}`}>
                                      {isSelected && <Check className="size-3.5" />}
                                    </span>
                                  </span>
                                  <span className="block text-xs font-bold">{modality}</span>
                                  {service.description && (
                                    <span className="block text-xs leading-relaxed [overflow-wrap:anywhere]">
                                      {service.description}
                                    </span>
                                  )}
                                  {isFeatured && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                                      <Star className="size-3.5" aria-hidden="true" /> Mais procurado
                                    </span>
                                  )}
                                </span>
                              </span>
                              <span className="flex items-center justify-between gap-2 border-t border-[var(--service-line)] pt-3">
                                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                                  <Clock className="size-4" aria-hidden="true" />
                                  {service.durationMinutes} min
                                </span>
                                {service.isFree || service.priceCents === 0 ? (
                                  <span className="text-sm font-extrabold text-[var(--service-free-text)]">Gratuito</span>
                                ) : (
                                  <span className="whitespace-nowrap rounded-full bg-[var(--public-accent-soft)] px-3 py-1 font-heading text-sm font-extrabold text-[var(--primary-text,var(--primary))] tabular-nums">
                                    {formatBRL(service.priceCents)}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Botão de Avanço (oculto no mobile para não duplicar a barra fixa na zona do polegar — Lei de Jakob) */}
              <div className="hidden sm:block pt-2 max-w-md mx-auto w-full">
                <Button
                  onClick={handleProceedToStep2}
                  disabled={!selectedService}
                  className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs gap-2"
                >
                  <span>Continuar</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : step === 2 && selectedService ? (
            /* ================= ETAPA 2: DATA E HORÁRIO ================= */
            <div className="space-y-6">
              <div className="text-center space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Escolha a data e o horário
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Selecione uma data e um horário disponível.
                </p>
              </div>

              {/* Seletor de Formato (Online / Presencial) caso o serviço suporte ambos */}
              {selectedService.modality === "BOTH" && (
                <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-xs space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Formato de atendimento:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedModality("ONLINE")}
                      className={`public-action py-2.5 px-2.5 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        selectedModality === "ONLINE"
                          ? "bg-[var(--primary)] text-white shadow-xs"
                          : "bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Online (Vídeo)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedModality("PRESENTIAL")}
                      className={`public-action py-2.5 px-2.5 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        selectedModality === "PRESENTIAL"
                          ? "bg-[var(--primary)] text-white shadow-xs"
                          : "bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Presencial</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Seletor Semanal e Grade de Horários */}
              <BookingDateTimePicker
                availabilityServiceId={selectedService?.id}
                selectedDate={selectedDate}
                onSelectDate={(d) => {
                  if (d === selectedDate) return;
                  setAutoSelectedNotice(null);
                  setSelectedSlot(null);
                  setSlots([]);
                  setSelectedDate(d);
                }}
                slots={slots}
                selectedSlot={selectedSlot}
                onSelectSlot={setSelectedSlot}
                isLoadingSlots={isLoadingSlots}
                slotError={slotError}
                autoSelectedNotice={autoSelectedNotice}
              />

              {/* Opção Alternativa: Tirar dúvidas no WhatsApp */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="font-semibold text-amber-900 block">
                    Dúvidas sobre horários ou atendimento?
                  </span>
                  <p className="text-amber-800 text-[11px] leading-relaxed">
                    Você pode tirar dúvidas diretamente pelo WhatsApp antes de prosseguir.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={handleWhatsAppInquiry}
                  className="w-full sm:w-auto shrink-0 gap-1.5 text-xs border-amber-300 text-amber-900 bg-white hover:bg-amber-100/60 h-9"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </Button>
              </div>

              {/* Botão de Avanço */}
              <div className="pt-2">
                <Button
                  onClick={handleProceedToStep3}
                  disabled={!selectedDate || !selectedSlot}
                  isLoading={isLoading}
                  className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs gap-2"
                >
                  <span>Continuar</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : step === 3 ? (
            <Card>
              <CardContent className="p-5 sm:p-6">
                <form className="space-y-4" onSubmit={(event) => { event.preventDefault();
                  if (!fullName.trim()) { setError("Informe o nome do paciente."); return; }
                  setError(null);
                  setStep(4); }}>
                  <h1 className="text-2xl font-bold">Dados do paciente</h1>
                  <Input label="Nome do paciente *" value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={160} autoComplete="name" />
                  <Input label="E-mail (opcional)" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" />
                  <Input label="WhatsApp (opcional)" type="tel" value={phone} onChange={(event) => setPhone(formatPhoneInput(event.target.value))} minLength={8} autoComplete="tel" />
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={isMinor} onChange={(event) => setIsMinor(event.target.checked)} />
                    O paciente tem menos de 18 anos
                  </label>
                  {isMinor && (
                    <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3">
                      <legend className="px-1 text-sm font-semibold">Responsável legal</legend>
                      <Input label="Nome do responsável *" value={guardian.fullName} required minLength={3} maxLength={160} onChange={(event) => setGuardian({ ...guardian, fullName: event.target.value })} />
                      <Input label="CPF do responsável *" inputMode="numeric" value={guardian.cpf} required minLength={14} onChange={(event) => setGuardian({ ...guardian, cpf: formatCPFInput(event.target.value) })} />
                      <Input label="Telefone do responsável *" type="tel" value={guardian.phone} required minLength={8} onChange={(event) => setGuardian({ ...guardian, phone: formatPhoneInput(event.target.value) })} />
                    </fieldset>
                  )}
                  <Button type="submit" className="w-full" disabled={holdRemainingMs === 0}>Revisar solicitação</Button>
                </form>
              </CardContent>
            </Card>
          ) : step === 4 && selectedService && selectedSlot ? (
            <Card>
              <CardContent className="space-y-5 p-6">
                <h1 className="text-2xl font-bold">Resumo da solicitação</h1>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="font-semibold">Paciente</dt><dd>{fullName}</dd>
                  <dt className="font-semibold">Atendimento</dt><dd>{selectedService.name}</dd>
                  <dt className="font-semibold">Horário</dt><dd>{formatBookingDate(selectedDate)} às {selectedSlot.formattedTime}</dd>
                  <dt className="font-semibold">Modalidade</dt><dd>{selectedModality === "ONLINE" ? "On-line" : "Presencial"}</dd>
                  <dt className="font-semibold">Valor</dt><dd>{selectedService.isFree || !selectedService.priceCents ? "Gratuito" : formatBRL(selectedService.priceCents)}</dd>
                </dl>
                <p className="text-sm text-slate-600">O consultório vai analisar o pedido e combinar os detalhes pelo WhatsApp.</p>
                <Button onClick={handleBookingRequest} disabled={isLoading || holdRemainingMs === 0} isLoading={isLoading} className="w-full">
                  {clinicWhatsApp ? "Enviar solicitação e abrir WhatsApp" : "Enviar solicitação"}
                </Button>
                {!clinicWhatsApp && <p className="text-sm text-slate-600">O WhatsApp do consultório ainda não está configurado.</p>}
                <button type="button" className="block w-full text-center text-sm underline" onClick={() => setStep(3)}>Editar dados</button>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </main>

      {/* Barra Sticky Mobile no Polegar (Lei de Fitts — 02/18) */}
      {!isConfirmed && (step === 1 || step === 2) && (
        <div className="booking-mobile-actions sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-3 shadow-lg">
          {step === 1 && (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-slate-500 truncate">
                  {selectedService ? selectedService.name : "Selecione um serviço"}
                </p>
                {selectedService && (
                  <p className="text-sm font-bold text-[var(--primary)] tabular-nums">
                    {selectedService.isFree || selectedService.priceCents === 0
                      ? "Gratuito"
                      : formatBRL(selectedService.priceCents)}
                  </p>
                )}
              </div>
              <Button
                onClick={handleProceedToStep2}
                disabled={!selectedService}
                className="h-11 px-5 rounded-xl text-xs font-semibold shrink-0 gap-1.5"
              >
                <span>Continuar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-slate-500 truncate">
                  {selectedSlot
                    ? `${formatBookingDate(selectedDate)} às ${selectedSlot.formattedTime}`
                    : "Escolha um horário livre"}
                </p>
                {selectedService && (
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {selectedService.name}
                  </p>
                )}
              </div>
              <Button
                onClick={handleProceedToStep3}
                disabled={!selectedDate || !selectedSlot}
                isLoading={isLoading}
                className="h-11 px-5 rounded-xl text-xs font-semibold shrink-0 gap-1.5"
              >
                <span>Continuar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

        </div>
      )}

      {/* 4. Rodapé Oficial do MiniSite (espaço extra no mobile para não colidir com barra sticky) */}
      <SiteFooter
        clinicName={site?.clinicName}
        professionalName={profile?.displayName || profile?.fullName}
        crpCrm={profile?.crpCrm}
        rodapeConfig={sectionsConfig?.rodape}
        publishedLegalPageIds={publishedLegalPageIds}
        extraMobileBottomPadding
      />
    </div>
  );
}

export default function BookingPage() {
  return (
    <BookingPageTransition>
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center public-floral-background text-slate-500 text-xs">
            Carregando agendamento...
          </div>
        }
      >
        <BookingPageContent />
      </Suspense>
    </BookingPageTransition>
  );
}

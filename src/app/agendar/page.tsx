"use client";

import React, { Suspense, useEffect, useState, useRef, useTransition } from "react";
import Link from "next/link";
import { BookingPageTransition } from "@/components/minisite/booking-page-transition";
import { PublicFlowMotion } from "@/components/minisite/public-flow-motion";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { cn, formatBRL, formatDate } from "@/lib/utils";
import { getServicePortraits, orderSiteServices, type SiteSectionsConfig } from "@/lib/site-sections";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import serviceCardStyles from "../atendimentos.module.css";
import {
  formatCountdown,
  buildGoogleCalendarUrl,
  buildAppointmentIcsContent,
  downloadIcsFile,
} from "@/lib/ux-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { BookingHeader } from "@/components/booking/booking-header";
import { CHAMADA_FISIO, publicBrandName } from "@/lib/mariana-brand";
import { BookingStepper } from "@/components/booking/booking-stepper";
import { SiteFooter } from "@/components/minisite/site-footer";
import { PatientRegisterForm } from "@/components/auth/patient-register-form";
import {
  BookingDateTimePicker,
  Slot,
} from "@/components/booking/booking-date-time-picker";
import {
  Calendar,
  Clock,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Check,
  CreditCard,
  Loader2,
  ShieldCheck,
  Stethoscope,
  Video,
  MapPin,
  Sparkles,
  Heart,
  Brain,
  MessageSquare,
  Eye,
  EyeOff,
  User,
  Mail,
  Phone,
  Lock,
  AlertTriangle,
  QrCode,
  Copy,
  CalendarPlus,
  Download,
  FileText,
  Star,
  Store,
} from "pulsoicon-react";
import {
  PaymentProviderLogo,
  PixBadgeIcon,
} from "@/components/payments/payment-provider-logo";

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

function formatDateLong(dateStr: string): string {
  if (!dateStr) return "";
  try {
    const [year, month, day] = dateStr.split("-").map(Number);
    const d = new Date(year, month - 1, day, 12, 0, 0);
    return new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(d);
  } catch {
    return dateStr;
  }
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

interface PaymentOption {
  provider: "MERCADO_PAGO" | "PAGBANK" | "INFINITEPAY" | "IN_PERSON";
  name: string;
  isDefault: boolean;
  instructions?: string | null;
  isSandbox?: boolean;
}

interface ConfirmedPaymentData {
  id: string;
  amountCents: number;
  status: string;
  method: string;
  gatewayProvider?: string;
  gatewayPaymentId?: string;
  pixQrCode?: string | null;
  pixQrCodeBase64?: string | null;
  checkoutUrl?: string | null;
  instructions?: string | null;
}

function getProviderMeta(provider: string) {
  switch (provider) {
    case "MERCADO_PAGO":
      return {
        title: "Mercado Pago",
        desc: "Pagamento instantâneo via Pix ou Cartão de Crédito/Débito.",
        badge: "Online",
        badgeColor: "bg-sky-50 text-sky-700",
        icon: CreditCard,
        iconColor: "text-sky-600",
      };
    case "PAGBANK":
      return {
        title: "PagBank / PagSeguro",
        desc: "Pagamento seguro via Pix instantâneo ou Cartão pelo PagBank / PagSeguro.",
        badge: "Online",
        badgeColor: "bg-emerald-50 text-emerald-700",
        icon: CreditCard,
        iconColor: "text-emerald-600",
      };
    case "INFINITEPAY":
      return {
        title: "InfinitePay",
        desc: "Checkout rápido InfinitePay com Pix sem taxa e Cartão em até 12x.",
        badge: "Online",
        badgeColor: "bg-violet-50 text-violet-700",
        icon: CreditCard,
        iconColor: "text-violet-600",
      };
    case "IN_PERSON":
    default:
      return {
        title: "Pagamento Presencial no Consultório",
        desc: "Acerto realizado no início da consulta (Cartão, Dinheiro ou Pix).",
        badge: "Presencial",
        badgeColor: "bg-emerald-50 text-emerald-700",
        icon: MapPin,
        iconColor: "text-emerald-600",
      };
  }
}

function BookingPageContent() {
  const searchParams = useSearchParams();

  // Etapa do wizard: 1 = Serviço, 2 = Data e Horário, 3 = Identificação, 4 = Pagamento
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

  // Configurações de Gateways e Pagamento
  const [availableGateways, setAvailableGateways] = useState<PaymentOption[]>([]);
  const [selectedGateway, setSelectedGateway] = useState<string>("IN_PERSON");
  const [isPaymentUnavailable, setIsPaymentUnavailable] = useState(false);
  const [paymentOutageMessage, setPaymentOutageMessage] = useState<string | null>(null);
  const [confirmedPayment, setConfirmedPayment] = useState<ConfirmedPaymentData | null>(null);
  const [isRedirectingToCheckout, setIsRedirectingToCheckout] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<"ALL" | "PIX" | "CARD" | "IN_PERSON">("ALL");

  // Detecção de indisponibilidade geral de pagamentos para contingência
  const isPaidService = Boolean(selectedService && !selectedService.isFree && selectedService.priceCents > 0);
  const allPaymentsOffline = isPaidService && (isPaymentUnavailable || availableGateways.length === 0);

  // Sessão do paciente
  const [currentUser, setCurrentUser] = useState<{ id: string; fullName?: string; name?: string; email?: string } | null>(null);

  // Formulário de Identificação (Etapa 3)
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Estados de carregamento e feedback
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorNoticeRef = useRef<HTMLDivElement>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<{ confirmed: boolean; message: string } | null>(null);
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

    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.authenticated && data.user) {
          setCurrentUser(data.user);
        }
      })
      .catch(() => {});

    fetch("/api/payments/options")
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.options) && data.options.length > 0) {
          setAvailableGateways(data.options);
          const defaultGw = data.options.find((o: any) => o.isDefault) || data.options[0];
          if (defaultGw) {
            setSelectedGateway(defaultGw.provider);
          }
          setIsPaymentUnavailable(false);
          setPaymentOutageMessage(null);
        } else {
          setAvailableGateways([]);
          setSelectedGateway("");
          setIsPaymentUnavailable(true);
          setPaymentOutageMessage(
            data.message ||
              "Estamos com problemas no pagamento no momento. Entre em contato pelo WhatsApp do consultório para concluir seu agendamento."
          );
        }
      })
      .catch((err) => {
        console.error("Erro ao carregar opções de pagamento:", err);
        setAvailableGateways([]);
        setSelectedGateway("");
        setIsPaymentUnavailable(true);
        setPaymentOutageMessage(
          "Estamos com problemas no pagamento no momento. Entre em contato pelo WhatsApp do consultório para concluir seu agendamento."
        );
      });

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

      const expiresAtMs = Math.min(Date.parse(data?.expiresAt), Date.now() + 30 * 60 * 1000);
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

  // Login de Paciente Existente na Etapa 3
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Credenciais incorretas.");
        setIsLoading(false);
        return;
      }
      setCurrentUser(data.user);
      setIsLoading(false);
      setStep(4);
    } catch {
      setError("Erro de comunicação ao realizar login.");
      setIsLoading(false);
    }
  };

  // Logout para troca de conta
  const handleLogoutAccount = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setCurrentUser(null);
    }
  };

  // Confirmação final do agendamento (Etapa 4)
  const handleConfirmBooking = async () => {
    if (!currentUser || !holdToken) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/booking/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holdToken,
          modality: selectedModality,
          paymentMethod: selectedGateway === "IN_PERSON" ? "IN_PERSON" : selectedGateway,
          gatewayProvider: selectedGateway,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível concluir o agendamento.");
        setIsLoading(false);
        // Se a reserva expirou (410), permite voltar para a etapa 2
        if (res.status === 410) {
          setTimeout(() => {
            setStep(2);
          }, 2500);
        }
        return;
      }

      if (data.payment) {
        setConfirmedPayment(data.payment);
      }
      sessionStorage.removeItem("psi_booking_draft");
      setIsLoading(false);
      setBookingResult({
        confirmed: data.appointment?.status === "CONFIRMED",
        message: typeof data.message === "string" ? data.message : "Acompanhe o status em Minhas Consultas.",
      });

      // Se for pagamento online com checkout oficial, redireciona direto para o checkout!
      if (data.payment?.checkoutUrl && typeof window !== "undefined") {
        setIsRedirectingToCheckout(true);
        window.location.assign(data.payment.checkoutUrl);
      }
    } catch {
      setError("Erro ao finalizar o agendamento. Tente novamente.");
      setIsLoading(false);
    }
  };

  // Contato via WhatsApp em caso de dúvidas
  const handleWhatsAppInquiry = () => {
    const rawNumber = site?.whatsappNumber || "5511999999999";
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
        currentUser={
          currentUser
            ? {
                name: currentUser.fullName || currentUser.name || "Paciente",
                role: "PATIENT",
              }
            : null
        }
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
            <div className="text-center py-6 px-4 bg-white border border-slate-200/90 rounded-3xl shadow-sm space-y-6">
              <div className={cn("w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-xs", bookingResult.confirmed ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-700")}>
                {bookingResult.confirmed ? <CheckCircle2 className="w-9 h-9 stroke-[2.2]" /> : <Clock className="w-9 h-9" />}
              </div>

              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {bookingResult.confirmed ? "Consulta confirmada" : "Horário reservado"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
                  {bookingResult.message}
                </p>
              </div>

              {/* Card Resumo do Agendamento Concluído */}
              {selectedService && selectedSlot && (
                <div className="p-4 bg-slate-50/80 border border-slate-200/70 rounded-2xl text-left space-y-2.5 text-xs text-slate-700">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                    <span className="font-semibold text-slate-900">{selectedService.name}</span>
                    <span className="font-bold text-[var(--primary)]">
                      {selectedService.isFree || selectedService.priceCents === 0
                        ? "Gratuito"
                        : formatBRL(selectedService.priceCents)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-slate-600">
                    <Calendar className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <span>{formatDateLong(selectedDate)} às {selectedSlot.formattedTime}</span>
                  </div>

                  <div className="flex items-center gap-2 text-slate-600">
                    {selectedModality === "ONLINE" ? (
                      <>
                        <Video className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>Atendimento Online (Link disponível no Portal do Paciente)</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Atendimento Presencial no Consultório</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Informações de Pagamento (sem QR Code fake — direciona ao Checkout oficial) */}
              {confirmedPayment && (
                <div className="space-y-3">
                  {confirmedPayment.pixQrCode &&
                    !confirmedPayment.pixQrCode.includes("00000000000") &&
                    !confirmedPayment.checkoutUrl && (
                    <div className="p-4 sm:p-5 bg-amber-50/70 border border-amber-200/90 rounded-2xl text-left space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                          <QrCode className="w-4 h-4 text-amber-700" />
                          <span>Pagamento Instantâneo via Pix</span>
                        </div>
                        <span className="text-[10px] font-semibold bg-amber-200/70 text-amber-900 px-2 py-0.5 rounded-full">
                          Aguardando Pagamento
                        </span>
                      </div>

                      {confirmedPayment.pixQrCodeBase64 && (
                        <div className="flex justify-center py-2">
                          <img
                            src={
                              confirmedPayment.pixQrCodeBase64.startsWith("data:")
                                ? confirmedPayment.pixQrCodeBase64
                                : `data:image/png;base64,${confirmedPayment.pixQrCodeBase64}`
                            }
                            alt="QR Code Pix"
                            className="w-44 h-44 rounded-xl border border-amber-200 bg-white p-2 shadow-xs"
                          />
                        </div>
                      )}

                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Abra o app do seu banco, escolha <strong>Pix Copia e Cola</strong> e cole o código abaixo para pagar:
                      </p>

                      <div className="relative">
                        <input
                          readOnly
                          value={confirmedPayment.pixQrCode}
                          className="w-full text-[11px] font-mono bg-white border border-amber-300 rounded-xl px-3 py-2.5 pr-28 text-slate-800 focus:outline-none"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            if (confirmedPayment.pixQrCode) {
                              navigator.clipboard.writeText(confirmedPayment.pixQrCode);
                              setCopiedPix(true);
                              setTimeout(() => setCopiedPix(false), 3000);
                            }
                          }}
                          className="absolute right-1 top-1 h-8 text-[11px] px-3 rounded-lg shadow-xs"
                        >
                          {copiedPix ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-300" /> Copiado!
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" /> Copiar Pix
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}

                  {confirmedPayment.checkoutUrl && (
                    <div className="pt-1 space-y-2">
                      {isRedirectingToCheckout && (
                        <p className="text-xs font-medium text-slate-600 flex items-center justify-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
                          <span>Redirecionando para o checkout de pagamento...</span>
                        </p>
                      )}
                      <a
                        href={confirmedPayment.checkoutUrl}
                        className="w-full inline-flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wide text-white bg-[var(--button-bg,var(--primary))] hover:opacity-95 px-5 py-3.5 rounded-2xl shadow-xs transition-opacity"
                      >
                        Pagar <ArrowRight className="w-4 h-4" />
                      </a>
                    </div>
                  )}

                  {!confirmedPayment.checkoutUrl && (confirmedPayment as any).paymentError && (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-left space-y-2">
                      <p className="text-xs text-amber-900 leading-relaxed">
                        {(confirmedPayment as any).paymentError}
                      </p>
                      <a
                        href="/paciente/financeiro"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)] hover:underline"
                      >
                        Ir para Minhas Faturas <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  {!confirmedPayment.checkoutUrl && confirmedPayment.instructions && (
                    <div className="p-4 bg-slate-50 border border-slate-200/90 rounded-2xl text-left space-y-1">
                      <span className="text-xs font-bold text-slate-800 block">Instruções de Pagamento</span>
                      <p className="text-xs text-slate-600 leading-relaxed">{confirmedPayment.instructions}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Regra do Pico-Fim: Adicionar ao Calendário em 1 clique + Próximos Passos */}
              {selectedService && selectedSlot && (() => {
                const calTitle = `${selectedService.name} — ${publicBrandName(profile?.displayName) || publicBrandName(profile?.fullName) || publicBrandName(site?.clinicName) || CHAMADA_FISIO}`;
                const calLocation =
                  selectedModality === "ONLINE"
                    ? "Teleconsulta Online (link disponível no Portal do Paciente)"
                    : site?.address || "Consultório Presencial";
                const calDescription = `Consulta agendada via ${publicBrandName(site?.clinicName) || CHAMADA_FISIO}. Modalidade: ${
                  selectedModality === "ONLINE" ? "Online (Vídeo)" : "Presencial"
                }.`;
                const gcalUrl = buildGoogleCalendarUrl({
                  title: calTitle,
                  description: calDescription,
                  location: calLocation,
                  startAtIso: selectedSlot.startAt,
                  endAtIso: selectedSlot.endAt,
                });

                return (
                  <div className="space-y-3 text-left">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <a
                        href={gcalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="public-action inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors shadow-xs"
                      >
                        <CalendarPlus className="w-4 h-4 text-[var(--primary)] shrink-0" />
                        <span>Google Calendar</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const ics = buildAppointmentIcsContent({
                            title: calTitle,
                            description: calDescription,
                            location: calLocation,
                            startAtIso: selectedSlot.startAt,
                            endAtIso: selectedSlot.endAt,
                          });
                          downloadIcsFile(`consulta-${selectedDate}.ics`, ics);
                        }}
                        className="public-action inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors shadow-xs cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-[var(--primary)] shrink-0" />
                        <span>Apple / Outlook (.ics)</span>
                      </button>
                    </div>

                    <div className="p-4 rounded-2xl bg-[var(--primary)]/[0.04] border border-[var(--primary)]/20 space-y-2">
                      <span className="text-xs font-bold text-slate-900 block">
                        O que fazer agora
                      </span>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {selectedModality === "ONLINE"
                          ? "O link privativo da sala de vídeo ficará disponível em Minhas Consultas antes do início da sessão."
                          : site?.address
                          ? `Atendimento presencial em: ${site.address}. Chegue com alguns minutos de antecedência.`
                          : "Confira o endereço e orientações completas no Portal do Paciente."}
                      </p>
                      <Link
                        href="/paciente/anamnese"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline pt-0.5"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>Adiantar Ficha de Anamnese antes da sessão</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </Link>
                    </div>
                  </div>
                );
              })()}

              {/* Ações Finais */}
              <div className="space-y-2.5 pt-2">
                <Link href="/paciente" className="block w-full">
                  <Button className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs">
                    Ir para Minhas Consultas
                  </Button>
                </Link>

                <Link href="/" transitionTypes={["booking-back"]} className="block w-full">
                  <Button variant="outline" className="w-full h-12 rounded-xl text-sm font-semibold border-slate-200">
                    Voltar ao Início
                  </Button>
                </Link>
              </div>
            </div>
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
            /* ================= ETAPA 3: IDENTIFICAÇÃO ================= */
            !selectedService || !selectedSlot ? (
              <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-center space-y-4 shadow-xs">
                <p className="text-sm text-slate-600">Por favor, selecione primeiro um serviço e um horário.</p>
                <Button onClick={() => setStep(1)} className="rounded-xl text-xs font-semibold">
                  Selecionar Serviço
                </Button>
              </div>
            ) : (
            <div className="space-y-6">
              <div className="text-center space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Identificação
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Acesse sua conta para concluir o agendamento.
                </p>
              </div>

              {/* Pill Informativa da Consulta em Andamento */}
              <div className="p-3 bg-slate-50/90 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2 text-xs text-slate-700">
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span className="truncate">
                    <strong>{selectedService.name}</strong> • {formatBookingDate(selectedDate)} às {selectedSlot.formattedTime}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="public-action text-[var(--primary)] font-semibold hover:underline shrink-0"
                >
                  Alterar
                </button>
              </div>

              {/* Caso o Paciente Já Esteja Logado */}
              {currentUser ? (
                <div className="bg-white border border-emerald-200/90 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex items-center gap-2.5 text-emerald-700 font-semibold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>Identificado com sucesso</span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 bg-slate-50/70 p-3 rounded-xl border border-slate-200/60">
                    <p className="break-words">
                      Paciente: <strong className="text-slate-900 font-semibold">{currentUser.fullName || currentUser.name}</strong>
                    </p>
                    <p className="break-all">
                      E-mail: <strong className="text-slate-900 font-semibold">{currentUser.email}</strong>
                    </p>
                  </div>

                  <Button
                    onClick={() => setStep(4)}
                    className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs gap-2"
                  >
                    <span>Continuar para Pagamento</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>

                  <button
                    type="button"
                    onClick={handleLogoutAccount}
                    className="public-action text-slate-500 hover:text-slate-800 underline text-center w-full block pt-1"
                  >
                    Não é você? Trocar de conta
                  </button>
                </div>
              ) : (
                /* Formulário Alternável: Já sou paciente vs Novo paciente */
                <div data-flow-reveal className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  {/* Segmented Control */}
                  <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("login");
                        setError(null);
                      }}
                      className={`public-action py-2 px-2.5 rounded-lg font-semibold transition-all cursor-pointer ${
                        authMode === "login"
                          ? "bg-white text-slate-900 shadow-xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Já sou paciente
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("register");
                        setError(null);
                      }}
                      className={`public-action py-2 px-2.5 rounded-lg font-semibold transition-all cursor-pointer ${
                        authMode === "register"
                          ? "bg-white text-slate-900 shadow-xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Novo paciente
                    </button>
                  </div>

                  {/* 7.1 Login: Já sou paciente */}
                  {authMode === "login" ? (
                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          E-mail *
                        </label>
                        <div className="relative">
                          <Input
                            type="email"
                            required
                            placeholder="seu@email.com"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            className="h-11 rounded-xl text-xs pl-9"
                          />
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Senha *
                        </label>
                        <div className="relative">
                          <Input
                            type={showLoginPassword ? "text" : "password"}
                            required
                            placeholder="Sua senha de acesso"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            className="h-11 rounded-xl text-xs pl-9 pr-10"
                          />
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                            className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 p-1"
                            aria-label={showLoginPassword ? "Ocultar senha" : "Ver senha"}
                          >
                            {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="rounded accent-[var(--primary)]"
                          />
                          <span>Lembrar de mim</span>
                        </label>

                        <Link
                          href="/recuperar-senha"
                          target="_blank"
                          className="text-[var(--primary)] font-semibold hover:underline"
                        >
                          Esqueci minha senha
                        </Link>
                      </div>

                      <Button
                        type="submit"
                        isLoading={isLoading}
                        className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs mt-2"
                      >
                        Entrar e Continuar
                      </Button>
                    </form>
                  ) : (
                    /* 7.2 Cadastro: Novo paciente (compartilhado com /cadastro e /login) */
                    <PatientRegisterForm
                      onSuccess={(user) => {
                        setCurrentUser(user);
                        setStep(4);
                      }}
                      submitLabel="Criar Conta e Continuar"
                    />
                  )}
                </div>
              )}
            </div>
            )
          ) : step === 4 ? (
            /* ================= ETAPA 4: PAGAMENTO E CONCLUSÃO ================= */
            !selectedService || !selectedSlot ? (
              <div className="bg-white border border-slate-200/90 rounded-2xl p-6 text-center space-y-4 shadow-xs">
                <p className="text-sm text-slate-600">Por favor, selecione primeiro um serviço e um horário.</p>
                <Button onClick={() => setStep(1)} className="rounded-xl text-xs font-semibold">
                  Selecionar Serviço
                </Button>
              </div>
            ) : (
            <div className="space-y-6">
              <div className="text-center space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Pagamento e Conclusão
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Revise os dados do agendamento, escolha a forma de pagamento e finalize.
                </p>
              </div>

              {/* Card Resumo do Agendamento */}
              <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                  Resumo do Agendamento
                </span>

                <div className="space-y-2.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Atendimento:</span>
                    <span className="font-semibold text-slate-900">{selectedService.name}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Data e Horário:</span>
                    <span className="font-semibold text-slate-900 capitalize">
                      {formatDateLong(selectedDate)} às {selectedSlot.formattedTime}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Duração:</span>
                    <span className="font-medium text-slate-900">{selectedService.durationMinutes} minutos</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Formato:</span>
                    <span className="font-medium text-slate-900">
                      {selectedModality === "ONLINE" ? "Online (Vídeo)" : "Presencial (Consultório)"}
                    </span>
                  </div>

                  {currentUser && (
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="text-slate-500">Paciente:</span>
                      <span className="font-semibold text-slate-900 truncate max-w-[200px]">
                        {currentUser.fullName || currentUser.name}
                      </span>
                    </div>
                  )}
                </div>

                {/* Valor Total */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700">Valor da Sessão:</span>
                  <span className="text-lg font-bold text-[var(--primary)]">
                    {selectedService.isFree || selectedService.priceCents === 0
                      ? "Gratuito"
                      : formatBRL(selectedService.priceCents)}
                  </span>
                </div>
              </div>

              {/* Formas de Pagamento Habilitadas */}
              {selectedService.isFree || selectedService.priceCents === 0 ? (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl flex items-center gap-3 text-xs text-emerald-800">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>
                    Este atendimento é <strong>100% gratuito</strong>. Nenhuma cobrança financeira será realizada.
                  </span>
                </div>
              ) : isPaymentUnavailable || availableGateways.length === 0 ? (
                <div className="p-5 sm:p-6 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <h2 className="text-sm font-bold text-slate-900">
                        Estamos com problemas no pagamento no momento
                      </h2>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {paymentOutageMessage ||
                          "No momento, todas as formas de pagamento automatizadas e presenciais estão temporariamente indisponíveis em nosso sistema. Por favor, entre em contato pelo WhatsApp do consultório para concluir seu agendamento."}
                      </p>
                    </div>
                  </div>

                  {(() => {
                    const cleanPhone = (site?.whatsappNumber || "").replace(/\D/g, "");
                    const targetPhone = cleanPhone.startsWith("55") ? cleanPhone : `55${cleanPhone}`;
                    const whatsappMsg = `Olá! Gostaria de agendar ${selectedService.name} para ${formatDateLong(selectedDate)} às ${selectedSlot.formattedTime}. O sistema indicou manutenção temporária nos pagamentos, então gostaria de concluir por aqui!`;
                    const whatsappUrl = cleanPhone ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(whatsappMsg)}` : null;

                    return whatsappUrl ? (
                      <div className="pt-1">
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
                        >
                          <MessageSquare className="w-4 h-4 shrink-0" />
                          <span>Entre em contato no WhatsApp</span>
                        </a>
                      </div>
                    ) : null;
                  })()}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Forma de Pagamento
                    </h2>

                    {/* Filtro por Método: Pix | Cartão | Presencial */}
                    <div className="flex max-w-full flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-xl text-[11px] font-semibold text-slate-600 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setPaymentFilter("ALL")}
                        className={cn(
                          "public-action px-2.5 py-1 rounded-lg transition-all",
                          paymentFilter === "ALL" ? "bg-white text-slate-900 shadow-2xs font-bold" : "hover:text-slate-900"
                        )}
                      >
                        Todas
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentFilter("PIX");
                          const onlineGw = availableGateways.find((g) => g.provider !== "IN_PERSON");
                          if (onlineGw) setSelectedGateway(onlineGw.provider);
                        }}
                        className={cn(
                          "public-action px-2 py-1 rounded-lg transition-all flex items-center gap-1",
                          paymentFilter === "PIX" ? "bg-white text-emerald-700 shadow-2xs font-bold" : "hover:text-slate-900"
                        )}
                      >
                        <PixBadgeIcon className="w-3 h-3" />
                        <span>Pix</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentFilter("CARD");
                          const onlineGw = availableGateways.find((g) => g.provider !== "IN_PERSON");
                          if (onlineGw) setSelectedGateway(onlineGw.provider);
                        }}
                        className={cn(
                          "public-action px-2 py-1 rounded-lg transition-all flex items-center gap-1",
                          paymentFilter === "CARD" ? "bg-white text-indigo-700 shadow-2xs font-bold" : "hover:text-slate-900"
                        )}
                      >
                        <CreditCard className="w-3 h-3" />
                        <span>Cartão</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentFilter("IN_PERSON");
                          const inPersonGw = availableGateways.find((g) => g.provider === "IN_PERSON");
                          if (inPersonGw) setSelectedGateway("IN_PERSON");
                        }}
                        className={cn(
                          "public-action px-2 py-1 rounded-lg transition-all flex items-center gap-1",
                          paymentFilter === "IN_PERSON" ? "bg-white text-slate-900 shadow-2xs font-bold" : "hover:text-slate-900"
                        )}
                      >
                        <Store className="w-3 h-3" />
                        <span>Consultório</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {availableGateways
                      .filter((gw) => gw.provider !== ("ASAAS" as any) && gw.provider !== ("PIX_DIRECT" as any))
                      .filter((gw) => {
                        if (paymentFilter === "ALL") return true;
                        if (paymentFilter === "PIX") return gw.provider !== "IN_PERSON";
                        if (paymentFilter === "CARD") return gw.provider !== "IN_PERSON";
                        if (paymentFilter === "IN_PERSON") return gw.provider === "IN_PERSON";
                        return true;
                      })
                      .map((gw) => {
                        const isSelected = selectedGateway === gw.provider;
                        const meta = getProviderMeta(gw.provider);

                        return (
                          <div
                            key={gw.provider}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedGateway(gw.provider)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedGateway(gw.provider);
                              }
                            }}
                            className={`p-4 rounded-2xl border transition-all cursor-pointer select-none flex items-center justify-between gap-3.5 ${
                              isSelected
                                ? "border-[var(--primary)] bg-[var(--primary)]/[0.04] shadow-xs ring-1 ring-[var(--primary)]"
                                : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              {/* Radio Seleção */}
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                  isSelected
                                    ? "bg-[var(--primary)] text-white"
                                    : "border-2 border-slate-300 bg-white"
                                }`}
                              >
                                {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                              </div>

                              {/* Logo Original da Marca */}
                              <PaymentProviderLogo provider={gw.provider} variant="icon" />

                              {/* Informações e Badges Oficiais */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-slate-900">
                                    {gw.name || meta.title}
                                  </span>
                                  {gw.isSandbox && (
                                    <span className="text-[9px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.2 rounded-md">
                                      Sandbox
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                  {gw.instructions || meta.desc}
                                </p>

                                {/* Badges oficiais com ícones */}
                                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                  {gw.provider !== "IN_PERSON" ? (
                                    <>
                                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                                        <PixBadgeIcon className="w-3 h-3" />
                                        Pix Instantâneo
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md">
                                        <CreditCard className="w-3 h-3 text-slate-500" />
                                        Cartão de Crédito
                                      </span>
                                      {gw.provider === "INFINITEPAY" && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded-md">
                                          Apple Pay & G Pay
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                                      <Store className="w-3 h-3" />
                                      Acerto no Consultório
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {gw.isDefault && (
                              <span className="text-[10px] font-bold text-[var(--primary)] bg-[var(--primary)]/10 px-2 py-0.5 rounded-full shrink-0">
                                Padrão
                              </span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Botão de Confirmação Final */}
              <div className="space-y-3 pt-2">
                <Button
                  onClick={handleConfirmBooking}
                  disabled={
                    !currentUser ||
                    (!selectedService.isFree &&
                      selectedService.priceCents > 0 &&
                      (isPaymentUnavailable || availableGateways.length === 0))
                  }
                  isLoading={isLoading}
                  className="w-full h-12 rounded-xl text-sm font-semibold shadow-xs"
                >
                  Confirmar Agendamento
                </Button>

                {!selectedService.isFree &&
                  selectedService.priceCents > 0 &&
                  (isPaymentUnavailable || availableGateways.length === 0) && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 text-center font-medium">
                      O agendamento online está temporariamente pausado pois os meios de pagamento estão em manutenção. Entre em contato via WhatsApp.
                    </p>
                  )}

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Ambiente seguro com criptografia de ponta a ponta</span>
                </div>
              </div>
            </div>
            )
          ) : null}
        </div>
      </main>

      {/* Barra Sticky Mobile no Polegar (Lei de Fitts — 02/18) */}
      {!isConfirmed && (step === 1 || step === 2 || step === 4) && (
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

          {step === 4 && selectedService && (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-slate-500 truncate">Total da sessão</p>
                <p className="text-sm font-bold text-[var(--primary)] tabular-nums">
                  {selectedService.isFree || selectedService.priceCents === 0
                    ? "Gratuito"
                    : formatBRL(selectedService.priceCents)}
                </p>
              </div>
              <Button
                onClick={handleConfirmBooking}
                disabled={
                  !currentUser ||
                  holdRemainingMs === 0 ||
                  (!selectedService.isFree &&
                    selectedService.priceCents > 0 &&
                    (isPaymentUnavailable || availableGateways.length === 0))
                }
                isLoading={isLoading}
                className="h-11 px-5 rounded-xl text-xs font-semibold shrink-0"
              >
                Confirmar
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

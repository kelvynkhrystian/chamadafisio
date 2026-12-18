"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { AppointmentList, describeAgendaStatus, describeAppointmentPayment } from "@/components/admin/appointment-list";
import { AdminPatientRegistrationForm, type RegisteredPatient } from "@/components/admin/patient-registration-form";
import { buildWhatsAppLink } from "@/lib/phone-utils";
import { isAppointmentPaymentOutstanding } from "@/lib/appointment-payment";
import { animateTabContent } from "@/lib/animation/gsap";
import {
  cn,
  formatTime,
  formatDate,
  getDayOfWeekName,
  formatAppointmentStatus,
  formatModality,
  toLocalDateString,
  zonedTimeToUtc,
  formatBRL,
  resolveMeetingEntryHref,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { StepProgress } from "@/components/ui/step-progress";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import {
  BookingDateTimePicker,
  type Slot,
} from "@/components/booking/booking-date-time-picker";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Video,
  Clock,
  User,
  UserPlus,
  AlertTriangle,
  CheckCircle,
  XCircle,
  FileText,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  History,
  LayoutGrid,
  ListFilter,
  Check,
  Filter,
  ArrowLeft,
  ArrowRight,
  Trash2,
  MapPin,
  Sparkles,
  CreditCard,
} from "pulsoicon-react";

interface RescheduleHistoryItem {
  id: string;
  createdAt: string;
  previousStartAt: string | null;
  previousEndAt: string | null;
  newStartAt: string | null;
  newEndAt: string | null;
  reason: string | null;
}

interface AvailableSlotOption {
  startAt: string;
  endAt: string;
  formattedTime: string;
  available: boolean;
  reason?: string;
}

interface AppointmentItem {
  id: string;
  patientId: string;
  serviceId: string;
  startAt: string;
  endAt: string;
  createdAt: string;
  modality: "PRESENTIAL" | "ONLINE" | "BOTH";
  status: "PENDING_CONFIRMATION" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "LATE_CANCELLED" | "NO_SHOW";
  isAdminOverride: boolean;
  publicRequest?: boolean;
  meetingUrlSnapshot?: string | null;
  guestMeetingPath?: string | null;
  rescheduleHistory?: RescheduleHistoryItem[];
  establishment?: {
    name: string;
    address: string | null;
    professionalName: string;
  };
  patient: {
    fullName: string;
    phone: string;
    email: string | null;
  };
  service: {
    name: string;
    durationMinutes: number;
    priceCents: number;
  };
  payment?: {
    id: string;
    status: string;
    amountCents: number;
    method: string;
  } | null;
}

interface ServiceOption {
  id: string;
  name: string;
  durationMinutes: number;
  modality: "PRESENTIAL" | "ONLINE" | "BOTH";
  priceCents: number;
}

interface PatientOption {
  id: string;
  fullName: string;
}

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const AGENDA_VIEWS = [
  { value: "day", label: "Dia" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "list", label: "Lista" },
] as const;

type AgendaView = (typeof AGENDA_VIEWS)[number]["value"];

const WEEKDAY_INITIALS = ["D", "S", "T", "Q", "Q", "S", "S"];
const WEEKDAY_FULL_NAMES = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const HOURS = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
  "19:00",
];

function calendarDateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function AdminAgendaPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [clinicTimezone, setClinicTimezone] = useState<string>("America/Sao_Paulo");

  // Segunda-feira da semana ativa
  const [currentWeekStart, setCurrentWeekStart] = useState<Date>(() => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    return monday;
  });

  // Dia selecionado para a visualização diária
  const [selectedDayDate, setSelectedDayDate] = useState<Date>(() => new Date());

  const [miniCalMonth, setMiniCalMonth] = useState<Date>(() => new Date());
  const [calendarDays, setCalendarDays] = useState<{ range: string; days: Set<string> } | null>(null);
  const [calendarLoadError, setCalendarLoadError] = useState<string | null>(null);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const refreshCalendar = () => setCalendarRevision((revision) => revision + 1);

  const [viewMode, setViewMode] = useState<AgendaView>("week");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const hasUserSelectedViewRef = useRef(false);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const calendarContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.innerWidth < 768 &&
      !hasUserSelectedViewRef.current
    ) {
      setViewMode("day");
    }
  }, []);

  useEffect(() => {
    animateTabContent(calendarContainerRef.current);
  }, [viewMode]);

  // Fluxo de agendamento no painel
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2 | 3 | 4>(1);
  const [patientMode, setPatientMode] = useState<"existing" | "new" | null>(null);
  const [isRegisteringPatient, setIsRegisteringPatient] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentModality, setAppointmentModality] = useState<"PRESENTIAL" | "ONLINE" | "BOTH">("ONLINE");
  const [createSlots, setCreateSlots] = useState<Slot[]>([]);
  const [selectedCreateSlot, setSelectedCreateSlot] = useState<Slot | null>(null);
  const [isLoadingCreateSlots, setIsLoadingCreateSlots] = useState(false);
  const [createSlotError, setCreateSlotError] = useState<string | null>(null);
  const [createAutoNotice, setCreateAutoNotice] = useState<string | null>(null);
  const [isFreeOneOff, setIsFreeOneOff] = useState(false);
  const [paymentStatusChoice, setPaymentStatusChoice] = useState<"PENDING" | "PAID" | "WAITING" | "FREE">("PENDING");
  const [paymentMethodChoice, setPaymentMethodChoice] = useState<string>("IN_PERSON");
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isModalOpen) {
      setCreateStep(1);
      setPatientMode(null);
        setSelectedPatientId("");
      setSelectedServiceId("");
      setModalError(null);
      setSelectedCreateSlot(null);
      setCreateSlotError(null);
      setCreateAutoNotice(null);
      setPaymentStatusChoice("PENDING");
      setPaymentMethodChoice("IN_PERSON");
      setIsFreeOneOff(false);
    }
  }, [isModalOpen]);

  // Abertura automática ao clicar no botão da barra lateral ou via URL ?novo=true
  useEffect(() => {
    const checkUrlParam = () => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("novo") === "true" || params.get("novo") === "1") {
          setIsModalOpen(true);
          const url = new URL(window.location.href);
          url.searchParams.delete("novo");
          window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
        }
      }
    };

    checkUrlParam();

    const handleOpenModal = () => {
      setIsModalOpen(true);
    };

    window.addEventListener("psi:open-new-appointment", handleOpenModal);
    return () => {
      window.removeEventListener("psi:open-new-appointment", handleOpenModal);
    };
  }, []);

  // Modal Detalhes e Ações no Agendamento
  const [selectedAppt, setSelectedAppt] = useState<AppointmentItem | null>(null);
  const [statusActionError, setStatusActionError] = useState<string | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const statusMutationInProgress = useRef(false);
  const [agendaFeedback, setAgendaFeedback] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeletingAppt, setIsDeletingAppt] = useState(false);

  // Fluxo de Remarcação dentro de Detalhes da Consulta
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState<AvailableSlotOption[]>([]);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] = useState<AvailableSlotOption | null>(null);
  const [isLoadingRescheduleSlots, setIsLoadingRescheduleSlots] = useState(false);
  const [isSubmittingReschedule, setIsSubmittingReschedule] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [rescheduleSuccessBanner, setRescheduleSuccessBanner] = useState<string | null>(null);

  const rangeStart = viewMode === "month"
    ? new Date(miniCalMonth.getFullYear(), miniCalMonth.getMonth(), 1)
    : currentWeekStart;
  const rangeEnd = viewMode === "month"
    ? new Date(miniCalMonth.getFullYear(), miniCalMonth.getMonth() + 1, 1)
    : new Date(currentWeekStart.getFullYear(), currentWeekStart.getMonth(), currentWeekStart.getDate() + 7);
  const startDate = zonedTimeToUtc(calendarDateKey(rangeStart), "00:00", clinicTimezone).toISOString();
  const endDate = new Date(zonedTimeToUtc(calendarDateKey(rangeEnd), "00:00", clinicTimezone).getTime() - 1).toISOString();
  const appointmentsRequest = useRef<AbortController | null>(null);

  const fetchAppointments = useCallback(() => {
    appointmentsRequest.current?.abort();
    const controller = new AbortController();
    appointmentsRequest.current = controller;
    setIsLoading(true);

    const params = new URLSearchParams({ startDate, endDate });
    fetch(`/api/appointments?${params}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (!controller.signal.aborted) setAppointments(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setAppointments([]);
          console.error(error);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
  }, [startDate, endDate]);

  useEffect(() => {
    fetchAppointments();
    return () => appointmentsRequest.current?.abort();
  }, [fetchAppointments]);

  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => setServices(Array.isArray(d) ? d : []));

    fetch("/api/patients")
      .then((r) => r.json())
      .then((d) => setPatients(Array.isArray(d) ? d : []));

    fetch("/api/admin/services/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.timezone) {
          setClinicTimezone(d.timezone);
        }
      })
      .catch(() => {});
  }, []);

  const navigatePeriod = (direction: -1 | 1) => {
    if (viewMode === "month") {
      const next = new Date(miniCalMonth.getFullYear(), miniCalMonth.getMonth() + direction, 1);
      setMiniCalMonth(next);
      handleSelectMiniCalDay(next);
      return;
    }

    if (viewMode === "day") {
      const next = new Date(selectedDayDate);
      next.setDate(next.getDate() + direction);
      handleSelectMiniCalDay(next);
      return;
    }

    const next = new Date(currentWeekStart);
    next.setDate(next.getDate() + direction * 7);
    setCurrentWeekStart(next);
  };

  const handleToday = () => {
    const today = new Date();
    setSelectedDayDate(today);
    setMiniCalMonth(today);

    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(new Date().setDate(diff));
    monday.setHours(0, 0, 0, 0);
    setCurrentWeekStart(monday);
  };

  // Navegação no Mini Calendário lateral
  const handleSelectMiniCalDay = (dayDate: Date) => {
    setSelectedDayDate(dayDate);

    // Ajusta a semana correspondente
    const day = dayDate.getDay();
    const diff = dayDate.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(dayDate);
    monday.setDate(diff);
    monday.setHours(0, 0, 0, 0);
    setCurrentWeekStart(monday);
  };

  const handleMiniCalPrevMonth = () => {
    const prev = new Date(miniCalMonth.getFullYear(), miniCalMonth.getMonth() - 1, 1);
    setMiniCalMonth(prev);
  };

  const handleMiniCalNextMonth = () => {
    const next = new Date(miniCalMonth.getFullYear(), miniCalMonth.getMonth() + 1, 1);
    setMiniCalMonth(next);
  };

  const loadCreateSlots = useCallback(
    async (dateStr: string, serviceId: string, autoAdvance = false) => {
      if (!dateStr || !serviceId) {
        setCreateSlots([]);
        return;
      }

      setIsLoadingCreateSlots(true);
      setCreateSlotError(null);
      setSelectedCreateSlot(null);
      if (!autoAdvance) setCreateAutoNotice(null);

      const fetchOneDay = async (d: string): Promise<Slot[]> => {
        const res = await fetch(
          `/api/availability/slots?date=${encodeURIComponent(d)}&serviceId=${encodeURIComponent(
            serviceId
          )}&forAdmin=true`
        );
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Não foi possível carregar os horários disponíveis.");
        }
        return Array.isArray(data) ? data : [];
      };

      try {
        const firstSlots = await fetchOneDay(dateStr);
        if (!firstSlots.some((s) => s.available) && autoAdvance) {
          const [y, m, d] = dateStr.split("-").map(Number);
          const base = new Date(y, m - 1, d, 12, 0, 0);
          for (let offset = 1; offset <= 14; offset++) {
            const candidate = new Date(base);
            candidate.setDate(candidate.getDate() + offset);
            const candidateStr = toLocalDateString(candidate, clinicTimezone);
            const candidateSlots = await fetchOneDay(candidateStr);
            if (candidateSlots.some((s) => s.available)) {
              setAppointmentDate(candidateStr);
              setCreateSlots(candidateSlots);
              setCreateAutoNotice(
                `Exibindo o próximo dia com horários livres (${candidateStr.split("-").reverse().join("/")}).`
              );
              return;
            }
          }
        }
        setCreateSlots(firstSlots);
      } catch (err: unknown) {
        setCreateSlots([]);
        setCreateSlotError(
          err instanceof Error ? err.message : "Erro de comunicação ao buscar horários disponíveis."
        );
      } finally {
        setIsLoadingCreateSlots(false);
      }
    },
    [clinicTimezone]
  );

  const continueWithNewPatient = (patient: RegisteredPatient) => {
    setPatients((current) => [
      ...current.filter(({ id }) => id !== patient.id),
      { id: patient.id, fullName: patient.fullName },
    ]);
    setSelectedPatientId(patient.id);
    setPatientMode("existing");
    setModalError(null);
    setCreateStep(2);
  };

  // Criação de agendamento manual (respeitando estritamente os horários disponíveis)
  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createStep !== 4 || isSubmitting) return;
    setModalError(null);
    setIsSubmitting(true);

    if (!selectedPatientId || !selectedServiceId || !selectedCreateSlot) {
      setModalError("Selecione paciente, serviço, data e um horário disponível.");
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedPatientId,
          serviceId: selectedServiceId,
          startAt: selectedCreateSlot.startAt,
          endAt: selectedCreateSlot.endAt,
          modality: appointmentModality,
          status: "CONFIRMED",
          isFreeOneOff: paymentStatusChoice === "FREE",
          paymentStatusChoice,
          paymentMethod: paymentMethodChoice,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Não foi possível criar o agendamento.");
        if (res.status === 409) {
          setSelectedCreateSlot(null);
          setCreateStep(3);
          if (appointmentDate && selectedServiceId) {
            loadCreateSlots(appointmentDate, selectedServiceId, false);
          }
        }
        setIsSubmitting(false);
        return;
      }

      setIsModalOpen(false);
      setIsSubmitting(false);
      setAgendaFeedback("Agendamento criado com sucesso.");
      openAppointmentDetails(data);
      fetchAppointments();
      refreshCalendar();
    } catch {
      setModalError("Erro de comunicação com o servidor.");
      setIsSubmitting(false);
    }
  };

  const updateAppointmentStatus = async (
    appointment: AppointmentItem,
    targetStatus: AppointmentItem["status"],
    reason?: string,
    refundAction?: string,
    inline = false
  ) => {
    if (statusMutationInProgress.current) return;
    statusMutationInProgress.current = true;
    setStatusUpdatingId(appointment.id);
    setStatusActionError(null);
    const showError = inline ? toast.error : setStatusActionError;
    try {
      if (inline && targetStatus === "CANCELLED") {
        const accepted = await confirm({
          title: appointment.publicRequest && appointment.status === "PENDING_CONFIRMATION" ? "Recusar solicitação?" : "Cancelar consulta?",
          description: appointment.publicRequest ? "O horário será liberado. Você pode avisar a pessoa pelo WhatsApp." : "Se houver cobrança pendente, ela será cancelada.",
          confirmLabel: appointment.publicRequest && appointment.status === "PENDING_CONFIRMATION" ? "Recusar solicitação" : "Cancelar consulta",
          cancelLabel: "Manter consulta",
          variant: "danger",
        });
        if (!accepted) return;
      }
      const res = await fetch("/api/appointments/" + appointment.id + "/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus, reason, refundAction }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showError(data?.error || "Não foi possível atualizar o status da consulta.");
        if (res.status === 409) fetchAppointments();
        return;
      }
      if (inline) {
        toast.success("Status da consulta atualizado.");
      } else {
        setSelectedAppt(null);
        setIsRescheduling(false);
      }
      fetchAppointments();
      refreshCalendar();
    } catch {
      showError("Erro de comunicação ao atualizar o status da consulta.");
    } finally {
      statusMutationInProgress.current = false;
      setStatusUpdatingId(null);
    }
  };

  const [checkout, setCheckout] = useState<{ appointmentId: string; url: string } | null>(null);
  const [generatingCheckout, setGeneratingCheckout] = useState(false);

  const generateCheckout = async (appointment: AppointmentItem) => {
    setGeneratingCheckout(true);
    setStatusActionError(null);
    try {
      const response = await fetch(`/api/payments/${appointment.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forAppointment: true }),
      });
      const data = await response.json();
      if (!response.ok || !data.payment?.checkoutUrl) {
        throw new Error(data.error || "O meio de pagamento não retornou um link de checkout.");
      }
      setCheckout({ appointmentId: appointment.id, url: data.payment.checkoutUrl });
      void fetchAppointments();
    } catch (error) {
      setStatusActionError(error instanceof Error ? error.message : "Não foi possível gerar o link.");
    } finally {
      setGeneratingCheckout(false);
    }
  };

  const handleUpdateStatus = (targetStatus: AppointmentItem["status"], reason?: string, refundAction?: string) => {
    if (selectedAppt) void updateAppointmentStatus(selectedAppt, targetStatus, reason, refundAction);
  };

  const openAppointmentDetails = (appt: AppointmentItem) => {
    setSelectedAppt(appt);
    setIsRescheduling(false);
    setIsConfirmingDelete(false);
    setIsDeletingAppt(false);
    setStatusActionError(null);
    setRescheduleError(null);
    setRescheduleSuccessBanner(null);
    setSelectedRescheduleSlot(null);
    setRescheduleSlots([]);
  };

  const handleDeleteAppointment = async () => {
    if (!selectedAppt || isDeletingAppt) return;
    setIsDeletingAppt(true);
    setStatusActionError(null);

    try {
      const res = await fetch(`/api/appointments/${selectedAppt.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.error || "Não foi possível apagar o agendamento.";
        setStatusActionError(msg);
        toast.error(msg);
        return;
      }

      const deletedId = selectedAppt.id;
      setAppointments((prev) => prev.filter((item) => item.id !== deletedId));
      setSelectedAppt(null);
      setIsConfirmingDelete(false);
      setIsRescheduling(false);
      const okMsg = data?.message || "Agendamento apagado com sucesso.";
      setAgendaFeedback(okMsg);
      toast.success(okMsg);
      fetchAppointments();
      refreshCalendar();
    } catch {
      const msg = "Erro de comunicação ao apagar o agendamento.";
      setStatusActionError(msg);
      toast.error(msg);
    } finally {
      setIsDeletingAppt(false);
    }
  };

  const loadRescheduleSlots = async (
    dateStr: string,
    serviceId: string,
    appointmentId: string
  ) => {
    if (!dateStr) {
      setRescheduleSlots([]);
      return;
    }
    setIsLoadingRescheduleSlots(true);
    setRescheduleError(null);
    setSelectedRescheduleSlot(null);

    try {
      const res = await fetch(
        `/api/availability/slots?date=${encodeURIComponent(dateStr)}&serviceId=${encodeURIComponent(
          serviceId
        )}&excludeAppointmentId=${encodeURIComponent(appointmentId)}&forAdmin=true`
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setRescheduleSlots([]);
        setRescheduleError(
          data?.error || "Não foi possível carregar os horários disponíveis para esta data."
        );
      } else {
        setRescheduleSlots(Array.isArray(data) ? data : []);
      }
    } catch {
      setRescheduleSlots([]);
      setRescheduleError("Erro de comunicação ao buscar horários disponíveis.");
    } finally {
      setIsLoadingRescheduleSlots(false);
    }
  };

  const handleStartReschedule = () => {
    if (!selectedAppt) return;
    const todayStr = toLocalDateString(new Date());
    const currentApptDateStr = toLocalDateString(selectedAppt.startAt);
    const initialDate = currentApptDateStr >= todayStr ? currentApptDateStr : todayStr;

    setIsRescheduling(true);
    setIsConfirmingDelete(false);
    setStatusActionError(null);
    setRescheduleSuccessBanner(null);
    setRescheduleError(null);
    setRescheduleDate(initialDate);
    loadRescheduleSlots(initialDate, selectedAppt.serviceId, selectedAppt.id);
  };

  const handleRescheduleDateChange = (nextDate: string) => {
    setRescheduleDate(nextDate);
    if (selectedAppt) {
      loadRescheduleSlots(nextDate, selectedAppt.serviceId, selectedAppt.id);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!selectedAppt || !selectedRescheduleSlot) return;
    setIsSubmittingReschedule(true);
    setRescheduleError(null);

    try {
      const res = await fetch(`/api/appointments/${selectedAppt.id}/reschedule`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startAt: selectedRescheduleSlot.startAt,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.appointment) {
        const errMsg =
          res.status === 409
            ? "Este horário não está mais disponível. Selecione outro horário."
            : data?.error || "Não foi possível confirmar a remarcação.";
        setRescheduleError(errMsg);
        if (res.status === 409) {
          setSelectedRescheduleSlot(null);
          if (rescheduleDate) {
            loadRescheduleSlots(rescheduleDate, selectedAppt.serviceId, selectedAppt.id);
          }
        }
        return;
      }

      const updatedAppt: AppointmentItem = data.appointment;
      setSelectedAppt(updatedAppt);
      setAppointments((prev) =>
        prev.map((item) => (item.id === updatedAppt.id ? updatedAppt : item))
      );
      setIsRescheduling(false);
      setSelectedRescheduleSlot(null);
      setRescheduleSuccessBanner("Consulta remarcada com sucesso.");
      setAgendaFeedback("Consulta remarcada com sucesso.");
      refreshCalendar();

      const movedDate = new Date(updatedAppt.startAt);
      const weekEnd = new Date(currentWeekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      if (movedDate < currentWeekStart || movedDate >= weekEnd) {
        handleSelectMiniCalDay(movedDate);
        setMiniCalMonth(movedDate);
      } else {
        fetchAppointments();
      }
    } catch {
      setRescheduleError("Erro de comunicação ao tentar remarcar a consulta.");
    } finally {
      setIsSubmittingReschedule(false);
    }
  };

  // Monta os 7 dias da semana ativa
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(currentWeekStart);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [currentWeekStart]);

  const filteredAppointments = appointments.filter((appt) => {
    if (statusFilter === "ALL") return true;
    return appt.status === statusFilter;
  });

  // Dias da matriz do Mini Calendário
  const miniCalDays = useMemo(() => {
    const year = miniCalMonth.getFullYear();
    const month = miniCalMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const days: Array<{ date: Date; isCurrentMonth: boolean }> = [];

    // Preenche dias do mês anterior
    const startDayOfWeek = firstDay.getDay(); // 0 (Dom) a 6 (Sáb)
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      days.push({ date: d, isCurrentMonth: false });
    }

    // Dias do mês atual
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push({ date: new Date(year, month, i), isCurrentMonth: true });
    }

    // Preenche até completar grade de 35 ou 42 dias
    const remaining = Math.max(35, Math.ceil(days.length / 7) * 7) - days.length;
    if (remaining > 0) {
      for (let i = 1; i <= remaining; i++) {
        days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false });
      }
    }

    return days;
  }, [miniCalMonth]);

  const calendarStart = calendarDateKey(miniCalDays[0].date);
  const lastCalendarDay = miniCalDays[miniCalDays.length - 1].date;
  const calendarEnd = calendarDateKey(new Date(
    lastCalendarDay.getFullYear(), lastCalendarDay.getMonth(), lastCalendarDay.getDate() + 1
  ));
  const calendarRange = new URLSearchParams({ start: calendarStart, end: calendarEnd }).toString();
  const markedDays = calendarDays?.range === calendarRange ? calendarDays.days : null;

  useEffect(() => {
    const controller = new AbortController();
    setCalendarLoadError(null);

    fetch(`/api/admin/agenda/calendar-days?${calendarRange}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Falha ao carregar as datas do calendário.");
        const data: { days: string[] } = await res.json();
        if (!controller.signal.aborted) {
          setCalendarDays({ range: calendarRange, days: new Set(data.days) });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCalendarLoadError(calendarRange);
      });

    return () => controller.abort();
  }, [calendarRange, calendarRevision]);

  // Estatísticas rápidas da semana
  const stats = useMemo(() => {
    const total = filteredAppointments.length;
    const confirmed = filteredAppointments.filter((a) => a.status === "CONFIRMED").length;
    const online = filteredAppointments.filter((a) => a.modality === "ONLINE").length;
    const presential = filteredAppointments.filter((a) => a.modality === "PRESENTIAL").length;
    return { total, confirmed, online, presential };
  }, [filteredAppointments]);

  const shownDate = viewMode === "month" ? miniCalMonth : viewMode === "day" ? selectedDayDate : weekDays[0];
  const headerMonthTitle = `${MONTH_NAMES[shownDate.getMonth()]} ${shownDate.getFullYear()}`;
  const previousPeriod = viewMode === "month" ? "Mês anterior" : viewMode === "day" ? "Dia anterior" : "Semana anterior";
  const nextPeriod = viewMode === "month" ? "Próximo mês" : viewMode === "day" ? "Próximo dia" : "Próxima semana";

  const changeAgendaView = (mode: AgendaView, date?: Date) => {
    hasUserSelectedViewRef.current = true;
    const inCurrentWeek = weekDays.some((day) => calendarDateKey(day) === calendarDateKey(selectedDayDate));
    const referenceDay = date ?? (inCurrentWeek ? selectedDayDate : weekDays[0]);
    if (mode === "day") handleSelectMiniCalDay(referenceDay);
    if (mode === "month") setMiniCalMonth(referenceDay);
    setViewMode(mode);
  };

  const monthlyCounts = new Map<string, number>();
  if (viewMode === "month") {
    for (const appointment of filteredAppointments) {
      const day = toLocalDateString(appointment.startAt, clinicTimezone);
      monthlyCounts.set(day, (monthlyCounts.get(day) ?? 0) + 1);
    }
  }

  const calendarCard = (
    <Card className="shadow-xs overflow-hidden">
      <CardHeader className="p-4 pb-2 border-b border-[#E5E5E5] dark:border-[#393939] bg-[#F8F8F8] dark:bg-[#141414]">
        <div className="flex items-center justify-between">
          <span className="font-heading font-bold text-xs uppercase tracking-wider text-[var(--primary)] dark:text-[#F5F5F5] flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0]" />
            Calendário
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={viewMode === "month" ? () => navigatePeriod(-1) : handleMiniCalPrevMonth}
              className="p-1.5 rounded-lg bg-white text-[var(--button-outline-fg,var(--primary))] border border-[var(--primary)]/20 hover:bg-[var(--primary)]/[0.06] dark:bg-[#1E1E1E] dark:border-[#333333] dark:text-[#D0D0D0] dark:hover:text-[#F5F5F5] dark:hover:bg-[#292929] transition-colors cursor-pointer"
              aria-label="Mês anterior"
              title="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={viewMode === "month" ? () => navigatePeriod(1) : handleMiniCalNextMonth}
              className="p-1.5 rounded-lg bg-white text-[var(--button-outline-fg,var(--primary))] border border-[var(--primary)]/20 hover:bg-[var(--primary)]/[0.06] dark:bg-[#1E1E1E] dark:border-[#333333] dark:text-[#D0D0D0] dark:hover:text-[#F5F5F5] dark:hover:bg-[#292929] transition-colors cursor-pointer"
              aria-label="Próximo mês"
              title="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="text-center font-heading font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] pt-1">
          {MONTH_NAMES[miniCalMonth.getMonth()]} {miniCalMonth.getFullYear()}
        </div>
      </CardHeader>

      <CardContent className="p-4 pt-3">
        {/* Linha com iniciais dos dias da semana (D, S, T, Q, Q, S, S) */}
        <div className="grid grid-cols-7 gap-1 text-center font-heading text-[11px] font-semibold text-[#9CA3AF] dark:text-[#A6A6A6] mb-1">
          {WEEKDAY_INITIALS.map((init, i) => (
            <span
              key={i}
              className="py-1"
              title={WEEKDAY_FULL_NAMES[i]}
            >
              <span aria-hidden="true">{init}</span>
              <span className="sr-only">{WEEKDAY_FULL_NAMES[i]}</span>
            </span>
          ))}
        </div>

        {/* Grid numérico dos dias */}
        <div className="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label="Calendário mensal para seleção rápida de data" aria-busy={viewMode === "month" && isLoading}>
          {miniCalDays.map((item, idx) => {
            const isCurrentToday =
              new Date().toDateString() === item.date.toDateString();
            const isSelected =
              selectedDayDate.toDateString() === item.date.toDateString();
            const dayLabel = `${WEEKDAY_FULL_NAMES[item.date.getDay()]}, ${item.date.getDate()} de ${MONTH_NAMES[item.date.getMonth()]} de ${item.date.getFullYear()}`;
            const count = viewMode === "month" && !isLoading ? monthlyCounts.get(calendarDateKey(item.date)) ?? 0 : 0;
            const hasAppointments = viewMode === "month" ? count > 0 : markedDays?.has(calendarDateKey(item.date));

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (viewMode === "month") changeAgendaView("day", item.date);
                  else handleSelectMiniCalDay(item.date);
                }}
                aria-label={`Selecionar ${dayLabel}${isCurrentToday ? " (Hoje)" : ""}${hasAppointments ? " — possui consultas" : ""}`}
                aria-pressed={isSelected}
                title={`${dayLabel}${isCurrentToday ? " (Hoje)" : ""}`}
                className={`relative mx-auto flex items-center justify-center font-medium transition-all cursor-pointer ${viewMode === "month" ? "min-h-11 w-full flex-col rounded-xl py-1 sm:min-h-14" : "h-8 w-8 rounded-full"} ${
                  isSelected
                    ? "bg-[var(--button-bg,var(--primary))] dark:bg-[var(--dark-accent,var(--primary))] text-[var(--button-fg,#ffffff)] font-bold shadow-xs"
                    : isCurrentToday
                    ? "border border-[var(--primary)] dark:border-[var(--primary)] text-[var(--button-outline-fg,var(--primary))] dark:text-[#F5F5F5] font-bold bg-white dark:bg-[#202020]"
                    : item.isCurrentMonth
                    ? "text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F3F4F6] dark:hover:bg-[#292929]"
                    : "text-[#D1D5DB] dark:text-[#737373] hover:text-[#9CA3AF]"
                }`}
              >
                {item.date.getDate()}
                {viewMode === "month" && count > 0 && (
                  <span className="text-[10px] tabular-nums" title={`${count} ${count === 1 ? "consulta" : "consultas"}`}>{count}</span>
                )}
                {viewMode !== "month" && hasAppointments && (
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0.5 h-1 w-1 rounded-full ${isSelected ? "bg-current" : "bg-[var(--primary)]"}`}
                  />
                )}
              </button>
            );
          })}
        </div>
        {viewMode !== "month" && calendarLoadError === calendarRange && (
          <p role="status" className="mt-2 text-xs text-[#737373] dark:text-[#A6A6A6]">
            Não foi possível carregar os marcadores. {" "}
            <button type="button" onClick={refreshCalendar} className="font-semibold underline">Tentar novamente</button>
          </p>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* ================= 1. REBRAND-STYLE WORKSPACE HEADER ================= */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 pb-3 border-b border-[#E5E5E5] dark:border-[#393939]">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between lg:justify-start gap-3 sm:gap-4 w-full lg:w-auto">
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              {headerMonthTitle}
            </h1>
            <p className="text-xs sm:text-sm text-[#525252] dark:text-[#A6A6A6] mt-0.5">
              {viewMode === "month" ? "Selecione um dia para abrir os horários" : viewMode === "day"
                ? `${getDayOfWeekName(selectedDayDate.getDay())}, ${formatDate(selectedDayDate)}`
                : `Semana de ${formatDate(weekDays[0])} a ${formatDate(weekDays[6])}`}
            </p>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <HorizontalSubnav aria-label="Visualização da agenda" activeValue={viewMode} className="flex-1 gap-1 font-heading font-medium sm:flex-none">
              {AGENDA_VIEWS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeAgendaView(value)}
                  aria-pressed={viewMode === value}
                  className={`flex-1 rounded-lg border border-transparent px-1.5 py-1.5 text-center transition-colors cursor-pointer sm:px-3 ${viewMode === value
                    ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
                    : "border-[var(--primary)]/20 bg-[var(--primary-tint)] text-[var(--primary-text)] hover:border-[var(--primary)]/45 dark:bg-transparent dark:border-transparent dark:text-[#A6A6A6]"}`}
                >
                  {label}
                </button>
              ))}
            </HorizontalSubnav>
            <Button
              type="button"
              size="sm"
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-label="Filtros da agenda"
              aria-expanded={mobileFiltersOpen}
              aria-controls="agenda-date-status-filters"
              className="h-10 shrink-0 gap-1.5 px-2.5 sm:hidden"
            >
              <Filter className="size-4" aria-hidden="true" />
              <span className="hidden min-[360px]:inline">Filtros</span>
            </Button>
          </div>
        </div>

        {/* Controles de Navegação e Ação Primária */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5 w-full lg:w-auto">
          <div
            id="agenda-date-status-filters"
            className={`${mobileFiltersOpen ? "grid" : "hidden"} grid-cols-[auto_minmax(0,1fr)] items-center gap-2 sm:flex sm:gap-2.5`}
          >
            {/* Navegação de Data */}
            <div className="flex items-center rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020] p-1 shadow-2xs shrink-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigatePeriod(-1)}
                className="h-8 w-8 dark:text-[#C0C0C0] dark:hover:text-[#FFFFFF]"
                aria-label={previousPeriod}
                title={previousPeriod}
              >
                <ChevronLeft className="h-4 w-4 text-current" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleToday}
                className="text-xs h-8 px-2.5 sm:px-3 font-heading font-semibold dark:text-[#F5F5F5]"
                title="Ir para hoje"
              >
                Hoje
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigatePeriod(1)}
                className="h-8 w-8 dark:text-[#C0C0C0] dark:hover:text-[#FFFFFF]"
                aria-label={nextPeriod}
                title={nextPeriod}
              >
                <ChevronRight className="h-4 w-4 text-current" />
              </Button>
            </div>

            {/* Filtro de Status Rápido */}
            <select
              aria-label="Filtrar agendamentos por status"
              className="h-10 w-full sm:w-auto min-w-0 rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#1B1B1B] px-3 sm:px-3.5 text-xs text-[#171717] dark:text-[#F5F5F5] font-medium shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/30 dark:focus-visible:ring-[#525252]/40 dark:focus-visible:border-[#525252] cursor-pointer"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Todos os Status</option>
              <option value="PENDING_CONFIRMATION">Aguardando confirmação</option>
              <option value="CONFIRMED">Confirmados</option>
              <option value="COMPLETED">Realizados</option>
              <option value="CANCELLED">Cancelados</option>
              <option value="LATE_CANCELLED">Cancelamentos Tardios</option>
              <option value="NO_SHOW">Não Compareceu</option>
            </select>

          </div>

          {/* Botão Novo Agendamento */}
          <Button
            size="md"
            onClick={() => {
              setAppointmentDate(toLocalDateString(new Date()));
              setIsModalOpen(true);
            }}
            className="w-full sm:w-auto justify-center gap-2 shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Agendamento</span>
          </Button>
        </div>
      </div>

      {agendaFeedback && (
        <Alert variant="success" className="items-center justify-between">
          <div className="flex items-center justify-between gap-4 w-full">
            <span>{agendaFeedback}</span>
            <button
              type="button"
              onClick={() => setAgendaFeedback(null)}
              className="text-xs font-semibold underline underline-offset-4 cursor-pointer shrink-0"
            >
              Fechar
            </button>
          </div>
        </Alert>
      )}

      {/* ================= 2. WORKSPACE LAYOUT: MAIN CALENDAR + SIDEBAR ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start lg:items-stretch">
        {/* ================= COLUNA PRINCIPAL: AGENDA (3 COLUNAS) ================= */}
        <div
          ref={calendarContainerRef}
          className={`lg:col-span-3 flex flex-col space-y-4 ${
            viewMode === "week" ? "lg:relative lg:min-h-[570px]" : ""
          }`}
        >
          {/* VISUALIZAÇÃO: SEMANA (WEEK VIEW — altura sincronizada ao Calendário + Resumo da Semana no desktop) */}
          {viewMode === "week" && (
            <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#191919] shadow-xs overflow-hidden flex-1 flex flex-col lg:absolute lg:inset-0">
              <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-[#E5E5E5] dark:divide-[#333333] flex-1 min-h-0">
                {weekDays.map((day, dayIdx) => {
                  const isToday = new Date().toDateString() === day.toDateString();
                  const isSelected = selectedDayDate.toDateString() === day.toDateString();

                  const dayAppointments = filteredAppointments.filter((a) => {
                    if (statusFilter !== "LATE_CANCELLED" && a.status === "LATE_CANCELLED") {
                      return false;
                    }
                    const aDate = new Date(a.startAt);
                    return aDate.toDateString() === day.toDateString();
                  });

                  return (
                    <div
                      key={dayIdx}
                      className={`flex flex-col min-h-0 md:min-h-[560px] lg:min-h-0 h-full overflow-hidden transition-colors ${
                        isToday
                          ? "bg-[var(--primary)]/[0.03] dark:bg-[#292929]/30"
                          : "bg-white dark:bg-[#202020]"
                      }`}
                    >
                      {/* Cabeçalho do dia */}
                      <div
                        onClick={() => {
                          setSelectedDayDate(day);
                        }}
                        className={`px-3.5 py-2.5 md:p-3.5 flex md:block items-center justify-between md:text-center border-b transition-colors cursor-pointer select-none ${
                          isToday
                            ? "border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[#171717] dark:text-[#F5F5F5] font-bold dark:border-[#393939] dark:bg-[#292929]"
                            : isSelected
                            ? "border-[#E5E5E5] dark:border-[#393939] bg-[#F3F4F6] dark:bg-[#292929] text-[#171717] dark:text-[#F5F5F5]"
                            : "border-slate-100 dark:border-[#393939] text-[#525252] dark:text-[#D0D0D0]"
                        }`}
                      >
                        <div className="text-[11px] font-heading font-semibold uppercase tracking-wider">
                          {getDayOfWeekName(day.getDay()).slice(0, 3)}
                        </div>
                        <div className="md:mt-1 flex items-center justify-center gap-2">
                          <span
                            className={`h-7 w-7 rounded-full flex items-center justify-center font-heading text-sm ${
                              isToday
                                ? "bg-[var(--button-bg,var(--primary))] dark:bg-[var(--dark-accent,var(--primary))] text-[var(--button-fg,var(--primary-foreground,#ffffff))] font-bold shadow-2xs"
                                : "font-bold text-[#171717] dark:text-[#F5F5F5]"
                            }`}
                          >
                            {day.getDate()}
                          </span>
                          {dayAppointments.length > 0 && (
                            <span className="md:hidden text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--button-outline-fg,var(--primary))]">
                              {dayAppointments.length}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Lista de Consultas do dia */}
                      <div className="flex-1 min-h-0 p-2 space-y-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:overflow-y-auto md:max-h-[480px] lg:max-h-none">
                        {dayAppointments.length > 0 ? (
                          dayAppointments.map((appt) => {
                            const isCancelled =
                              appt.status === "CANCELLED" || appt.status === "LATE_CANCELLED";

                            return (
                              <div
                                key={appt.id}
                                onClick={() => openAppointmentDetails(appt)}
                                className={`group p-3 rounded-xl border text-xs cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs overflow-hidden ${
                                  appt.isAdminOverride
                                    ? "border-purple-300 bg-purple-50/80 dark:border-purple-800/60 dark:bg-purple-950/30 text-purple-900 dark:text-purple-200"
                                    : isCancelled
                                    ? "border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20 opacity-75"
                                    : appt.status === "COMPLETED"
                                    ? "border-[#E5E5E5] bg-[#F8F8F8] dark:border-[#393939] dark:bg-[#292929]/50 text-[#525252] dark:text-[#D0D0D0]"
                                    : "border-[var(--primary)]/30 bg-[var(--primary)]/5 dark:border-[#393939] dark:bg-[#202020] hover:border-[var(--primary)] hover:bg-[var(--primary)]/10 dark:hover:bg-[#292929] dark:hover:border-[#525252]"
                                }`}
                              >
                                <div className="flex items-center justify-between font-mono font-semibold text-[11px] mb-1">
                                  <span className="text-[var(--primary)] dark:text-[#F5F5F5]">
                                    {formatTime(appt.startAt, clinicTimezone)}
                                  </span>
                                  {appt.isAdminOverride && (
                                    <span
                                      className="text-[9px] px-1 py-0.2 rounded-sm bg-purple-200 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 font-bold uppercase tracking-wider"
                                      title="Horário com encaixe manual do profissional"
                                    >
                                      Encaixe
                                    </span>
                                  )}
                                </div>

                                <div className="font-heading font-semibold text-xs text-[#171717] dark:text-[#F5F5F5] truncate">
                                  {appt.patient.fullName}
                                </div>

                                <div className="text-[11px] text-[#737373] dark:text-[#A6A6A6] truncate mt-0.5">
                                  {appt.service.name}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-1 mt-2 pt-1.5 border-t border-black/5 dark:border-white/5">
                                  <span className="text-[10px] text-[#737373] dark:text-[#A6A6A6] flex items-center gap-1 whitespace-nowrap">
                                    {appt.modality === "ONLINE" ? (
                                      <>
                                        <Video className="h-3 w-3 text-[var(--primary)] shrink-0" />
                                        <span>Online</span>
                                      </>
                                    ) : (
                                      <>
                                        <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                        <span>Presencial</span>
                                      </>
                                    )}
                                  </span>
                                  <span
                                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold whitespace-nowrap max-w-full truncate ${
                                      appt.status === "CONFIRMED"
                                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                                        : appt.status === "COMPLETED"
                                        ? "bg-[#F2F2F2] text-[#525252] border border-[#E5E5E5] dark:bg-[#242424] dark:text-[#D0D0D0] dark:border-[#393939]"
                                        : appt.status === "NO_SHOW"
                                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                                        : "bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20"
                                    }`}
                                  >
                                    {formatAppointmentStatus(appt.status)}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="h-full min-h-0 md:min-h-[220px] flex flex-row md:flex-col items-center justify-center gap-1.5 md:gap-0 text-[11px] text-[#9CA3AF] dark:text-[#71717A] py-3 md:py-8">
                            <Clock className="h-3.5 w-3.5 md:h-4 md:w-4 md:mb-1 opacity-50" />
                            <span>Livre</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VISUALIZAÇÃO: DIA (DAY VIEW) */}
          {viewMode === "day" && (
            <Card className="shadow-xs">
              <CardHeader className="p-4 sm:p-5 border-b border-[#E5E5E5] dark:border-[#333333] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base sm:text-lg">
                    {getDayOfWeekName(selectedDayDate.getDay())}, {formatDate(selectedDayDate)}
                  </CardTitle>
                  <CardDescription>
                    Cronograma detalhado de atendimentos do dia
                  </CardDescription>
                </div>
                <div className="flex gap-1.5 self-end sm:self-center">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Dia anterior"
                    title="Dia anterior"
                    onClick={() => {
                      const prev = new Date(selectedDayDate);
                      prev.setDate(prev.getDate() - 1);
                      handleSelectMiniCalDay(prev);
                    }}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Próximo dia"
                    title="Próximo dia"
                    onClick={() => {
                      const next = new Date(selectedDayDate);
                      next.setDate(next.getDate() + 1);
                      handleSelectMiniCalDay(next);
                    }}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-5">
                {(() => {
                  const dayKey = calendarDateKey(selectedDayDate);
                  const dayAppts = filteredAppointments.filter((appointment) =>
                    toLocalDateString(appointment.startAt, clinicTimezone) === dayKey
                  );

                  if (dayAppts.length === 0) {
                    return (
                      <EmptyState
                        icon={<CalendarCheck className="h-6 w-6 text-[var(--primary)]" />}
                        title="Nenhum atendimento para esta data"
                        description="Você está com o dia totalmente livre ou com a grade sem marcações."
                        action={{
                          label: "Agendar Neste Dia",
                          onClick: () => {
                            setAppointmentDate(toLocalDateString(selectedDayDate));
                            setIsModalOpen(true);
                          },
                          icon: <Plus className="h-4 w-4" />,
                        }}
                      />
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {dayAppts.map((appt) => (
                        <div
                          key={appt.id}
                          onClick={() => openAppointmentDetails(appt)}
                          className="p-3.5 sm:p-4 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#191919] hover:border-[var(--primary)]/60 hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 cursor-pointer"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 min-w-0">
                            <div className="px-3 py-1.5 sm:py-2 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] font-mono font-bold text-xs sm:text-sm shrink-0 self-start border border-[var(--primary)]/20 shadow-2xs tabular-nums">
                              {formatTime(appt.startAt, clinicTimezone)} - {formatTime(appt.endAt, clinicTimezone)}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-heading font-semibold text-sm sm:text-base text-[#171717] dark:text-[#F5F5F5] truncate">
                                {appt.patient.fullName}
                              </h4>
                              <p className="text-xs text-[#737373] dark:text-[#A6A6A6] mt-0.5 break-words">
                                {appt.service.name} • {appt.service.durationMinutes} minutos •{" "}
                                {appt.modality === "ONLINE" ? "Teleconsulta" : "Presencial"}
                              </p>
                              {appt.isAdminOverride && (
                                <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 font-bold uppercase">
                                  Encaixe Especial
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto sm:self-center shrink-0">
                            <Badge
                              variant={
                                appt.status === "CONFIRMED"
                                  ? "success"
                                  : appt.status === "COMPLETED"
                                  ? "default"
                                  : "warning"
                              }
                            >
                              {formatAppointmentStatus(appt.status)}
                            </Badge>

                            {appt.modality !== "PRESENTIAL" &&
                              resolveMeetingEntryHref(appt.meetingUrlSnapshot) && (
                                <a
                                  href={resolveMeetingEntryHref(appt.meetingUrlSnapshot)!}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
                                    <Video className="h-3.5 w-3.5 text-[var(--primary)]" />
                                    <span>Sala Virtual</span>
                                  </Button>
                                </a>
                              )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          )}

          {viewMode === "month" && calendarCard}

          {viewMode === "list" && (
            <AppointmentList
              appointments={filteredAppointments}
              timezone={clinicTimezone}
              isLoading={isLoading}
              updatingId={statusUpdatingId}
              onEdit={openAppointmentDetails}
              onStatusChange={(appointment, status) => void updateAppointmentStatus(
                appointment, status, status === "CANCELLED" ? "Cancelado pelo profissional" : undefined,
                status === "NO_SHOW" ? "RETAIN" : undefined, true
              )}
            />
          )}
        </div>

        {/* ================= COLUNA LATERAL: MINI CALENDÁRIO (1 COLUNA) ================= */}
        <div className={`grid grid-cols-1 items-start gap-4 lg:gap-6 ${
          viewMode === "list" || viewMode === "month" ? "content-start" : "md:grid-cols-2 lg:grid-cols-1"
        }`}>
          {viewMode !== "month" && <div className="hidden sm:block">{calendarCard}</div>}

          {/* Resumo da Semana */}
          <Card className="shadow-xs">
            <CardHeader className="p-4 pb-2 border-b border-[#E5E5E5] dark:border-[#333333]">
              <CardTitle className="text-xs uppercase tracking-wider font-heading font-semibold text-[#737373] dark:text-[#A6A6A6]">
                {viewMode === "month" ? "Resumo do mês" : "Resumo da semana"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-[#737373] dark:text-[#A6A6A6]">Total de Sessões:</span>
                <span className="font-heading font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                  {stats.total}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#737373] dark:text-[#A6A6A6]">Confirmadas:</span>
                <span className="font-heading font-semibold text-emerald-600 dark:text-emerald-400">
                  {stats.confirmed}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#737373] dark:text-[#A6A6A6]">Teleconsultas Online:</span>
                <span className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  {stats.online}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#737373] dark:text-[#A6A6A6]">Presenciais no Consultório:</span>
                <span className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  {stats.presential}
                </span>
              </div>
            </CardContent>
          </Card>

          {viewMode === "month" && (
            <Card className="shadow-xs">
              <CardHeader className="border-b border-[#E5E5E5] p-4 dark:border-[#333333]">
                <CardTitle className="text-sm">Semana selecionada</CardTitle>
                <div className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                  {formatDate(weekDays[0])} a {formatDate(weekDays[6])}
                </div>
              </CardHeader>
              <CardContent className="p-3">
                <div className="grid grid-cols-7 gap-0.5" role="group" aria-label="Dias da semana selecionada">
                  {weekDays.map((day) => {
                    const dateKey = calendarDateKey(day);
                    const isSelected = dateKey === calendarDateKey(selectedDayDate);
                    const count = isLoading ? 0 : monthlyCounts.get(dateKey) ?? 0;

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        aria-label={`Abrir ${WEEKDAY_FULL_NAMES[day.getDay()]}, ${formatDate(day)}`}
                        aria-pressed={isSelected}
                        onClick={() => changeAgendaView("day", day)}
                        className={cn(
                          "flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg text-xs",
                          isSelected
                            ? "bg-[var(--button-bg,var(--primary))] font-bold text-[var(--button-fg,#fff)]"
                            : "hover:bg-[var(--primary)]/10"
                        )}
                      >
                        <span className="text-[10px] uppercase">{WEEKDAY_FULL_NAMES[day.getDay()].slice(0, 3)}</span>
                        <span className="tabular-nums">{day.getDate()}</span>
                        {count > 0 && (
                          <span className="text-[10px]" title={`${count} ${count === 1 ? "consulta" : "consultas"}`}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* ================= MODAL: DETALHES E AÇÕES NO AGENDAMENTO ================= */}
      {selectedAppt && (
        <Modal
          isOpen={!!selectedAppt}
          onClose={() => {
            setSelectedAppt(null);
            setIsRescheduling(false);
            setStatusActionError(null);
            setRescheduleError(null);
            setRescheduleSuccessBanner(null);
          }}
          title={isRescheduling ? "Remarcar Consulta" : "Detalhes da Consulta"}
          description={
            isRescheduling
              ? `${selectedAppt.patient.fullName} • ${selectedAppt.service.name} (${selectedAppt.service.durationMinutes} min)`
              : `Código do Agendamento: ${selectedAppt.id}`
          }
          maxWidth={isRescheduling ? "lg" : "md"}
        >
          {isRescheduling ? (
            <div className="space-y-4 text-xs sm:text-sm">
              {rescheduleError && <Alert variant="destructive">{rescheduleError}</Alert>}

              {/* Data e Horário Atuais */}
              <div className="p-3.5 rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-heading font-semibold text-[#737373] dark:text-[#A6A6A6] block">
                    Data Atual
                  </span>
                  <span className="font-heading font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                    {formatDate(selectedAppt.startAt, clinicTimezone)} às{" "}
                    {formatTime(selectedAppt.startAt, clinicTimezone)}
                  </span>
                </div>
                <span className="text-xs text-[#525252] dark:text-[#A6A6A6]">
                  {formatModality(selectedAppt.modality)}
                </span>
              </div>

              {/* Seletor visual de dia e horários disponíveis (mesmo design de /agendar) */}
              <BookingDateTimePicker
                selectedDate={rescheduleDate}
                onSelectDate={(nextDate) => handleRescheduleDateChange(nextDate)}
                slots={rescheduleSlots}
                selectedSlot={selectedRescheduleSlot}
                onSelectSlot={(slot) => {
                  setSelectedRescheduleSlot(slot);
                  setRescheduleError(null);
                }}
                isLoadingSlots={isLoadingRescheduleSlots}
                slotError={null}
                timezone={clinicTimezone}
                maxWeeks={8}
                compact
              />

              {/* Resumo de Confirmação */}
              {selectedRescheduleSlot && (
                <div className="p-3.5 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary)]/[0.06] dark:bg-[#191919] dark:border-[#393939] space-y-1">
                  <span className="text-xs font-heading font-semibold uppercase tracking-wide text-[var(--primary)] dark:text-[#F5F5F5] block">
                    Novo Horário
                  </span>
                  <p className="font-heading font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                    {formatDate(selectedRescheduleSlot.startAt, clinicTimezone)} às{" "}
                    {formatTime(selectedRescheduleSlot.startAt, clinicTimezone)} —{" "}
                    {selectedAppt.service.durationMinutes} min ({formatModality(selectedAppt.modality)})
                  </p>
                  {selectedAppt.modality === "PRESENTIAL" && selectedAppt.establishment?.address ? (
                    <p className="text-xs text-[#525252] dark:text-[#A6A6A6]">
                      Endereço presencial mantido: {selectedAppt.establishment.address}
                    </p>
                  ) : selectedAppt.modality === "ONLINE" ? (
                    <p className="text-xs text-[#525252] dark:text-[#A6A6A6]">
                      Provedor e acesso de teleconsulta serão preservados e atualizados.
                    </p>
                  ) : null}
                </div>
              )}

              {/* Ações do Formulário */}
              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2 border-t border-[#E5E5E5] dark:border-[#333333]">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isSubmittingReschedule}
                  onClick={() => {
                    setIsRescheduling(false);
                    setRescheduleError(null);
                    setSelectedRescheduleSlot(null);
                  }}
                  className="w-full sm:w-auto justify-center"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isSubmittingReschedule}
                  disabled={!selectedRescheduleSlot || isSubmittingReschedule}
                  onClick={handleConfirmReschedule}
                  className="gap-1.5 w-full sm:w-auto justify-center"
                >
                  <CalendarClock className="h-4 w-4 text-current" />
                  <span>Confirmar Remarcação</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-xs sm:text-sm">
              {rescheduleSuccessBanner && (
                <Alert variant="success">{rescheduleSuccessBanner}</Alert>
              )}
              {statusActionError && <Alert variant="destructive">{statusActionError}</Alert>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#333333] rounded-2xl">
                <div>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">Paciente:</span>
                  <span className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                    {selectedAppt.patient.fullName}
                  </span>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block mt-0.5">
                    {selectedAppt.patient.phone}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">Serviço:</span>
                  <span className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                    {selectedAppt.service.name}
                  </span>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block mt-0.5">
                    {selectedAppt.service.durationMinutes} minutos • {formatModality(selectedAppt.modality)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">Data e Horário:</span>
                  <span className="font-heading font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                    {formatDate(selectedAppt.startAt, clinicTimezone)} às {formatTime(selectedAppt.startAt, clinicTimezone)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">Status Atual:</span>
                  <Badge variant={selectedAppt.status === "CONFIRMED" ? "success" : "default"}>
                    {selectedAppt.publicRequest && selectedAppt.status === "PENDING_CONFIRMATION" ? "Solicitação do site" : describeAgendaStatus(selectedAppt.status, selectedAppt.payment)}
                  </Badge>
                </div>
                <div>
                  <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">Pagamento:</span>
                  <Badge variant={selectedAppt.payment?.status === "APPROVED" ? "success" : isAppointmentPaymentOutstanding(selectedAppt.payment) ? "warning" : "default"}>
                    {describeAppointmentPayment(selectedAppt.payment, selectedAppt.service.priceCents)}
                    {(selectedAppt.payment?.amountCents ?? selectedAppt.service.priceCents) > 0 &&
                      " (" + formatBRL(selectedAppt.payment?.amountCents ?? selectedAppt.service.priceCents) + ")"}
                  </Badge>
                </div>
                {selectedAppt.modality === "PRESENTIAL" && selectedAppt.establishment?.address && (
                  <div className="sm:col-span-2 pt-1 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                    <span className="text-xs text-[#737373] dark:text-[#A6A6A6] block">Local do Atendimento:</span>
                    <span className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5]">
                      {selectedAppt.establishment.address}
                    </span>
                  </div>
                )}
              </div>

              {selectedAppt.modality !== "PRESENTIAL" &&
                resolveMeetingEntryHref(selectedAppt.meetingUrlSnapshot) && (
                  <div className="p-3.5 bg-[var(--primary)]/10 dark:bg-[var(--primary)]/15 border border-[var(--primary)]/20 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-[#171717] dark:text-[#F5F5F5] block text-xs">
                        Sala de Teleconsulta
                      </span>
                      <span className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                        Link com sala de espera
                      </span>
                    </div>
                    <a
                      href={resolveMeetingEntryHref(selectedAppt.meetingUrlSnapshot)!}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto shrink-0"
                    >
                      <Button size="sm" className="gap-1.5 text-xs w-full sm:w-auto justify-center" title="Abrir sala virtual da consulta">
                        <Video className="h-3.5 w-3.5" />
                        <span>Acessar Sala</span>
                      </Button>
                    </a>
                  </div>
                )}

              {selectedAppt.guestMeetingPath && (
                <Button size="sm" variant="outline" onClick={async () => {
                  const url = new URL(selectedAppt.guestMeetingPath!, window.location.origin).toString();
                  try {
                    await navigator.clipboard.writeText(url);
                    toast.success("Link de teleconsulta copiado.");
                  } catch {
                    window.prompt("Copie o link de teleconsulta", url);
                  }
                }}>Copiar link para o paciente</Button>
              )}

              {selectedAppt.rescheduleHistory && selectedAppt.rescheduleHistory.length > 0 && (
                <div className="p-3.5 rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] space-y-1.5">
                  <span className="text-xs font-heading font-semibold text-[#525252] dark:text-[#D0D0D0] flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-[var(--primary)] dark:text-[#C0C0C0]" />
                    Histórico de Remarcações
                  </span>
                  <ul className="space-y-1 text-xs text-[#737373] dark:text-[#A6A6A6]">
                    {selectedAppt.rescheduleHistory.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        {item.previousStartAt && item.newStartAt
                          ? `De ${formatDate(item.previousStartAt, clinicTimezone)} às ${formatTime(
                              item.previousStartAt,
                              clinicTimezone
                            )} para ${formatDate(item.newStartAt, clinicTimezone)} às ${formatTime(
                              item.newStartAt,
                              clinicTimezone
                            )}`
                          : "Horário atualizado pela administração"}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(!selectedAppt.publicRequest || selectedAppt.status !== "PENDING_CONFIRMATION") &&
                ["PENDING_CONFIRMATION", "CONFIRMED", "COMPLETED"].includes(selectedAppt.status) &&
                (!selectedAppt.payment || ["PENDING", "REJECTED"].includes(selectedAppt.payment.status)) &&
                (selectedAppt.payment?.amountCents ?? selectedAppt.service.priceCents) > 0 && (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-neutral-700">
                    <Button size="sm" variant="outline" isLoading={generatingCheckout} disabled={generatingCheckout} onClick={() => generateCheckout(selectedAppt)}>
                      Gerar link de pagamento
                    </Button>
                    {checkout?.appointmentId === selectedAppt.id && (
                      <div className="flex flex-wrap gap-3">
                        <Button size="sm" variant="outline" onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(checkout.url);
                            toast.success("Link de pagamento copiado.");
                          } catch {
                            window.prompt("Copie o link de pagamento", checkout.url);
                          }
                        }}>Copiar link de pagamento</Button>
                        <a
                          className="inline-flex items-center rounded-lg px-2 text-sm font-semibold underline"
                          href={buildWhatsAppLink(selectedAppt.patient.phone, `Olá! Segue o link para pagamento do seu atendimento: ${checkout.url}`) ||
                            `https://wa.me/?text=${encodeURIComponent(`Olá! Segue o link para pagamento do seu atendimento: ${checkout.url}`)}`}
                          target="_blank"
                          rel="noreferrer"
                        >Enviar pelo WhatsApp</a>
                      </div>
                    )}
                  </div>
                )}

              {/* Ações no Agendamento */}
              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#333333] space-y-2.5">
                <span className="text-xs font-heading font-semibold text-[#737373] dark:text-[#A6A6A6] block uppercase">
                  Ações da Consulta
                </span>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                  {selectedAppt.status === "PENDING_CONFIRMATION" && (selectedAppt.publicRequest || !isAppointmentPaymentOutstanding(selectedAppt.payment)) && (
                    <Button size="sm" disabled={statusUpdatingId !== null} onClick={() => handleUpdateStatus("CONFIRMED")}>
                      <Check className="h-4 w-4" /> {selectedAppt.publicRequest ? "Aceitar solicitação" : "Confirmar consulta"}
                    </Button>
                  )}
                  {(selectedAppt.status === "CONFIRMED" ||
                    selectedAppt.status === "PENDING_CONFIRMATION" ||
                    selectedAppt.status === "NO_SHOW") && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="text-xs gap-1.5 w-full sm:w-auto justify-center"
                      title="Alterar data e horário desta consulta"
                      onClick={handleStartReschedule}
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-current" />
                      <span>Remarcar</span>
                    </Button>
                  )}

                  {selectedAppt.status !== "COMPLETED" && !(selectedAppt.publicRequest && selectedAppt.status === "PENDING_CONFIRMATION") && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs gap-1.5 w-full sm:w-auto justify-center"
                      title="Marcar consulta como realizada"
                      onClick={() => handleUpdateStatus("COMPLETED")}
                    >
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Realizado</span>
                    </Button>
                  )}

                  {selectedAppt.status !== "NO_SHOW" && !(selectedAppt.publicRequest && selectedAppt.status === "PENDING_CONFIRMATION") && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs gap-1.5 w-full sm:w-auto justify-center"
                      title="Registrar falta do paciente na consulta"
                      onClick={() => handleUpdateStatus("NO_SHOW", "Paciente não compareceu", "RETAIN")}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      <span>Marcar Falta</span>
                    </Button>
                  )}

                  {selectedAppt.status !== "CANCELLED" &&
                    selectedAppt.status !== "LATE_CANCELLED" && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="text-xs gap-1.5 w-full sm:w-auto justify-center"
                        title="Cancelar este agendamento"
                        onClick={() => handleUpdateStatus("CANCELLED", "Cancelado pelo profissional")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{selectedAppt.publicRequest && selectedAppt.status === "PENDING_CONFIRMATION" ? "Recusar solicitação" : "Cancelar"}</span>
                      </Button>
                    )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs gap-1.5 w-full sm:w-auto justify-center border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    title="Apagar permanentemente este agendamento da agenda"
                    onClick={() => {
                      setIsConfirmingDelete((prev) => !prev);
                      setStatusActionError(null);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Apagar</span>
                  </Button>
                </div>

                {isConfirmingDelete && (
                  <div className="p-3.5 rounded-xl border border-red-300/80 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 space-y-3">
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-red-700 dark:text-red-300">
                        Tem certeza que deseja apagar este agendamento?
                      </p>
                      <p className="text-[11px] text-red-700/85 dark:text-red-300/80 leading-relaxed">
                        O registro será removido permanentemente da agenda.{" "}
                        {selectedAppt.payment && selectedAppt.payment.status === "PAID"
                          ? "O lançamento financeiro já pago e eventuais prontuários clínicos serão preservados."
                          : "Eventuais prontuários clínicos vinculados serão preservados."}
                      </p>
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full sm:w-auto text-xs h-8"
                        disabled={isDeletingAppt}
                        onClick={() => setIsConfirmingDelete(false)}
                      >
                        Voltar
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="w-full sm:w-auto text-xs h-8 gap-1.5"
                        isLoading={isDeletingAppt}
                        disabled={isDeletingAppt}
                        onClick={handleDeleteAppointment}
                      >
                        {!isDeletingAppt && <Trash2 className="h-3.5 w-3.5" />}
                        <span>Confirmar Exclusão</span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Novo agendamento */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Novo Agendamento no Consultório"
        description="Escolha o paciente e os detalhes da consulta."
        maxWidth={createStep === 3 ? "lg" : "md"}
        preventClose={isRegisteringPatient || isSubmitting}
      >
        <div className="space-y-4 text-xs sm:text-sm">
          <StepProgress
            variant="compact"
            steps={[
              { id: 1, label: "Paciente" },
              { id: 2, label: "Serviço" },
              { id: 3, label: "Data e Horário", shortLabel: "Horário" },
              { id: 4, label: "Revisão" },
            ]}
            currentStep={createStep}
            onStepClick={(stepId) => {
              if (!isSubmitting && !isRegisteringPatient && stepId < createStep) {
                setModalError(null);
                setCreateStep(stepId as 1 | 2 | 3);
              }
            }}
          />

          {modalError && <Alert variant="destructive">{modalError}</Alert>}

          {createStep === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Escolha do paciente">
                <Button
                  type="button"
                  variant={patientMode === "new" ? "primary" : "outline"}
                  aria-pressed={patientMode === "new"}
                  disabled={isRegisteringPatient}
                  onClick={() => {
                    setPatientMode("new");
                    setModalError(null);
                  }}
                  className="justify-start gap-2"
                >
                  <UserPlus className="h-4 w-4 shrink-0" />
                  Novo paciente
                </Button>
                <Button
                  type="button"
                  variant={patientMode === "existing" ? "primary" : "outline"}
                  aria-pressed={patientMode === "existing"}
                  disabled={isRegisteringPatient}
                  onClick={() => {
                    setPatientMode("existing");
                    setModalError(null);
                  }}
                  className="justify-start gap-2"
                >
                  <User className="h-4 w-4 shrink-0" />
                  Paciente cadastrado
                </Button>
              </div>

              {patientMode === "new" && (
                <AdminPatientRegistrationForm
                  embedded
                  onCreated={continueWithNewPatient}
                  onCancel={() => setPatientMode(null)}
                  onSubmittingChange={setIsRegisteringPatient}
                />
              )}

              {patientMode === "existing" && (
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!selectedPatientId) return;
                    setModalError(null);
                    setCreateStep(2);
                  }}
                >
                  <Select
                    label="Paciente *"
                    value={selectedPatientId}
                    onChange={(event) => setSelectedPatientId(event.target.value)}
                    required
                  >
                    <option value="">Selecione o paciente...</option>
                    {patients.map((patient) => (
                      <option key={patient.id} value={patient.id}>{patient.fullName}</option>
                    ))}
                  </Select>
                  <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5">
                    <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
                    <Button type="submit" disabled={!selectedPatientId} className="gap-1.5">
                      Continuar
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}

        </div>
        <form hidden={createStep === 1} onSubmit={handleCreateAppointment} className="mt-4 space-y-4 text-xs sm:text-sm">
          {createStep === 2 && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] px-3 py-2.5 flex items-center gap-2">
                <User className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span className="font-semibold break-words">{patients.find((patient) => patient.id === selectedPatientId)?.fullName}</span>
              </div>
              <Select
                label="Serviço *"
                value={selectedServiceId}
                onChange={(e) => {
                  setSelectedServiceId(e.target.value);
                  setModalError(null);
                  setSelectedCreateSlot(null);
                  const s = services.find((srv) => srv.id === e.target.value);
                  if (s) {
                    setAppointmentModality(s.modality === "BOTH" ? "ONLINE" : s.modality);
                  }
                }}
                required
              >
                <option value="">Selecione o procedimento...</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationMinutes} min)
                  </option>
                ))}
              </Select>

              {/* CONDIÇÃO DE PAGAMENTO DA SESSÃO */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Condição de Pagamento
                  </span>
                  {selectedServiceId && (
                    <span className="font-mono text-xs text-[var(--primary)] font-bold">
                      {formatBRL(services.find((s) => s.id === selectedServiceId)?.priceCents || 0)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {/* OPÇÃO 1: A PAGAR (Default) */}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatusChoice("PENDING");
                      setIsFreeOneOff(false);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentStatusChoice === "PENDING"
                        ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] dark:bg-[var(--primary)]/15 font-semibold ring-1 ring-[var(--primary)]"
                        : "border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] text-[#525252] dark:text-[#A6A6A6] hover:border-[#CCCCCC] dark:hover:border-[#444444]"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <CreditCard className="h-4 w-4 shrink-0 text-current" />
                      {paymentStatusChoice === "PENDING" && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <div>
                      <span className="text-xs font-bold block text-[#171717] dark:text-[#F5F5F5]">A pagar</span>
                      <span className="text-[10px] text-[#737373] dark:text-[#8C8C8C] leading-tight block mt-0.5">
                        Fatura no painel
                      </span>
                    </div>
                  </button>

                  {/* OPÇÃO 2: PAGO */}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatusChoice("PAID");
                      setIsFreeOneOff(false);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentStatusChoice === "PAID"
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 dark:bg-emerald-500/15 font-semibold ring-1 ring-emerald-500"
                        : "border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] text-[#525252] dark:text-[#A6A6A6] hover:border-[#CCCCCC] dark:hover:border-[#444444]"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <CheckCircle className="h-4 w-4 shrink-0 text-current" />
                      {paymentStatusChoice === "PAID" && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <div>
                      <span className="text-xs font-bold block text-[#171717] dark:text-[#F5F5F5]">Pago</span>
                      <span className="text-[10px] text-[#737373] dark:text-[#8C8C8C] leading-tight block mt-0.5">
                        Já quitado
                      </span>
                    </div>
                  </button>

                  {/* OPÇÃO 3: EM ESPERA */}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatusChoice("WAITING");
                      setIsFreeOneOff(false);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentStatusChoice === "WAITING"
                        ? "border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 dark:bg-amber-500/15 font-semibold ring-1 ring-amber-500"
                        : "border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] text-[#525252] dark:text-[#A6A6A6] hover:border-[#CCCCCC] dark:hover:border-[#444444]"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <Clock className="h-4 w-4 shrink-0 text-current" />
                      {paymentStatusChoice === "WAITING" && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <div>
                      <span className="text-xs font-bold block text-[#171717] dark:text-[#F5F5F5]">Em espera</span>
                      <span className="text-[10px] text-[#737373] dark:text-[#8C8C8C] leading-tight block mt-0.5">
                        A combinar
                      </span>
                    </div>
                  </button>

                  {/* OPÇÃO 4: CORTESIA */}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentStatusChoice("FREE");
                      setIsFreeOneOff(true);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentStatusChoice === "FREE"
                        ? "border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-400 dark:bg-purple-500/15 font-semibold ring-1 ring-purple-500"
                        : "border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] text-[#525252] dark:text-[#A6A6A6] hover:border-[#CCCCCC] dark:hover:border-[#444444]"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <Sparkles className="h-4 w-4 shrink-0 text-current" />
                      {paymentStatusChoice === "FREE" && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <div>
                      <span className="text-xs font-bold block text-[#171717] dark:text-[#F5F5F5]">Cortesia</span>
                      <span className="text-[10px] text-[#737373] dark:text-[#8C8C8C] leading-tight block mt-0.5">
                        Sessão gratuita
                      </span>
                    </div>
                  </button>
                </div>

                {/* FORMA DE RECEBIMENTO SE JÁ ESTIVER PAGO */}
                {paymentStatusChoice === "PAID" && (
                  <div className="pt-2">
                    <Select
                      label="Forma de Pagamento Recebida"
                      value={paymentMethodChoice}
                      onChange={(e) => setPaymentMethodChoice(e.target.value)}
                    >
                      <option value="IN_PERSON">Presencial no Consultório (Dinheiro ou Cartão)</option>
                      <option value="PIX">Pix (Transferência Direta)</option>
                      <option value="CREDIT_CARD">Cartão de Crédito</option>
                    </Select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2">
                <Button type="button" variant="outline" onClick={() => { setModalError(null); setCreateStep(1); }} className="w-full sm:w-auto justify-center">
                  Voltar
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (!selectedPatientId) {
                      setModalError("Selecione o paciente para avançar.");
                      return;
                    }
                    if (!selectedServiceId) {
                      setModalError("Selecione o serviço para avançar.");
                      return;
                    }
                    const todayStr = toLocalDateString(new Date(), clinicTimezone);
                    const initialDate =
                      appointmentDate && appointmentDate >= todayStr ? appointmentDate : todayStr;
                    setAppointmentDate(initialDate);
                    setModalError(null);
                    setCreateStep(3);
                    loadCreateSlots(initialDate, selectedServiceId, true);
                  }}
                  className="w-full sm:w-auto justify-center gap-1.5"
                >
                  <span>Continuar</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {createStep === 3 && (() => {
            const serviceObj = services.find((s) => s.id === selectedServiceId);

            return (
              <div className="space-y-4">
                {/* Formato de atendimento (Online / Presencial) igual ao /agendar */}
                {serviceObj?.modality === "BOTH" ? (
                  <div className="bg-white dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl p-3 space-y-2">
                    <span className="block text-xs font-semibold text-[#404040] dark:text-[#D0D0D0]">
                      Formato de atendimento:
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setAppointmentModality("ONLINE")}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          appointmentModality === "ONLINE"
                            ? "bg-[var(--primary)] text-white shadow-xs"
                            : "bg-[#F8F8F8] dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#D0D0D0] hover:border-[var(--primary)]/40"
                        }`}
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Online (Vídeo)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppointmentModality("PRESENTIAL")}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          appointmentModality === "PRESENTIAL"
                            ? "bg-[var(--primary)] text-white shadow-xs"
                            : "bg-[#F8F8F8] dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#D0D0D0] hover:border-[var(--primary)]/40"
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Presencial</span>
                      </button>
                    </div>
                  </div>
                ) : serviceObj ? (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#525252] dark:text-[#A6A6A6]">
                      {serviceObj.name}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      {appointmentModality === "ONLINE" ? (
                        <Video className="h-3.5 w-3.5 text-[var(--primary)]" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                      )}
                      <span>
                        {formatModality(appointmentModality)} · {serviceObj.durationMinutes} min
                      </span>
                    </span>
                  </div>
                ) : null}

                {/* Seletor Semanal e Grade de Horários igual ao /agendar */}
                <BookingDateTimePicker
                  selectedDate={appointmentDate}
                  onSelectDate={(nextDate) => {
                    setAppointmentDate(nextDate);
                    setCreateAutoNotice(null);
                    setModalError(null);
                    loadCreateSlots(nextDate, selectedServiceId, false);
                  }}
                  slots={createSlots}
                  selectedSlot={selectedCreateSlot}
                  onSelectSlot={(slot) => {
                    setSelectedCreateSlot(slot);
                    setModalError(null);
                  }}
                  isLoadingSlots={isLoadingCreateSlots}
                  slotError={createSlotError}
                  timezone={clinicTimezone}
                  autoSelectedNotice={createAutoNotice}
                  maxWeeks={8}
                  compact
                />

                {/* Resumo imediato do dia e horário selecionado */}
                {selectedCreateSlot && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      <Check className="h-3.5 w-3.5 shrink-0" />
                      <span>Horário selecionado</span>
                    </span>
                    <span className="font-heading font-bold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                      {formatDate(selectedCreateSlot.startAt, clinicTimezone)} às{" "}
                      {formatTime(selectedCreateSlot.startAt, clinicTimezone)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setModalError(null);
                      setCreateStep(2);
                    }}
                    className="w-full sm:w-auto justify-center gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar</span>
                  </Button>
                  <Button
                    type="button"
                    disabled={!selectedCreateSlot}
                    onClick={() => {
                      if (!selectedCreateSlot) {
                        setModalError("Escolha um dia e um horário disponível para avançar.");
                        return;
                      }
                      setModalError(null);
                      setCreateStep(4);
                    }}
                    className="w-full sm:w-auto justify-center gap-1.5"
                  >
                    <span>Revisar</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })()}

          {createStep === 4 && (() => {
            const patientObj = patients.find((p) => p.id === selectedPatientId);
            const serviceObj = services.find((s) => s.id === selectedServiceId);

            return (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#333333] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Paciente</span>
                    <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] text-right">
                      {patientObj?.fullName || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Serviço</span>
                    <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] text-right">
                      {serviceObj?.name || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Data e Horário</span>
                    <span className="font-heading font-semibold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                      {selectedCreateSlot
                        ? `${formatDate(selectedCreateSlot.startAt, clinicTimezone)} às ${formatTime(
                            selectedCreateSlot.startAt,
                            clinicTimezone
                          )} (${serviceObj?.durationMinutes || 60} min)`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Modalidade</span>
                    <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">
                      {formatModality(appointmentModality)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C] flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Pagamento</span>
                    {paymentStatusChoice === "PENDING" && (
                      <div className="text-right">
                        <Badge variant="warning">
                          A pagar • {serviceObj ? formatBRL(serviceObj.priceCents) : "—"}
                        </Badge>
                        <p className="text-[10px] text-[#737373] dark:text-[#8C8C8C] mt-0.5">
                          Disponível em faturas no painel do paciente
                        </p>
                      </div>
                    )}
                    {paymentStatusChoice === "PAID" && (
                      <div className="text-right">
                        <Badge variant="success">
                          Pago • {serviceObj ? formatBRL(serviceObj.priceCents) : "—"}
                        </Badge>
                        <p className="text-[10px] text-[#737373] dark:text-[#8C8C8C] mt-0.5">
                          Quitado (
                          {paymentMethodChoice === "PIX"
                            ? "Pix"
                            : paymentMethodChoice === "CREDIT_CARD"
                            ? "Cartão de Crédito"
                            : "Presencial"}
                          )
                        </p>
                      </div>
                    )}
                    {paymentStatusChoice === "WAITING" && (
                      <div className="text-right">
                        <Badge variant="warning">
                          Em espera • {serviceObj ? formatBRL(serviceObj.priceCents) : "—"}
                        </Badge>
                        <p className="text-[10px] text-[#737373] dark:text-[#8C8C8C] mt-0.5">
                          A combinar com o paciente
                        </p>
                      </div>
                    )}
                    {paymentStatusChoice === "FREE" && (
                      <div className="text-right">
                        <Badge variant="success">Cortesia • R$ 0,00</Badge>
                        <p className="text-[10px] text-[#737373] dark:text-[#8C8C8C] mt-0.5">
                          Sessão gratuita sem cobrança
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setModalError(null);
                      setCreateStep(3);
                    }}
                    disabled={isSubmitting}
                    className="w-full sm:w-auto justify-center gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar</span>
                  </Button>
                  <Button type="submit" isLoading={isSubmitting} className="w-full sm:w-auto justify-center">
                    Confirmar Agendamento
                  </Button>
                </div>
              </div>
            );
          })()}
        </form>
      </Modal>
    </div>
  );
}

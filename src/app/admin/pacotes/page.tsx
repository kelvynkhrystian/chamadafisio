"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import {
  formatBRL,
  formatDate,
  formatTime,
  formatPackageStatus,
  toLocalDateString,
  parseBrlToCents,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { StepProgress } from "@/components/ui/step-progress";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import {
  BookingDateTimePicker,
  type Slot,
} from "@/components/booking/booking-date-time-picker";
import {
  Boxes,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Trash2,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Video,
  MapPin,
  Check,
  X,
} from "pulsoicon-react";

interface PackageItem {
  id: string;
  title: string;
  description?: string;
  totalPriceCents: number;
  status: "PROPOSED" | "ACCEPTED" | "REJECTED" | "EXPIRED";
  expiresAt?: string;
  acceptedAt?: string;
  patient: {
    fullName: string;
    email: string | null;
  };
  appointments: Array<{
    id: string;
    startAt: string;
    status?: string;
    service: { name: string };
  }>;
  holds: Array<{
    id: string;
    startAt: string;
  }>;
}

type StatusFilter = "ALL" | "ACCEPTED" | "PROPOSED" | "OTHER";

function getPatientInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface PackageSelectedSlot {
  startAt: string;
  endAt: string;
  dateStr: string;
  formattedTime: string;
  modality: "ONLINE" | "PRESENTIAL";
}

export default function AdminPackagesPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [acceptingPackageId, setAcceptingPackageId] = useState<string | null>(null);
  const pathname = usePathname();
  const isEmbedded = pathname !== "/admin/pacotes";
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [patients, setPatients] = useState<Array<{ id: string; fullName: string }>>([]);
  const [services, setServices] = useState<
    Array<{
      id: string;
      name: string;
      durationMinutes: number;
      modality?: "PRESENTIAL" | "ONLINE" | "BOTH";
    }>
  >([]);
  const [clinicTimezone, setClinicTimezone] = useState("America/Sao_Paulo");
  const [isLoading, setIsLoading] = useState(true);

  // Filtros locais
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // Modal Novo Pacote (3 etapas conectadas — Lei da Conectividade Uniforme)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [packageStep, setPackageStep] = useState<1 | 2 | 3>(1);
  const [patientId, setPatientId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [totalPriceBrl, setTotalPriceBrl] = useState("600,00");
  const [serviceId, setServiceId] = useState("");
  const [expiresInDays, setExpiresInDays] = useState(3);

  // Seletor visual de dias/horários do pacote (mesmo design de /agendar)
  const [selectedSlots, setSelectedSlots] = useState<PackageSelectedSlot[]>([]);
  const [pickerDate, setPickerDate] = useState<string>("");
  const [pickerSlots, setPickerSlots] = useState<Slot[]>([]);
  const [isLoadingPickerSlots, setIsLoadingPickerSlots] = useState(false);
  const [pickerSlotError, setPickerSlotError] = useState<string | null>(null);
  const [pickerAutoNotice, setPickerAutoNotice] = useState<string | null>(null);
  const [pickerModality, setPickerModality] = useState<"ONLINE" | "PRESENTIAL">("ONLINE");
  const [showAddAnotherPrompt, setShowAddAnotherPrompt] = useState(false);
  const [lastAddedSlot, setLastAddedSlot] = useState<PackageSelectedSlot | null>(null);

  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Excluir Pacote
  const [deletingPackage, setDeletingPackage] = useState<PackageItem | null>(null);
  const [cancelFutureOnDelete, setCancelFutureOnDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isModalOpen) {
      setPackageStep(1);
      setModalError(null);
      setSelectedSlots([]);
      setShowAddAnotherPrompt(false);
      setLastAddedSlot(null);
      setPickerAutoNotice(null);
      setPickerSlotError(null);
      setPickerDate(toLocalDateString(new Date(), clinicTimezone));
    }
  }, [isModalOpen, clinicTimezone]);

  const recordPackageAcceptance = async (pkg: PackageItem) => {
    const approved = await confirm({
      title: "Registrar aceite do pacote?",
      description: "Confirme após combinar os horários com o paciente. Esta ação registra as sessões na agenda.",
      confirmLabel: "Registrar aceite",
    });
    if (!approved) return;
    setAcceptingPackageId(pkg.id);
    try {
      const response = await fetch(`/api/packages/${pkg.id}/accept`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível registrar o aceite.");
      setPackages((current) => current.map((item) => item.id === pkg.id ? data.package : item));
      toast.success("Pacote confirmado na agenda.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível registrar o aceite.");
    } finally {
      setAcceptingPackageId(null);
    }
  };

  const handleOpenDeleteModal = (pkg: PackageItem) => {
    setDeletingPackage(pkg);
    setCancelFutureOnDelete(false);
    setDeleteError(null);
  };

  const handleConfirmDeletePackage = async () => {
    if (!deletingPackage) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/packages/${deletingPackage.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cancelFutureAppointments: cancelFutureOnDelete,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Não foi possível excluir o pacote.";
        setDeleteError(msg);
        toast.error(msg);
        setIsDeleting(false);
        return;
      }

      const deletedTitle = deletingPackage.title;
      setDeletingPackage(null);
      setIsDeleting(false);
      const okMsg =
        data.cancelledAppointments > 0
          ? `Pacote "${deletedTitle}" excluído e ${data.cancelledAppointments} agendamento(s) futuro(s) cancelado(s).`
          : data.freedHolds > 0
          ? `Proposta "${deletedTitle}" excluída e ${data.freedHolds} reserva(s) temporária(s) liberada(s) na agenda.`
          : `Pacote "${deletedTitle}" excluído com sucesso.`;
      setFeedbackMessage(okMsg);
      toast.success(okMsg);
      fetchPackages();
    } catch {
      const msg = "Erro de comunicação ao tentar excluir o pacote.";
      setDeleteError(msg);
      toast.error(msg);
      setIsDeleting(false);
    }
  };

  const fetchPackages = () => {
    setIsLoading(true);
    fetch("/api/packages")
      .then((r) => r.json())
      .then((d) => {
        setPackages(Array.isArray(d) ? d : []);
        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  };

  useEffect(() => {
    fetchPackages();
    fetch("/api/patients")
      .then((r) => r.json())
      .then((d) => setPatients(Array.isArray(d) ? d : []));
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => setServices(Array.isArray(d) ? d : []));
    fetch("/api/admin/services/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.timezone) setClinicTimezone(d.timezone);
      })
      .catch(() => {});
  }, []);

  const loadPickerSlots = useCallback(
    async (dateStr: string, targetServiceId: string, autoAdvance = false) => {
      if (!dateStr || !targetServiceId) {
        setPickerSlots([]);
        return;
      }

      setIsLoadingPickerSlots(true);
      setPickerSlotError(null);
      if (!autoAdvance) setPickerAutoNotice(null);

      const fetchOneDay = async (d: string): Promise<Slot[]> => {
        const res = await fetch(
          `/api/availability/slots?date=${encodeURIComponent(d)}&serviceId=${encodeURIComponent(
            targetServiceId
          )}&forAdmin=true`
        );
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Não foi possível carregar os horários disponíveis.");
        }
        return Array.isArray(data) ? data : [];
      };

      try {
        const firstDaySlots = await fetchOneDay(dateStr);
        const hasFree = firstDaySlots.some((s) => s.available);

        if (!hasFree && autoAdvance) {
          const [y, m, d] = dateStr.split("-").map(Number);
          const base = new Date(y, m - 1, d, 12, 0, 0);
          for (let offset = 1; offset <= 14; offset++) {
            const candidate = new Date(base);
            candidate.setDate(candidate.getDate() + offset);
            const candidateStr = toLocalDateString(candidate, clinicTimezone);
            const candidateSlots = await fetchOneDay(candidateStr);
            if (candidateSlots.some((s) => s.available)) {
              setPickerDate(candidateStr);
              setPickerSlots(candidateSlots);
              setPickerAutoNotice(
                `Exibindo o próximo dia com horários livres (${candidateStr.split("-").reverse().join("/")}).`
              );
              return;
            }
          }
        }

        setPickerSlots(firstDaySlots);
      } catch (err: unknown) {
        setPickerSlots([]);
        setPickerSlotError(
          err instanceof Error ? err.message : "Erro ao carregar horários disponíveis."
        );
      } finally {
        setIsLoadingPickerSlots(false);
      }
    },
    [clinicTimezone]
  );

  const handlePickPackageSlot = (slot: Slot) => {
    if (selectedSlots.some((s) => s.startAt === slot.startAt)) return;
    const svc = services.find((s) => s.id === serviceId);
    const effectiveModality: "ONLINE" | "PRESENTIAL" =
      svc?.modality === "PRESENTIAL"
        ? "PRESENTIAL"
        : svc?.modality === "ONLINE"
        ? "ONLINE"
        : pickerModality;

    const newSlot: PackageSelectedSlot = {
      startAt: slot.startAt,
      endAt: slot.endAt,
      dateStr: pickerDate,
      formattedTime: slot.formattedTime,
      modality: effectiveModality,
    };

    setSelectedSlots((prev) =>
      [...prev, newSlot].sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      )
    );
    setLastAddedSlot(newSlot);
    setModalError(null);
    setShowAddAnotherPrompt(true);
  };

  const handleRemovePackageSlot = (startAt: string) => {
    setSelectedSlots((prev) => {
      const next = prev.filter((s) => s.startAt !== startAt);
      if (next.length === 0) {
        setShowAddAnotherPrompt(false);
        setLastAddedSlot(null);
      }
      return next;
    });
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setIsSubmitting(true);

    if (!patientId || !title || !serviceId) {
      setModalError("Preencha todos os campos obrigatórios.");
      setIsSubmitting(false);
      return;
    }

    if (selectedSlots.length === 0) {
      setModalError("Selecione pelo menos um dia e horário disponível para o pacote.");
      setIsSubmitting(false);
      return;
    }

    const formattedSlots = selectedSlots.map((s) => ({
      startAt: s.startAt,
      endAt: s.endAt,
      modality: s.modality,
    }));

    const priceCents = parseBrlToCents(totalPriceBrl);
    if (priceCents === null) {
      setModalError("Informe um valor total válido para o pacote (ex: 600,00).");
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch("/api/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          title,
          description,
          totalPriceCents: priceCents,
          serviceId,
          expiresInDays,
          slots: formattedSlots,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Não foi possível criar o pacote.");
        setIsSubmitting(false);
        return;
      }

      setIsModalOpen(false);
      setIsSubmitting(false);
      fetchPackages();
    } catch {
      setModalError("Erro ao comunicar com o servidor.");
      setIsSubmitting(false);
    }
  };

  const acceptedCount = packages.filter((p) => p.status === "ACCEPTED").length;
  const proposedCount = packages.filter((p) => p.status === "PROPOSED").length;
  const otherCount = packages.length - acceptedCount - proposedCount;

  const filteredPackages = packages.filter((pkg) => {
    if (statusFilter === "ACCEPTED" && pkg.status !== "ACCEPTED") return false;
    if (statusFilter === "PROPOSED" && pkg.status !== "PROPOSED") return false;
    if (statusFilter === "OTHER" && (pkg.status === "ACCEPTED" || pkg.status === "PROPOSED")) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      pkg.title.toLowerCase().includes(q) ||
      pkg.patient.fullName.toLowerCase().includes(q) ||
      (pkg.patient.email && pkg.patient.email.toLowerCase().includes(q)) ||
      (pkg.description && pkg.description.toLowerCase().includes(q))
    );
  });

  const filterOptions: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "ALL", label: "Todos", count: packages.length },
    { key: "ACCEPTED", label: "Aceitos", count: acceptedCount },
    { key: "PROPOSED", label: "Propostas", count: proposedCount },
    ...(otherCount > 0 ? [{ key: "OTHER" as StatusFilter, label: "Encerrados", count: otherCount }] : []),
  ];

  return (
    <div className={`space-y-6 ${isEmbedded ? "" : "w-full pb-12"}`}>
      {/* ================= CABEÇALHO PRINCIPAL ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Pacotes de Sessões & Recorrência
          </h2>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-0.5">
            Proponha pacotes com datas pré-fixadas e proteção atômica de agenda.
          </p>
        </div>

        <Button onClick={() => setIsModalOpen(true)} className="h-10 gap-2 w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          <span>Criar Proposta de Pacote</span>
        </Button>
      </div>

      {feedbackMessage && (
        <Alert variant="success">{feedbackMessage}</Alert>
      )}

      {/* ================= BARRA DE BUSCA E FILTRO POR STATUS ================= */}
      {!isLoading && packages.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 md:max-w-sm w-full">
            <Input
              type="text"
              placeholder="Pesquisar por pacote ou paciente..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4 text-[#737373] dark:text-[#8E8E8E]" />}
              className="h-10 rounded-xl bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#262626] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#8E8E8E]"
            />
          </div>

          <HorizontalSubnav fitMobile aria-label="Status dos pacotes" activeValue={statusFilter}>
            {filterOptions.map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                      : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[#E5E5E5] text-[#525252] dark:bg-[#242424] dark:text-[#CCCCCC]"
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </HorizontalSubnav>
        </div>
      )}

      {/* ================= LISTAGEM DE PACOTES ================= */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-64 rounded-2xl bg-[#E5E5E5]/70 dark:bg-[#191919] border border-[#E5E5E5] dark:border-[#2A2A2A] animate-pulse"
            />
          ))}
        </div>
      ) : packages.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-14 h-14 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mb-4">
            <Boxes className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-semibold text-[#171717] dark:text-[#F5F5F5]">
            Nenhum pacote de consultas cadastrado
          </h3>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-1.5 max-w-md leading-relaxed">
            Crie propostas personalizadas para seus pacientes com datas fixas acordadas e proteção atômica de horários.
          </p>
          <Button onClick={() => setIsModalOpen(true)} className="mt-5 gap-2">
            <Plus className="h-4 w-4" />
            <span>Criar Primeira Proposta</span>
          </Button>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-12 h-12 rounded-2xl bg-[#F2F2F2] dark:bg-[#222222] text-[#737373] dark:text-[#A6A6A6] flex items-center justify-center mb-3.5">
            <Search className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
            Nenhum pacote encontrado
          </h3>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-1 mb-4">
            Nenhum pacote corresponde aos filtros aplicados.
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPackages.map((pkg) => {
            const isAccepted = pkg.status === "ACCEPTED";
            const isProposed = pkg.status === "PROPOSED";
            const scheduleItems = isAccepted
              ? pkg.appointments.map((a) => ({
                  id: a.id,
                  startAt: a.startAt,
                  label: a.service?.name || "Sessão confirmada",
                  isHold: false,
                }))
              : pkg.holds.map((h) => ({
                  id: h.id,
                  startAt: h.startAt,
                  label: "Reserva temporária ativa",
                  isHold: true,
                }));

            const sessionCount = scheduleItems.length;
            const perSessionCents =
              sessionCount > 0 ? Math.round(pkg.totalPriceCents / sessionCount) : null;

            return (
              <Card
                key={pkg.id}
                className="group rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] hover:border-[var(--primary)]/50 transition-all duration-200 hover:shadow-md flex flex-col justify-between overflow-hidden"
              >
                <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3.5 flex-1 flex flex-col">
                    {/* Topo: ícone + status + contagem de sessões | valor total + por sessão */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0">
                          <Boxes className="h-5 w-5" />
                        </div>
                        <Badge
                          variant={
                            isAccepted ? "success" : isProposed ? "warning" : "destructive"
                          }
                          className="text-[11px] px-2.5 py-0.5"
                        >
                          {formatPackageStatus(pkg.status)}
                        </Badge>
                        {sessionCount > 0 && (
                          <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-full bg-[#F2F2F2] dark:bg-[#242424] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#CCCCCC]">
                            {sessionCount} {sessionCount === 1 ? "sessão" : "sessões"}
                          </span>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg sm:text-xl font-bold tabular-nums tracking-tight text-[var(--primary)] leading-none whitespace-nowrap">
                          {formatBRL(pkg.totalPriceCents)}
                        </div>
                        {perSessionCents !== null && (
                          <div className="text-[11px] text-[#737373] dark:text-[#8E8E8E] tabular-nums mt-1 whitespace-nowrap">
                            {formatBRL(perSessionCents)} / sessão
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Título & Descrição */}
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5] leading-snug break-words group-hover:text-[var(--primary)] transition-colors">
                        {pkg.title}
                      </h3>
                      {pkg.description && (
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6] leading-relaxed line-clamp-2">
                          {pkg.description}
                        </p>
                      )}
                    </div>

                    {/* Cartão compacto do Paciente */}
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5]/70 dark:border-[#242424]">
                      <div className="w-7 h-7 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] text-[11px] font-bold flex items-center justify-center shrink-0">
                        {getPatientInitials(pkg.patient.fullName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                          {pkg.patient.fullName}
                        </div>
                        {pkg.patient.email && (
                          <div className="text-[11px] text-[#737373] dark:text-[#8E8E8E] truncate">
                            {pkg.patient.email}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Lista Estruturada de Horários */}
                    <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-[#E5E5E5]/80 dark:border-[#222222]">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#525252] dark:text-[#A6A6A6]">
                          <Calendar className="h-3.5 w-3.5 text-[var(--primary)]" />
                          <span>Horários Definidos</span>
                        </span>
                        <span className="text-[11px] tabular-nums text-[#737373] dark:text-[#8E8E8E]">
                          {sessionCount} {sessionCount === 1 ? "horário" : "horários"}
                        </span>
                      </div>

                      {scheduleItems.length > 0 ? (
                        <div className="divide-y divide-[#E5E5E5]/70 dark:divide-[#202020]">
                          {scheduleItems.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 py-2 first:pt-1.5 last:pb-0"
                            >
                              <div className="inline-flex items-center gap-2 text-xs font-medium tabular-nums text-[#171717] dark:text-[#F5F5F5] whitespace-nowrap">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    item.isHold ? "bg-amber-500" : "bg-emerald-500"
                                  }`}
                                />
                                <span>{formatDate(item.startAt)}</span>
                                <span className="text-[#A6A6A6] dark:text-[#555555]">·</span>
                                <span className="text-[#404040] dark:text-[#D0D0D0]">
                                  {formatTime(item.startAt)}
                                </span>
                              </div>

                              {item.isHold ? (
                                <span className="inline-flex items-center self-start sm:self-auto px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/20 whitespace-nowrap">
                                  {item.label}
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#525252] dark:text-[#B5B5B5] truncate sm:text-right">
                                  {item.label}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="py-4 text-center text-xs text-[#737373] dark:text-[#8E8E8E]">
                          Nenhum horário vinculado a este pacote.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rodapé Informativo + Ação Excluir */}
                  <div className="pt-3 border-t border-[#E5E5E5] dark:border-[#262626] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                      {isAccepted ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="tabular-nums">
                            {pkg.acceptedAt
                              ? `Aceito em ${formatDate(pkg.acceptedAt)}`
                              : "Agenda confirmada"}
                          </span>
                        </span>
                      ) : isProposed && pkg.expiresAt ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>Expira em {formatDate(pkg.expiresAt)}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400">
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {pkg.status === "REJECTED" ? "Proposta recusada" : "Prazo expirado"}
                          </span>
                        </span>
                      )}

                      <span className="text-[#737373] dark:text-[#8E8E8E]">
                        {isAccepted
                          ? "Proteção atômica confirmada"
                          : isProposed
                          ? "Aguardando registro do aceite"
                          : "Horários liberados na agenda"}
                      </span>
                    </div>

                    {isProposed && (
                      <Button size="sm" variant="outline" disabled={acceptingPackageId !== null} isLoading={acceptingPackageId === pkg.id} onClick={() => recordPackageAcceptance(pkg)}>
                        Registrar aceite
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenDeleteModal(pkg)}
                      className="h-8 px-2.5 gap-1.5 rounded-lg text-xs text-[#737373] dark:text-[#A6A6A6] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 shrink-0"
                      title="Excluir pacote"
                      aria-label={`Excluir pacote ${pkg.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Excluir</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ================= MODAL CRIAR PACOTE (3 ETAPAS CONECTADAS) ================= */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Propor Novo Pacote de Sessões"
        description="Defina o valor e as datas reservadas para aprovação do paciente"
        maxWidth="lg"
      >
        <form onSubmit={handleCreatePackage} className="space-y-4 text-xs">
          <StepProgress
            variant="compact"
            steps={[
              { id: 1, label: "Pacote e Paciente", shortLabel: "Pacote" },
              { id: 2, label: "Datas e Sessões", shortLabel: "Datas" },
              { id: 3, label: "Revisão e Envio", shortLabel: "Revisão" },
            ]}
            currentStep={packageStep}
            onStepClick={(stepId) => {
              if (stepId < packageStep) {
                setModalError(null);
                setPackageStep(stepId as 1 | 2 | 3);
              }
            }}
          />

          {modalError && <Alert variant="destructive">{modalError}</Alert>}

          {packageStep === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#404040] dark:text-[#E5E5E5]">
                    Paciente Destinatário *
                  </label>
                  <select
                    className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#121212] px-3.5 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs cursor-pointer"
                    value={patientId}
                    onChange={(e) => {
                      setPatientId(e.target.value);
                      setModalError(null);
                    }}
                    required
                  >
                    <option value="">Selecione o paciente...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#404040] dark:text-[#E5E5E5]">
                    Serviço Base *
                  </label>
                  <select
                    className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#121212] px-3.5 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs cursor-pointer"
                    value={serviceId}
                    onChange={(e) => {
                      setServiceId(e.target.value);
                      setModalError(null);
                    }}
                    required
                  >
                    <option value="">Selecione o serviço...</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.durationMinutes} min)
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  label="Título do Pacote *"
                  placeholder="Ex: Pacote de Acompanhamento Mensal (4 Sessões)"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setModalError(null);
                  }}
                  required
                />

                <Input
                  label="Valor Total do Pacote (R$) *"
                  placeholder="600,00"
                  value={totalPriceBrl}
                  onChange={(e) => {
                    setTotalPriceBrl(e.target.value);
                    setModalError(null);
                  }}
                  required
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (!patientId || !serviceId || !title.trim() || !totalPriceBrl.trim()) {
                      setModalError("Preencha o paciente, serviço, título e valor total para avançar.");
                      return;
                    }
                    const svc = services.find((s) => s.id === serviceId);
                    if (svc?.modality === "PRESENTIAL") {
                      setPickerModality("PRESENTIAL");
                    } else if (svc?.modality === "ONLINE") {
                      setPickerModality("ONLINE");
                    }
                    const initialDate =
                      pickerDate || toLocalDateString(new Date(), clinicTimezone);
                    setPickerDate(initialDate);
                    setModalError(null);
                    setShowAddAnotherPrompt(false);
                    setPackageStep(2);
                    loadPickerSlots(initialDate, serviceId, selectedSlots.length === 0);
                  }}
                  className="w-full sm:w-auto gap-1.5"
                >
                  <span>Definir Datas</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {packageStep === 2 && (() => {
            const selectedSvc = services.find((s) => s.id === serviceId);
            return (
              <div className="space-y-4">
                {/* Resumo compacto das sessões já escolhidas neste pacote */}
                {selectedSlots.length > 0 && (
                  <div className="p-3 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold uppercase text-[11px] tracking-wider text-[#525252] dark:text-[#A6A6A6] tabular-nums">
                        Horários marcados neste pacote ({selectedSlots.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedSlots.map((slot, idx) => (
                        <div
                          key={slot.startAt}
                          className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-[#303030] text-xs"
                        >
                          <span className="w-5 h-5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] font-heading font-bold text-[11px] flex items-center justify-center tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-heading font-semibold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                            {formatDate(slot.startAt, clinicTimezone)} às{" "}
                            {formatTime(slot.startAt, clinicTimezone)}
                          </span>
                          <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                            · {slot.modality === "ONLINE" ? "Online" : "Presencial"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePackageSlot(slot.startAt)}
                            className="p-1 rounded-lg text-[#737373] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                            aria-label={`Remover sessão ${idx + 1}`}
                            title="Remover horário"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {showAddAnotherPrompt && lastAddedSlot ? (
                  /* Pergunta direta após marcar um horário no pacote */
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#141414] border border-[var(--primary)]/35 shadow-xs space-y-4 text-center">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        Sessão nº {selectedSlots.length} marcada:{" "}
                        {formatDate(lastAddedSlot.startAt, clinicTimezone)} às{" "}
                        {formatTime(lastAddedSlot.startAt, clinicTimezone)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-heading text-base sm:text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
                        Marcar mais um horário?
                      </h3>
                      <p className="text-xs text-[#737373] dark:text-[#A6A6A6] max-w-md mx-auto leading-relaxed">
                        Escolha outro dia e horário disponível para compor este pacote ou avance para revisar e enviar a proposta ao paciente.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                      <Button
                        type="button"
                        onClick={() => {
                          setShowAddAnotherPrompt(false);
                          setModalError(null);
                        }}
                        className="w-full sm:w-auto gap-1.5"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Sim, marcar mais um horário</span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setModalError(null);
                          setPackageStep(3);
                        }}
                        className="w-full sm:w-auto gap-1.5"
                      >
                        <span>Revisar Proposta ({selectedSlots.length})</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {/* Seletor de formato quando o serviço base permite Online e Presencial */}
                    {selectedSvc?.modality === "BOTH" && (
                      <div className="bg-white dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl p-3 space-y-2">
                        <span className="block text-xs font-semibold text-[#404040] dark:text-[#D0D0D0]">
                          Modalidade para o próximo horário:
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setPickerModality("ONLINE")}
                            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              pickerModality === "ONLINE"
                                ? "bg-[var(--primary)] text-white shadow-xs"
                                : "bg-[#F8F8F8] dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#D0D0D0]"
                            }`}
                          >
                            <Video className="h-3.5 w-3.5" />
                            <span>Online (Vídeo)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPickerModality("PRESENTIAL")}
                            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              pickerModality === "PRESENTIAL"
                                ? "bg-[var(--primary)] text-white shadow-xs"
                                : "bg-[#F8F8F8] dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#D0D0D0]"
                            }`}
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            <span>Presencial</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Mesmo seletor visual de semana e horários do /agendar */}
                    <BookingDateTimePicker
                      selectedDate={pickerDate}
                      onSelectDate={(d) => {
                        setPickerDate(d);
                        setPickerAutoNotice(null);
                        loadPickerSlots(d, serviceId, false);
                      }}
                      slots={pickerSlots}
                      selectedSlot={null}
                      onSelectSlot={handlePickPackageSlot}
                      isLoadingSlots={isLoadingPickerSlots}
                      slotError={pickerSlotError}
                      timezone={clinicTimezone}
                      autoSelectedNotice={pickerAutoNotice}
                      maxWeeks={12}
                      alreadySelectedStartAts={selectedSlots.map((s) => s.startAt)}
                      compact
                    />
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setModalError(null);
                      setShowAddAnotherPrompt(false);
                      setPackageStep(1);
                    }}
                    className="w-full sm:w-auto gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar</span>
                  </Button>
                  <Button
                    type="button"
                    disabled={selectedSlots.length === 0}
                    onClick={() => {
                      if (selectedSlots.length === 0) {
                        setModalError("Marque pelo menos um dia e horário disponível para avançar.");
                        return;
                      }
                      setModalError(null);
                      setPackageStep(3);
                    }}
                    className="w-full sm:w-auto gap-1.5"
                  >
                    <span>Revisar Proposta ({selectedSlots.length})</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })()}

          {packageStep === 3 && (() => {
            const patientObj = patients.find((p) => p.id === patientId);
            const serviceObj = services.find((s) => s.id === serviceId);

            return (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Paciente</span>
                    <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">{patientObj?.fullName || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Pacote</span>
                    <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">{title}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#737373] dark:text-[#A6A6A6]">Serviço Base</span>
                    <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">{serviceObj?.name || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#262626]">
                    <span className="font-semibold text-[#404040] dark:text-[#D0D0D0]">Valor Total</span>
                    <span className="text-sm font-bold text-[var(--primary)] tabular-nums">R$ {totalPriceBrl}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#A6A6A6] block">
                    Horários que serão reservados atomicamente ({selectedSlots.length})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                    {selectedSlots.map((s, idx) => (
                      <div
                        key={s.startAt}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-heading tabular-nums font-semibold text-[#171717] dark:text-[#F5F5F5]">
                          {idx + 1}. {formatDate(s.startAt, clinicTimezone)} às {formatTime(s.startAt, clinicTimezone)}
                        </span>
                        <span className="text-[#737373] dark:text-[#A6A6A6]">
                          {s.modality === "ONLINE" ? "Online" : "Presencial"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setModalError(null);
                      setShowAddAnotherPrompt(false);
                      setPackageStep(2);
                    }}
                    className="w-full sm:w-auto gap-1.5"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Ajustar Datas</span>
                  </Button>
                  <Button type="submit" isLoading={isSubmitting} className="w-full sm:w-auto">
                    Gerar Proposta e Reservar Horários
                  </Button>
                </div>
              </div>
            );
          })()}
        </form>
      </Modal>
      {/* ================= MODAL CONFIRMAR EXCLUSÃO DE PACOTE ================= */}
      <Modal
        isOpen={Boolean(deletingPackage)}
        onClose={() => !isDeleting && setDeletingPackage(null)}
        title="Excluir Pacote"
        description="Esta ação remove o pacote de forma permanente do painel."
        maxWidth="sm"
      >
        {deletingPackage && (() => {
          const nowMs = Date.now();
          const futureApptsCount = deletingPackage.appointments.filter(
            (a) =>
              new Date(a.startAt).getTime() > nowMs &&
              a.status !== "CANCELLED" &&
              a.status !== "LATE_CANCELLED" &&
              a.status !== "COMPLETED"
          ).length;

          return (
            <div className="space-y-4 text-xs">
              {deleteError && <Alert variant="destructive">{deleteError}</Alert>}

              <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-1">
                <p className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
                  {deletingPackage.title}
                </p>
                <p className="text-[#737373] dark:text-[#A6A6A6]">
                  Paciente: <strong className="text-[#404040] dark:text-[#E5E5E5]">{deletingPackage.patient.fullName}</strong> ·{" "}
                  {formatBRL(deletingPackage.totalPriceCents)}
                </p>
              </div>

              {deletingPackage.holds.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    As <strong>{deletingPackage.holds.length} reserva(s) temporária(s)</strong> vinculadas a esta proposta serão liberadas imediatamente na agenda.
                  </span>
                </div>
              )}

              {futureApptsCount > 0 && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cancelFutureOnDelete}
                    onChange={(e) => setCancelFutureOnDelete(e.target.checked)}
                    className="mt-0.5 rounded border-[#CCCCCC] dark:border-[#525252] accent-[var(--primary)] h-4 w-4 shrink-0 cursor-pointer"
                  />
                  <span className="text-[#404040] dark:text-[#D0D0D0] leading-relaxed">
                    Também cancelar os <strong>{futureApptsCount} agendamento(s) futuro(s)</strong> vinculados na agenda{" "}
                    <span className="text-[#737373] dark:text-[#8E8E8E]">
                      (se desmarcado, as sessões permanecem na agenda como consultas avulsas).
                    </span>
                  </span>
                </label>
              )}

              <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                Registros financeiros já aprovados são preservados automaticamente no módulo Financeiro.
              </p>

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isDeleting}
                  onClick={() => setDeletingPackage(null)}
                  className="w-full sm:w-auto justify-center"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  isLoading={isDeleting}
                  onClick={handleConfirmDeletePackage}
                  className="w-full sm:w-auto justify-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Confirmar Exclusão</span>
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

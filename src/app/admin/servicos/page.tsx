"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import Image from "next/image";
import React, { useEffect, useState, useRef } from "react";
import { animateTabContent } from "@/lib/animation/gsap";
import { cn, formatBRL, formatModality, formatConfirmationPolicy, parseBrlToCents } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { StepProgress } from "@/components/ui/step-progress";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import {
  Briefcase,
  Settings,
  Plus,
  Edit,
  Trash2,
  Clock,
  Save,
  CheckCircle2,
  Info,
  Calendar,
  Layers,
  Video,
  MapPin,
  ArrowLeft,
  ArrowRight,
  Boxes,
  Eye,
  EyeOff,
  Image as ImageIcon,
} from "pulsoicon-react";
import { HorariosSettingsSection } from "@/components/admin/settings/HorariosSettingsSection";
import { ServiceSiteOrder } from "@/components/admin/settings/service-site-order";
import { ServiceCardMediaEditor } from "@/components/admin/settings/service-card-media-editor";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import { getServicePortraits, orderSiteServices, type SiteSectionsConfig } from "@/lib/site-sections";
import AdminPackagesPage from "../pacotes/page";

interface Service {
  id: string;
  name: string;
  description?: string;
  priceCents: number;
  isFree: boolean;
  durationMinutes: number;
  bufferMinutes: number;
  modality: "PRESENTIAL" | "ONLINE" | "BOTH";
  confirmationPolicy: "AUTOMATIC" | "UPON_PAYMENT" | "MANUAL_ADMIN" | "PAYMENT_AND_ADMIN";
  cancellationNoticeDays: number;
  isActive: boolean;
}

interface GeneralSettings {
  timezone: string;
  minBookingNoticeHours: number;
  maxBookingHorizonDays: number;
  defaultCancellationNoticeDays: number;
  defaultBufferMinutes: number;
  defaultModality: "PRESENTIAL" | "ONLINE" | "BOTH";
  defaultConfirmationPolicy: "AUTOMATIC" | "UPON_PAYMENT" | "MANUAL_ADMIN" | "PAYMENT_AND_ADMIN";
  allowPatientReschedule: boolean;
}

function renderModalityIcon(modality: Service["modality"], className = "h-5 w-5") {
  if (modality === "ONLINE") return <Video className={className} />;
  if (modality === "PRESENTIAL") return <MapPin className={className} />;
  return <Layers className={className} />;
}

type ServiceTab = "services" | "packages" | "horarios" | "general";

export default function AdminServicesPage() {
  const confirm = useConfirm();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<ServiceTab>("services");
  const tabContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (tabParam === "packages" || tabParam === "pacotes") {
        setActiveTab("packages");
      } else if (tabParam === "horarios" || tabParam === "horario") {
        setActiveTab("horarios");
      } else if (tabParam === "general" || tabParam === "configuracoes") {
        setActiveTab("general");
      } else if (tabParam === "services" || tabParam === "servicos") {
        setActiveTab("services");
      }
    }
  }, []);

  const handleTabChange = (tab: ServiceTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  useEffect(() => {
    animateTabContent(tabContentRef.current);
  }, [activeTab]);

  // ================= ABA 1: SERVIÇOS STATE =================
  const [services, setServices] = useState<Service[]>([]);
  const [isLoadingServices, setIsLoadingServices] = useState(true);
  const [isSiteOrderOpen, setIsSiteOrderOpen] = useState(false);
  const [siteSections, setSiteSections] = useState<SiteSectionsConfig | null>(null);
  const [professionalName, setProfessionalName] = useState("");
  const [editingMedia, setEditingMedia] = useState<Service | null>(null);
  const [loadingMediaId, setLoadingMediaId] = useState<string | null>(null);

  // Modal State (2 etapas conectadas — Lei da Conectividade Uniforme)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [serviceStep, setServiceStep] = useState<1 | 2>(1);
  const [editingService, setEditingService] = useState<Service | null>(null);

  useEffect(() => {
    if (isModalOpen) {
      setServiceStep(1);
      setServiceError(null);
    }
  }, [isModalOpen]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceBrl, setPriceBrl] = useState("180,00");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [isActive, setIsActive] = useState(true);

  const [serviceError, setServiceError] = useState<string | null>(null);
  const [isSubmittingService, setIsSubmittingService] = useState(false);

  // ================= ABA 2: CONFIGURAÇÕES GERAIS STATE =================
  const [timezone, setTimezone] = useState("America/Sao_Paulo");
  const [minBookingNoticeHours, setMinBookingNoticeHours] = useState(24);
  const [maxBookingHorizonDays, setMaxBookingHorizonDays] = useState(30);
  const [defaultCancellationNoticeDays, setDefaultCancellationNoticeDays] = useState(3);
  const [defaultBufferMinutes, setDefaultBufferMinutes] = useState(10);
  const [defaultModality, setDefaultModality] = useState<"PRESENTIAL" | "ONLINE" | "BOTH">("BOTH");
  const [defaultConfirmationPolicy, setDefaultConfirmationPolicy] = useState<
    "AUTOMATIC" | "UPON_PAYMENT" | "MANUAL_ADMIN" | "PAYMENT_AND_ADMIN"
  >("AUTOMATIC");
  const [allowPatientReschedule, setAllowPatientReschedule] = useState(true);

  const [isLoadingGeneral, setIsLoadingGeneral] = useState(false);
  const [isSavingGeneral, setIsSavingGeneral] = useState(false);
  const [generalFeedback, setGeneralFeedback] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  // ================= FETCHING =================
  async function loadSiteMedia() {
    const response = await fetch("/api/site/settings", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data = await response.json();
    setSiteSections(data.sectionsConfig);
    setProfessionalName(data.profile?.displayName || data.profile?.fullName || "");
  }

  async function openMediaEditor(service: Service) {
    setLoadingMediaId(service.id);
    try {
      await loadSiteMedia();
      setEditingMedia(service);
    } catch {
      toast.error("Não foi possível carregar a aparência do serviço.");
    } finally {
      setLoadingMediaId(null);
    }
  }

  const fetchServices = () => {
    setIsLoadingServices(true);
    fetch("/api/services")
      .then((res) => res.json())
      .then((data) => {
        setServices(Array.isArray(data) ? data : []);
        setIsLoadingServices(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoadingServices(false);
      });
  };

  const fetchGeneralSettings = () => {
    setIsLoadingGeneral(true);
    fetch("/api/admin/services/settings")
      .then((res) => res.json())
      .then((data: GeneralSettings) => {
        if (data && !("error" in data)) {
          setTimezone(data.timezone || "America/Sao_Paulo");
          setMinBookingNoticeHours(data.minBookingNoticeHours ?? 24);
          setMaxBookingHorizonDays(data.maxBookingHorizonDays ?? 30);
          setDefaultCancellationNoticeDays(data.defaultCancellationNoticeDays ?? 3);
          setDefaultBufferMinutes(data.defaultBufferMinutes ?? 10);
          setDefaultModality(data.defaultModality || "BOTH");
          setDefaultConfirmationPolicy(data.defaultConfirmationPolicy || "AUTOMATIC");
          setAllowPatientReschedule(data.allowPatientReschedule ?? true);
        }
        setIsLoadingGeneral(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoadingGeneral(false);
      });
  };

  useEffect(() => {
    fetchServices();
    fetchGeneralSettings();
    void loadSiteMedia().catch(() => {});
  }, []);

  // ================= SERVIÇOS HANDLERS =================
  const handleOpenCreate = () => {
    setEditingService(null);
    setName("");
    setDescription("");
    setPriceBrl("180,00");
    setDurationMinutes(60);
    setIsActive(true);
    setServiceError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (s: Service) => {
    setEditingService(s);
    setName(s.name);
    setDescription(s.description || "");
    setPriceBrl((s.priceCents / 100).toFixed(2).replace(".", ","));
    setDurationMinutes(s.durationMinutes);
    setIsActive(s.isActive);
    setServiceError(null);
    setIsModalOpen(true);
  };

  const handleSubmitService = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingService(true);
    setServiceError(null);

    const parsedCents = priceBrl.trim() ? parseBrlToCents(priceBrl) : 0;
    if (parsedCents === null) {
      setServiceError("Informe um valor válido em Reais (ex: 180,00 ou 0 para gratuito).");
      setIsSubmittingService(false);
      return;
    }
    const priceCents = Math.max(0, parsedCents);
    const isFree = priceCents === 0;

    const payload = {
      name,
      description,
      priceCents,
      isFree,
      durationMinutes,
      isActive,
    };

    try {
      const url = editingService
        ? `/api/services/${editingService.id}`
        : "/api/services";
      const method = editingService ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Erro ao salvar serviço.";
        setServiceError(msg);
        toast.error(msg);
        setIsSubmittingService(false);
        return;
      }

      setIsModalOpen(false);
      setIsSubmittingService(false);
      toast.success(
        editingService ? "Serviço atualizado com sucesso!" : "Novo serviço cadastrado com sucesso!"
      );
      fetchServices();
    } catch {
      const msg = "Erro de conexão ao salvar serviço.";
      setServiceError(msg);
      toast.error(msg);
      setIsSubmittingService(false);
    }
  };

  const handleToggleServiceActive = async (service: Service) => {
    const nextActive = !service.isActive;
    if (!nextActive) {
      const ok = await confirm({
        title: "Ocultar serviço do catálogo público?",
        description: `O serviço "${service.name}" ficará inativo e não aparecerá para novos agendamentos, preservando o histórico existente.`,
        confirmLabel: "Desativar serviço",
        variant: "warning",
      });
      if (!ok) return;
    }

    try {
      const res = await fetch(`/api/services/${service.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Não foi possível atualizar o status do serviço.");
        return;
      }
      toast.success(
        nextActive
          ? `"${service.name}" reativado e visível no agendamento público.`
          : `"${service.name}" desativado do catálogo público.`
      );
      fetchServices();
    } catch {
      toast.error("Erro de conexão ao atualizar status do serviço.");
    }
  };

  const handleDeleteService = async (service: Service) => {
    const ok = await confirm({
      title: "Apagar serviço permanentemente?",
      description: `Deseja excluir definitivamente o serviço "${service.name}" do sistema?`,
      details:
        "Esta ação não pode ser desfeita. Caso o serviço já possua agendamentos vinculados no histórico, o sistema impedirá a exclusão física e oferecerá apenas desativá-lo.",
      confirmLabel: "Apagar permanentemente",
      variant: "danger",
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/services/${service.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        toast.success(`Serviço "${service.name}" apagado permanentemente.`);
        fetchServices();
        return;
      }

      if (res.status === 409) {
        if (service.isActive) {
          const shouldDeactivate = await confirm({
            title: "Serviço possui agendamentos no histórico",
            description:
              data.error ||
              "Este serviço possui agendamentos vinculados e não pode ser apagado fisicamente.",
            details: "Você pode desativá-lo agora para que deixe de aparecer no agendamento público.",
            confirmLabel: "Desativar serviço",
            variant: "warning",
          });
          if (shouldDeactivate) {
            const deactRes = await fetch(`/api/services/${service.id}?mode=deactivate`, {
              method: "DELETE",
            });
            if (deactRes.ok) {
              toast.success(`Serviço "${service.name}" desativado do catálogo público.`);
              fetchServices();
            } else {
              toast.error("Erro ao desativar serviço.");
            }
          }
        } else {
          toast.warning(
            data.error ||
              "Este serviço possui agendamentos vinculados e já está inativo no catálogo.",
            "Não foi possível apagar"
          );
        }
        return;
      }

      toast.error(data.error || "Erro ao apagar serviço.");
    } catch {
      toast.error("Erro de conexão ao apagar serviço.");
    }
  };

  // ================= CONFIGURAÇÕES GERAIS HANDLER =================
  const handleSaveGeneralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingGeneral(true);
    setGeneralFeedback(null);
    setGeneralError(null);

    try {
      const res = await fetch("/api/admin/services/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timezone,
          minBookingNoticeHours,
          maxBookingHorizonDays,
          defaultCancellationNoticeDays,
          defaultBufferMinutes,
          defaultModality,
          defaultConfirmationPolicy,
          allowPatientReschedule,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Erro ao salvar configurações gerais.";
        setGeneralError(msg);
        toast.error(msg);
      } else {
        const msg = "Configurações gerais de agendamento e serviços salvas com sucesso!";
        setGeneralFeedback(msg);
        toast.success(msg);
        fetchServices();
      }
    } catch {
      const msg = "Erro de conexão ao salvar configurações gerais.";
      setGeneralError(msg);
      toast.error(msg);
    } finally {
      setIsSavingGeneral(false);
    }
  };

  const activeServicesCount = services.filter((s) => s.isActive).length;
  const inactiveServicesCount = services.length - activeServicesCount;

  const sitePositions = new Map(
    orderSiteServices(services.filter(({ isActive }) => isActive), siteSections?.siteServiceOrder ?? [])
      .map((service, index) => [service.id, index])
  );
  const fallbackPortraits = getServicePortraits(siteSections?.diferenciais.items ?? [], professionalName);
  const fallbackIcons = ["Brain", "Heart", "Compass", "Sparkles", "User"];
  function getCardAppearance(serviceId: string) {
    const index = sitePositions.get(serviceId);
    return {
      current: siteSections?.atendimentos.cardMedia[serviceId],
      defaultPortrait: index === undefined ? null : fallbackPortraits[index % fallbackPortraits.length],
      defaultIcon: fallbackIcons[(index ?? 0) % fallbackIcons.length],
    };
  }

  return (
    <div className="space-y-6 w-full pb-12">
      {/* ================= CABEÇALHO PRINCIPAL ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Serviços & Políticas
          </h1>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-0.5">
            Gerencie o catálogo de atendimentos clínicos, pacotes de sessões, horários de atendimento e políticas operacionais.
          </p>
        </div>

        {activeTab === "services" && (
          <Button onClick={handleOpenCreate} className="h-10 gap-2 w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            <span>Novo Serviço</span>
          </Button>
        )}
      </div>

      {/* ================= NAVEGAÇÃO INTERNA EM ABAS (SEGMENTADA) ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <HorizontalSubnav fitMobile aria-label="Seções de serviços" activeValue={activeTab}>
          <button
            type="button"
            onClick={() => handleTabChange("services")}
            aria-pressed={activeTab === "services"}
            className={`flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "services"
                ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
            }`}
          >
            <Briefcase className="h-4 w-4 shrink-0" />
            <span>Serviços</span>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                activeTab === "services"
                  ? "bg-white/20 text-white"
                  : "bg-[#E5E5E5] text-[#525252] dark:bg-[#242424] dark:text-[#CCCCCC]"
              }`}
            >
              {services.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("packages")}
            aria-pressed={activeTab === "packages"}
            className={`flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "packages"
                ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
            }`}
          >
            <Boxes className="h-4 w-4 shrink-0" />
            <span>Pacotes</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("horarios")}
            aria-pressed={activeTab === "horarios"}
            className={`flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "horarios"
                ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
            }`}
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span>Horários</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("general")}
            aria-pressed={activeTab === "general"}
            className={`flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "general"
                ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span className="truncate">Configurações Gerais</span>
          </button>
        </HorizontalSubnav>

        {activeTab === "services" && !isLoadingServices && services.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#737373] dark:text-[#A6A6A6] tabular-nums">
            {activeServicesCount > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setIsSiteOrderOpen(true)}>
                Ordenar no site
              </Button>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <strong className="text-[#171717] dark:text-[#F5F5F5]">{activeServicesCount}</strong>
              <span>{activeServicesCount === 1 ? "ativo" : "ativos"}</span>
            </span>
            {inactiveServicesCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#737373]" />
                <strong className="text-[#171717] dark:text-[#F5F5F5]">{inactiveServicesCount}</strong>
                <span>{inactiveServicesCount === 1 ? "inativo" : "inativos"}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {isSiteOrderOpen && <ServiceSiteOrder services={services} onClose={() => setIsSiteOrderOpen(false)} />}
      {editingMedia && (
        <ServiceCardMediaEditor
          key={editingMedia.id}
          service={editingMedia}
          {...getCardAppearance(editingMedia.id)}
          onClose={() => setEditingMedia(null)}
          onSave={(media) => {
            setSiteSections((previous) => previous && ({
              ...previous,
              atendimentos: {
                ...previous.atendimentos,
                cardMedia: { ...previous.atendimentos.cardMedia, [editingMedia.id]: media },
              },
            }));
            setEditingMedia(null);
          }}
        />
      )}

      {/* ================= CONTEÚDO DAS ABAS COM TRANSIÇÃO ================= */}
      <div ref={tabContentRef}>
        {/* ================= ABA 1: CATÁLOGO DE SERVIÇOS ================= */}
        {activeTab === "services" && (
          <div className="space-y-4">
            {isLoadingServices ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-60 rounded-2xl bg-[#E5E5E5]/70 dark:bg-[#191919] border border-[#E5E5E5] dark:border-[#2A2A2A] animate-pulse"
                  />
                ))}
              </div>
            ) : services.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((service) => {
                  const { current, defaultPortrait, defaultIcon } = getCardAppearance(service.id);
                  const portrait = current?.mediaMode === "icon" ? null : current?.portraitUrl ?? defaultPortrait;
                  return (
                  <Card
                    key={service.id}
                    className={`group rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition-all duration-200 flex flex-col justify-between overflow-hidden ${
                      !service.isActive
                        ? "opacity-70 bg-[#FAFAFA] dark:bg-[#151515]"
                        : "hover:border-[var(--primary)]/50 hover:shadow-md"
                    }`}
                  >
                    <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                      {/* Topo fixo: ícone de modalidade + badge de status à esquerda | preço tabular à direita */}
                      <div className="space-y-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className="relative size-10 overflow-hidden rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0">
                              {portrait ? (
                                <Image src={portrait} alt="" fill sizes="40px" className="object-contain" />
                              ) : (
                                <ThemeIcon iconName={current?.icon || defaultIcon} className="size-5" alt="" />
                              )}
                            </div>
                            {!service.isActive ? (
                              <Badge variant="destructive" className="text-[11px] px-2.5 py-0.5">
                                Inativo
                              </Badge>
                            ) : (
                              <Badge variant="success" className="text-[11px] px-2.5 py-0.5">
                                Ativo
                              </Badge>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-lg sm:text-xl font-bold tabular-nums tracking-tight text-[var(--primary)] leading-none whitespace-nowrap">
                              {service.isFree ? "Gratuito" : formatBRL(service.priceCents)}
                            </div>
                            <div className="text-[11px] text-[#737373] dark:text-[#8E8E8E] mt-1">
                              {service.isFree ? "Sem custo" : "por sessão"}
                            </div>
                          </div>
                        </div>

                        {/* Título & Descrição (largura total — nunca quebra badge órfão) */}
                        <div className="space-y-1.5">
                          <h3 className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5] leading-snug group-hover:text-[var(--primary)] transition-colors">
                            {service.name}
                          </h3>
                          <p className="text-xs text-[#737373] dark:text-[#A6A6A6] leading-relaxed line-clamp-2 min-h-[2.25rem]">
                            {service.description || "Sem descrição informada."}
                          </p>
                        </div>

                        {/* Painel Embutido de Especificações Clínicas */}
                        <div className="p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5]/80 dark:border-[#242424] space-y-2.5">
                          <div className="grid grid-cols-2 gap-3">
                            <div className="min-w-0">
                              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
                                Duração
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5 text-xs font-semibold tabular-nums text-[#171717] dark:text-[#F5F5F5]">
                                <Clock className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                                <span>{service.durationMinutes} minutos</span>
                              </div>
                            </div>

                            <div className="min-w-0">
                              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
                                Modalidade
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5 text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                                <span className="text-[var(--primary)] shrink-0">
                                  {renderModalityIcon(service.modality, "h-3.5 w-3.5")}
                                </span>
                                <span className="truncate">{formatModality(service.modality)}</span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-[#E5E5E5]/70 dark:border-[#222222] flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 text-[#737373] dark:text-[#8E8E8E]">
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                              <span>Confirmação</span>
                            </span>
                            <span className="font-medium text-[#171717] dark:text-[#E5E5E5] text-right">
                              {formatConfirmationPolicy(service.confirmationPolicy)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Rodapé de Status e Ações */}
                      <div className="pt-3 border-t border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#737373] dark:text-[#A6A6A6] min-w-0">
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              service.isActive ? "bg-emerald-500" : "bg-[#737373]"
                            }`}
                          />
                          <span className="truncate">
                            {service.isActive ? "Visível no agendamento público" : "Oculto na agenda pública"}
                          </span>
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleServiceActive(service)}
                            className="h-8 px-2.5 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#525252] dark:text-[#CCCCCC] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                            title={service.isActive ? "Ocultar do catálogo" : "Reativar serviço"}
                          >
                            {service.isActive ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Desativar</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Reativar</span>
                              </>
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenEdit(service)}
                            className="h-8 px-3 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#404040] dark:text-[#E5E5E5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                          >
                            <Edit className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteService(service)}
                            className="group/trash h-8 w-8 p-0 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#737373] dark:text-[#A6A6A6] hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/40 dark:hover:border-red-500/40 hover:bg-red-500/10 dark:hover:bg-red-500/10 transition-all duration-200 hover:scale-105 active:scale-95 flex items-center justify-center shrink-0 cursor-pointer shadow-2xs"
                            title="Apagar serviço"
                            aria-label="Apagar serviço"
                          >
                            <Trash2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover/trash:-rotate-12 group-hover/trash:scale-110" />
                          </Button>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loadingMediaId !== null}
                        isLoading={loadingMediaId === service.id}
                        onClick={() => void openMediaEditor(service)}
                        className="self-start gap-2"
                      >
                        <ImageIcon className="size-4" aria-hidden="true" />
                        Foto ou ícone
                      </Button>
                    </CardContent>
                  </Card>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
                <div className="w-14 h-14 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mb-4">
                  <Briefcase className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Nenhum serviço cadastrado
                </h3>
                <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-1.5 max-w-md mx-auto leading-relaxed">
                  Crie o primeiro serviço clínico para que seus pacientes possam agendar atendimentos presenciais ou online.
                </p>
                <Button onClick={handleOpenCreate} className="mt-5 gap-2">
                  <Plus className="h-4 w-4" />
                  <span>Cadastrar Primeiro Serviço</span>
                </Button>
              </div>
            )}

            {/* ================= MODAL CRIAR / EDITAR SERVIÇO (2 ETAPAS CONECTADAS) ================= */}
            <Modal
              isOpen={isModalOpen}
              onClose={() => setIsModalOpen(false)}
              title={editingService ? "Editar Serviço" : "Cadastrar Novo Serviço"}
              description="Preencha as informações essenciais específicas deste atendimento clínico"
              maxWidth="md"
            >
              <form onSubmit={handleSubmitService} className="space-y-4">
                <StepProgress
                  variant="compact"
                  steps={[
                    { id: 1, label: "Identificação", shortLabel: "Dados" },
                    { id: 2, label: "Valor e Duração", shortLabel: "Valor" },
                  ]}
                  currentStep={serviceStep}
                  allowForwardClick={Boolean(editingService || name.trim())}
                  onStepClick={(stepId) => {
                    if (stepId === 2 && !name.trim()) {
                      setServiceError("Informe o nome do serviço antes de avançar.");
                      return;
                    }
                    setServiceError(null);
                    setServiceStep(stepId as 1 | 2);
                  }}
                />

                {serviceError && <Alert variant="destructive">{serviceError}</Alert>}

                {serviceStep === 1 && (
                  <div className="space-y-4">
                    <Input
                      label="Nome do Serviço *"
                      placeholder="Ex: Psicoterapia Individual (Online)"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setServiceError(null);
                      }}
                      required
                    />

                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                        Descrição Detalhada
                      </label>
                      <textarea
                        rows={4}
                        className="flex w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] px-3 py-2 text-sm text-[#171717] dark:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                        placeholder="Explique o objetivo e o formato deste atendimento..."
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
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
                          if (!name.trim()) {
                            setServiceError("Informe o nome do serviço para continuar.");
                            return;
                          }
                          setServiceError(null);
                          setServiceStep(2);
                        }}
                        className="w-full sm:w-auto gap-1.5"
                      >
                        <span>Continuar</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}

                {serviceStep === 2 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Input
                          label="Preço em Reais (R$)"
                          placeholder="180,00"
                          value={priceBrl}
                          onChange={(e) => setPriceBrl(e.target.value)}
                        />
                      </div>

                      <Input
                        label="Duração em Minutos *"
                        type="number"
                        min={15}
                        step={5}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        required
                      />
                    </div>

                    <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                      <div className="flex items-center justify-between p-3.5 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#F8F8F8] dark:bg-[#141414]">
                        <div className="pr-4">
                          <label
                            htmlFor="service-active-toggle"
                            className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5] block cursor-pointer"
                          >
                            Serviço ativo
                          </label>
                          <span className="text-xs text-[#737373] dark:text-[#8C8C8C] block mt-0.5">
                            {isActive
                              ? "Visível no catálogo e disponível para agendamento público"
                              : "Oculto no catálogo de agendamento público"}
                          </span>
                        </div>
                        <button
                          id="service-active-toggle"
                          type="button"
                          role="switch"
                          aria-checked={isActive}
                          aria-label="Serviço ativo"
                          onClick={() => setIsActive(!isActive)}
                          className={cn(
                            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#202020]",
                            isActive
                              ? "bg-[var(--button-bg,var(--primary))] border-[var(--button-bg,var(--primary))] dark:bg-[var(--dark-accent,var(--button-bg,var(--primary)))] dark:border-[var(--dark-accent,var(--button-bg,var(--primary)))]"
                              : "bg-[#D4D4D8] border-[#C4C4CC] dark:bg-[#2C2C2C] dark:border-[#393939]"
                          )}
                        >
                          <span
                            className={cn(
                              "pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform",
                              isActive ? "translate-x-5" : "translate-x-1"
                            )}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex items-start gap-2.5 text-xs text-[#525252] dark:text-[#A6A6A6]">
                      <Info className="h-4 w-4 text-[var(--primary)] shrink-0 mt-0.5" />
                      <span>
                        Regras operacionais de <strong>intervalo entre sessões (buffer)</strong>,{" "}
                        <strong>prazo de cancelamento</strong> e{" "}
                        <strong>política de confirmação</strong> são gerenciadas globalmente na aba{" "}
                        <strong>Configurações Gerais</strong>.
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:justify-between gap-2.5 sm:gap-3 pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setServiceError(null);
                          setServiceStep(1);
                        }}
                        className="w-full sm:w-auto gap-1.5"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Voltar</span>
                      </Button>
                      <Button type="submit" isLoading={isSubmittingService} className="w-full sm:w-auto">
                        {editingService ? "Salvar Alterações" : "Cadastrar Serviço"}
                      </Button>
                    </div>
                  </div>
                )}
              </form>
            </Modal>
          </div>
        )}

        {/* ================= ABA 2: PACOTES DE SESSÕES ================= */}
        {activeTab === "packages" && (
          <div className="space-y-4">
            <AdminPackagesPage />
          </div>
        )}

        {/* ================= ABA 3: HORÁRIOS DE ATENDIMENTO ================= */}
        {activeTab === "horarios" && (
          <div className="space-y-4">
            <HorariosSettingsSection />
          </div>
        )}

        {/* ================= ABA 4: CONFIGURAÇÕES GERAIS ================= */}
        {activeTab === "general" && (
          <form onSubmit={handleSaveGeneralSettings} className="space-y-5">
            {generalFeedback && (
              <Alert variant="success" title="Configurações Salvas">
                {generalFeedback}
              </Alert>
            )}

            {generalError && (
              <Alert variant="destructive" title="Erro ao Salvar">
                {generalError}
              </Alert>
            )}

            {/* CARD 1: POLÍTICAS DE AGENDAMENTO E PRAZOS */}
            <Card className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] shadow-2xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
              <CardHeader className="p-5 sm:p-6 pb-4 border-b border-[#E5E5E5] dark:border-[#262626]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">
                      Políticas de Agendamento e Horários
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Defina o fuso horário, a antecedência mínima e os horizontes para abertura de agenda.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-5 sm:p-6 space-y-4">
                {isLoadingGeneral ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-20 rounded-xl bg-[#E5E5E5]/70 dark:bg-[#141414] animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                        Fuso Horário Padrão do Consultório
                      </label>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#121212] px-3.5 py-2 text-sm text-[#171717] dark:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/30 focus-visible:border-[var(--primary)] transition-all shadow-2xs cursor-pointer"
                      >
                        <option value="America/Sao_Paulo">Brasília (America/Sao_Paulo - GMT-3)</option>
                        <option value="America/Manaus">Manaus (America/Manaus - GMT-4)</option>
                        <option value="America/Belem">Belém (America/Belem - GMT-3)</option>
                        <option value="America/Cuiaba">Cuiabá (America/Cuiaba - GMT-4)</option>
                        <option value="America/Fortaleza">Fortaleza (America/Fortaleza - GMT-3)</option>
                      </select>
                      <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                        Base temporal utilizada para todos os cálculos de slots e lembretes aos pacientes.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                        Antecedência Mínima para Reserva (Horas)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={minBookingNoticeHours}
                        onChange={(e) => setMinBookingNoticeHours(Number(e.target.value))}
                        className="dark:bg-[#121212] dark:border-[#2E2E2E] tabular-nums"
                      />
                      <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                        Tempo mínimo prévio exigido para que um paciente possa agendar um novo horário.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                        Horizonte Máximo de Agendamento (Dias à frente)
                      </label>
                      <Input
                        type="number"
                        min={1}
                        value={maxBookingHorizonDays}
                        onChange={(e) => setMaxBookingHorizonDays(Number(e.target.value))}
                        className="dark:bg-[#121212] dark:border-[#2E2E2E] tabular-nums"
                      />
                      <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                        Limite máximo de dias futuros disponibilizados para agendamento na agenda pública.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                        Prazo Limite para Cancelamento sem Penalidade (Dias)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={30}
                        value={defaultCancellationNoticeDays}
                        onChange={(e) => setDefaultCancellationNoticeDays(Number(e.target.value))}
                        className="dark:bg-[#121212] dark:border-[#2E2E2E] tabular-nums"
                      />
                      <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                        Padrão do contrato terapêutico: 3 dias úteis de antecedência mínima.
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* CARD 2: OPERAÇÃO DE ATENDIMENTOS & CONFIRMAÇÕES */}
            <Card className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] shadow-2xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
              <CardHeader className="p-5 sm:p-6 pb-4 border-b border-[#E5E5E5] dark:border-[#262626]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">
                      Operação das Sessões & Confirmações Globais
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Defina o intervalo entre consultas, a modalidade padrão e o fluxo de confirmação dos atendimentos.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                      Buffer / Intervalo entre Atendimentos (Minutos)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      step={5}
                      value={defaultBufferMinutes}
                      onChange={(e) => setDefaultBufferMinutes(Number(e.target.value))}
                      className="dark:bg-[#121212] dark:border-[#2E2E2E] tabular-nums"
                    />
                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                      Tempo de resguardo reservado na agenda após cada consulta para anotações clínicas e intervalo.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                      Modalidade Padrão do Consultório
                    </label>
                    <select
                      value={defaultModality}
                      onChange={(e) => setDefaultModality(e.target.value as "PRESENTIAL" | "ONLINE" | "BOTH")}
                      className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#121212] px-3.5 py-2 text-sm text-[#171717] dark:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/30 focus-visible:border-[var(--primary)] transition-all shadow-2xs cursor-pointer"
                    >
                      <option value="BOTH">Ambas (Presencial e Online)</option>
                      <option value="ONLINE">Apenas Online (Teleconsulta)</option>
                      <option value="PRESENTIAL">Apenas Presencial no Consultório</option>
                    </select>
                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                      Formato de atendimento padrão oferecido nos serviços do consultório.
                    </p>
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="block text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                      Política de Confirmação Padrão
                    </label>
                    <select
                      value={defaultConfirmationPolicy}
                      onChange={(e) =>
                        setDefaultConfirmationPolicy(
                          e.target.value as "AUTOMATIC" | "UPON_PAYMENT" | "MANUAL_ADMIN" | "PAYMENT_AND_ADMIN"
                        )
                      }
                      className="flex h-10 w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#121212] px-3.5 py-2 text-sm text-[#171717] dark:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/30 focus-visible:border-[var(--primary)] transition-all shadow-2xs cursor-pointer"
                    >
                      <option value="AUTOMATIC">Automática após agendamento válido</option>
                      <option value="UPON_PAYMENT">Apenas após pagamento online confirmado</option>
                      <option value="MANUAL_ADMIN">Apenas após aprovação manual do profissional</option>
                      <option value="PAYMENT_AND_ADMIN">Após pagamento E aprovação manual</option>
                    </select>
                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                      Define o fluxo de validação e confirmação dos horários agendados pelos pacientes.
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#262626] space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#262626] hover:border-[var(--primary)]/40 transition-colors">
                    <input
                      type="checkbox"
                      checked={allowPatientReschedule}
                      onChange={(e) => setAllowPatientReschedule(e.target.checked)}
                      className="rounded border-[#CCCCCC] dark:border-[#525252] text-[var(--primary)] focus:ring-[var(--primary)] h-4 w-4 shrink-0"
                    />
                    <span className="text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                      Permitir que o próprio paciente solicite remarcação de consulta pelo portal
                    </span>
                  </label>

                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                    Ao salvar, intervalo, modalidade, confirmação e prazo de cancelamento são aplicados a todos os serviços ativos.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* BOTÃO SALVAR CONFIGURAÇÕES */}
            <div className="flex justify-end pt-1">
              <Button type="submit" isLoading={isSavingGeneral} className="h-10 w-full sm:w-auto gap-2">
                <Save className="h-4 w-4" />
                <span>Salvar Configurações Gerais</span>
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

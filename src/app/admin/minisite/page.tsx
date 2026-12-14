"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/feedback-provider";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import { IconPickerModal } from "@/components/minisite/icon-picker-modal";
import { MiniSiteMediaSlotCard } from "@/components/admin/minisite-media-slot-card";
import { HeroBackgroundColorPanel } from "@/components/admin/hero-background-color-panel";
import { useSiteMedia } from "@/components/admin/use-site-media";
import { DEFAULT_HERO_BENEFITS, HeroBenefitItem } from "@/lib/minisite-icons";
import {
  SiteSectionsConfig,
  type DiferencialItemConfig,
  type ServiceCardMedia,
  DEFAULT_SITE_SECTIONS_CONFIG,
  DEVELOPER_ATTRIBUTION,
  cloneDefaultSiteSectionsConfig,
  diferencialPortraitUrlSchema,
  getDiferencialPortrait,
  getServicePortraits,
  orderSiteServices,
  parseSiteSectionsConfig,
} from "@/lib/site-sections";
import {
  formatFullAddress,
  getGoogleMapsDestinationUrl,
  buildWhatsAppChatUrl,
} from "@/lib/minisite-helpers";
import {
  AlertTriangle,
  Globe,
  Save,
  ExternalLink,
  Sparkles,
  MapPin,
  MessageCircle,
  Upload,
  Trash2,
  RotateCcw,
  Info,
  CheckCircle2,
  Compass,
  ArrowRight,
  Briefcase,
  UserRound,
  Award,
  ListChecks,
  MessageSquareQuote,
  Megaphone,
  PanelBottom,
  Plus,
  Lock,
  ShieldCheck,
  Cookie,
  FileText,
  Star,
  Film,
} from "pulsoicon-react";

interface LegalPageSummary {
  id: string;
  title: string;
  isPublished: boolean;
}

interface ActiveServiceSummary {
  id: string;
  name: string;
  modality: string;
  durationMinutes: number;
  priceCents: number;
}

type IconTarget =
  | { type: "benefit"; index: number }
  | { type: "diferencial"; index: number }
  | { type: "service"; id: string }
  | { type: "comoFunciona"; index: number }
  | null;

const SECTION_NAV_ITEMS = [
  { id: "sec-1", number: "1", label: "Início / Hero" },
  { id: "sec-2", number: "2", label: "Atendimentos" },
  { id: "sec-3", number: "3", label: "Sobre Mim" },
  { id: "sec-4", number: "4", label: "Diferenciais" },
  { id: "sec-5", number: "5", label: "Como Funciona" },
  { id: "sec-6", number: "6", label: "Depoimentos" },
  { id: "sec-7", number: "7", label: "Localização & Contato" },
  { id: "sec-8", number: "8", label: "Chamada Final" },
  { id: "sec-9", number: "9", label: "Rodapé" },
];

export default function AdminMiniSitePage() {
  const { toast } = useToast();
  // Seção 1 & Dados Gerais
  const [clinicName, setClinicName] = useState("");
  const [tagline, setTagline] = useState("");
  const [heroTitle, setHeroTitle] = useState("");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [aboutText, setAboutText] = useState("");

  // Identidade Pública, Contatos Públicos & Resumos de Módulos do Site
  const [professionalName, setProfessionalName] = useState("");
  const [professionalDisplayName, setProfessionalDisplayName] = useState("");
  const [professionalTitle, setProfessionalTitle] = useState("");
  const [crpCrm, setCrpCrm] = useState("");
  const [bio, setBio] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [instagram, setInstagram] = useState("");
  const [activeServices, setActiveServices] = useState<ActiveServiceSummary[]>([]);
  const [legalPages, setLegalPages] = useState<LegalPageSummary[]>([]);

  // Mídias & Animações do Site (Hero Desktop, Hero Mobile, Sobre Mim) — isoladas no menu Site
  const siteMedia = useSiteMedia();

  // Benefícios / Indicadores do Hero
  const [benefits, setBenefits] = useState<HeroBenefitItem[]>(DEFAULT_HERO_BENEFITS);

  // Biblioteca de Ícones Compartilhada (Hero Benefícios, Diferenciais, Como Funciona)
  const [iconPickerTarget, setIconPickerTarget] = useState<IconTarget>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadingPortraitId, setUploadingPortraitId] = useState<string | null>(null);
  const abandonedMediaUrlsRef = useRef<Set<string>>(new Set());

  const trackAbandonedMediaUrl = (url: string | null | undefined) => {
    if (typeof url === "string" && url.trim().length > 0) {
      abandonedMediaUrlsRef.current.add(url.trim());
    }
  };

  // Configurações Estruturadas de Todas as Seções do Site
  const [sectionsConfig, setSectionsConfig] = useState<SiteSectionsConfig>(
    cloneDefaultSiteSectionsConfig
  );

  // Localização do Consultório Físico
  const [address, setAddress] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [addressComplement, setAddressComplement] = useState("");
  const [addressNeighborhood, setAddressNeighborhood] = useState("");
  const [addressCity, setAddressCity] = useState("");
  const [addressState, setAddressState] = useState("");
  const [addressPostalCode, setAddressPostalCode] = useState("");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [googleMapsEmbedUrl, setGoogleMapsEmbedUrl] = useState("");
  const [showLocation, setShowLocation] = useState(true);

  // Integração com WhatsApp (Número centralizado no Perfil)
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [whatsappDefaultMessage, setWhatsappDefaultMessage] = useState(
    "Olá! Conheci seu trabalho pelo site e gostaria de saber mais sobre os atendimentos e como agendar uma consulta."
  );
  const [showFloatingWhatsApp, setShowFloatingWhatsApp] = useState(true);

  // Navegação por Abas Independentes do Site & Proteção de Alterações Não Salvas
  const [activeSectionTab, setActiveSectionTab] = useState<string>("sec-1");
  const [pendingTabTarget, setPendingTabTarget] = useState<string | null>(null);
  const [isSavingSection, setIsSavingSection] = useState<string | null>(null);
  const [sectionSaveFeedback, setSectionSaveFeedback] = useState<{
    secId: string;
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [baselines, setBaselines] = useState<Record<string, any> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/site/settings").then((r) => r.json()),
      fetch("/api/admin/information-pages")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([data, infoData]) => {
        const nextClinicName = data?.site?.clinicName || "";
        const nextTagline = data?.site?.tagline || "";
        const nextHeroTitle = data?.site?.heroTitle || "";
        const nextHeroSubtitle = data?.site?.heroSubtitle || "";
        const nextAboutText = data?.site?.aboutText || "";
        const nextWhatsappNumber = data?.site?.whatsappNumber || "";
        const nextPhone = data?.site?.phone || "";
        const nextEmail = data?.site?.email || "";
        const nextInstagram = data?.site?.instagram || "";
        const nextAddress = data?.site?.address || "";
        const nextAddressNumber = data?.site?.addressNumber || "";
        const nextAddressComplement = data?.site?.addressComplement || "";
        const nextAddressNeighborhood = data?.site?.addressNeighborhood || "";
        const nextAddressCity = data?.site?.addressCity || "";
        const nextAddressState = data?.site?.addressState || "";
        const nextAddressPostalCode = data?.site?.addressPostalCode || "";
        const nextGoogleMapsUrl = data?.site?.googleMapsUrl || "";
        const nextGoogleMapsEmbedUrl = data?.site?.googleMapsEmbedUrl || "";
        const nextShowLocation =
          data?.site?.showLocation !== undefined ? data.site.showLocation : true;
        const nextWhatsappDefaultMessage =
          data?.site?.whatsappDefaultMessage ||
          "Olá! Conheci seu trabalho pelo site e gostaria de saber mais sobre os atendimentos e como agendar uma consulta.";
        const nextShowFloatingWhatsApp =
          data?.site?.showFloatingWhatsApp !== undefined ? data.site.showFloatingWhatsApp : true;

        let nextBenefits = DEFAULT_HERO_BENEFITS;
        if (data?.site?.benefitsJson) {
          try {
            const parsed = JSON.parse(data.site.benefitsJson);
            if (Array.isArray(parsed) && parsed.length > 0) {
              nextBenefits = parsed;
            }
          } catch {}
        }

        const nextSectionsConfig =
          data?.sectionsConfig || parseSiteSectionsConfig(data?.site?.sectionsConfigJson);
        const nextProfName = data?.profile?.fullName || "";
        const nextProfDisplayName = data?.profile?.displayName || "";
        const nextProfTitle = data?.profile?.title || "";
        const nextCrpCrm = data?.profile?.crpCrm || "";
        const nextBio = data?.profile?.bio || "";

        if (data?.site) {
          setClinicName(nextClinicName);
          setTagline(nextTagline);
          setHeroTitle(nextHeroTitle);
          setHeroSubtitle(nextHeroSubtitle);
          setAboutText(nextAboutText);
          setWhatsappNumber(nextWhatsappNumber);
          setPhone(nextPhone);
          setEmail(nextEmail);
          setInstagram(nextInstagram);

          setAddress(nextAddress);
          setAddressNumber(nextAddressNumber);
          setAddressComplement(nextAddressComplement);
          setAddressNeighborhood(nextAddressNeighborhood);
          setAddressCity(nextAddressCity);
          setAddressState(nextAddressState);
          setAddressPostalCode(nextAddressPostalCode);
          setGoogleMapsUrl(nextGoogleMapsUrl);
          setGoogleMapsEmbedUrl(nextGoogleMapsEmbedUrl);
          setShowLocation(nextShowLocation);
          setWhatsappDefaultMessage(nextWhatsappDefaultMessage);
          setShowFloatingWhatsApp(nextShowFloatingWhatsApp);
          setBenefits(nextBenefits);
          setSectionsConfig(nextSectionsConfig);
        }

        if (data?.profile) {
          setProfessionalName(nextProfName);
          setProfessionalDisplayName(nextProfDisplayName);
          setProfessionalTitle(nextProfTitle);
          setCrpCrm(nextCrpCrm);
          setBio(nextBio);
        }

        setBaselines({
          "sec-1": {
            clinicName: nextClinicName,
            professionalDisplayName: nextProfDisplayName,
            professionalTitle: nextProfTitle,
            crpCrm: nextCrpCrm,
            heroSubtitle: nextHeroSubtitle,
            benefits: nextBenefits.map((item: any) => ({ ...item })),
          },
          "sec-2": JSON.parse(JSON.stringify(nextSectionsConfig.atendimentos)),
          "sec-3": {
            sobre: JSON.parse(JSON.stringify(nextSectionsConfig.sobre)),
            aboutText: nextAboutText,
            bio: nextBio,
          },
          "sec-4": JSON.parse(JSON.stringify(nextSectionsConfig.diferenciais)),
          "sec-5": JSON.parse(JSON.stringify(nextSectionsConfig.comoFunciona)),
          "sec-6": JSON.parse(JSON.stringify(nextSectionsConfig.depoimentos)),
          "sec-7": {
            localizacao: JSON.parse(JSON.stringify(nextSectionsConfig.localizacao)),
            address: nextAddress,
            addressNumber: nextAddressNumber,
            addressComplement: nextAddressComplement,
            addressNeighborhood: nextAddressNeighborhood,
            addressCity: nextAddressCity,
            addressState: nextAddressState,
            addressPostalCode: nextAddressPostalCode,
            googleMapsUrl: nextGoogleMapsUrl,
            googleMapsEmbedUrl: nextGoogleMapsEmbedUrl,
            showLocation: nextShowLocation,
            whatsappNumber: nextWhatsappNumber,
            phone: nextPhone,
            email: nextEmail,
            instagram: nextInstagram,
            whatsappDefaultMessage: nextWhatsappDefaultMessage,
            showFloatingWhatsApp: nextShowFloatingWhatsApp,
          },
          "sec-8": {
            chamadaFinal: JSON.parse(JSON.stringify(nextSectionsConfig.chamadaFinal)),
          },
          "sec-9": JSON.parse(JSON.stringify(nextSectionsConfig.rodape)),
        });

        if (Array.isArray(data?.services)) {
          setActiveServices(data.services);
        }

        if (Array.isArray(infoData?.pages)) {
          setLegalPages(infoData.pages);
        }

        setIsLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setIsLoading(false);
      });
  }, []);

  const handleUploadCustomIcon = async (
    target: { type: "benefit" | "diferencial"; index: number },
    file: File
  ) => {
    const key = `${target.type}-${target.index}`;
    setUploadingKey(key);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.set("slot", key);

      const res = await fetch("/api/admin/minisite/icons/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao fazer upload do ícone.");
        return;
      }

      if (target.type === "benefit") {
        trackAbandonedMediaUrl(benefits[target.index]?.customIconUrl);
        setBenefits((prev) => {
          const next = [...prev];
          next[target.index] = {
            ...next[target.index],
            customIconUrl: data.url,
          };
          return next;
        });
      } else {
        trackAbandonedMediaUrl(sectionsConfig.diferenciais.items[target.index]?.customIconUrl);
        setSectionsConfig((prev) => {
          const items = [...prev.diferenciais.items];
          items[target.index] = {
            ...items[target.index],
            customIconUrl: data.url,
          };
          return {
            ...prev,
            diferenciais: {
              ...prev.diferenciais,
              items,
            },
          };
        });
      }
    } catch {
      setError("Erro de rede ao enviar ícone.");
    } finally {
      setUploadingKey(null);
    }
  };

  const updateDiferencial = (id: string, patch: Partial<DiferencialItemConfig>) => {
    setSectionsConfig((prev) => ({
      ...prev,
      diferenciais: {
        ...prev.diferenciais,
        items: prev.diferenciais.items.map((item) => item.id === id ? { ...item, ...patch } : item),
      },
    }));
  };

  const moveDiferencial = (index: number, offset: -1 | 1) => {
    setSectionsConfig((prev) => {
      const items = [...prev.diferenciais.items];
      const target = index + offset;
      if (!items[index] || !items[target]) return prev;
      [items[index], items[target]] = [items[target], items[index]];
      return { ...prev, diferenciais: { ...prev.diferenciais, items } };
    });
  };

  const updateServiceCardMedia = (id: string, patch: ServiceCardMedia) => {
    setSectionsConfig((prev) => ({
      ...prev,
      atendimentos: {
        ...prev.atendimentos,
        cardMedia: { ...prev.atendimentos.cardMedia, [id]: { ...prev.atendimentos.cardMedia[id], ...patch } },
      },
    }));
  };

  const handleUploadCardPortrait = async (
    target: { section: "sec-2" | "sec-4"; id: string; previousUrl?: string | null },
    file: File
  ) => {
    setUploadingPortraitId(target.id);
    setSectionSaveFeedback(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("section", target.section);
      form.set("id", target.id);
      const response = await fetch("/api/admin/minisite/diferenciais/upload", { method: "POST", body: form });
      const data = await response.json();
      const url = diferencialPortraitUrlSchema.safeParse(data.url);
      if (!response.ok || !url.success) {
        setSectionSaveFeedback({
          secId: target.section,
          type: "error",
          message: data.error || "Não foi possível enviar a foto.",
        });
        return;
      }
      trackAbandonedMediaUrl(target.previousUrl);
      const media = { mediaMode: "photo" as const, portraitUrl: url.data };
      if (target.section === "sec-2") updateServiceCardMedia(target.id, media);
      else updateDiferencial(target.id, media);
    } catch {
      setSectionSaveFeedback({
        secId: target.section,
        type: "error",
        message: "Não foi possível enviar a foto. Tente novamente.",
      });
    } finally {
      setUploadingPortraitId(null);
    }
  };

  const handleUpdateBenefit = (index: number, patch: Partial<HeroBenefitItem>) => {
    setBenefits((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const handleRestoreDefaultBenefits = () => {
    setBenefits(DEFAULT_HERO_BENEFITS);
  };

  const handleSelectIconFromModal = (iconKey: string) => {
    if (!iconPickerTarget) return;
    if (iconPickerTarget.type === "benefit") {
      trackAbandonedMediaUrl(benefits[iconPickerTarget.index]?.customIconUrl);
      handleUpdateBenefit(iconPickerTarget.index, {
        icon: iconKey,
        customIconUrl: null,
      });
    } else if (iconPickerTarget.type === "service") {
      updateServiceCardMedia(iconPickerTarget.id, { mediaMode: "icon", icon: iconKey });
    } else if (iconPickerTarget.type === "diferencial") {
      trackAbandonedMediaUrl(sectionsConfig.diferenciais.items[iconPickerTarget.index]?.customIconUrl);
      setSectionsConfig((prev) => {
        const items = [...prev.diferenciais.items];
        items[iconPickerTarget.index] = {
          ...items[iconPickerTarget.index],
          icon: iconKey,
          mediaMode: "icon",
          customIconUrl: null,
        };
        return {
          ...prev,
          diferenciais: { ...prev.diferenciais, items },
        };
      });
    } else if (iconPickerTarget.type === "comoFunciona") {
      setSectionsConfig((prev) => {
        const steps = [...prev.comoFunciona.steps];
        steps[iconPickerTarget.index] = {
          ...steps[iconPickerTarget.index],
          icon: iconKey,
        };
        return {
          ...prev,
          comoFunciona: { ...prev.comoFunciona, steps },
        };
      });
    }
  };

  const currentModalIconKey = (() => {
    if (!iconPickerTarget) return undefined;
    if (iconPickerTarget.type === "benefit") {
      return benefits[iconPickerTarget.index]?.icon;
    }
    if (iconPickerTarget.type === "diferencial") {
      return sectionsConfig.diferenciais.items[iconPickerTarget.index]?.icon;
    }
    if (iconPickerTarget.type === "service") {
      return sectionsConfig.atendimentos.cardMedia[iconPickerTarget.id]?.icon;
    }
    if (iconPickerTarget.type === "comoFunciona") {
      return sectionsConfig.comoFunciona.steps[iconPickerTarget.index]?.icon;
    }
    return undefined;
  })();

  const handleAddDepoimento = () => {
    setSectionsConfig((prev) => ({
      ...prev,
      depoimentos: {
        ...prev.depoimentos,
        items: [
          ...prev.depoimentos.items,
          {
            id: `dep-${Date.now()}`,
            author: "",
            roleLabel: "Paciente em Acompanhamento",
            quote: "",
            rating: 5,
            consentConfirmed: false,
            isVisible: true,
          },
        ],
      },
    }));
  };


  const isSectionDirty = (secId: string): boolean => {
    if (!baselines) return false;
    switch (secId) {
      case "sec-1": {
        const b = baselines["sec-1"];
        if (!b) return false;
        return (
          b.clinicName !== clinicName ||
          b.professionalDisplayName !== professionalDisplayName ||
          b.professionalTitle !== professionalTitle ||
          b.crpCrm !== crpCrm ||
          b.heroSubtitle !== heroSubtitle ||
          JSON.stringify(b.benefits) !== JSON.stringify(benefits) ||
          siteMedia.isHeroMediaDirty
        );
      }
      case "sec-2": {
        const b = baselines["sec-2"];
        if (!b) return false;
        return JSON.stringify(b) !== JSON.stringify(sectionsConfig.atendimentos);
      }
      case "sec-3": {
        const b = baselines["sec-3"];
        if (!b) return false;
        return (
          JSON.stringify(b.sobre) !== JSON.stringify(sectionsConfig.sobre) ||
          b.aboutText !== aboutText ||
          b.bio !== bio ||
          siteMedia.isAboutMediaDirty
        );
      }
      case "sec-4": {
        const b = baselines["sec-4"];
        if (!b) return false;
        return JSON.stringify(b) !== JSON.stringify(sectionsConfig.diferenciais);
      }
      case "sec-5": {
        const b = baselines["sec-5"];
        if (!b) return false;
        return JSON.stringify(b) !== JSON.stringify(sectionsConfig.comoFunciona);
      }
      case "sec-6": {
        const b = baselines["sec-6"];
        if (!b) return false;
        return JSON.stringify(b) !== JSON.stringify(sectionsConfig.depoimentos);
      }
      case "sec-7": {
        const b = baselines["sec-7"];
        if (!b) return false;
        return (
          JSON.stringify(b.localizacao) !== JSON.stringify(sectionsConfig.localizacao) ||
          b.address !== address ||
          b.addressNumber !== addressNumber ||
          b.addressComplement !== addressComplement ||
          b.addressNeighborhood !== addressNeighborhood ||
          b.addressCity !== addressCity ||
          b.addressState !== addressState ||
          b.addressPostalCode !== addressPostalCode ||
          b.googleMapsUrl !== googleMapsUrl ||
          b.googleMapsEmbedUrl !== googleMapsEmbedUrl ||
          b.showLocation !== showLocation ||
          b.whatsappNumber !== whatsappNumber ||
          b.phone !== phone ||
          b.email !== email ||
          b.instagram !== instagram ||
          b.whatsappDefaultMessage !== whatsappDefaultMessage ||
          b.showFloatingWhatsApp !== showFloatingWhatsApp
        );
      }
      case "sec-8": {
        const b = baselines["sec-8"];
        if (!b) return false;
        return JSON.stringify(b.chamadaFinal) !== JSON.stringify(sectionsConfig.chamadaFinal);
      }
      case "sec-9": {
        const b = baselines["sec-9"];
        if (!b) return false;
        return JSON.stringify(b) !== JSON.stringify(sectionsConfig.rodape);
      }
      default:
        return false;
    }
  };

  const discardChanges = (secId: string) => {
    if (!baselines || !baselines[secId]) return;
    switch (secId) {
      case "sec-1": {
        const b = baselines["sec-1"];
        setClinicName(b.clinicName);
        setProfessionalDisplayName(b.professionalDisplayName || "");
        setProfessionalTitle(b.professionalTitle || "");
        setCrpCrm(b.crpCrm || "");
        setHeroSubtitle(b.heroSubtitle);
        setBenefits(b.benefits.map((item: any) => ({ ...item })));
        break;
      }
      case "sec-2": {
        setSectionsConfig((prev) => ({ ...prev, atendimentos: JSON.parse(JSON.stringify(baselines["sec-2"])) }));
        break;
      }
      case "sec-3": {
        const b = baselines["sec-3"];
        setAboutText(b.aboutText);
        setBio(b.bio);
        setSectionsConfig((prev) => ({ ...prev, sobre: JSON.parse(JSON.stringify(b.sobre)) }));
        break;
      }
      case "sec-4": {
        setSectionsConfig((prev) => ({ ...prev, diferenciais: JSON.parse(JSON.stringify(baselines["sec-4"])) }));
        break;
      }
      case "sec-5": {
        setSectionsConfig((prev) => ({ ...prev, comoFunciona: JSON.parse(JSON.stringify(baselines["sec-5"])) }));
        break;
      }
      case "sec-6": {
        setSectionsConfig((prev) => ({ ...prev, depoimentos: JSON.parse(JSON.stringify(baselines["sec-6"])) }));
        break;
      }
      case "sec-7": {
        const b = baselines["sec-7"];
        if (b.localizacao) {
          setSectionsConfig((prev) => ({
            ...prev,
            localizacao: JSON.parse(JSON.stringify(b.localizacao)),
          }));
        }
        setAddress(b.address);
        setAddressNumber(b.addressNumber);
        setAddressComplement(b.addressComplement);
        setAddressNeighborhood(b.addressNeighborhood);
        setAddressCity(b.addressCity);
        setAddressState(b.addressState);
        setAddressPostalCode(b.addressPostalCode);
        setGoogleMapsUrl(b.googleMapsUrl);
        setGoogleMapsEmbedUrl(b.googleMapsEmbedUrl);
        setShowLocation(b.showLocation);
        setWhatsappNumber(b.whatsappNumber || "");
        setPhone(b.phone || "");
        setEmail(b.email || "");
        setInstagram(b.instagram || "");
        setWhatsappDefaultMessage(b.whatsappDefaultMessage || "");
        setShowFloatingWhatsApp(b.showFloatingWhatsApp ?? true);
        break;
      }
      case "sec-8": {
        const b = baselines["sec-8"];
        setSectionsConfig((prev) => ({ ...prev, chamadaFinal: JSON.parse(JSON.stringify(b.chamadaFinal)) }));
        break;
      }
      case "sec-9": {
        setSectionsConfig((prev) => ({ ...prev, rodape: JSON.parse(JSON.stringify(baselines["sec-9"])) }));
        break;
      }
    }
  };

  const handleTabClick = (targetTab: string) => {
    if (targetTab === activeSectionTab) return;
    if (isSectionDirty(activeSectionTab)) {
      setPendingTabTarget(targetTab);
    } else {
      setActiveSectionTab(targetTab);
      setSectionSaveFeedback(null);
    }
  };

  const handleDiscardAndSwitchTab = () => {
    if (pendingTabTarget) {
      discardChanges(activeSectionTab);
      setActiveSectionTab(pendingTabTarget);
      setPendingTabTarget(null);
      setSectionSaveFeedback(null);
    }
  };

  const handleSaveSection = async (secId: string) => {
    if ((secId === "sec-2" || secId === "sec-4") && uploadingPortraitId) return;
    setIsSavingSection(secId);
    setSectionSaveFeedback(null);

    let payload: Record<string, any> = {};
    let secName = "Seção";

    switch (secId) {
      case "sec-1":
        secName = "Início / Hero";
        payload = {
          clinicName,
          displayName: professionalDisplayName,
          professionalTitle,
          crpCrm,
          heroSubtitle,
          benefits,
          abandonedUrls: Array.from(abandonedMediaUrlsRef.current),
        };
        break;
      case "sec-2":
        secName = "Atendimentos";
        payload = {
          sectionsConfig: {
            atendimentos: sectionsConfig.atendimentos,
          },
        };
        break;
      case "sec-3":
        secName = "Sobre Mim";
        payload = {
          aboutText,
          bio,
          sectionsConfig: {
            sobre: sectionsConfig.sobre,
          },
        };
        break;
      case "sec-4":
        secName = "Diferenciais";
        payload = {
          sectionsConfig: {
            diferenciais: sectionsConfig.diferenciais,
          },
          abandonedUrls: Array.from(abandonedMediaUrlsRef.current),
        };
        break;
      case "sec-5":
        secName = "Como Funciona";
        payload = {
          sectionsConfig: {
            comoFunciona: sectionsConfig.comoFunciona,
          },
        };
        break;
      case "sec-6":
        secName = "Depoimentos";
        payload = {
          sectionsConfig: {
            depoimentos: sectionsConfig.depoimentos,
          },
        };
        break;
      case "sec-7":
        secName = "Localização";
        payload = {
          sectionsConfig: {
            localizacao: sectionsConfig.localizacao,
          },
          address,
          addressNumber,
          addressComplement,
          addressNeighborhood,
          addressCity,
          addressState,
          addressPostalCode,
          googleMapsUrl,
          googleMapsEmbedUrl,
          showLocation,
          whatsappNumber,
          phone,
          email,
          instagram,
          whatsappDefaultMessage,
          showFloatingWhatsApp,
        };
        break;
      case "sec-8":
        secName = "Chamada Final";
        payload = {
          sectionsConfig: {
            chamadaFinal: sectionsConfig.chamadaFinal,
          },
        };
        break;
      case "sec-9":
        secName = "Rodapé";
        payload = {
          sectionsConfig: {
            rodape: sectionsConfig.rodape,
          },
        };
        break;
    }

    try {
      const res = await fetch("/api/admin/site/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || `Erro ao salvar ${secName}.`;
        setSectionSaveFeedback({
          secId,
          type: "error",
          message: msg,
        });
        toast.error(msg);
        return;
      }

      if (secId === "sec-1" && siteMedia.isHeroMediaDirty) {
        const mediaSaved = await siteMedia.handleSaveMediaSettings();
        if (!mediaSaved) {
          const msg = "Os textos foram salvos, mas houve erro ao salvar as mídias/cores do Hero. Tente novamente.";
          setSectionSaveFeedback({
            secId,
            type: "error",
            message: msg,
          });
          toast.error(msg);
          return;
        }
      } else if (secId === "sec-3" && siteMedia.isAboutMediaDirty) {
        const mediaSaved = await siteMedia.handleSaveMediaSettings();
        if (!mediaSaved) {
          const msg = "Os textos foram salvos, mas houve erro ao salvar a mídia de Sobre Mim. Tente novamente.";
          setSectionSaveFeedback({
            secId,
            type: "error",
            message: msg,
          });
          toast.error(msg);
          return;
        }
      }

      const savedWhatsapp = data.site?.whatsappNumber ?? whatsappNumber;
      const savedPhone = data.site?.phone ?? phone;
      const savedEmail = data.site?.email ?? email;
      const savedInstagram = data.site?.instagram ?? instagram;
      const savedDisplayName = data.profile?.displayName ?? professionalDisplayName;

      if (secId === "sec-1") {
        setProfessionalDisplayName(savedDisplayName || "");
      }
      if (secId === "sec-7") {
        setWhatsappNumber(savedWhatsapp || "");
        setPhone(savedPhone || "");
        setEmail(savedEmail || "");
        setInstagram(savedInstagram || "");
      }

      // Atualiza o baseline apenas desta seção
      setBaselines((prev: any) => {
        if (!prev) return prev;
        const next = { ...prev };
        switch (secId) {
          case "sec-1":
            next["sec-1"] = {
              clinicName,
              professionalDisplayName: savedDisplayName || "",
              professionalTitle,
              crpCrm,
              heroSubtitle,
              benefits: benefits.map((item) => ({ ...item })),
            };
            break;
          case "sec-2":
            next["sec-2"] = JSON.parse(JSON.stringify(sectionsConfig.atendimentos));
            break;
          case "sec-3":
            next["sec-3"] = {
              sobre: JSON.parse(JSON.stringify(sectionsConfig.sobre)),
              aboutText,
              bio,
            };
            break;
          case "sec-4":
            next["sec-4"] = JSON.parse(JSON.stringify(sectionsConfig.diferenciais));
            break;
          case "sec-5":
            next["sec-5"] = JSON.parse(JSON.stringify(sectionsConfig.comoFunciona));
            break;
          case "sec-6":
            next["sec-6"] = JSON.parse(JSON.stringify(sectionsConfig.depoimentos));
            break;
          case "sec-7":
            next["sec-7"] = {
              localizacao: JSON.parse(JSON.stringify(sectionsConfig.localizacao)),
              address,
              addressNumber,
              addressComplement,
              addressNeighborhood,
              addressCity,
              addressState,
              addressPostalCode,
              googleMapsUrl,
              googleMapsEmbedUrl,
              showLocation,
              whatsappNumber: savedWhatsapp || "",
              phone: savedPhone || "",
              email: savedEmail || "",
              instagram: savedInstagram || "",
              whatsappDefaultMessage,
              showFloatingWhatsApp,
            };
            break;
          case "sec-8":
            next["sec-8"] = {
              chamadaFinal: JSON.parse(JSON.stringify(sectionsConfig.chamadaFinal)),
            };
            break;
          case "sec-9":
            next["sec-9"] = JSON.parse(JSON.stringify(sectionsConfig.rodape));
            break;
        }
        return next;
      });

      if (secId === "sec-1" || secId === "sec-4") {
        abandonedMediaUrlsRef.current.clear();
      }

      const okMsg = `Alterações de ${secName} salvas e publicadas com sucesso!`;
      setSectionSaveFeedback({
        secId,
        type: "success",
        message: okMsg,
      });
      toast.success(okMsg);
    } catch {
      const msg = "Erro de comunicação ao salvar alterações.";
      setSectionSaveFeedback({
        secId,
        type: "error",
        message: msg,
      });
      toast.error(msg);
    } finally {
      setIsSavingSection(null);
    }
  };

  const renderSectionSaveFooter = (secId: string, label: string) => {
    const isDirty = isSectionDirty(secId);
    const isSavingThis = isSavingSection === secId;
    const inlineFeedback =
      sectionSaveFeedback && sectionSaveFeedback.secId === secId ? sectionSaveFeedback : null;

    return (
      <div className="pt-4 mt-6 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-3">
        {inlineFeedback && (
          <Alert variant={inlineFeedback.type === "success" ? "success" : "destructive"}>
            {inlineFeedback.message}
          </Alert>
        )}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs">
            {isDirty ? (
              <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                Alterações não salvas nesta seção
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Seção salva e atualizada
              </span>
            )}
          </div>

          <Button
            type="button"
            onClick={() => handleSaveSection(secId)}
            disabled={isSavingThis || ((secId === "sec-2" || secId === "sec-4") && uploadingPortraitId !== null)}
            size="sm"
            className="w-full sm:w-auto gap-2 bg-[var(--button-bg,var(--primary))] hover:brightness-105 text-[var(--button-fg,#ffffff)] font-medium"
          >
            <Save className="h-4 w-4" />
            <span>{isSavingThis ? "Salvando..." : `Salvar Alterações (${label})`}</span>
          </Button>
        </div>
      </div>
    );
  };

  const handleRemoveDepoimento = (index: number) => {
    setSectionsConfig((prev) => ({
      ...prev,
      depoimentos: {
        ...prev.depoimentos,
        items: prev.depoimentos.items.filter((_, idx) => idx !== index),
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveMessage(null);
    setError(null);

    try {
      const res = await fetch("/api/admin/site/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicName,
          displayName: professionalDisplayName,
          professionalTitle,
          crpCrm,
          heroSubtitle,
          aboutText,
          address,
          addressNumber,
          addressComplement,
          addressNeighborhood,
          addressCity,
          addressState,
          addressPostalCode,
          googleMapsUrl,
          googleMapsEmbedUrl,
          showLocation,
          whatsappNumber,
          phone,
          email,
          instagram,
          whatsappDefaultMessage,
          showFloatingWhatsApp,
          benefits,
          bio,
          sectionsConfig,
          abandonedUrls: Array.from(abandonedMediaUrlsRef.current),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao salvar alterações do Site.");
        setIsSaving(false);
        return;
      }

      abandonedMediaUrlsRef.current.clear();
      setSaveMessage("Configurações do Site atualizadas e publicadas com sucesso!");
      setIsSaving(false);
    } catch {
      setError("Erro de comunicação com o servidor.");
      setIsSaving(false);
    }
  };

  // Previews calculados
  const locationPreviewData = {
    address,
    addressNumber,
    addressComplement,
    addressNeighborhood,
    addressCity,
    addressState,
    addressPostalCode,
    googleMapsUrl,
    googleMapsEmbedUrl,
    showLocation,
  };
  const fullAddressPreview = formatFullAddress(locationPreviewData);
  const destinationMapsUrlPreview = getGoogleMapsDestinationUrl(locationPreviewData);
  const resolvedProfessionalDisplay = professionalDisplayName || professionalName;
  const whatsappChatUrlPreview = buildWhatsAppChatUrl(
    whatsappNumber,
    whatsappDefaultMessage,
    resolvedProfessionalDisplay
  );

  const legalPageMap = new Map(legalPages.map((p) => [p.id, p]));
  const footerLegalItems: Array<{
    id: string;
    label: string;
    field: "showPrivacyLink" | "showTermsLink" | "showLgpdLink" | "showEthicsLink";
  }> = [
    { id: "privacy", label: "Política de Privacidade", field: "showPrivacyLink" },
    { id: "terms", label: "Termos de Uso", field: "showTermsLink" },
    { id: "lgpd", label: "LGPD", field: "showLgpdLink" },
    { id: "ethics", label: "Ética Profissional", field: "showEthicsLink" },
  ];

  const defaultCopyrightPreview = `© ${new Date().getFullYear()} ${
    clinicName || "Chamada PSI"
  }. Todos os direitos reservados.`;

  if (isLoading) {
    return <div className="h-64 w-full bg-[#E5E5E5] dark:bg-[#202020] rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6 w-full pb-16">
      {/* Cabeçalho Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Site & Presença Digital
          </h1>
          <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">
            Configure o Site na mesma sequência exibida aos visitantes, da abertura ao rodapé.
          </p>
        </div>

        <Link href="/" target="_blank" title="Abrir Site público em nova aba" className="w-full sm:w-auto">
          <Button variant="outline" size="sm" className="w-full sm:w-auto gap-1.5 text-xs">
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Visualizar Site</span>
          </Button>
        </Link>
      </div>

      {/* Mapa rápido da ordem das 9 seções do Site */}
      <HorizontalSubnav role="navigation" aria-label="Seções do site" activeValue={activeSectionTab} className="sm:w-full font-medium">
        {SECTION_NAV_ITEMS.map((item) => {
          const isActive = activeSectionTab === item.id;
          const isDirty = isSectionDirty(item.id);
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "true" : undefined}
              onClick={() => handleTabClick(item.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
                  : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/20 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1C1C1C] dark:border-transparent dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full font-bold text-[10px] inline-flex items-center justify-center tabular-nums ${
                  isActive
                    ? "bg-white/25 text-white"
                    : "bg-[var(--primary)]/15 text-[var(--button-outline-fg,var(--primary))] dark:bg-[#292929] dark:text-[#F5F5F5]"
                }`}
              >
                {item.number}
              </span>
              <span>{item.label}</span>
              {isDirty && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isActive ? "bg-white" : "bg-[var(--primary)] animate-pulse"
                  }`}
                  title="Alterações não salvas"
                />
              )}
            </button>
          );
        })}
      </HorizontalSubnav>

      {sectionSaveFeedback && (
        <Alert variant={sectionSaveFeedback.type === "success" ? "success" : "destructive"}>
          {sectionSaveFeedback.message}
        </Alert>
      )}

      {saveMessage && <Alert variant="success">{saveMessage}</Alert>}
      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="space-y-6">
        {/* ================= 1. INÍCIO / HERO ================= */}
        {activeSectionTab === "sec-1" && (
        <Card id="sec-1" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <CardTitle className="text-base flex items-center gap-2">
              <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                1
              </Badge>
              <Globe className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
              <span>Início / Hero</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Apresentação inicial, textos de boas-vindas e os 3 diferenciais rápidos do topo do Site.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {/* Identidade Pública Isolada do Site */}
            <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#525252] dark:text-[#D0D0D0]">
                <Info className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0] shrink-0" />
                <span>
                  O conteúdo, contatos públicos e mídias do Site são gerenciados diretamente aqui. Para ajustar cores globais, favicon ou logotipo do sistema, acesse{" "}
                  <Link
                    href="/admin/configuracoes?tab=appearance"
                    className="font-semibold text-[var(--primary)] dark:text-[#F5F5F5] underline underline-offset-2 hover:opacity-85"
                  >
                    Configurações → Aparência
                  </Link>
                  .
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Input
                  label="Nome do Consultório / Site *"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  required
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                  Usado no título da página inicial para o Google, na aba do navegador, no rodapé e nas comunicações do consultório.
                </p>
              </div>
              <div>
                <Input
                  label="Nome Público de Exibição no Site"
                  value={professionalDisplayName}
                  onChange={(e) => setProfessionalDisplayName(e.target.value)}
                  placeholder="Ex: Dra. Helena Martins"
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                  Nome exibido no topo, crachá e rodapé do Site. Se vazio, usa o nome completo do Perfil ({professionalName || "Profissional"}).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Input
                  label="Especialidade / Título Profissional *"
                  value={professionalTitle}
                  onChange={(e) => setProfessionalTitle(e.target.value)}
                  placeholder="Ex: Psicólogo Clínico e Escolar"
                  required
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                  Exibido abaixo do seu nome na abertura do site. Também compõe o título e a descrição da página inicial para o Google.
                </p>
              </div>
              <div>
                <Input
                  label="Registro Profissional (CRP / CRM) *"
                  value={crpCrm}
                  onChange={(e) => setCrpCrm(e.target.value)}
                  placeholder="Ex: CRP 06/184920"
                  required
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                  Exibido no selo do topo, cabeçalho de agendamento, rodapé e relatórios.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#171717] dark:text-[#E5E5E5]">Subtítulo do Hero</label>
              <textarea
                rows={2}
                className="flex w-full rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] px-3 py-2 text-sm"
                value={heroSubtitle}
                onChange={(e) => setHeroSubtitle(e.target.value)}
              />
            </div>

            {/* Sub-bloco: 3 Benefícios & Ícones do Hero */}
            <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold flex items-center gap-2 text-[#171717] dark:text-[#F5F5F5]">
                    <Sparkles className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                    <span>Indicadores de Benefícios do Hero</span>
                  </h3>
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                    Os 3 destaques exibidos abaixo dos botões de ação no topo do Site. Os ícones herdam as cores do tema ativo.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRestoreDefaultBenefits}
                  className="text-xs gap-1.5 self-start sm:self-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restaurar Padrão</span>
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {benefits.map((item, index) => (
                  <div
                    key={item.id || index}
                    className="p-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-3.5 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#404040] dark:text-[#D0D0D0] uppercase tracking-wider">
                          Benefício #{index + 1}
                        </span>
                        <label className="flex items-center gap-1.5 text-xs text-[#525252] dark:text-[#A6A6A6] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.isVisible}
                            onChange={(e) => handleUpdateBenefit(index, { isVisible: e.target.checked })}
                            className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                          />
                          <span>Visível</span>
                        </label>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col items-center justify-center text-center space-y-1.5 shadow-xs">
                        <div className="w-11 h-11 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] dark:bg-[#292929] dark:text-[#F5F5F5] flex items-center justify-center">
                          <ThemeIcon
                            iconName={item.icon}
                            customIconUrl={item.customIconUrl}
                            className="h-5.5 w-5.5 text-[var(--primary)] dark:text-[#F5F5F5]"
                            alt={item.title}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-[#404040] dark:text-[#D0D0D0]">
                          {item.customIconUrl ? "Ícone Customizado (Upload)" : `Ícone: ${item.icon}`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setIconPickerTarget({ type: "benefit", index })}
                          className="text-[11px] gap-1 px-2"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          <span>Biblioteca</span>
                        </Button>

                        <label className="cursor-pointer">
                          <input
                            type="file"
                            accept=".png,.svg"
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files?.[0]) {
                                handleUploadCustomIcon({ type: "benefit", index }, e.target.files[0]);
                              }
                            }}
                          />
                          <div className="h-8 px-2 rounded-md border border-[var(--button-outline-border,rgba(244,81,8,0.34))] dark:border-[#333333] bg-[var(--button-outline-bg,#ffffff)] hover:bg-[var(--button-outline-hover-bg,#fff7ed)] text-[var(--button-outline-fg,var(--primary))] dark:bg-[#1E1E1E] dark:hover:bg-[#292929] dark:text-[#F5F5F5] text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                            <Upload className="h-3.5 w-3.5" />
                            <span>{uploadingKey === `benefit-${index}` ? "Enviando..." : "Upload"}</span>
                          </div>
                        </label>
                      </div>

                      {item.customIconUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            trackAbandonedMediaUrl(item.customIconUrl);
                            handleUpdateBenefit(index, { customIconUrl: null });
                          }}
                          className="text-[10px] text-red-500 dark:text-rose-400 hover:underline flex items-center justify-center gap-1 w-full cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remover upload e voltar para biblioteca</span>
                        </button>
                      )}

                      <div className="space-y-2 pt-1">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-[#404040] dark:text-[#D0D0D0]">
                            Título Principal *
                          </label>
                          <Input
                            value={item.title}
                            onChange={(e) => handleUpdateBenefit(index, { title: e.target.value })}
                            placeholder="Ex: Acolhimento sem julgamentos"
                            className="text-xs"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-[#404040] dark:text-[#D0D0D0]">
                            Subtítulo / Descrição (Opcional)
                          </label>
                          <Input
                            value={item.subtitle || ""}
                            onChange={(e) => handleUpdateBenefit(index, { subtitle: e.target.value })}
                            placeholder="Ex: Espaço ético e seguro"
                            className="text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C] flex items-center justify-between text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                      <span>Ordem de exibição:</span>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={item.order || index + 1}
                        onChange={(e) => handleUpdateBenefit(index, { order: Number(e.target.value) })}
                        className="w-12 p-1 text-center border rounded bg-white dark:bg-[#1A1A1A] border-[#E5E5E5] dark:border-[#333333] text-[#171717] dark:text-[#F5F5F5] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* Sub-bloco: Imagens & Animações do Site — Hero Desktop & Hero Mobile */}
            <div className="pt-5 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] shrink-0">
                    <Film className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      Imagens & Animações do Site — Hero
                    </h3>
                    <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                      Envie a mídia de abertura para Desktop e Mobile. O formato e a cor de fundo são reconhecidos automaticamente.
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => siteMedia.handleSaveMediaSettings()}
                  disabled={!siteMedia.isHeroMediaDirty || siteMedia.isSavingMedia || siteMedia.uploadingSlot !== null}
                  isLoading={siteMedia.isSavingMedia}
                  className="w-full sm:w-auto gap-2 text-xs shrink-0"
                >
                  {!siteMedia.isSavingMedia && <Save className="h-3.5 w-3.5" />}
                  <span>{siteMedia.isSavingMedia ? "Salvando Mídias..." : "Salvar Mídias do Site"}</span>
                </Button>
              </div>

              {siteMedia.mediaFeedback && (
                <div className="p-3 rounded-xl text-xs bg-[#F4F4F5] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#333333] flex items-center justify-between gap-2">
                  <span className="text-[#171717] dark:text-[#F5F5F5] font-medium">{siteMedia.mediaFeedback}</span>
                  <button
                    type="button"
                    aria-label="Fechar aviso de mídia"
                    onClick={() => siteMedia.setMediaFeedback(null)}
                    className="h-6 w-6 rounded-md bg-transparent hover:bg-black/10 dark:hover:bg-white/10 text-[#525252] dark:text-[#A6A6A6] flex items-center justify-center text-xs shrink-0 cursor-pointer transition-colors"
                  >
                    ✕
                  </button>
                </div>
              )}
              {siteMedia.mediaError && <Alert variant="destructive">{siteMedia.mediaError}</Alert>}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <MiniSiteMediaSlotCard
                  title="Hero — Desktop"
                  slot="hero"
                  mediaType={siteMedia.heroMediaType}
                  mediaUrl={siteMedia.heroMediaUrl}
                  posterUrl={siteMedia.heroPosterUrl}
                  frames={siteMedia.heroFrames}
                  fps={siteMedia.heroFps}
                  playbackSpeed={siteMedia.heroPlaybackSpeed}
                  loop={siteMedia.heroLoop}
                  autoplay={siteMedia.heroAutoplay}
                  playbackMode={siteMedia.heroPlaybackMode}
                  playbackDirection={siteMedia.heroPlaybackDirection}
                  positioning={siteMedia.heroPositioning}
                  isUploading={siteMedia.uploadingSlot === "hero"}
                  onUploadFile={(file) => siteMedia.handleUploadSlotMedia("hero", file)}
                  onChangePlaybackSpeed={(speed) => siteMedia.setHeroPlaybackSpeed(speed)}
                  onRemoveMedia={() => siteMedia.handleRemoveSlotMedia("hero")}
                />

                <MiniSiteMediaSlotCard
                  title="Hero — Mobile"
                  slot="hero_mobile"
                  mediaType={siteMedia.heroMobileMediaType}
                  mediaUrl={siteMedia.heroMobileMediaUrl}
                  posterUrl={siteMedia.heroMobilePosterUrl}
                  frames={siteMedia.heroMobileFrames}
                  fps={siteMedia.heroMobileFps}
                  playbackSpeed={siteMedia.heroMobilePlaybackSpeed}
                  loop={siteMedia.heroMobileLoop}
                  autoplay={siteMedia.heroMobileAutoplay}
                  playbackMode={siteMedia.heroMobilePlaybackMode}
                  playbackDirection={siteMedia.heroMobilePlaybackDirection}
                  positioning={siteMedia.heroMobilePositioning}
                  isUploading={siteMedia.uploadingSlot === "hero_mobile"}
                  onUploadFile={(file) => siteMedia.handleUploadSlotMedia("hero_mobile", file)}
                  onChangePlaybackSpeed={(speed) => siteMedia.setHeroMobilePlaybackSpeed(speed)}
                  onRemoveMedia={() => siteMedia.handleRemoveSlotMedia("hero_mobile")}
                />
              </div>

              <HeroBackgroundColorPanel
                heroBgMode={siteMedia.heroBgMode}
                onChangeMode={siteMedia.setHeroBgMode}
                heroBgDetectedColor={siteMedia.heroBgDetectedColor}
                onChangeHeroDetectedColor={(hex) => siteMedia.setHeroBgDetectedColor(hex)}
                heroMobileBgDetectedColor={siteMedia.heroMobileBgDetectedColor}
                heroBgCustomColor={siteMedia.heroBgCustomColor}
                onChangeHeroCustomColor={siteMedia.setHeroBgCustomColor}
                hasDesktopMedia={Boolean(siteMedia.heroMediaUrl || siteMedia.heroFrames.length > 0)}
                hasMobileMedia={Boolean(siteMedia.heroMobileMediaUrl || siteMedia.heroMobileFrames.length > 0)}
                detectingColorSlot={siteMedia.detectingColorSlot}
                onDetectColor={(slot) => siteMedia.handleDetectHeroColor(slot)}
                isDirty={siteMedia.isHeroMediaDirty}
                isSaving={siteMedia.isSavingMedia}
                onSave={siteMedia.handleSaveMediaSettings}
                previewName={professionalDisplayName || professionalName || undefined}
                previewTitle={professionalTitle || undefined}
                previewCrp={crpCrm || undefined}
              />
            </div>
            {renderSectionSaveFooter("sec-1", "Início / Hero")}
          </CardContent>
        </Card>
      )}

        {/* ================= 2. ATENDIMENTOS ================= */}
        {activeSectionTab === "sec-2" && (
        <Card id="sec-2" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                  2
                </Badge>
                <Briefcase className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                <span>Atendimentos</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Apresentação das principais demandas e integração automática com os serviços cadastrados.
              </CardDescription>
            </div>

            <label className="flex items-center gap-2 cursor-pointer self-start sm:self-auto bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
              <input
                type="checkbox"
                checked={sectionsConfig.atendimentos.isVisible}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    atendimentos: { ...prev.atendimentos, isVisible: e.target.checked },
                  }))
                }
                className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
              />
              <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Exibir seção no Site
              </span>
            </label>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Sobretítulo (Eyebrow)"
                value={sectionsConfig.atendimentos.eyebrow}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    atendimentos: { ...prev.atendimentos, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="Título da Seção *"
                value={sectionsConfig.atendimentos.title}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    atendimentos: { ...prev.atendimentos, title: e.target.value },
                  }))
                }
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Subtítulo Descritivo"
                value={sectionsConfig.atendimentos.subtitle}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    atendimentos: { ...prev.atendimentos, subtitle: e.target.value },
                  }))
                }
              />
              <Input
                label="Texto do Botão Inferior *"
                value={sectionsConfig.atendimentos.ctaLabel}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    atendimentos: { ...prev.atendimentos, ctaLabel: e.target.value },
                  }))
                }
                required
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 text-[#525252] dark:text-[#D0D0D0]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    <strong>{activeServices.length} serviço(s) ativo(s)</strong> exibidos automaticamente nesta seção
                    {activeServices.length > 0
                      ? `: ${activeServices
                          .slice(0, 3)
                          .map((s) => s.name)
                          .join(", ")}${activeServices.length > 3 ? "..." : ""}`
                      : "."}
                  </span>
                </div>
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] pl-6">
                  Valores, durações e modalidades são gerenciados em uma fonte única no módulo Serviços.
                </p>
              </div>
              <Link
                href="/admin/servicos"
                className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] dark:text-[#F5F5F5] hover:underline shrink-0 text-xs"
              >
                <span>Gerenciar em Serviços</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {activeServices.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {orderSiteServices(activeServices, sectionsConfig.siteServiceOrder).map((service, index) => {
                  const media = sectionsConfig.atendimentos.cardMedia[service.id];
                  const defaults = getServicePortraits(sectionsConfig.diferenciais.items, professionalDisplayName || professionalName);
                  const availablePhoto = media?.portraitUrl ?? defaults[index % defaults.length];
                  const portrait = media?.mediaMode === "icon" ? null : availablePhoto;
                  const busy = uploadingPortraitId !== null || isSavingSection === "sec-2";
                  return (
                    <div key={service.id} className="flex items-start gap-3 rounded-xl border border-[#E5E5E5] p-3 dark:border-[#333333]">
                      <div className="relative flex h-16 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)]/10 text-[var(--primary)]">
                        {portrait ? (
                          <Image src={portrait} alt="" fill sizes="48px" className="object-contain" />
                        ) : (
                          <ThemeIcon iconName={media?.icon ?? ["Brain", "Heart", "Compass", "Sparkles", "User"][index % 5]} className="size-5" alt="" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-2">
                        <h3 className="text-sm font-semibold">{service.name}</h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="cursor-pointer rounded-md border border-[#D4D4D4] px-2.5 py-2 text-xs font-semibold focus-within:outline-2 focus-within:outline-[var(--primary)] dark:border-[#494949]">
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              disabled={busy}
                              aria-label={`Foto de ${service.name}`}
                              onChange={(event) => {
                                const file = event.currentTarget.files?.[0];
                                event.currentTarget.value = "";
                                if (file) void handleUploadCardPortrait({ section: "sec-2", id: service.id, previousUrl: media?.portraitUrl }, file);
                              }}
                            />
                            {uploadingPortraitId === service.id ? "Enviando foto…" : portrait ? "Trocar foto" : "Adicionar foto"}
                          </label>
                          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setIconPickerTarget({ type: "service", id: service.id })}>
                            Escolher ícone
                          </Button>
                          {!portrait && availablePhoto && (
                            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => updateServiceCardMedia(service.id, { mediaMode: "photo" })}>
                              Usar foto
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {renderSectionSaveFooter("sec-2", "Atendimentos")}
          </CardContent>
        </Card>
      )}

        {/* ================= 3. SOBRE MIM ================= */}
        {activeSectionTab === "sec-3" && (
        <Card id="sec-3" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <CardTitle className="text-base flex items-center gap-2">
              <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                3
              </Badge>
              <UserRound className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
              <span>Sobre Mim</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Trajetória profissional, abordagem terapêutica e texto de apresentação exibidos ao lado da mídia Sobre Mim.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Sobretítulo (Eyebrow)"
                value={sectionsConfig.sobre.eyebrow}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    sobre: { ...prev.sobre, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="Título da Seção *"
                value={sectionsConfig.sobre.title}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    sobre: { ...prev.sobre, title: e.target.value },
                  }))
                }
                required
              />
              <Input
                label="Link de Ação (/agendar) *"
                value={sectionsConfig.sobre.ctaLabel}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    sobre: { ...prev.sobre, ctaLabel: e.target.value },
                  }))
                }
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#171717] dark:text-[#E5E5E5]">
                Biografia / Abordagem Terapêutica
              </label>
              <textarea
                rows={4}
                className="flex w-full rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] px-3 py-2 text-sm"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Descreva sua trajetória, linha terapêutica e metodologia de acolhimento clínico..."
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#171717] dark:text-[#E5E5E5]">
                Apresentação Geral do Consultório (Fallback Institucional)
              </label>
              <textarea
                rows={2}
                className="flex w-full rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] px-3 py-2 text-sm"
                value={aboutText}
                onChange={(e) => setAboutText(e.target.value)}
                placeholder="Exibido automaticamente se a biografia estiver em branco."
              />
            </div>

            {/* Sub-bloco: Mídia & Animação — Sobre Mim */}
            <div className="pt-5 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] shrink-0">
                    <Film className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                      Mídia & Animação — Sobre Mim
                    </h3>
                    <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                      Foto profissional, vídeo ou animação exibida ao lado do seu texto de apresentação no Site.
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => siteMedia.handleSaveMediaSettings()}
                  disabled={!siteMedia.isAboutMediaDirty || siteMedia.isSavingMedia || siteMedia.uploadingSlot !== null}
                  isLoading={siteMedia.isSavingMedia}
                  className="w-full sm:w-auto gap-2 text-xs shrink-0"
                >
                  {!siteMedia.isSavingMedia && <Save className="h-3.5 w-3.5" />}
                  <span>{siteMedia.isSavingMedia ? "Salvando Mídias..." : "Salvar Mídias do Site"}</span>
                </Button>
              </div>

              {siteMedia.mediaFeedback && (
                <div className="p-3 rounded-xl text-xs bg-[#F4F4F5] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#333333] flex items-center justify-between gap-2">
                  <span className="text-[#171717] dark:text-[#F5F5F5] font-medium">{siteMedia.mediaFeedback}</span>
                  <button
                    type="button"
                    aria-label="Fechar aviso de mídia"
                    onClick={() => siteMedia.setMediaFeedback(null)}
                    className="h-6 w-6 rounded-md bg-transparent hover:bg-black/10 dark:hover:bg-white/10 text-[#525252] dark:text-[#A6A6A6] flex items-center justify-center text-xs shrink-0 cursor-pointer transition-colors"
                  >
                    ✕
                  </button>
                </div>
              )}
              {siteMedia.mediaError && <Alert variant="destructive">{siteMedia.mediaError}</Alert>}

              <div className="w-full">
                <MiniSiteMediaSlotCard
                  title="Sobre Mim"
                  slot="about"
                  mediaType={siteMedia.aboutMediaType}
                  mediaUrl={siteMedia.aboutMediaUrl}
                  posterUrl={siteMedia.aboutPosterUrl}
                  frames={siteMedia.aboutFrames}
                  fps={siteMedia.aboutFps}
                  playbackSpeed={siteMedia.aboutPlaybackSpeed}
                  loop={siteMedia.aboutLoop}
                  autoplay={siteMedia.aboutAutoplay}
                  playbackMode={siteMedia.aboutPlaybackMode}
                  playbackDirection={siteMedia.aboutPlaybackDirection}
                  positioning={siteMedia.aboutPositioning}
                  isUploading={siteMedia.uploadingSlot === "about"}
                  onUploadFile={(file) => siteMedia.handleUploadSlotMedia("about", file)}
                  onChangePlaybackSpeed={(speed) => siteMedia.setAboutPlaybackSpeed(speed)}
                  onRemoveMedia={() => siteMedia.handleRemoveSlotMedia("about")}
                />
              </div>
            </div>
            {renderSectionSaveFooter("sec-3", "Sobre Mim")}
          </CardContent>
        </Card>
      )}

        {/* ================= 4. DIFERENCIAIS ================= */}
        {activeSectionTab === "sec-4" && (
        <Card id="sec-4" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                  4
                </Badge>
                <Award className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                <span>Diferenciais</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Edite as fotos e os textos dos cards. A ordem dos cards define a sequência no site.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploadingPortraitId !== null || isSavingSection === "sec-4"}
                onClick={() => {
                  sectionsConfig.diferenciais.items.forEach((item) => trackAbandonedMediaUrl(item.portraitUrl));
                  setSectionsConfig((prev) => ({
                    ...prev,
                    diferenciais: cloneDefaultSiteSectionsConfig().diferenciais,
                  }));
                }}
                className="text-xs gap-1"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restaurar Padrão</span>
              </Button>

              <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
                <input
                  type="checkbox"
                  checked={sectionsConfig.diferenciais.isVisible}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      diferenciais: { ...prev.diferenciais, isVisible: e.target.checked },
                    }))
                  }
                  className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                />
                <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Exibir seção no Site
                </span>
              </label>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Sobretítulo (Eyebrow)"
                value={sectionsConfig.diferenciais.eyebrow}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    diferenciais: { ...prev.diferenciais, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="Título da Seção *"
                value={sectionsConfig.diferenciais.title}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    diferenciais: { ...prev.diferenciais, title: e.target.value },
                  }))
                }
                required
              />
            </div>

            <p className="text-xs text-[#525252] dark:text-[#A6A6A6]">
              Os cards visíveis alternam laranja e claro. No celular, o carrossel abre no primeiro card visível.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sectionsConfig.diferenciais.items.map((item, idx) => {
                const name = professionalDisplayName || professionalName;
                const availablePhoto = getDiferencialPortrait(item, name);
                const portrait = item.mediaMode === "icon" ? null : availablePhoto;
                const original = getDiferencialPortrait({ id: item.id }, name);
                const busy = uploadingPortraitId !== null || isSavingSection === "sec-4";
                return (
                  <div
                    key={item.id || idx}
                    className="p-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#404040] dark:text-[#D0D0D0]">
                        Diferencial #{idx + 1}
                      </span>
                      <label className="flex items-center gap-1.5 text-xs text-[#525252] dark:text-[#A6A6A6] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.isVisible}
                          onChange={(e) => {
                            const items = [...sectionsConfig.diferenciais.items];
                            items[idx] = { ...items[idx], isVisible: e.target.checked };
                            setSectionsConfig((prev) => ({
                              ...prev,
                              diferenciais: { ...prev.diferenciais, items },
                            }));
                          }}
                          className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                        />
                        <span>Visível</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <Button type="button" variant="outline" size="sm" disabled={busy || !!uploadingKey || idx === 0} onClick={() => moveDiferencial(idx, -1)} aria-label={`Subir ${item.title}`}>
                        Subir
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={busy || !!uploadingKey || idx === sectionsConfig.diferenciais.items.length - 1} onClick={() => moveDiferencial(idx, 1)} aria-label={`Descer ${item.title}`}>
                        Descer
                      </Button>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="relative flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--primary)]/10 text-[var(--primary)]">
                        {portrait ? (
                          <Image src={portrait} alt="" fill sizes="64px" className="object-contain" />
                        ) : (
                          <ThemeIcon iconName={item.icon} customIconUrl={item.customIconUrl} className="size-5" alt="" />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-col items-start gap-1.5">
                        <label className="cursor-pointer rounded-md border border-[#D4D4D4] px-2.5 py-2 text-xs font-semibold focus-within:outline-2 focus-within:outline-[var(--primary)] dark:border-[#494949]">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            disabled={busy}
                            aria-label={`Foto de ${item.title}`}
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";
                              if (file) void handleUploadCardPortrait({ section: "sec-4", id: item.id, previousUrl: item.portraitUrl }, file);
                            }}
                          />
                          {uploadingPortraitId === item.id ? "Enviando foto…" : portrait ? "Trocar foto" : "Adicionar foto"}
                        </label>
                        <p className="text-[11px] text-[#525252] dark:text-[#A6A6A6]">JPG, PNG ou WebP até 5 MB</p>
                        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setIconPickerTarget({ type: "diferencial", index: idx })}>
                          Escolher ícone
                        </Button>
                        {!portrait && availablePhoto && (
                          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => updateDiferencial(item.id, { mediaMode: "photo" })}>
                            Usar foto
                          </Button>
                        )}
                        {portrait && (
                          <button type="button" disabled={busy} className="text-xs font-medium text-red-700 hover:underline dark:text-rose-300" onClick={() => {
                            trackAbandonedMediaUrl(item.portraitUrl);
                            updateDiferencial(item.id, { portraitUrl: null, mediaMode: "icon" });
                          }}>
                            Remover foto
                          </button>
                        )}
                        {original && item.portraitUrl !== undefined && (
                          <button type="button" disabled={busy} className="text-xs font-medium hover:underline" onClick={() => {
                            trackAbandonedMediaUrl(item.portraitUrl);
                            updateDiferencial(item.id, { portraitUrl: undefined, mediaMode: "photo" });
                          }}>
                            Restaurar foto original
                          </button>
                        )}
                      </div>
                    </div>

                    {!portrait && (
                      <>
                        <div className="flex items-start sm:items-center gap-3">
                          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                            <label className="cursor-pointer">
                              <input
                                type="file"
                                accept=".png,.svg"
                                className="hidden"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    handleUploadCustomIcon({ type: "diferencial", index: idx }, e.target.files[0]);
                                  }
                                }}
                              />
                              <div className="h-8 px-2.5 rounded-md border border-[var(--button-outline-border,rgba(244,81,8,0.34))] dark:border-[#333333] bg-[var(--button-outline-bg,#ffffff)] hover:bg-[var(--button-outline-hover-bg,#fff7ed)] text-[var(--button-outline-fg,var(--primary))] dark:bg-[#1E1E1E] dark:hover:bg-[#292929] dark:text-[#F5F5F5] text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                                <Upload className="h-3.5 w-3.5" />
                                <span>{uploadingKey === `diferencial-${idx}` ? "Enviando..." : "Enviar ícone"}</span>
                              </div>
                            </label>
                          </div>
                        </div>

                        {item.customIconUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              trackAbandonedMediaUrl(item.customIconUrl);
                              const items = [...sectionsConfig.diferenciais.items];
                              items[idx] = { ...items[idx], customIconUrl: null };
                              setSectionsConfig((prev) => ({
                                ...prev,
                                diferenciais: { ...prev.diferenciais, items },
                              }));
                            }}
                            className="text-[10px] text-red-500 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remover ícone customizado</span>
                          </button>
                        )}
                      </>
                    )}

                    <Input
                      label="Título *"
                      value={item.title}
                      onChange={(e) => {
                        const items = [...sectionsConfig.diferenciais.items];
                        items[idx] = { ...items[idx], title: e.target.value };
                        setSectionsConfig((prev) => ({
                          ...prev,
                          diferenciais: { ...prev.diferenciais, items },
                        }));
                      }}
                      className="text-xs"
                      required
                    />

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[#404040] dark:text-[#D0D0D0]">
                        Descrição
                      </label>
                      <textarea
                        rows={2}
                        className="flex w-full rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1A1A1A] text-[#171717] dark:text-[#F5F5F5] px-3 py-2 text-xs"
                        value={item.description}
                        onChange={(e) => {
                          const items = [...sectionsConfig.diferenciais.items];
                          items[idx] = { ...items[idx], description: e.target.value };
                          setSectionsConfig((prev) => ({
                            ...prev,
                            diferenciais: { ...prev.diferenciais, items },
                          }));
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
{renderSectionSaveFooter("sec-4", "Diferenciais")}
          </CardContent>
        </Card>
      )}

        {/* ================= 5. COMO FUNCIONA ================= */}
        {activeSectionTab === "sec-5" && (
        <Card id="sec-5" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                  5
                </Badge>
                <ListChecks className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                <span>Como Funciona</span>
              </CardTitle>
              <CardDescription className="text-xs">
                As 3 etapas da jornada de atendimento em linha do tempo e botão principal para agendamento online.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    comoFunciona: cloneDefaultSiteSectionsConfig().comoFunciona,
                  }))
                }
                className="text-xs gap-1"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restaurar Padrão</span>
              </Button>

              <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
                <input
                  type="checkbox"
                  checked={sectionsConfig.comoFunciona.isVisible}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      comoFunciona: { ...prev.comoFunciona, isVisible: e.target.checked },
                    }))
                  }
                  className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                />
                <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Exibir seção no Site
                </span>
              </label>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Sobretítulo (Eyebrow)"
                value={sectionsConfig.comoFunciona.eyebrow}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    comoFunciona: { ...prev.comoFunciona, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="Título da Seção *"
                value={sectionsConfig.comoFunciona.title}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    comoFunciona: { ...prev.comoFunciona, title: e.target.value },
                  }))
                }
                required
              />
              <Input
                label="Texto do Botão *"
                value={sectionsConfig.comoFunciona.ctaLabel}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    comoFunciona: { ...prev.comoFunciona, ctaLabel: e.target.value },
                  }))
                }
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#171717] dark:text-[#E5E5E5]">
                Subtítulo Introdutório
              </label>
              <textarea
                rows={2}
                className="flex w-full rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] px-3 py-2 text-sm"
                value={sectionsConfig.comoFunciona.subtitle}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    comoFunciona: { ...prev.comoFunciona, subtitle: e.target.value },
                  }))
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sectionsConfig.comoFunciona.steps.map((step, idx) => (
                <div
                  key={step.id || idx}
                  className="p-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] dark:bg-[#292929] dark:text-[#F5F5F5] dark:border dark:border-[#393939] font-bold text-xs tabular-nums">
                      Etapa {step.number}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIconPickerTarget({ type: "comoFunciona", index: idx })}
                      className="text-[11px] gap-1 h-7 px-2"
                    >
                      <ThemeIcon iconName={step.icon} className="h-3.5 w-3.5" />
                      <span>{step.icon}</span>
                    </Button>
                  </div>

                  <Input
                    label="Título da Etapa *"
                    value={step.title}
                    onChange={(e) => {
                      const steps = [...sectionsConfig.comoFunciona.steps];
                      steps[idx] = { ...steps[idx], title: e.target.value };
                      setSectionsConfig((prev) => ({
                        ...prev,
                        comoFunciona: { ...prev.comoFunciona, steps },
                      }));
                    }}
                    className="text-xs"
                    required
                  />

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#404040] dark:text-[#D0D0D0]">
                      Descrição *
                    </label>
                    <textarea
                      rows={3}
                      required
                      className="flex w-full rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1A1A1A] text-[#171717] dark:text-[#F5F5F5] px-3 py-2 text-xs"
                      value={step.description}
                      onChange={(e) => {
                        const steps = [...sectionsConfig.comoFunciona.steps];
                        steps[idx] = { ...steps[idx], description: e.target.value };
                        setSectionsConfig((prev) => ({
                          ...prev,
                          comoFunciona: { ...prev.comoFunciona, steps },
                        }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {renderSectionSaveFooter("sec-5", "Como Funciona")}
          </CardContent>
        </Card>
      )}

        {/* ================= 6. DEPOIMENTOS ================= */}
        {activeSectionTab === "sec-6" && (
        <Card id="sec-6" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                  6
                </Badge>
                <MessageSquareQuote className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                <span>Depoimentos</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Gerencie relatos autorizados com preservação obrigatória de sigilo e consentimento CFP.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddDepoimento}
                className="text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar</span>
              </Button>

              <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
                <input
                  type="checkbox"
                  checked={sectionsConfig.depoimentos.isVisible}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      depoimentos: { ...prev.depoimentos, isVisible: e.target.checked },
                    }))
                  }
                  className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                />
                <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Exibir seção no Site
                </span>
              </label>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex items-start gap-2.5 text-xs text-[#525252] dark:text-[#D0D0D0]">
              <ShieldCheck className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0] shrink-0 mt-0.5" />
              <span>
                <strong>Conformidade Ética (CFP):</strong> Apenas depoimentos com a caixa de{" "}
                <em>consentimento livre e esclarecido</em> marcada são exibidos no Site público. Utilize iniciais ou identificadores preservando o sigilo.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Sobretítulo (Eyebrow)"
                value={sectionsConfig.depoimentos.eyebrow}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    depoimentos: { ...prev.depoimentos, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="Título da Seção *"
                value={sectionsConfig.depoimentos.title}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    depoimentos: { ...prev.depoimentos, title: e.target.value },
                  }))
                }
                required
              />
            </div>

            {sectionsConfig.depoimentos.items.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-[#D4D4D4] dark:border-[#333333] text-center space-y-2">
                <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                  Nenhum depoimento cadastrado nesta lista. Clique em &quot;Adicionar&quot; para incluir um relato autorizado.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {sectionsConfig.depoimentos.items.map((dep, idx) => (
                  <div
                    key={dep.id || idx}
                    className="p-4 rounded-2xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#404040] dark:text-[#D0D0D0]">
                          Depoimento #{idx + 1}
                        </span>
                        {!dep.consentConfirmed && (
                          <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-700 dark:text-amber-300">
                            Aguardando consentimento CFP (oculto)
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-[#525252] dark:text-[#A6A6A6] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={dep.isVisible}
                            onChange={(e) => {
                              const items = [...sectionsConfig.depoimentos.items];
                              items[idx] = { ...items[idx], isVisible: e.target.checked };
                              setSectionsConfig((prev) => ({
                                ...prev,
                                depoimentos: { ...prev.depoimentos, items },
                              }));
                            }}
                            className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                          />
                          <span>Visível</span>
                        </label>

                        {sectionsConfig.depoimentos.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDepoimento(idx)}
                            className="text-xs text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Input
                        label="Nome ou Iniciais *"
                        value={dep.author}
                        onChange={(e) => {
                          const items = [...sectionsConfig.depoimentos.items];
                          items[idx] = { ...items[idx], author: e.target.value };
                          setSectionsConfig((prev) => ({
                            ...prev,
                            depoimentos: { ...prev.depoimentos, items },
                          }));
                        }}
                        placeholder="Ex: Ana R."
                        className="text-xs"
                        required
                      />
                      <Input
                        label="Rótulo de Acompanhamento"
                        value={dep.roleLabel}
                        onChange={(e) => {
                          const items = [...sectionsConfig.depoimentos.items];
                          items[idx] = { ...items[idx], roleLabel: e.target.value };
                          setSectionsConfig((prev) => ({
                            ...prev,
                            depoimentos: { ...prev.depoimentos, items },
                          }));
                        }}
                        placeholder="Ex: Paciente em Acompanhamento"
                        className="text-xs"
                      />
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-[#404040] dark:text-[#D0D0D0]">
                          Avaliação (1 a 5 estrelas)
                        </label>
                        <div className="flex items-center gap-1.5 h-10 px-3 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1B1B1B]">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              aria-label={`${star} estrela(s)`}
                              onClick={() => {
                                const items = [...sectionsConfig.depoimentos.items];
                                items[idx] = { ...items[idx], rating: star };
                                setSectionsConfig((prev) => ({
                                  ...prev,
                                  depoimentos: { ...prev.depoimentos, items },
                                }));
                              }}
                              className="cursor-pointer"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  star <= dep.rating
                                    ? "text-amber-400 fill-amber-400"
                                    : "text-[#D4D4D4] dark:text-[#525252]"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#404040] dark:text-[#D0D0D0]">
                        Texto do Depoimento *
                      </label>
                      <textarea
                        rows={2}
                        required
                        className="flex w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#1B1B1B] px-3 py-2 text-xs text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs"
                        value={dep.quote}
                        onChange={(e) => {
                          const items = [...sectionsConfig.depoimentos.items];
                          items[idx] = { ...items[idx], quote: e.target.value };
                          setSectionsConfig((prev) => ({
                            ...prev,
                            depoimentos: { ...prev.depoimentos, items },
                          }));
                        }}
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#404040] dark:text-[#D0D0D0] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={dep.consentConfirmed}
                        onChange={(e) => {
                          const items = [...sectionsConfig.depoimentos.items];
                          items[idx] = { ...items[idx], consentConfirmed: e.target.checked };
                          setSectionsConfig((prev) => ({
                            ...prev,
                            depoimentos: { ...prev.depoimentos, items },
                          }));
                        }}
                        className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                      />
                      <span>
                        Confirmo o consentimento livre e esclarecido do paciente para publicação ética (CFP).
                      </span>
                    </label>
                  </div>
                ))}
              </div>
            )}
            {renderSectionSaveFooter("sec-6", "Depoimentos")}
          </CardContent>
        </Card>
      )}

        {/* ================= 7. LOCALIZAÇÃO ================= */}
        {activeSectionTab === "sec-7" && (
        <Card id="sec-7" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                  7
                </Badge>
                <MapPin className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                <span>Localização</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Endereço presencial, mapa interativo do Google Maps e apresentação dos canais de contato/WhatsApp.
              </CardDescription>
            </div>

            <label className="flex items-center gap-2 cursor-pointer self-start sm:self-auto bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
              <input
                type="checkbox"
                checked={showLocation}
                onChange={(e) => setShowLocation(e.target.checked)}
                className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
              />
              <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Exibir seção no Site
              </span>
            </label>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {!showLocation && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Atenção:</strong> A seção de localização física e o link no menu estão desativados no Site público. Ideal para profissionais com atuação 100% online por teleconsulta.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Sobretítulo (Eyebrow)"
                value={sectionsConfig.localizacao.eyebrow}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    localizacao: { ...prev.localizacao, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="Título da Seção *"
                value={sectionsConfig.localizacao.title}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    localizacao: { ...prev.localizacao, title: e.target.value },
                  }))
                }
                required
              />
              <Input
                label="Subtítulo Breve"
                value={sectionsConfig.localizacao.subtitle}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    localizacao: { ...prev.localizacao, subtitle: e.target.value },
                  }))
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Logradouro / Rua / Avenida"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ex: Av. Paulista"
                />
              </div>

              <div>
                <Input
                  label="Número"
                  value={addressNumber}
                  onChange={(e) => setAddressNumber(e.target.value)}
                  placeholder="Ex: 1000"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Complemento"
                value={addressComplement}
                onChange={(e) => setAddressComplement(e.target.value)}
                placeholder="Ex: Sala 42, 4º andar"
              />
              <Input
                label="Bairro"
                value={addressNeighborhood}
                onChange={(e) => setAddressNeighborhood(e.target.value)}
                placeholder="Ex: Bela Vista"
              />
              <Input
                label="CEP"
                value={addressPostalCode}
                onChange={(e) => setAddressPostalCode(e.target.value)}
                placeholder="Ex: 01310-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Cidade"
                value={addressCity}
                onChange={(e) => setAddressCity(e.target.value)}
                placeholder="Ex: São Paulo"
              />
              <Input
                label="Estado (UF)"
                value={addressState}
                onChange={(e) => setAddressState(e.target.value)}
                placeholder="Ex: SP"
                maxLength={2}
              />
            </div>

            <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-4">
              <h4 className="font-bold text-xs uppercase tracking-wider text-[#404040] dark:text-[#D0D0D0]">
                Configurações de Mapa e Rota
              </h4>

              <div className="space-y-1">
                <Input
                  label="Link de Destino do Google Maps (Botão 'Como chegar')"
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder="Ex: https://maps.app.goo.gl/..."
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Se deixado em branco, o sistema gera automaticamente a rota com base no endereço preenchido acima.
                </p>
              </div>

              <div className="space-y-1">
                <Input
                  label="URL do Embed do Google Maps (Opcional - iframe interativo)"
                  value={googleMapsEmbedUrl}
                  onChange={(e) => setGoogleMapsEmbedUrl(e.target.value)}
                  placeholder="Ex: https://www.google.com/maps/embed?pb=..."
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Gere o código em Google Maps → Compartilhar → Incorporar um mapa. Caso não preenchido, o sistema incorpora uma prévia segura sem necessidade de chaves privadas de API.
                </p>
              </div>

              {fullAddressPreview && (
                <div className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#404040] dark:text-[#D0D0D0]">
                      Prévia do Endereço Formatado:
                    </span>
                    {destinationMapsUrlPreview && (
                      <a
                        href={destinationMapsUrlPreview}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--primary)] dark:text-[#F5F5F5] hover:underline flex items-center gap-1 font-semibold"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Testar rota &quot;Como chegar&quot;</span>
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-[#525252] dark:text-[#D0D0D0] font-mono">
                    {fullAddressPreview}
                  </p>
                </div>
              )}
            </div>

            {/* Integração com WhatsApp & Contatos exibidos em Localização / Flutuante */}
            <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="font-bold text-xs uppercase tracking-wider text-[#404040] dark:text-[#D0D0D0] flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Contato Direto & WhatsApp no Site</span>
                </h4>

                <label className="flex items-center gap-2 cursor-pointer self-start sm:self-auto bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
                  <input
                    type="checkbox"
                    checked={showFloatingWhatsApp}
                    onChange={(e) => setShowFloatingWhatsApp(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Botão Flutuante Ativo
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Input
                    label="WhatsApp Público do Site (com DDD)"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="Ex: (11) 99123-4567 ou 5511991234567"
                  />
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                    Usado nos botões de contato e WhatsApp flutuante do Site (normalizado com DDI 55).
                  </p>
                </div>

                <Input
                  label="Telefone Comercial"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex: (11) 3214-5678"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Input
                    label="E-mail Público do Site"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contato@consultorio.com.br"
                  />
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                    Exibido no Site público e rodapé — totalmente independente do e-mail administrativo de login.
                  </p>
                </div>

                <div>
                  <Input
                    label="Instagram"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="@dra.helenamartins"
                  />
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-1">
                    Perfil oficial exibido na seção de contato e rodapé do Site público.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  Mensagem Padrão de Início de Conversa
                </label>
                <textarea
                  rows={2}
                  className="flex w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] px-3.5 py-2.5 text-sm text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs"
                  value={whatsappDefaultMessage}
                  onChange={(e) => setWhatsappDefaultMessage(e.target.value)}
                  placeholder="Olá! Conheci seu trabalho pelo site..."
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Pré-preenchida no WhatsApp quando o visitante clica para falar com o consultório (Hero e botão flutuante).
                </p>
              </div>

              {whatsappChatUrlPreview && (
                <div className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Link do WhatsApp Operacional
                    </span>
                    <span className="text-emerald-700/80 dark:text-emerald-400 text-[11px] break-all">
                      {whatsappChatUrlPreview}
                    </span>
                  </div>

                  <a
                    href={whatsappChatUrlPreview}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shrink-0 flex items-center justify-center gap-1"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Testar Conversa</span>
                  </a>
                </div>
              )}
            </div>
            {renderSectionSaveFooter("sec-7", "Localização")}
          </CardContent>
        </Card>
      )}

        {/* ================= 8. CHAMADA FINAL ================= */}
        {activeSectionTab === "sec-8" && (
        <Card id="sec-8" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                  8
                </Badge>
                <Megaphone className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                <span>Chamada Final</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Faixa de destaque acima do rodapé com versões otimizadas para telas desktop e mobile.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    chamadaFinal: cloneDefaultSiteSectionsConfig().chamadaFinal,
                  }))
                }
                className="text-xs gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restaurar Padrão</span>
              </Button>

              <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-[#1E1E1E] px-3 py-1.5 rounded-xl border border-[#E5E5E5] dark:border-[#333333]">
                <input
                  type="checkbox"
                  checked={sectionsConfig.chamadaFinal.isVisible}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, isVisible: e.target.checked },
                    }))
                  }
                  className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                />
                <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Exibir seção no Site
                </span>
              </label>
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#404040] dark:text-[#D0D0D0] block">
                  Versão Desktop
                </span>
                <Input
                  label="Título Principal *"
                  value={sectionsConfig.chamadaFinal.heading}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, heading: e.target.value },
                    }))
                  }
                  required
                />
                <Input
                  label="Subtítulo"
                  value={sectionsConfig.chamadaFinal.subtitle}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, subtitle: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Texto do Botão *"
                  value={sectionsConfig.chamadaFinal.ctaLabel}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, ctaLabel: e.target.value },
                    }))
                  }
                  required
                />
              </div>

              <div className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#404040] dark:text-[#D0D0D0] block">
                  Versão Mobile (Compacta)
                </span>
                <Input
                  label="Título Mobile *"
                  value={sectionsConfig.chamadaFinal.mobileHeading}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, mobileHeading: e.target.value },
                    }))
                  }
                  required
                />
                <Input
                  label="Subtítulo Mobile"
                  value={sectionsConfig.chamadaFinal.mobileSubtitle}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, mobileSubtitle: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Texto do Botão Mobile *"
                  value={sectionsConfig.chamadaFinal.mobileCtaLabel}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      chamadaFinal: { ...prev.chamadaFinal, mobileCtaLabel: e.target.value },
                    }))
                  }
                  required
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-wrap items-center justify-between gap-2 text-xs text-[#525252] dark:text-[#D0D0D0]">
              <span>
                Destino fixo do botão de agendamento: <code className="font-mono font-semibold">/agendar</code>
              </span>
              <Badge variant="outline" className="text-[10px]">
                Fluxo Online Ativo
              </Badge>
            </div>
            {renderSectionSaveFooter("sec-8", "Chamada Final")}
          </CardContent>
        </Card>
      )}

        {/* ================= 9. RODAPÉ / FOOTER (SEMPRE POR ÚLTIMO) ================= */}
        {activeSectionTab === "sec-9" && (
        <Card id="sec-9" className="scroll-mt-24 border-[#E5E5E5] dark:border-[#2C2C2C]">
          <CardHeader className="border-b border-[#E5E5E5] dark:border-[#2C2C2C] pb-4">
            <CardTitle className="text-base flex items-center gap-2">
              <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 tabular-nums">
                9
              </Badge>
              <PanelBottom className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
              <span>Rodapé / Footer</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Identificação institucional no rodapé, descrição ética opcional, direitos autorais, links de páginas informativas e preferências de cookies.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {/* Identificação do Site no Rodapé (Resumo) */}
            <div className="p-3.5 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 text-[#525252] dark:text-[#D0D0D0]">
                <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                  Identificação exibida no Rodapé
                </span>
                <p>
                  <strong>{clinicName || "Chamada PSI"}</strong> — {resolvedProfessionalDisplay || "Profissional"}{" "}
                  {crpCrm ? `• ${crpCrm}` : ""}
                  {email ? ` • ${email}` : ""}
                  {instagram ? ` • ${instagram}` : ""}
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Nome do Site e nome público ficam em <strong>1. Início / Hero</strong>; contatos públicos e Instagram em <strong>7. Localização</strong>.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTabClick("sec-1")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1F1F1F] border border-[#E5E5E5] dark:border-[#333333] font-semibold text-[#171717] dark:text-[#F5F5F5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] transition-colors cursor-pointer text-xs"
                >
                  <span>Identidade</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabClick("sec-7")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1F1F1F] border border-[#E5E5E5] dark:border-[#333333] font-semibold text-[#171717] dark:text-[#F5F5F5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] transition-colors cursor-pointer text-xs"
                >
                  <span>Contatos</span>
                </button>
              </div>
            </div>

            {/* Descrição Opcional & Copyright */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-medium text-[#171717] dark:text-[#F5F5F5]">
                  Descrição Opcional do Rodapé
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#525252] dark:text-[#D0D0D0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sectionsConfig.rodape.showDescription}
                    onChange={(e) =>
                      setSectionsConfig((prev) => ({
                        ...prev,
                        rodape: { ...prev.rodape, showDescription: e.target.checked },
                      }))
                    }
                    className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                  />
                  <span>Exibir descrição</span>
                </label>
              </div>

              <textarea
                rows={2}
                disabled={!sectionsConfig.rodape.showDescription}
                className="flex w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-white dark:bg-[#141414] px-3.5 py-2.5 text-sm text-[#171717] dark:text-[#F5F5F5] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] transition-all shadow-2xs disabled:opacity-50"
                value={sectionsConfig.rodape.description}
                onChange={(e) =>
                  setSectionsConfig((prev) => ({
                    ...prev,
                    rodape: { ...prev.rodape, description: e.target.value },
                  }))
                }
                placeholder={DEFAULT_SITE_SECTIONS_CONFIG.rodape.description}
              />

              <div className="space-y-1">
                <Input
                  label="Texto de Copyright / Direitos Autorais (Opcional)"
                  value={sectionsConfig.rodape.copyrightText}
                  onChange={(e) =>
                    setSectionsConfig((prev) => ({
                      ...prev,
                      rodape: { ...prev.rodape, copyrightText: e.target.value },
                    }))
                  }
                  placeholder={defaultCopyrightPreview}
                />
                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                  Deixe em branco para manter o padrão automático:{" "}
                  <span className="font-medium text-[#525252] dark:text-[#D0D0D0]">
                    {defaultCopyrightPreview}
                  </span>
                </p>
              </div>
            </div>

            {/* Visibilidade das Páginas Informativas & Cookies */}
            <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0]" />
                    <span>Visibilidade de Links Legais no Rodapé</span>
                  </h4>
                  <p className="text-xs text-[#737373] dark:text-[#A6A6A6]">
                    Escolha quais páginas informativas publicadas devem aparecer no rodapé. O texto completo dos documentos permanece em <strong>Páginas Info</strong>.
                  </p>
                </div>

                <Link
                  href="/admin/paginas-informativas"
                  className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] dark:text-[#F5F5F5] hover:underline shrink-0 text-xs"
                >
                  <span>Gerenciar em Páginas Info</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {footerLegalItems.map((item) => {
                  const pageStatus = legalPageMap.get(item.id);
                  const isPublished = pageStatus ? pageStatus.isPublished : true;
                  const checked = sectionsConfig.rodape[item.field];
                  return (
                    <label
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] cursor-pointer hover:border-[var(--primary)]/40 dark:hover:border-[#525252] transition-colors"
                    >
                      <span className="flex items-center gap-2 text-xs font-medium text-[#171717] dark:text-[#F5F5F5]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSectionsConfig((prev) => ({
                              ...prev,
                              rodape: { ...prev.rodape, [item.field]: e.target.checked },
                            }))
                          }
                          className="rounded text-[var(--primary)] focus:ring-[var(--primary)]"
                        />
                        <span>{item.label}</span>
                      </span>

                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          isPublished
                            ? "border-emerald-300 text-emerald-700 dark:text-emerald-300"
                            : "border-amber-300 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {isPublished ? "Publicada" : "Rascunho"}
                      </Badge>
                    </label>
                  );
                })}
              </div>

              {/* Preferências de Cookies */}
              <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 p-3.5 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] cursor-pointer hover:border-[var(--primary)]/40 dark:hover:border-[#525252] transition-colors">
                <span className="flex items-start sm:items-center gap-2.5 text-xs font-medium text-[#171717] dark:text-[#F5F5F5]">
                  <input
                    type="checkbox"
                    checked={sectionsConfig.rodape.showCookiePreferences}
                    onChange={(e) =>
                      setSectionsConfig((prev) => ({
                        ...prev,
                        rodape: { ...prev.rodape, showCookiePreferences: e.target.checked },
                      }))
                    }
                    className="mt-0.5 sm:mt-0 rounded text-[var(--primary)] focus:ring-[var(--primary)] shrink-0"
                  />
                  <Cookie className="h-4 w-4 text-[var(--primary)] dark:text-[#D0D0D0] shrink-0 mt-0.5 sm:mt-0" />
                  <span>Exibir link &quot;Preferências de cookies&quot; no rodapé (LGPD)</span>
                </span>
                <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6] shrink-0 pl-6 sm:pl-0">
                  Consentimento ativo
                </span>
              </label>
            </div>

            {/* Atribuição Fixa da Plataforma (Somente Leitura / Não Editável) */}
            <div className="p-3.5 rounded-xl bg-[#F4F4F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 text-[#525252] dark:text-[#D0D0D0]">
                <Lock className="h-4 w-4 text-[#737373] dark:text-[#A6A6A6] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#171717] dark:text-[#F5F5F5] block">
                    Crédito fixo da aplicação (não editável)
                  </span>
                  <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                    {DEVELOPER_ATTRIBUTION.prefix}{" "}
                    <a
                      href={DEVELOPER_ATTRIBUTION.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium underline text-[#404040] dark:text-[#F5F5F5] hover:text-[var(--primary)] dark:hover:text-white"
                    >
                      {DEVELOPER_ATTRIBUTION.brandName}
                    </a>
                  </span>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] shrink-0 self-start sm:self-auto">
                Identificação PSI
              </Badge>
            </div>
            {renderSectionSaveFooter("sec-9", "Rodapé")}
          </CardContent>
        </Card>
      )}

        </div>

      {/* Modal de Confirmação de Alterações Não Salvas */}
      {pendingTabTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span>Alterações não salvas</span>
            </h3>
            <p className="text-[#525252] dark:text-[#D4D4D4]">
              Você possui alterações não salvas. Deseja sair sem salvar?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPendingTabTarget(null)}
              >
                Continuar Editando
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleDiscardAndSwitchTab}
              >
                Descartar Alterações
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal da Biblioteca de Ícones Compartilhada */}
      <IconPickerModal
        isOpen={iconPickerTarget !== null}
        onClose={() => setIconPickerTarget(null)}
        onSelect={handleSelectIconFromModal}
        currentIconKey={currentModalIconKey}
      />
    </div>
  );
}

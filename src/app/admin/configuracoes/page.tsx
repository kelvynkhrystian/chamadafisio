"use client";

import { MARIANA_PALETTE, MARIANA_THEME } from "@/lib/mariana-brand";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import {
  THEME_PRESETS,
  calculateContrastRatio,
  isContrastAccessible,
  normalizeHexColor,
  resolveAccessibleButtonBg,
} from "@/lib/theme-presets";
import { TwoFactorSecurityCard } from "@/components/admin/settings/TwoFactorSecurityCard";
import { HealthMonitorCard } from "@/components/admin/health-monitor-card";
import { KagendaLogo } from "@/components/ui/kagenda-logo";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import {
  Palette,
  Video,
  ShieldCheck,
  Save,
  RotateCcw,
  Upload,
  Check,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Info,
  Activity,
  Link2,
  Unlink,
  Calendar,
  Film,
  UserCircle,
  User,
  Building2,
  Lock,
  Sparkles,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  ArrowRight,
} from "pulsoicon-react";

interface VideoProviderItem {
  key: "JITSI" | "PEERJS" | "GOOGLE_MEET";
  name: string;
  description: string;
  status: string;
  isFunctional: boolean;
  isActive: boolean;
  config: Record<string, any>;
}

interface ThemeDraftColors {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  buttonColor: string;
  backgroundColor: string;
  textColor: string;
}

interface ThemeSnapshot extends ThemeDraftColors {
  themeName: string;
}

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function isValidHex6(value: string): boolean {
  return HEX_COLOR_PATTERN.test((value || "").trim());
}

export default function AdminSettingsPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<
    "profile" | "appearance" | "video" | "security" | "info"
  >("profile");

  // Profile State — Conta do Profissional & Metadados da Instalação (isolado do Site público)
  const [appVersion, setAppVersion] = useState("1.0.0");
  const [fullName, setFullName] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [savedProfSection, setSavedProfSection] = useState({
    fullName: "",
    phone: "",
  });
  const [isSavingProf, setIsSavingProf] = useState(false);
  const [profFeedback, setProfFeedback] = useState<string | null>(null);
  const [profError, setProfError] = useState<string | null>(null);

  // Alteração segura do E-mail Administrativo de Acesso (Modo 1: Senha Atual + Código ADMIN_SETUP_CODE da .env)
  const [isEditingAdminEmail, setIsEditingAdminEmail] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [emailConfirmPassword, setEmailConfirmPassword] = useState("");
  const [emailSetupCode, setEmailSetupCode] = useState("");
  const [showEmailConfirmPassword, setShowEmailConfirmPassword] = useState(false);
  const [showEmailSetupCode, setShowEmailSetupCode] = useState(false);
  const [isSavingAdminEmail, setIsSavingAdminEmail] = useState(false);
  const [adminEmailFeedback, setAdminEmailFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Alteração segura da Senha Administrativa de Acesso
  const [isEditingAdminPassword, setIsEditingAdminPassword] = useState(false);
  const [currentAdminPassword, setCurrentAdminPassword] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [confirmAdminPassword, setConfirmAdminPassword] = useState("");
  const [showCurrentAdminPassword, setShowCurrentAdminPassword] = useState(false);
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [showConfirmAdminPassword, setShowConfirmAdminPassword] = useState(false);
  const [isSavingAdminPassword, setIsSavingAdminPassword] = useState(false);
  const [adminPasswordFeedback, setAdminPasswordFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Appearance Theme State (Rascunho isolado do salvo)
  const [themeName, setThemeName] = useState<string>(MARIANA_THEME);
  const [primaryColor, setPrimaryColor] = useState(MARIANA_PALETTE.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(MARIANA_PALETTE.secondaryColor);
  const [accentColor, setAccentColor] = useState(MARIANA_PALETTE.accentColor);
  const [buttonColor, setButtonColor] = useState(MARIANA_PALETTE.primaryColor);
  const [backgroundColor, setBackgroundColor] = useState(MARIANA_PALETTE.backgroundColor);
  const [textColor, setTextColor] = useState(MARIANA_PALETTE.textColor);
  const [savedTheme, setSavedTheme] = useState<ThemeSnapshot>({
    themeName: MARIANA_THEME,
    primaryColor: MARIANA_PALETTE.primaryColor,
    secondaryColor: MARIANA_PALETTE.secondaryColor,
    accentColor: MARIANA_PALETTE.accentColor,
    buttonColor: MARIANA_PALETTE.primaryColor,
    backgroundColor: MARIANA_PALETTE.backgroundColor,
    textColor: MARIANA_PALETTE.textColor,
  });
  const [lastBasePreset, setLastBasePreset] = useState<string>(MARIANA_THEME);
  const [customDraftState, setCustomDraftState] = useState<{
    baseKey: string;
    colors: ThemeDraftColors;
  } | null>(null);
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [themeFeedback, setThemeFeedback] = useState<string | null>(null);
  const [themeError, setThemeError] = useState<string | null>(null);

  // System Images State (Card independente)
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoHorizontalUrl, setLogoHorizontalUrl] = useState<string | null>(null);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(null);
  const [savedImagesSection, setSavedImagesSection] = useState<{
    logoUrl: string | null;
    logoHorizontalUrl: string | null;
    faviconUrl: string | null;
  }>({ logoUrl: null, logoHorizontalUrl: null, faviconUrl: null });
  const [isSavingImages, setIsSavingImages] = useState(false);
  const [imagesFeedback, setImagesFeedback] = useState<string | null>(null);
  const [imagesError, setImagesError] = useState<string | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState<string | null>(null);

  const abandonedImageUrlsRef = useRef<Set<string>>(new Set());

  const trackAbandonedUrls = (targetRef: React.MutableRefObject<Set<string>>, ...urls: Array<string | null | undefined>) => {
    for (const url of urls) {
      if (typeof url === "string" && url.trim().length > 0) {
        targetRef.current.add(url.trim());
      }
    }
  };

  // Video Providers State (Task 9)
  const [videoProviders, setVideoProviders] = useState<VideoProviderItem[]>([]);
  const [activeVideoKey, setActiveVideoKey] = useState<string>("JITSI");
  const [jitsiDomain, setJitsiDomain] = useState("meet.jit.si");
  const [isTestingJitsi, setIsTestingJitsi] = useState(false);
  const [jitsiTestFeedback, setJitsiTestFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [peerJsHost, setPeerJsHost] = useState("");
  const [peerJsPort, setPeerJsPort] = useState(9000);
  const [peerJsPath, setPeerJsPath] = useState("/peerjs");
  const [peerJsSecure, setPeerJsSecure] = useState(false);
  const [peerJsStunServer, setPeerJsStunServer] = useState("stun:stun.l.google.com:19302");
  const [peerJsTurnServer, setPeerJsTurnServer] = useState("");
  const [peerJsTurnUser, setPeerJsTurnUser] = useState("");
  const [peerJsTurnSecret, setPeerJsTurnSecret] = useState("");
  const [isTestingPeerJs, setIsTestingPeerJs] = useState(false);
  const [peerJsTestFeedback, setPeerJsTestFeedback] = useState<{
    success: boolean;
    message: string;
    date?: string;
  } | null>(null);
  const [googleMeetClientId, setGoogleMeetClientId] = useState("");
  const [googleMeetClientSecret, setGoogleMeetClientSecret] = useState("");
  const [googleMeetAccountEmail, setGoogleMeetAccountEmail] = useState<string | null>(null);
  const [googleMeetConnectedAt, setGoogleMeetConnectedAt] = useState<string | null>(null);
  const [googleMeetStatus, setGoogleMeetStatus] = useState<string | null>(null);
  const [googleMeetRedirectUri, setGoogleMeetRedirectUri] = useState<string | null>(null);
  const [isTestingGoogleMeet, setIsTestingGoogleMeet] = useState(false);
  const [isDisconnectingGoogle, setIsDisconnectingGoogle] = useState(false);
  const [googleMeetFeedback, setGoogleMeetFeedback] = useState<{
    success: boolean;
    message: string;
    meetUrl?: string;
  } | null>(null);
  const [isSavingVideo, setIsSavingVideo] = useState(false);
  const [videoFeedback, setVideoFeedback] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [savedVideoSnapshot, setSavedVideoSnapshot] = useState<string>("");
  const [isGoogleGuideOpen, setIsGoogleGuideOpen] = useState(false);
  const [copiedGoogleUri, setCopiedGoogleUri] = useState(false);

  // Ref para teste de sinalização PeerJS ativo e limpeza de conexões pendentes
  const activePeerTestRef = useRef<{ destroy: () => void } | null>(null);

  useEffect(() => {
    return () => {
      if (activePeerTestRef.current) {
        try {
          activePeerTestRef.current.destroy();
        } catch {}
        activePeerTestRef.current = null;
      }
    };
  }, []);

  const googleRedirectUri =
    googleMeetRedirectUri ||
    (typeof window !== "undefined"
      ? `${window.location.origin}/api/admin/integrations/google/callback`
      : "http://localhost:3000/api/admin/integrations/google/callback");

  // Security / Technical State
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [supportContactName, setSupportContactName] = useState("");
  const [supportContactPhone, setSupportContactPhone] = useState("");
  const [supportContactEmail, setSupportContactEmail] = useState("");
  const [supportApiPassword, setSupportApiPassword] = useState("");
  const [hasSupportApiPassword, setHasSupportApiPassword] = useState(false);
  const [showSupportApiPassword, setShowSupportApiPassword] = useState(false);
  const [isSavingSupportConfig, setIsSavingSupportConfig] = useState(false);
  const [supportConfigMessage, setSupportConfigMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  // Monitora parâmetros ?tab= e ?google_connected= na URL para navegação e redirecionamento
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      const googleConnectedParam = params.get("google_connected");

      if (tabParam === "video" || tabParam === "consultas" || googleConnectedParam === "1") {
        router.push("/admin/integracoes?tab=consultas" + (googleConnectedParam === "1" ? "&google_connected=1" : ""));
        return;
      } else if (tabParam === "horarios") {
        router.push("/admin/servicos?tab=horarios");
        return;
      }

      if (
        tabParam &&
        ["profile", "appearance", "security", "info"].includes(tabParam)
      ) {
        setActiveTab(tabParam as any);
      }
    }
  }, [router]);

  const buildVideoSnapshot = (params: {
    activeVideoKey: string;
    jitsiDomain: string;
    googleMeetClientId: string;
    googleMeetClientSecret: string;
  }) => JSON.stringify(params);

  const syncLiveLightThemeCss = (snapshot: ThemeSnapshot) => {
    if (typeof document === "undefined") return;
    const primary = normalizeHexColor(snapshot.primaryColor, MARIANA_PALETTE.primaryColor);
    const secondary = normalizeHexColor(snapshot.secondaryColor, MARIANA_PALETTE.secondaryColor);
    const accent = normalizeHexColor(snapshot.accentColor, MARIANA_PALETTE.accentColor);
    const rawButton = normalizeHexColor(snapshot.buttonColor || primary, primary);
    const accessibleBtn = resolveAccessibleButtonBg(rawButton, 4.6);
    const primaryText = resolveAccessibleButtonBg(primary, 5.2);
    const bg = normalizeHexColor(snapshot.backgroundColor, MARIANA_PALETTE.backgroundColor);
    const txt = normalizeHexColor(snapshot.textColor, MARIANA_PALETTE.textColor);
    const primaryFg = calculateContrastRatio("#ffffff", primary) >= 4.5 ? "#ffffff" : "#111111";

    let styleEl = document.getElementById("psi-live-theme-vars") as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "psi-live-theme-vars";
      document.head.appendChild(styleEl);
    }
    const darkAccentVivid = primary;
    const darkAccentSafe = resolveAccessibleButtonBg(darkAccentVivid, 4.6);

    // Propaga acentos ativos no Modo Claro e no Modo Escuro preservando superfícies matte do Dark Mode
    styleEl.textContent = `
      :root:not(.dark):not([data-theme="dark"]) {
        --primary: ${primary};
        --primary-text: ${primaryText};
        --primary-foreground: ${primaryFg};
        --secondary: ${secondary};
        --accent: ${accent};
        --button-bg: ${accessibleBtn};
        --button-fg: #ffffff;
        --button-secondary-bg: #ffffff;
        --button-secondary-fg: ${accessibleBtn};
        --button-outline-bg: #ffffff;
        --button-outline-fg: ${accessibleBtn};
        --button-ghost-bg: transparent;
        --button-ghost-fg: ${accessibleBtn};
        --ring: ${primary};
        --theme-bg: ${bg};
        --theme-text: ${txt};
        --color-primary: ${primary};
        --color-primary-hover: ${accessibleBtn};
        --color-secondary: ${secondary};
        --color-accent: ${accent};
        --color-background: ${bg};
        --color-text: ${txt};
      }
      .dark,
      [data-theme="dark"] {
        --primary: ${darkAccentVivid};
        --button-bg: ${darkAccentSafe};
        --button-hover: ${darkAccentVivid};
        --dark-accent: ${darkAccentSafe};
        --dark-accent-vivid: ${darkAccentVivid};
        --ring: ${darkAccentVivid};
        --color-primary: ${darkAccentVivid};
        --color-primary-hover: ${darkAccentSafe};
      }
    `;
  };

  // Carrega dados das APIs
  const loadData = async () => {
    setIsLoading(true);
    try {
      const [appRes, vidRes, profRes, supportRes] = await Promise.all([
        fetch("/api/admin/appearance"),
        fetch("/api/admin/video-providers"),
        fetch("/api/admin/profile"),
        fetch("/api/admin/technical/config"),
      ]);

      if (supportRes && supportRes.ok) {
        const supportData = await supportRes.json();
        setSupportContactName(supportData.contactName || "");
        setSupportContactPhone(supportData.contactPhone || "");
        setSupportContactEmail(supportData.contactEmail || "");
        setHasSupportApiPassword(Boolean(supportData.hasApiPassword));
        setSupportApiPassword("");
      }

      if (profRes && profRes.ok) {
        const profData = await profRes.json();
        if (profData.application) {
          setAppVersion(profData.application.appVersion || "1.0.0");
        }
        if (profData.professional) {
          const nextFullName = profData.professional.fullName || "";
          const nextPhone = profData.professional.phone || "";
          setFullName(nextFullName);
          setAdminPhone(nextPhone);
          setAdminEmail(profData.professional.adminEmail || "");
          setSavedProfSection({
            fullName: nextFullName,
            phone: nextPhone,
          });
        }
      }

      if (appRes.ok) {
        const appData = await appRes.json();
        const loadedThemeName = appData.themeName || MARIANA_THEME;
        const loadedPrimary = appData.primaryColor || MARIANA_PALETTE.primaryColor;
        const loadedSecondary = appData.secondaryColor || MARIANA_PALETTE.secondaryColor;
        const loadedAccent = appData.accentColor || MARIANA_PALETTE.accentColor;
        const loadedButton = appData.buttonColor || loadedPrimary;
        const loadedBg = appData.backgroundColor || MARIANA_PALETTE.backgroundColor;
        const loadedText = appData.textColor || MARIANA_PALETTE.textColor;

        const loadedTheme: ThemeSnapshot = {
          themeName: loadedThemeName,
          primaryColor: loadedPrimary,
          secondaryColor: loadedSecondary,
          accentColor: loadedAccent,
          buttonColor: loadedButton,
          backgroundColor: loadedBg,
          textColor: loadedText,
        };

        setThemeName(loadedThemeName);
        setPrimaryColor(loadedPrimary);
        setSecondaryColor(loadedSecondary);
        setAccentColor(loadedAccent);
        setButtonColor(loadedButton);
        setBackgroundColor(loadedBg);
        setTextColor(loadedText);
        setSavedTheme(loadedTheme);

        if (loadedThemeName !== "PERSONALIZADO" && THEME_PRESETS[loadedThemeName]) {
          setLastBasePreset(loadedThemeName);
          setCustomDraftState(null);
        } else {
          setLastBasePreset(MARIANA_THEME);
          setCustomDraftState({
            baseKey: "__SAVED_CUSTOM__",
            colors: {
              primaryColor: loadedPrimary,
              secondaryColor: loadedSecondary,
              accentColor: loadedAccent,
              buttonColor: loadedButton,
              backgroundColor: loadedBg,
              textColor: loadedText,
            },
          });
        }

        const nextLogo = appData.logoUrl || null;
        const nextLogoH = appData.logoHorizontalUrl || null;
        const nextFav = appData.faviconUrl || null;
        setLogoUrl(nextLogo);
        setLogoHorizontalUrl(nextLogoH);
        setFaviconUrl(nextFav);
        setSavedImagesSection({
          logoUrl: nextLogo,
          logoHorizontalUrl: nextLogoH,
          faviconUrl: nextFav,
        });
      }

      if (vidRes.ok) {
        const vidData = await vidRes.json();
        setVideoProviders(vidData.providers || []);
        const nextActiveVideo = vidData.activeVideoProvider || "JITSI";
        setActiveVideoKey(nextActiveVideo);
        const jitsi = vidData.providers?.find((p: any) => p.key === "JITSI");
        const nextJitsiDomain = jitsi?.config?.domain || "meet.jit.si";
        if (jitsi) setJitsiDomain(nextJitsiDomain);
        const peer = vidData.providers?.find((p: any) => p.key === "PEERJS");
        const nextPeerHost = peer?.config?.host || "";
        const nextPeerPort = peer?.config?.port || 9000;
        const nextPeerPath = peer?.config?.path || "/peerjs";
        const nextPeerSecure = peer?.config?.secure ?? false;
        const nextPeerStun = peer?.config?.stunServer || "stun:stun.l.google.com:19302";
        const nextPeerTurn = peer?.config?.turnServer || "";
        const nextPeerUser = peer?.config?.turnUser || "";
        const nextPeerSecret = peer?.config?.turnSecret || "";
        if (peer) {
          setPeerJsHost(nextPeerHost);
          setPeerJsPort(nextPeerPort);
          setPeerJsPath(nextPeerPath);
          setPeerJsSecure(nextPeerSecure);
          setPeerJsStunServer(nextPeerStun);
          setPeerJsTurnServer(nextPeerTurn);
          setPeerJsTurnUser(nextPeerUser);
          setPeerJsTurnSecret(nextPeerSecret);
          if (peer.config?.lastTestedAt) {
            setPeerJsTestFeedback({
              success: peer.config?.testStatus === "SUCCESS",
              message:
                peer.config?.testStatus === "SUCCESS"
                  ? "Servidor de sinalização operacional e verificado."
                  : "Último teste de sinalização falhou.",
              date: peer.config?.lastTestedAt,
            });
          }
        }
        const gmeet = vidData.providers?.find((p: any) => p.key === "GOOGLE_MEET");
        const nextGmeetId = gmeet?.config?.clientId || "";
        const nextGmeetSecret = gmeet?.config?.clientSecret || "";
        if (gmeet) {
          setGoogleMeetClientId(nextGmeetId);
          setGoogleMeetClientSecret(nextGmeetSecret);
          setGoogleMeetAccountEmail(gmeet.config?.accountEmail || null);
          setGoogleMeetConnectedAt(gmeet.config?.connectedAt || null);
          setGoogleMeetStatus(gmeet.status || gmeet.config?.status || null);
          setGoogleMeetRedirectUri(gmeet.config?.redirectUri || null);
        }

        setSavedVideoSnapshot(
          buildVideoSnapshot({
            activeVideoKey: nextActiveVideo,
            jitsiDomain: nextJitsiDomain,
            googleMeetClientId: nextGmeetId,
            googleMeetClientSecret: nextGmeetSecret,
          })
        );
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSupportConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportConfigMessage(null);
    setIsSavingSupportConfig(true);
    try {
      const res = await fetch("/api/admin/technical/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: supportContactName,
          contactPhone: supportContactPhone,
          contactEmail: supportContactEmail,
          apiPassword: supportApiPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSupportConfigMessage({
          type: "error",
          text: data.error || "Não foi possível salvar os dados de suporte e monitoramento.",
        });
        return;
      }
      setSupportContactName(data.config?.contactName ?? supportContactName);
      setSupportContactPhone(data.config?.contactPhone ?? supportContactPhone);
      setSupportContactEmail(data.config?.contactEmail ?? supportContactEmail);
      setHasSupportApiPassword(Boolean(data.config?.hasApiPassword));
      setSupportApiPassword("");
      setShowSupportApiPassword(false);
      setSupportConfigMessage({
        type: "success",
        text: data.message || "Dados de suporte e senha da API salvos com sucesso.",
      });
    } catch {
      setSupportConfigMessage({
        type: "error",
        text: "Erro de conexão ao salvar os dados de suporte.",
      });
    } finally {
      setIsSavingSupportConfig(false);
    }
  };

  // Estados de alteração (dirty-check) independentes por seção
  const isProfDirty =
    fullName !== savedProfSection.fullName ||
    adminPhone !== savedProfSection.phone;

  const isThemeDirty =
    themeName !== savedTheme.themeName ||
    normalizeHexColor(primaryColor, primaryColor) !== normalizeHexColor(savedTheme.primaryColor, savedTheme.primaryColor) ||
    normalizeHexColor(secondaryColor, secondaryColor) !== normalizeHexColor(savedTheme.secondaryColor, savedTheme.secondaryColor) ||
    normalizeHexColor(accentColor, accentColor) !== normalizeHexColor(savedTheme.accentColor, savedTheme.accentColor) ||
    normalizeHexColor(buttonColor, buttonColor) !== normalizeHexColor(savedTheme.buttonColor, savedTheme.buttonColor) ||
    normalizeHexColor(backgroundColor, backgroundColor) !== normalizeHexColor(savedTheme.backgroundColor, savedTheme.backgroundColor) ||
    normalizeHexColor(textColor, textColor) !== normalizeHexColor(savedTheme.textColor, savedTheme.textColor);

  const isImagesDirty =
    logoUrl !== savedImagesSection.logoUrl ||
    logoHorizontalUrl !== savedImagesSection.logoHorizontalUrl ||
    faviconUrl !== savedImagesSection.faviconUrl;

  const currentVideoSnapshot = buildVideoSnapshot({
    activeVideoKey,
    jitsiDomain,
    googleMeetClientId,
    googleMeetClientSecret,
  });
  const isVideoDirty = savedVideoSnapshot !== "" && currentVideoSnapshot !== savedVideoSnapshot;

  // Upload de Asset de Imagens do Sistema
  const handleUploadAsset = async (assetType: "logo" | "logoHorizontal" | "favicon", file: File) => {
    setUploadingAsset(assetType);
    setImagesFeedback(null);
    setImagesError(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("assetType", assetType);

    try {
      const res = await fetch("/api/admin/appearance/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setImagesError(data.error || "Erro no upload do arquivo.");
      } else {
        if (assetType === "logo") {
          trackAbandonedUrls(abandonedImageUrlsRef, logoUrl);
          if (logoHorizontalUrl && logoHorizontalUrl !== logoUrl) {
            trackAbandonedUrls(abandonedImageUrlsRef, logoHorizontalUrl);
          }
          setLogoUrl(data.url);
          setLogoHorizontalUrl(data.url);
        }
        if (assetType === "logoHorizontal") {
          trackAbandonedUrls(abandonedImageUrlsRef, logoHorizontalUrl);
          setLogoHorizontalUrl(data.url);
        }
        if (assetType === "favicon") {
          trackAbandonedUrls(abandonedImageUrlsRef, faviconUrl);
          setFaviconUrl(data.url);
        }
        setImagesFeedback('Arquivo enviado na prévia. Clique em "Salvar Alterações" abaixo para publicar.');
      }
    } catch {
      setImagesError("Erro de conexão no upload.");
    } finally {
      setUploadingAsset(null);
    }
  };

  // Seleção de Tema Pré-definido (apenas rascunho em memória até clicar em "Salvar Tema")
  const handleSelectThemePreset = (presetKey: string) => {
    setThemeFeedback(null);
    setThemeError(null);

    if (presetKey !== "PERSONALIZADO" && THEME_PRESETS[presetKey]) {
      const p = THEME_PRESETS[presetKey];
      setLastBasePreset(presetKey);
      setThemeName(presetKey);
      setPrimaryColor(p.primaryColor);
      setSecondaryColor(p.secondaryColor);
      setAccentColor(p.accentColor);
      setButtonColor(p.buttonColor);
      setBackgroundColor(p.backgroundColor);
      setTextColor(p.textColor);
      setCustomDraftState(null);
    }
  };

  // Seleção de "Personalizado" — inicializa a partir do último tema selecionado ou preserva edições em andamento
  const handleSelectCustomTheme = () => {
    setThemeFeedback(null);
    setThemeError(null);

    if (themeName === "PERSONALIZADO") {
      return;
    }

    if (
      customDraftState &&
      (customDraftState.baseKey === lastBasePreset || customDraftState.baseKey === "__SAVED_CUSTOM__")
    ) {
      setThemeName("PERSONALIZADO");
      setPrimaryColor(customDraftState.colors.primaryColor);
      setSecondaryColor(customDraftState.colors.secondaryColor);
      setAccentColor(customDraftState.colors.accentColor);
      setButtonColor(customDraftState.colors.buttonColor);
      setBackgroundColor(customDraftState.colors.backgroundColor);
      setTextColor(customDraftState.colors.textColor);
      return;
    }

    const basePalette = THEME_PRESETS[lastBasePreset] || THEME_PRESETS[MARIANA_THEME];
    const initialized: ThemeDraftColors = {
      primaryColor: basePalette.primaryColor,
      secondaryColor: basePalette.secondaryColor,
      accentColor: basePalette.accentColor,
      buttonColor: basePalette.buttonColor,
      backgroundColor: basePalette.backgroundColor,
      textColor: basePalette.textColor,
    };

    setThemeName("PERSONALIZADO");
    setPrimaryColor(initialized.primaryColor);
    setSecondaryColor(initialized.secondaryColor);
    setAccentColor(initialized.accentColor);
    setButtonColor(initialized.buttonColor);
    setBackgroundColor(initialized.backgroundColor);
    setTextColor(initialized.textColor);
    setCustomDraftState({
      baseKey: lastBasePreset,
      colors: initialized,
    });
  };

  // Alteração individual de token dentro de "Cores Personalizadas" (apenas rascunho)
  const handleCustomColorChange = (
    field: "primaryColor" | "secondaryColor" | "accentColor" | "buttonColor" | "backgroundColor" | "textColor",
    value: string
  ) => {
    setThemeFeedback(null);
    setThemeError(null);
    setThemeName("PERSONALIZADO");

    if (field === "primaryColor") setPrimaryColor(value);
    if (field === "secondaryColor") setSecondaryColor(value);
    if (field === "accentColor") setAccentColor(value);
    if (field === "buttonColor") setButtonColor(value);
    if (field === "backgroundColor") setBackgroundColor(value);
    if (field === "textColor") setTextColor(value);

    const updatedColors: ThemeDraftColors = {
      primaryColor: field === "primaryColor" ? value : primaryColor,
      secondaryColor: field === "secondaryColor" ? value : secondaryColor,
      accentColor: field === "accentColor" ? value : accentColor,
      buttonColor: field === "buttonColor" ? value : buttonColor,
      backgroundColor: field === "backgroundColor" ? value : backgroundColor,
      textColor: field === "textColor" ? value : textColor,
    };
    setCustomDraftState({
      baseKey: customDraftState?.baseKey === "__SAVED_CUSTOM__" ? "__SAVED_CUSTOM__" : lastBasePreset,
      colors: updatedColors,
    });
  };

  // Salvamento independente — Perfil do Profissional & Conta Administrativa
  const handleSaveProfSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProf || !isProfDirty) return;
    setIsSavingProf(true);
    setProfFeedback(null);
    setProfError(null);

    try {
      const res = await fetch("/api/admin/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "professional",
          fullName,
          phone: adminPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfError(data.error || "Erro ao salvar dados do profissional.");
        return;
      }
      const nextFull = data.professional?.fullName ?? fullName;
      const nextPhone = data.professional?.phone ?? adminPhone;
      setFullName(nextFull);
      setAdminPhone(nextPhone);
      setSavedProfSection({
        fullName: nextFull,
        phone: nextPhone,
      });
      setProfFeedback(data.message || "Dados do profissional atualizados com sucesso.");
      router.refresh();
    } catch {
      setProfError("Erro de comunicação ao salvar dados do profissional.");
    } finally {
      setIsSavingProf(false);
    }
  };

  const handleChangeAdminEmail = async () => {
    const trimmedEmail = newAdminEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setAdminEmailFeedback({
        type: "error",
        message: "Informe um novo endereço de e-mail administrativo válido.",
      });
      return;
    }
    if (!emailConfirmPassword) {
      setAdminEmailFeedback({
        type: "error",
        message: "Digite sua senha atual para confirmar a alteração do e-mail.",
      });
      return;
    }
    if (!emailSetupCode.trim()) {
      setAdminEmailFeedback({
        type: "error",
        message: "Informe o código de segurança (ADMIN_SETUP_CODE) configurado na .env da hospedagem.",
      });
      return;
    }

    setIsSavingAdminEmail(true);
    setAdminEmailFeedback(null);

    try {
      const res = await fetch("/api/admin/profile/email", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newEmail: trimmedEmail,
          currentPassword: emailConfirmPassword,
          setupCode: emailSetupCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAdminEmailFeedback({
          type: "error",
          message: data.error || "Não foi possível alterar o e-mail administrativo.",
        });
        return;
      }

      setAdminEmail(data.email || trimmedEmail);
      setNewAdminEmail("");
      setEmailConfirmPassword("");
      setEmailSetupCode("");
      setIsEditingAdminEmail(false);
      setAdminEmailFeedback({
        type: "success",
        message: data.message || "E-mail administrativo alterado com sucesso!",
      });
      router.refresh();
    } catch {
      setAdminEmailFeedback({
        type: "error",
        message: "Erro de comunicação ao atualizar o e-mail administrativo.",
      });
    } finally {
      setIsSavingAdminEmail(false);
    }
  };

  const handleChangeAdminPassword = async () => {
    if (!currentAdminPassword) {
      setAdminPasswordFeedback({
        type: "error",
        message: "Digite sua senha atual para confirmar a alteração.",
      });
      return;
    }
    if (newAdminPassword.length < 8) {
      setAdminPasswordFeedback({
        type: "error",
        message: "A nova senha deve ter pelo menos 8 caracteres.",
      });
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setAdminPasswordFeedback({
        type: "error",
        message: "A confirmação da nova senha não coincide.",
      });
      return;
    }

    setIsSavingAdminPassword(true);
    setAdminPasswordFeedback(null);

    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentAdminPassword,
          newPassword: newAdminPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAdminPasswordFeedback({
          type: "error",
          message: data.error || "Não foi possível alterar a senha.",
        });
        return;
      }

      setCurrentAdminPassword("");
      setNewAdminPassword("");
      setConfirmAdminPassword("");
      setIsEditingAdminPassword(false);
      setAdminPasswordFeedback({
        type: "success",
        message: data.message || "Senha alterada com sucesso!",
      });
    } catch {
      setAdminPasswordFeedback({
        type: "error",
        message: "Erro de comunicação ao alterar a senha.",
      });
    } finally {
      setIsSavingAdminPassword(false);
    }
  };

  // Salvamento explícito apenas do Tema ao clicar em "Salvar Tema"
  const handleSaveTheme = async () => {
    if (isSavingTheme || !isThemeDirty) return;
    setThemeFeedback(null);
    setThemeError(null);

    let payload: ThemeSnapshot;

    if (themeName !== "PERSONALIZADO" && THEME_PRESETS[themeName]) {
      const p = THEME_PRESETS[themeName];
      payload = {
        themeName,
        primaryColor: p.primaryColor,
        secondaryColor: p.secondaryColor,
        accentColor: p.accentColor,
        buttonColor: p.buttonColor,
        backgroundColor: p.backgroundColor,
        textColor: p.textColor,
      };
    } else {
      const normPrimary = normalizeHexColor(primaryColor, "");
      const normSecondary = normalizeHexColor(secondaryColor, "");
      const normAccent = normalizeHexColor(accentColor, "");
      const normButton = normalizeHexColor(buttonColor, "");
      const normBg = normalizeHexColor(backgroundColor, "");
      const normText = normalizeHexColor(textColor, "");

      if (
        !isValidHex6(normPrimary) ||
        !isValidHex6(normSecondary) ||
        !isValidHex6(normAccent) ||
        !isValidHex6(normButton) ||
        !isValidHex6(normBg) ||
        !isValidHex6(normText)
      ) {
        setThemeError(
          "Informe códigos hexadecimais válidos (#RRGGBB) em todas as cores personalizadas antes de salvar."
        );
        return;
      }

      payload = {
        themeName: "PERSONALIZADO",
        primaryColor: normPrimary,
        secondaryColor: normSecondary,
        accentColor: normAccent,
        buttonColor: normButton,
        backgroundColor: normBg,
        textColor: normText,
      };
    }

    setIsSavingTheme(true);
    try {
      const res = await fetch("/api/admin/appearance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "theme",
          ...payload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setThemeError(data.error || "Erro ao salvar tema.");
        return;
      }

      setPrimaryColor(payload.primaryColor);
      setSecondaryColor(payload.secondaryColor);
      setAccentColor(payload.accentColor);
      setButtonColor(payload.buttonColor);
      setBackgroundColor(payload.backgroundColor);
      setTextColor(payload.textColor);
      setSavedTheme(payload);
      if (payload.themeName === "PERSONALIZADO") {
        setCustomDraftState({
          baseKey: "__SAVED_CUSTOM__",
          colors: {
            primaryColor: payload.primaryColor,
            secondaryColor: payload.secondaryColor,
            accentColor: payload.accentColor,
            buttonColor: payload.buttonColor,
            backgroundColor: payload.backgroundColor,
            textColor: payload.textColor,
          },
        });
      }

      syncLiveLightThemeCss(payload);
      setThemeFeedback("Tema atualizado com sucesso.");
      router.refresh();
    } catch {
      setThemeError("Erro de comunicação ao salvar tema.");
    } finally {
      setIsSavingTheme(false);
    }
  };

  // Salvamento independente — Imagens do Sistema (Favicon, Logo, Banner PC)
  const handleSaveSystemImages = async () => {
    if (isSavingImages || !isImagesDirty || uploadingAsset !== null) return;
    setIsSavingImages(true);
    setImagesFeedback(null);
    setImagesError(null);

    try {
      const res = await fetch("/api/admin/appearance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "images",
          logoUrl,
          logoHorizontalUrl,
          faviconUrl,
          abandonedUrls: Array.from(abandonedImageUrlsRef.current),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImagesError(data.error || "Erro ao salvar imagens do sistema.");
        return;
      }
      abandonedImageUrlsRef.current.clear();
      setSavedImagesSection({ logoUrl, logoHorizontalUrl, faviconUrl });
      setImagesFeedback("Imagens do sistema atualizadas com sucesso.");
      router.refresh();
    } catch {
      setImagesError("Erro de comunicação ao salvar imagens do sistema.");
    } finally {
      setIsSavingImages(false);
    }
  };

  // Restaura Aparência Padrão no rascunho (Verde Institucional PSI)
  const handleRestoreAppearanceDefaults = () => {
    const p = THEME_PRESETS[MARIANA_THEME];
    setLastBasePreset(MARIANA_THEME);
    setCustomDraftState(null);
    setThemeName(MARIANA_THEME);
    setPrimaryColor(p.primaryColor);
    setSecondaryColor(p.secondaryColor);
    setAccentColor(p.accentColor);
    setButtonColor(p.buttonColor);
    setBackgroundColor(p.backgroundColor);
    setTextColor(p.textColor);
    setThemeError(null);
    setThemeFeedback('Paleta restaurada para o padrão do PSI (Verde) na prévia. Clique em "Salvar Tema" para aplicar.');
  };


  // Atualiza apenas os dados dos provedores de vídeo sem descartar rascunhos de outras seções
  const refreshVideoProviders = async () => {
    try {
      const vidRes = await fetch("/api/admin/video-providers");
      if (!vidRes.ok) return;
      const vidData = await vidRes.json();
      setVideoProviders(vidData.providers || []);
      const nextActiveVideo = vidData.activeVideoProvider || "JITSI";
      setActiveVideoKey(nextActiveVideo);
      const jitsi = vidData.providers?.find((p: any) => p.key === "JITSI");
      const nextJitsiDomain = jitsi?.config?.domain || "meet.jit.si";
      if (jitsi) setJitsiDomain(nextJitsiDomain);
      const peer = vidData.providers?.find((p: any) => p.key === "PEERJS");
      const nextPeerHost = peer?.config?.host || "";
      const nextPeerPort = peer?.config?.port || 9000;
      const nextPeerPath = peer?.config?.path || "/peerjs";
      const nextPeerSecure = peer?.config?.secure ?? false;
      const nextPeerStun = peer?.config?.stunServer || "stun:stun.l.google.com:19302";
      const nextPeerTurn = peer?.config?.turnServer || "";
      const nextPeerUser = peer?.config?.turnUser || "";
      const nextPeerSecret = peer?.config?.turnSecret || "";
      if (peer) {
        setPeerJsHost(nextPeerHost);
        setPeerJsPort(nextPeerPort);
        setPeerJsPath(nextPeerPath);
        setPeerJsSecure(nextPeerSecure);
        setPeerJsStunServer(nextPeerStun);
        setPeerJsTurnServer(nextPeerTurn);
        setPeerJsTurnUser(nextPeerUser);
        setPeerJsTurnSecret(nextPeerSecret);
      }
      const gmeet = vidData.providers?.find((p: any) => p.key === "GOOGLE_MEET");
      const nextGmeetId = gmeet?.config?.clientId || "";
      const nextGmeetSecret = gmeet?.config?.clientSecret || "";
      if (gmeet) {
        setGoogleMeetClientId(nextGmeetId);
        setGoogleMeetClientSecret(nextGmeetSecret);
        setGoogleMeetAccountEmail(gmeet.config?.accountEmail || null);
        setGoogleMeetConnectedAt(gmeet.config?.connectedAt || null);
        setGoogleMeetStatus(gmeet.status || gmeet.config?.status || null);
      }
      setSavedVideoSnapshot(
        buildVideoSnapshot({
          activeVideoKey: nextActiveVideo,
          jitsiDomain: nextJitsiDomain,
          googleMeetClientId: nextGmeetId,
          googleMeetClientSecret: nextGmeetSecret,
        })
      );
    } catch {
      // Silencioso em atualização secundária
    }
  };

  // Conectar Conta Google OAuth
  const handleConnectGoogle = () => {
    window.location.href = "/api/admin/integrations/google/auth";
  };

  // Desconectar Conta Google
  const handleDisconnectGoogle = async () => {
    const ok = await confirm({
      title: "Desconectar conta Google?",
      description:
        "O Google Meet deixará de gerar links automaticamente para novas consultas até que você reconecte sua conta.",
      confirmLabel: "Desconectar",
      variant: "danger",
    });
    if (!ok) return;

    setIsDisconnectingGoogle(true);
    setGoogleMeetFeedback(null);
    try {
      const res = await fetch("/api/admin/integrations/google/disconnect", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        const msg = data.message || "Conta Google desconectada com sucesso.";
        setGoogleMeetFeedback({ success: true, message: msg });
        toast.success(msg);
        await refreshVideoProviders();
      } else {
        const msg = data.error || "Erro ao desconectar conta Google.";
        setGoogleMeetFeedback({ success: false, message: msg });
        toast.error(msg);
      }
    } catch {
      const msg = "Erro de rede ao desconectar conta Google.";
      setGoogleMeetFeedback({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setIsDisconnectingGoogle(false);
    }
  };

  // Testar Integração Google Meet
  const handleTestGoogleMeet = async () => {
    setIsTestingGoogleMeet(true);
    setGoogleMeetFeedback(null);
    try {
      const res = await fetch("/api/admin/video-providers/google/test", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setGoogleMeetFeedback({
          success: true,
          message: data.message || "Integração Google Meet validada com sucesso!",
          meetUrl: data.meetUrl,
        });
        await refreshVideoProviders();
      } else {
        setGoogleMeetFeedback({
          success: false,
          message: data.error || "Falha ao validar integração com Google Meet.",
        });
      }
    } catch {
      setGoogleMeetFeedback({
        success: false,
        message: "Erro de rede ao testar Google Meet.",
      });
    } finally {
      setIsTestingGoogleMeet(false);
    }
  };

  // Testar Conexão Jitsi Meet
  const handleTestJitsi = async () => {
    setIsTestingJitsi(true);
    setJitsiTestFeedback(null);
    try {
      const res = await fetch("/api/admin/video-providers/jitsi/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: jitsiDomain }),
      });
      const data = await res.json();
      if (res.ok) {
        setJitsiTestFeedback({
          success: true,
          message: data.message || "Servidor Jitsi acessível e operacional!",
        });
      } else {
        setJitsiTestFeedback({
          success: false,
          message: data.error || "Falha ao alcançar o servidor Jitsi.",
        });
      }
    } catch {
      setJitsiTestFeedback({
        success: false,
        message: "Erro de rede ao testar servidor Jitsi.",
      });
    } finally {
      setIsTestingJitsi(false);
    }
  };

  // Testar Conexão Real de Sinalização PeerJS (WebRTC Signaling Test)
  const handleTestPeerJs = async () => {
    if (isTestingPeerJs) return;

    // Se já havia um teste ativo em andamento, encerra antes de iniciar outro
    if (activePeerTestRef.current) {
      try {
        activePeerTestRef.current.destroy();
      } catch {}
      activePeerTestRef.current = null;
    }

    setIsTestingPeerJs(true);
    setPeerJsTestFeedback(null);

    let isCompleted = false;
    let timeoutId: NodeJS.Timeout | null = null;
    let peerInstance: any = null;

    const cleanup = () => {
      if (isCompleted) return;
      isCompleted = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (peerInstance) {
        try {
          peerInstance.removeAllListeners();
          peerInstance.destroy();
        } catch (e) {
          console.warn("[PSI WebRTC Test] Erro ao destruir peer de teste:", e);
        }
        peerInstance = null;
      }
      activePeerTestRef.current = null;
    };

    try {
      // Import dinâmico do peerjs para execução estrita no client
      const { default: Peer } = await import("peerjs");

      // Bounded timeout de 7 segundos
      const testPromise = new Promise<{ success: boolean; message: string; date: string }>((resolve, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error("TIMEOUT"));
        }, 7000);

        try {
          // Utiliza padrão oficial da nuvem PeerJS (zero configuração) ou servidor dedicado caso configurado
          const isCloud = !peerJsHost || peerJsHost === "0.peerjs.com";
          const testPeer = isCloud
            ? new Peer()
            : new Peer({
                host: peerJsHost,
                port: Number(peerJsPort) || 9000,
                path: peerJsPath || "/peerjs",
                secure: peerJsSecure,
              });

          peerInstance = testPeer;
          activePeerTestRef.current = testPeer;

          testPeer.on("open", (assignedId) => {
            console.log(`[PSI WebRTC Test] Conexão de sinalização validada com sucesso. ID temporário: ${assignedId}`);
            resolve({
              success: true,
              message: "Sinalização disponível e conectada com sucesso.",
              date: new Date().toISOString(),
            });
          });

          testPeer.on("error", (err: any) => {
            console.warn("[PSI WebRTC Test] Erro reportado pelo PeerJS:", err);
            const errType = err?.type || "";
            let userMsg = "Não foi possível conectar à sinalização.";
            if (errType === "network" || errType === "disconnected") {
              userMsg = "Falha de rede ao conectar à sinalização.";
            } else if (errType === "server-error" || errType === "socket-error" || errType === "socket-closed") {
              userMsg = "Serviço de sinalização temporariamente indisponível.";
            } else if (err?.message) {
              userMsg = `Falha na sinalização (${err.message})`;
            }
            resolve({
              success: false,
              message: userMsg,
              date: new Date().toISOString(),
            });
          });
        } catch (initErr: any) {
          reject(initErr);
        }
      });

      const result = await testPromise;
      cleanup();

      setPeerJsTestFeedback({
        success: result.success,
        message: result.message,
        date: result.date,
      });

      // Persiste o status no servidor
      await fetch("/api/admin/video-providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientTestStatus: result.success ? "SUCCESS" : "FAILED",
          clientErrorMessage: result.success ? undefined : result.message,
        }),
      }).catch(() => {});

      await refreshVideoProviders();
    } catch (err: any) {
      cleanup();
      const isTimeout = err?.message === "TIMEOUT";
      const errorMsg = isTimeout
        ? "Tempo limite de conexão esgotado ao contatar o servidor de sinalização."
        : "Não foi possível conectar à sinalização.";

      setPeerJsTestFeedback({
        success: false,
        message: errorMsg,
        date: new Date().toISOString(),
      });

      await fetch("/api/admin/video-providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientTestStatus: "FAILED",
          clientErrorMessage: errorMsg,
        }),
      }).catch(() => {});

      await refreshVideoProviders();
    } finally {
      setIsTestingPeerJs(false);
    }
  };

  // Salva Provedores de Vídeo (independente)
  const handleSaveVideoProviders = async () => {
    if (isSavingVideo) return;
    setIsSavingVideo(true);
    setVideoFeedback(null);
    setVideoError(null);

    try {
      const res = await fetch("/api/admin/video-providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activeVideoProvider: activeVideoKey,
          jitsiDomain,
          googleMeetClientId: googleMeetClientId || null,
          googleMeetClientSecret: googleMeetClientSecret || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setVideoError(data.error || "Erro ao salvar provedor de vídeo.");
      } else {
        await refreshVideoProviders();
        setVideoFeedback("Configurações de teleconsulta atualizadas com sucesso.");
        router.refresh();
      }
    } catch {
      setVideoError("Erro ao atualizar provedor de vídeo.");
    } finally {
      setIsSavingVideo(false);
    }
  };

  const normalizedPreviewBg = normalizeHexColor(backgroundColor, MARIANA_PALETTE.backgroundColor);
  const normalizedPreviewText = normalizeHexColor(textColor, MARIANA_PALETTE.textColor);
  const normalizedPreviewPrimary = normalizeHexColor(primaryColor, MARIANA_PALETTE.primaryColor);
  const normalizedPreviewSecondary = normalizeHexColor(secondaryColor, MARIANA_PALETTE.secondaryColor);
  const normalizedPreviewAccent = normalizeHexColor(accentColor, MARIANA_PALETTE.accentColor);
  const normalizedPreviewButton = normalizeHexColor(buttonColor || primaryColor, normalizedPreviewPrimary);
  const accessiblePreviewButtonBg = resolveAccessibleButtonBg(normalizedPreviewButton, 4.6);

  if (isLoading) {
    return <div className="h-64 w-full bg-[#E5E5E5] dark:bg-[#202020] rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">Configurações do Consultório</h1>
        <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6]">
          Personalize o perfil do consultório, a identidade visual, a teleconsulta e o monitoramento técnico.
        </p>
      </div>

      {/* Tabs Principais — Brancas com letra tema quando inativas; preenchidas com letra branca quando ativas */}
      <HorizontalSubnav aria-label="Seções de configurações" activeValue={activeTab} className="font-medium">
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          aria-pressed={activeTab === "profile"}
          className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all sm:shrink-0 cursor-pointer min-w-0 ${
            activeTab === "profile"
              ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
              : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/20 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1C1C1C] dark:border-transparent dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5]"
          }`}
        >
          <UserCircle className="h-4 w-4 text-current shrink-0" />
          <span className="truncate">Perfil</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("appearance")}
          aria-pressed={activeTab === "appearance"}
          className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all sm:shrink-0 cursor-pointer min-w-0 ${
            activeTab === "appearance"
              ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
              : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/20 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1C1C1C] dark:border-transparent dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5]"
          }`}
        >
          <Palette className="h-4 w-4 text-current shrink-0" />
          <span className="truncate">Aparência</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("security")}
          aria-pressed={activeTab === "security"}
          className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all sm:shrink-0 cursor-pointer min-w-0 ${
            activeTab === "security"
              ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
              : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/20 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1C1C1C] dark:border-transparent dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5]"
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-current shrink-0" />
          <span className="truncate">Segurança & Monitoramento</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("info")}
          aria-pressed={activeTab === "info"}
          className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl transition-all sm:shrink-0 cursor-pointer min-w-0 ${
            activeTab === "info"
              ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] font-semibold shadow-xs"
              : "bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/20 hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.04] dark:bg-[#1C1C1C] dark:border-transparent dark:text-[#D0D0D0] dark:hover:bg-[#242424] dark:hover:text-[#F5F5F5]"
          }`}
        >
          <Info className="h-4 w-4 text-current shrink-0" />
          <span className="truncate">Info</span>
        </button>
      </HorizontalSubnav>

      {/* ================= ABA 0: PERFIL DO PROFISSIONAL & CONTA (ISOLADO DO SITE PÚBLICO) ================= */}
      {activeTab === "profile" && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#404040] dark:text-[#D4D4D4]">
            <div className="space-y-1">
              <p className="font-semibold flex items-center gap-1.5 text-[#171717] dark:text-[#F5F5F5]">
                <UserCircle className="h-4 w-4 text-[var(--primary)]" />
                <span>Perfil Profissional & Conta Administrativa</span>
              </p>
              <p className="text-[#525252] dark:text-[#A6A6A6] leading-relaxed">
                Estes dados identificam sua conta de login, prontuários, relatórios PDF e o canal de suporte interno ao paciente — totalmente isolados do conteúdo público do Site.
              </p>
            </div>

            <Link
              href="/admin/minisite"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#171717] dark:text-[#F5F5F5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] font-semibold transition-colors shrink-0"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Configurar Site Público</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* SEÇÃO PRINCIPAL — DADOS DO ADMINISTRADOR / PROFISSIONAL */}
          <form onSubmit={handleSaveProfSection}>
            <Card className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] shadow-2xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
              <CardHeader className="pb-4 border-b border-[#E5E5E5] dark:border-[#262626]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">
                      Dados do Administrador / Profissional
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Titularidade, telefone interno de suporte e credenciais de acesso administrativo.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 space-y-5 text-xs">
                {profFeedback && <Alert variant="success">{profFeedback}</Alert>}
                {profError && <Alert variant="destructive">{profError}</Alert>}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Input
                      label="Nome Completo do Profissional *"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        setProfFeedback(null);
                        setProfError(null);
                      }}
                      placeholder="Ex: Helena de Souza Martins"
                      required
                    />
                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E] mt-1">
                      Exibido no topo do painel Admin, em prontuários, recibos e PDFs — e usado no Site se o Nome Público estiver vazio.
                    </p>
                  </div>
                  <div>
                    <Input
                      label="WhatsApp / Telefone de Suporte Interno"
                      value={adminPhone}
                      onChange={(e) => {
                        setAdminPhone(e.target.value);
                        setProfFeedback(null);
                        setProfError(null);
                      }}
                      placeholder="Ex: (11) 99123-4567"
                    />
                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E] mt-1">
                      Utilizado no botão de Suporte do Portal do Paciente e recuperação de acesso — independente do WhatsApp comercial do Site.
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5E5E5] dark:border-[#262626] grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="font-semibold block text-[#404040] dark:text-[#E5E5E5] text-xs sm:text-sm">
                        E-mail Administrativo de Acesso
                      </label>
                      <Badge variant="outline" className="w-fit shrink-0 text-[11px] py-0.5 border-[#E5E5E5] dark:border-[#333333]">
                        <Lock className="h-3 w-3 mr-1 text-[#737373]" />
                        Autenticação Segura
                      </Badge>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <Input
                        value={adminEmail}
                        disabled
                        className="bg-[#F8F8F8] dark:bg-[#121212] font-mono text-xs cursor-not-allowed flex-1"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsEditingAdminEmail((prev) => !prev);
                          setAdminEmailFeedback(null);
                          setNewAdminEmail("");
                          setEmailConfirmPassword("");
                          setEmailSetupCode("");
                        }}
                        className="h-9 text-xs shrink-0 rounded-xl"
                      >
                        {isEditingAdminEmail ? "Cancelar" : "Alterar E-mail"}
                      </Button>
                    </div>

                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                      Utilizado exclusivamente para login do profissional titular — totalmente separado do e-mail público exibido no Site.
                    </p>

                    {adminEmailFeedback && (
                      <Alert
                        variant={adminEmailFeedback.type === "success" ? "success" : "destructive"}
                        className="text-xs py-2.5"
                      >
                        {adminEmailFeedback.message}
                      </Alert>
                    )}

                    {isEditingAdminEmail && (
                      <div className="p-4 rounded-xl border border-[var(--primary)]/30 bg-[#FAFAFA] dark:bg-[#141414] space-y-3.5">
                        <div className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-[var(--primary)] shrink-0" />
                          <span>Alterar E-mail Administrativo de Login</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="new-admin-email-input"
                              className="text-[11px] font-semibold text-[#404040] dark:text-[#D4D4D4] block"
                            >
                              Novo E-mail Administrativo *
                            </label>
                            <Input
                              id="new-admin-email-input"
                              type="email"
                              placeholder="Ex: dra.helena@consultorio.com.br"
                              value={newAdminEmail}
                              onChange={(e) => setNewAdminEmail(e.target.value)}
                              className="h-9 text-xs"
                              autoComplete="email"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="admin-email-confirm-password-input"
                              className="text-[11px] font-semibold text-[#404040] dark:text-[#D4D4D4] block"
                            >
                              Senha Atual (para confirmar) *
                            </label>
                            <div className="relative">
                              <Input
                                id="admin-email-confirm-password-input"
                                type={showEmailConfirmPassword ? "text" : "password"}
                                placeholder="Digite sua senha atual"
                                value={emailConfirmPassword}
                                onChange={(e) => setEmailConfirmPassword(e.target.value)}
                                className="h-9 text-xs pr-9"
                                autoComplete="current-password"
                              />
                              <button
                                type="button"
                                onClick={() => setShowEmailConfirmPassword((p) => !p)}
                                className="absolute right-2.5 top-2 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                                aria-label="Mostrar ou ocultar senha atual"
                              >
                                {showEmailConfirmPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="admin-email-setup-code-input"
                            className="text-[11px] font-semibold text-[#404040] dark:text-[#D4D4D4] block"
                          >
                            Código de Segurança (.env da Hostinger — ADMIN_SETUP_CODE) *
                          </label>
                          <div className="relative">
                            <Input
                              id="admin-email-setup-code-input"
                              type={showEmailSetupCode ? "text" : "password"}
                              placeholder="Digite o código secreto ADMIN_SETUP_CODE da hospedagem"
                              value={emailSetupCode}
                              onChange={(e) => setEmailSetupCode(e.target.value)}
                              className="h-9 text-xs pr-9"
                              autoComplete="off"
                            />
                            <button
                              type="button"
                              onClick={() => setShowEmailSetupCode((p) => !p)}
                              className="absolute right-2.5 top-2 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                              aria-label="Mostrar ou ocultar código de segurança"
                            >
                              {showEmailSetupCode ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                            Sua sessão atual será atualizada automaticamente após confirmar.
                          </span>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleChangeAdminEmail}
                            isLoading={isSavingAdminEmail}
                            disabled={isSavingAdminEmail}
                            className="h-9 text-xs gap-1.5 shrink-0"
                          >
                            {!isSavingAdminEmail && <Check className="h-3.5 w-3.5" />}
                            <span>Confirmar Novo E-mail</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ALTERAR SENHA ADMINISTRATIVA */}
                  <div className="space-y-3 pt-4 xl:pt-0 border-t xl:border-t-0 border-[#E5E5E5] dark:border-[#262626]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="font-semibold block text-[#404040] dark:text-[#E5E5E5] text-xs sm:text-sm">
                        Senha Administrativa de Acesso
                      </label>
                      <Badge variant="outline" className="w-fit shrink-0 text-[11px] py-0.5 border-[#E5E5E5] dark:border-[#333333]">
                        <Lock className="h-3 w-3 mr-1 text-[#737373]" />
                        Mínimo 8 caracteres
                      </Badge>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <Input
                        value="••••••••••••"
                        disabled
                        className="bg-[#F8F8F8] dark:bg-[#121212] font-mono text-xs cursor-not-allowed flex-1"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsEditingAdminPassword((prev) => !prev);
                          setAdminPasswordFeedback(null);
                          setCurrentAdminPassword("");
                          setNewAdminPassword("");
                          setConfirmAdminPassword("");
                        }}
                        className="h-9 text-xs shrink-0 rounded-xl"
                      >
                        {isEditingAdminPassword ? "Cancelar" : "Alterar Senha"}
                      </Button>
                    </div>

                    <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                      Por segurança, nunca exibimos sua senha atual. Para definir uma nova senha, confirme sua senha vigente.
                    </p>

                    {adminPasswordFeedback && (
                      <Alert
                        variant={adminPasswordFeedback.type === "success" ? "success" : "destructive"}
                        className="text-xs py-2.5"
                      >
                        {adminPasswordFeedback.message}
                      </Alert>
                    )}

                    {isEditingAdminPassword && (
                      <div className="p-4 rounded-xl border border-[var(--primary)]/30 bg-[#FAFAFA] dark:bg-[#141414] space-y-3.5">
                        <div className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                          <Lock className="h-4 w-4 text-[var(--primary)] shrink-0" />
                          <span>Alterar Senha de Acesso</span>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="admin-current-password-input"
                            className="text-[11px] font-semibold text-[#404040] dark:text-[#D4D4D4] block"
                          >
                            Senha Atual *
                          </label>
                          <div className="relative">
                            <Input
                              id="admin-current-password-input"
                              type={showCurrentAdminPassword ? "text" : "password"}
                              placeholder="Digite sua senha atual"
                              value={currentAdminPassword}
                              onChange={(e) => setCurrentAdminPassword(e.target.value)}
                              className="h-9 text-xs pr-9"
                              autoComplete="current-password"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCurrentAdminPassword((p) => !p)}
                              className="absolute right-2.5 top-2 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                              aria-label="Mostrar ou ocultar senha atual"
                            >
                              {showCurrentAdminPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="admin-new-password-input"
                              className="text-[11px] font-semibold text-[#404040] dark:text-[#D4D4D4] block"
                            >
                              Nova Senha *
                            </label>
                            <div className="relative">
                              <Input
                                id="admin-new-password-input"
                                type={showNewAdminPassword ? "text" : "password"}
                                placeholder="Mínimo 8 caracteres"
                                value={newAdminPassword}
                                onChange={(e) => setNewAdminPassword(e.target.value)}
                                className="h-9 text-xs pr-9"
                                autoComplete="new-password"
                              />
                              <button
                                type="button"
                                onClick={() => setShowNewAdminPassword((p) => !p)}
                                className="absolute right-2.5 top-2 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                                aria-label="Mostrar ou ocultar nova senha"
                              >
                                {showNewAdminPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="admin-confirm-new-password-input"
                              className="text-[11px] font-semibold text-[#404040] dark:text-[#D4D4D4] block"
                            >
                              Confirmar Nova Senha *
                            </label>
                            <div className="relative">
                              <Input
                                id="admin-confirm-new-password-input"
                                type={showConfirmAdminPassword ? "text" : "password"}
                                placeholder="Repita a nova senha"
                                value={confirmAdminPassword}
                                onChange={(e) => setConfirmAdminPassword(e.target.value)}
                                className="h-9 text-xs pr-9"
                                autoComplete="new-password"
                              />
                              <button
                                type="button"
                                onClick={() => setShowConfirmAdminPassword((p) => !p)}
                                className="absolute right-2.5 top-2 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                                aria-label="Mostrar ou ocultar confirmação da nova senha"
                              >
                                {showConfirmAdminPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[#737373] dark:text-[#8E8E8E]">
                            A alteração passa a valer imediatamente no próximo login.
                          </span>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleChangeAdminPassword}
                            isLoading={isSavingAdminPassword}
                            disabled={isSavingAdminPassword}
                            className="h-9 text-xs gap-1.5 shrink-0"
                          >
                            {!isSavingAdminPassword && <Check className="h-3.5 w-3.5" />}
                            <span>Confirmar Nova Senha</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-[#E5E5E5] dark:border-[#262626]">
                  <Button
                    type="submit"
                    disabled={!isProfDirty || isSavingProf}
                    isLoading={isSavingProf}
                    className="w-full sm:w-auto gap-2 text-xs"
                  >
                    {!isSavingProf && <Save className="h-4 w-4" />}
                    <span>{isSavingProf ? "Salvando..." : "Salvar Alterações"}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          {/* METADADOS DA INSTALAÇÃO */}
          <Card className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] shadow-2xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
            <CardHeader className="pb-4 border-b border-[#E5E5E5] dark:border-[#262626]">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <CardTitle className="text-base font-semibold">
                    Informações da Instalação
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Metadados técnicos da instância dedicada. Nome fantasia, slogan, contatos públicos e mídias ficam isolados no menu Site.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-5 text-xs">
              <div className="max-w-md">
                <label className="font-semibold block text-[#404040] dark:text-[#E5E5E5] mb-2 text-xs sm:text-sm">
                  Versão da Aplicação
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <Input
                    value={`v${appVersion}`}
                    disabled
                    className="bg-[#F8F8F8] dark:bg-[#121212] font-mono text-xs cursor-not-allowed tabular-nums"
                  />
                  <Badge variant="outline" className="w-fit shrink-0 text-[11px] py-1 border-[#E5E5E5] dark:border-[#333333]">
                    <Lock className="h-3 w-3 mr-1 text-[#737373]" />
                    Metadado do Projeto
                  </Badge>
                </div>
                <p className="text-[11px] text-[#737373] dark:text-[#8E8E8E] mt-1.5">
                  Versão oficial recuperada diretamente dos metadados da instalação standalone.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================= ABA 1: APARÊNCIA & CORES ================= */}
      {activeTab === "appearance" && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-[#F4F4F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] text-xs text-[#404040] dark:text-[#D4D4D4] space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-[#171717] dark:text-[#F5F5F5]">
              <Palette className="h-4 w-4 text-[var(--primary)]" />
              <span>Sistema Global de Aparência e Temas</span>
            </p>
            <p>
              Visualize paletas predefinidas ou crie uma identidade personalizada na prévia em tempo real. As alterações só passam a valer permanentemente após clicar em <strong>&quot;Salvar Tema&quot;</strong>.
            </p>
          </div>

          {/* CARD 1: APARÊNCIA — PRESETS + PREVIEW COM BOTÃO "SALVAR TEMA" AO LADO + CORES PERSONALIZADAS CONDICIONAL */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Palette className="h-5 w-5 text-[var(--primary)]" />
                <span>Aparência</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Selecione um tema predefinido ou ative &quot;Personalizado&quot; para ajustar cada token de cor da clínica.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#737373] dark:text-[#A6A6A6] mb-3">
                  Tema do Sistema
                </h4>
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
                  {/* Presets 1 a 8 */}
                  {Object.values(THEME_PRESETS).map((preset) => {
                    const isSelected = themeName === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => handleSelectThemePreset(preset.key)}
                        aria-pressed={isSelected}
                        className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl transition-all group cursor-pointer focus:outline-none border ${
                          isSelected
                            ? "bg-white text-[#171717] border-[var(--primary)] ring-2 ring-[var(--primary)]/25 shadow-sm dark:bg-[#262626] dark:text-white dark:border-[var(--primary)]"
                            : "bg-white hover:bg-[#F8F8F8] text-[#404040] border-[#E5E5E5] hover:border-[#D0D0D0] dark:bg-[#1B1B1B] dark:hover:bg-[#242424] dark:text-[#D0D0D0] dark:border-[#2C2C2C]"
                        }`}
                      >
                        <div
                          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center transition-transform shadow-xs ${
                            isSelected ? "scale-105" : "group-hover:scale-105"
                          }`}
                          style={{ backgroundColor: preset.swatch }}
                        >
                          {isSelected && (
                            <span className="p-1.5 rounded-full bg-white/95 text-[#171717] shadow-xs">
                              <Check className="h-4 w-4 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-center truncate max-w-full">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}

                  {/* Preset 9: Personalizado */}
                  <button
                    type="button"
                    onClick={handleSelectCustomTheme}
                    aria-pressed={themeName === "PERSONALIZADO"}
                    className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl transition-all group cursor-pointer focus:outline-none border ${
                      themeName === "PERSONALIZADO"
                        ? "bg-white text-[#171717] border-[var(--primary)] ring-2 ring-[var(--primary)]/25 shadow-sm dark:bg-[#262626] dark:text-white dark:border-[var(--primary)]"
                        : "bg-white hover:bg-[#F8F8F8] text-[#404040] border-[#E5E5E5] hover:border-[#D0D0D0] dark:bg-[#1B1B1B] dark:hover:bg-[#242424] dark:text-[#D0D0D0] dark:border-[#2C2C2C]"
                    }`}
                  >
                    <div
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center transition-transform shadow-xs relative overflow-hidden bg-[#F4F4F5] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#333333] ${
                        themeName === "PERSONALIZADO" ? "scale-105" : "group-hover:scale-105"
                      }`}
                    >
                      <div className="grid grid-cols-2 grid-rows-2 w-full h-full opacity-95">
                        <span style={{ backgroundColor: normalizedPreviewPrimary }} />
                        <span style={{ backgroundColor: normalizedPreviewAccent }} />
                        <span style={{ backgroundColor: normalizedPreviewButton }} />
                        <span style={{ backgroundColor: normalizedPreviewSecondary }} />
                      </div>
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <Palette className="h-5 w-5 text-white drop-shadow-md" />
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-center truncate max-w-full">
                      Personalizado
                    </span>
                  </button>
                </div>
              </div>

              {/* PREVIEW DO TEMA + BLOCO DE AÇÃO "SALVAR TEMA" DIRETAMENTE AO LADO */}
              <div className="pt-2 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#737373] dark:text-[#A6A6A6]">
                  Preview do Tema
                </h4>

                <div className="flex flex-col md:flex-row md:items-stretch gap-5">
                  {/* Caixa de Preview em Tempo Real refletindo todos os 6 tokens do rascunho */}
                  <div
                    data-testid="theme-preview-box"
                    className="flex-1 min-w-0 p-4 sm:p-5 rounded-2xl border border-[#E5E5E5] dark:border-[#333333] space-y-4 shadow-2xs transition-colors"
                    style={{ backgroundColor: normalizedPreviewBg }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className="w-12 h-12 rounded-xl shadow-xs shrink-0 transition-colors border border-black/10"
                          style={{ backgroundColor: normalizedPreviewPrimary }}
                        />
                        <div className="space-y-1 min-w-0">
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                            style={{
                              backgroundColor: normalizedPreviewSecondary,
                              color: normalizedPreviewText,
                            }}
                          >
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: normalizedPreviewAccent }}
                            />
                            {themeName === "PERSONALIZADO"
                              ? "Personalizado"
                              : THEME_PRESETS[themeName]?.label || themeName}
                          </span>
                          <p
                            className="text-sm font-bold truncate"
                            style={{ color: normalizedPreviewText }}
                          >
                            Identidade Visual da Clínica
                          </p>
                          <p
                            className="text-[11px] opacity-80 truncate"
                            style={{ color: normalizedPreviewText }}
                          >
                            Prévia fiel de fundo, destaque, tipografia e botões ativos.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Botões de Preview — Principal com contraste branco acessível e Secundário claro e harmônico */}
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                      <button
                        type="button"
                        data-testid="theme-preview-primary-btn"
                        className="sm:flex-1 sm:min-w-[140px] px-4 py-2.5 rounded-xl font-semibold text-xs text-white shadow-xs transition-colors text-center cursor-default"
                        style={{
                          backgroundColor: accessiblePreviewButtonBg,
                          color: "#ffffff",
                        }}
                      >
                        Botão Principal
                      </button>
                      <button
                        type="button"
                        data-testid="theme-preview-secondary-btn"
                        className="sm:flex-1 sm:min-w-[140px] px-4 py-2.5 rounded-xl font-semibold text-xs bg-white border shadow-xs transition-colors text-center cursor-default"
                        style={{
                          color: accessiblePreviewButtonBg,
                          borderColor: `${accessiblePreviewButtonBg}4D`,
                        }}
                      >
                        Botão Secundário
                      </button>
                    </div>

                    {/* Mini-legenda dos 6 tokens ativos */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-mono">
                      {[
                        { label: "Primária", color: normalizedPreviewPrimary },
                        { label: "Secundária", color: normalizedPreviewSecondary },
                        { label: "Destaque", color: normalizedPreviewAccent },
                        { label: "Botões", color: normalizedPreviewButton },
                        { label: "Fundo", color: normalizedPreviewBg },
                        { label: "Texto", color: normalizedPreviewText },
                      ].map((token) => (
                        <span
                          key={token.label}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/90 text-[#171717] border border-black/10"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: token.color }}
                          />
                          <span>{token.label}: {token.color}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* AÇÃO DE SALVAMENTO DO TEMA DIRETAMENTE AO LADO DO PREVIEW */}
                  <div className="w-full md:w-72 shrink-0 p-5 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] flex flex-col justify-between gap-4">
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                          Publicação do Tema
                        </span>
                        <Badge variant={isThemeDirty ? "warning" : "success"} className="text-[10px]">
                          {isThemeDirty ? "Rascunho não salvo" : "Aplicado"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
                        {isThemeDirty
                          ? "Você alterou a prévia. Clique em \"Salvar Tema\" para aplicar a nova paleta em todo o sistema."
                          : "O tema exibido acima corresponde exatamente ao que está publicado atualmente no PSI."}
                      </p>

                      {themeFeedback && <Alert variant="success">{themeFeedback}</Alert>}
                      {themeError && <Alert variant="destructive">{themeError}</Alert>}
                    </div>

                    <div className="space-y-2 pt-2">
                      <Button
                        type="button"
                        onClick={handleSaveTheme}
                        disabled={!isThemeDirty || isSavingTheme}
                        isLoading={isSavingTheme}
                        className="w-full gap-2 text-xs"
                      >
                        {!isSavingTheme && <Save className="h-4 w-4" />}
                        <span>{isSavingTheme ? "Salvando Tema..." : "Salvar Tema"}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleRestoreAppearanceDefaults}
                        className="w-full gap-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restaurar Padrão</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {/* CORES PERSONALIZADAS — EXIBIDO SOMENTE QUANDO "Personalizado" ESTÁ SELECIONADO */}
              {themeName === "PERSONALIZADO" && (
                <div
                  data-testid="custom-colors-section"
                  className="animate-custom-colors-enter pt-5 border-t border-[#E5E5E5] dark:border-[#2C2C2C] space-y-5 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                        <span>Cores Personalizadas</span>
                      </h4>
                      <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] mt-0.5">
                        Ajuste os 6 tokens hexadecimais da paleta. As mudanças refletem na prévia acima até você clicar em &quot;Salvar Tema&quot;.
                      </p>
                    </div>
                    <Badge variant="outline" className="w-fit text-[10px] shrink-0">
                      Base: {THEME_PRESETS[lastBasePreset]?.label || "Verde (Padrão)"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Cor Primária */}
                    <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
                      <div>
                        <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Cor Primária</span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">Destaques, títulos e vínculos</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Seletor de Cor Primária"
                          value={normalizedPreviewPrimary}
                          onChange={(e) => handleCustomColorChange("primaryColor", e.target.value)}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shrink-0"
                        />
                        <Input
                          aria-label="HEX da Cor Primária"
                          value={primaryColor}
                          onChange={(e) => handleCustomColorChange("primaryColor", e.target.value)}
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                    </div>

                    {/* Cor Secundária */}
                    <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
                      <div>
                        <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Cor Secundária</span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">Superfícies suaves e badges</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Seletor de Cor Secundária"
                          value={normalizedPreviewSecondary}
                          onChange={(e) => handleCustomColorChange("secondaryColor", e.target.value)}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shrink-0"
                        />
                        <Input
                          aria-label="HEX da Cor Secundária"
                          value={secondaryColor}
                          onChange={(e) => handleCustomColorChange("secondaryColor", e.target.value)}
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                    </div>

                    {/* Cor de Destaque */}
                    <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
                      <div>
                        <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Cor de Destaque</span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">Realces e marcações ativas</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Seletor de Cor de Destaque"
                          value={normalizedPreviewAccent}
                          onChange={(e) => handleCustomColorChange("accentColor", e.target.value)}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shrink-0"
                        />
                        <Input
                          aria-label="HEX da Cor de Destaque"
                          value={accentColor}
                          onChange={(e) => handleCustomColorChange("accentColor", e.target.value)}
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                    </div>

                    {/* Cor dos Botões */}
                    <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
                      <div>
                        <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Cor dos Botões</span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">Botões principais com texto branco</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Seletor de Cor dos Botões"
                          value={normalizedPreviewButton}
                          onChange={(e) => handleCustomColorChange("buttonColor", e.target.value)}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shrink-0"
                        />
                        <Input
                          aria-label="HEX da Cor dos Botões"
                          value={buttonColor}
                          onChange={(e) => handleCustomColorChange("buttonColor", e.target.value)}
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                    </div>

                    {/* Cor de Fundo */}
                    <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
                      <div>
                        <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Cor de Fundo</span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">Superfície base do Site e tema</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Seletor de Cor de Fundo"
                          value={normalizedPreviewBg}
                          onChange={(e) => handleCustomColorChange("backgroundColor", e.target.value)}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shrink-0"
                        />
                        <Input
                          aria-label="HEX da Cor de Fundo"
                          value={backgroundColor}
                          onChange={(e) => handleCustomColorChange("backgroundColor", e.target.value)}
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                    </div>

                    {/* Cor do Texto */}
                    <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
                      <div>
                        <span className="font-semibold block text-[#171717] dark:text-[#F5F5F5]">Cor do Texto</span>
                        <span className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">Tipografia e títulos principais</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Seletor de Cor do Texto"
                          value={normalizedPreviewText}
                          onChange={(e) => handleCustomColorChange("textColor", e.target.value)}
                          className="h-8 w-8 rounded-lg cursor-pointer border-0 p-0 shrink-0"
                        />
                        <Input
                          aria-label="HEX da Cor do Texto"
                          value={textColor}
                          onChange={(e) => handleCustomColorChange("textColor", e.target.value)}
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Indicador de Contraste e Acessibilidade (WCAG AA) */}
                  {(() => {
                    const ratio = calculateContrastRatio(normalizedPreviewText, normalizedPreviewBg);
                    const isAccessible = isContrastAccessible(normalizedPreviewText, normalizedPreviewBg);
                    const rawBtnRatio = calculateContrastRatio("#ffffff", normalizedPreviewButton);
                    const btnAutoAdjusted = rawBtnRatio < 4.5;

                    return (
                      <div className="space-y-2">
                        {isAccessible ? (
                          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>
                              Contraste Texto/Fundo: <strong>{ratio}:1</strong> — Em conformidade com a norma WCAG AA (mínimo 4.5:1).
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>
                              Contraste Texto/Fundo: <strong>{ratio}:1</strong> — Abaixo do mínimo recomendado pela WCAG AA (4.5:1). Aumente o contraste entre a cor do texto e a cor de fundo.
                            </span>
                          </div>
                        )}

                        {btnAutoAdjusted && (
                          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#F4F4F5] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#333333] text-[#404040] dark:text-[#D4D4D4]">
                            <Info className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                            <span>
                              A cor de botões selecionada ({normalizedPreviewButton}) é clara demais para texto branco ({rawBtnRatio}:1). Nos botões do sistema, será automaticamente adaptada para <strong>{accessiblePreviewButtonBg}</strong> garantindo contraste acessível.
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </CardContent>
          </Card>

          {/* CARD 2: IMAGENS DO SISTEMA (SEÇÃO INDEPENDENTE) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Imagens do Sistema</CardTitle>
              <CardDescription className="text-xs">
                Envie o favicon e o logotipo oficial do consultório (de preferência na versão horizontal).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 text-xs">
              {imagesFeedback && <Alert variant="success">{imagesFeedback}</Alert>}
              {imagesError && <Alert variant="destructive">{imagesError}</Alert>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                {/* 1. Favicon (32x32px) */}
                <div className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] flex flex-col justify-between space-y-3">
                  <div>
                    <h5 className="font-bold text-xs text-[#171717] dark:text-[#F5F5F5]">
                      Favicon (32x32px)
                    </h5>
                    <div className="h-16 flex items-center justify-center my-2">
                      {faviconUrl ? (
                        <img src={faviconUrl} alt="Favicon" className="h-8 w-8 object-contain" />
                      ) : (
                        <span className="text-[10px] text-[#737373] dark:text-[#A6A6A6]">Sem favicon cadastrado</span>
                      )}
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleUploadAsset("favicon", file);
                    }}
                    className="p-3 border-2 border-dashed border-[#D4D4D4] dark:border-[#333333] rounded-xl text-center hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.03] dark:hover:bg-[#1E1E1E] cursor-pointer transition-colors"
                  >
                    <label className="cursor-pointer block">
                      <input
                        type="file"
                        accept="image/x-icon,image/png,image/svg+xml,image/jpeg"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) handleUploadAsset("favicon", e.target.files[0]);
                        }}
                      />
                      <Upload className="h-5 w-5 text-[var(--button-outline-fg,var(--primary))] dark:text-[#A6A6A6] mx-auto mb-1" />
                      <p className="font-semibold text-[var(--button-outline-fg,var(--primary))] dark:text-[#E5E5E5] text-xs">
                        {uploadingAsset === "favicon" ? "Enviando..." : "Clique para upload ou arraste aqui"}
                      </p>
                      <p className="text-[10px] text-[#737373] dark:text-[#A6A6A6]">ICO, PNG, JPG (32x32px)</p>
                    </label>
                  </div>

                  {faviconUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        trackAbandonedUrls(abandonedImageUrlsRef, faviconUrl);
                        setFaviconUrl(null);
                        setImagesFeedback('Favicon removido da prévia. Clique em "Salvar Alterações" para confirmar.');
                      }}
                      className="w-full py-1.5 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-red-500/15 dark:hover:bg-red-500/25 dark:text-red-400 dark:border-red-500/25 text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      Remover favicon
                    </button>
                  )}
                </div>

                {/* 2. Logo (de preferência horizontal) */}
                <div className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] flex flex-col justify-between space-y-3">
                  <div>
                    <h5 className="font-bold text-xs text-[#171717] dark:text-[#F5F5F5]">
                      Logo (de preferência horizontal)
                    </h5>
                    <div className="h-16 flex items-center justify-center my-2 p-2 bg-[#F8F8F8] dark:bg-[#1E1E1E] rounded-lg">
                      {logoUrl || logoHorizontalUrl ? (
                        <img
                          src={logoUrl || logoHorizontalUrl || ""}
                          alt="Logo"
                          className="h-full max-w-[240px] object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-[#737373] dark:text-[#A6A6A6]">Sem logo cadastrado</span>
                      )}
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleUploadAsset("logo", file);
                    }}
                    className="p-3 border-2 border-dashed border-[#D4D4D4] dark:border-[#333333] rounded-xl text-center hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/[0.03] dark:hover:bg-[#1E1E1E] cursor-pointer transition-colors"
                  >
                    <label className="cursor-pointer block">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) handleUploadAsset("logo", e.target.files[0]);
                        }}
                      />
                      <Upload className="h-5 w-5 text-[var(--button-outline-fg,var(--primary))] dark:text-[#A6A6A6] mx-auto mb-1" />
                      <p className="font-semibold text-[var(--button-outline-fg,var(--primary))] dark:text-[#E5E5E5] text-xs">
                        {uploadingAsset === "logo" ? "Enviando..." : "Clique para upload ou arraste aqui"}
                      </p>
                      <p className="text-[10px] text-[#737373] dark:text-[#A6A6A6]">
                        PNG ou SVG com fundo transparente — de preferência horizontal
                      </p>
                    </label>
                  </div>

                  {(logoUrl || logoHorizontalUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        trackAbandonedUrls(abandonedImageUrlsRef, logoUrl);
                        trackAbandonedUrls(abandonedImageUrlsRef, logoHorizontalUrl);
                        setLogoUrl(null);
                        setLogoHorizontalUrl(null);
                        setImagesFeedback('Logo removido da prévia. Clique em "Salvar Alterações" para confirmar.');
                      }}
                      className="w-full py-1.5 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-red-500/15 dark:hover:bg-red-500/25 dark:text-red-400 dark:border-red-500/25 text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      Remover logo
                    </button>
                  )}
                </div>
              </div>

              {/* Dicas para as imagens */}
              <div className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#181818] border border-[#E5E5E5] dark:border-[#2C2C2C] text-xs text-[#404040] dark:text-[#D0D0D0] space-y-2">
                <p className="font-bold flex items-center gap-1.5 text-[#171717] dark:text-[#F5F5F5]">
                  <Info className="h-4 w-4 text-[var(--primary)]" />
                  <span>Dicas para as imagens:</span>
                </p>
                <ul className="space-y-1.5 text-[11px] text-[#525252] dark:text-[#A6A6A6] pl-1">
                  <li className="flex items-start gap-1.5">
                    <span className="text-[var(--primary)] font-bold">•</span>
                    <span><strong>Favicon:</strong> Use imagens quadradas no tamanho exato de 32x32 pixels</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-[var(--primary)] font-bold">•</span>
                    <span><strong>Logo:</strong> Use de preferência um logotipo horizontal em PNG ou SVG com fundo transparente (ex: 320x80 pixels)</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-[var(--primary)] font-bold">•</span>
                    <span><strong>Tamanho máximo por arquivo:</strong> 5MB</span>
                  </li>
                </ul>
              </div>

              {/* Botão independente de salvamento das Imagens do Sistema */}
              <div className="flex items-center justify-end pt-4 border-t border-[#E5E5E5] dark:border-[#262626]">
                <Button
                  type="button"
                  onClick={handleSaveSystemImages}
                  disabled={!isImagesDirty || isSavingImages || uploadingAsset !== null}
                  isLoading={isSavingImages}
                  className="w-full sm:w-auto gap-2 text-xs"
                >
                  {!isSavingImages && <Save className="h-4 w-4" />}
                  <span>{isSavingImages ? "Salvando..." : "Salvar Alterações"}</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* AVISO DE REORGANIZAÇÃO: MÍDIAS DAS SEÇÕES AGORA NO MENU SITE */}
          <div className="p-4 rounded-2xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0">
                <Film className="h-4 w-4" />
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Imagens e Animações das Seções do Site
                </p>
                <p className="text-[#525252] dark:text-[#A6A6A6] leading-relaxed">
                  As mídias de <strong>Hero — Desktop</strong>, <strong>Hero — Mobile</strong> e <strong>Sobre Mim</strong> agora ficam isoladas diretamente dentro das respectivas abas do menu <strong>Site</strong>.
                </p>
              </div>
            </div>

            <Link
              href="/admin/minisite"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#171717] dark:text-[#F5F5F5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] font-semibold transition-colors shrink-0"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Abrir Menu Site</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* ================= ABA 3: SEGURANÇA & MONITORAMENTO ================= */}

      {activeTab === "security" && (
        <div className="space-y-6">
          <TwoFactorSecurityCard />

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Monitoramento Técnico (GET)</CardTitle>
                  <CardDescription className="text-xs mt-1">
                    Endpoint operacional para consultar contato de suporte e saúde das integrações (pagamentos, e-mail e vídeo) sem expor dados de pacientes ou agendamentos.
                  </CardDescription>
                </div>
                <Badge variant="success">Pull Only (GET)</Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    URL do Endpoint Operacional:
                  </span>
                  <Badge variant={hasSupportApiPassword ? "success" : "secondary"}>
                    {hasSupportApiPassword ? "Senha da API ativa" : "Defina a senha abaixo"}
                  </Badge>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    readOnly
                    value={typeof window !== "undefined" ? `${window.location.origin}/api/technical/status` : ""}
                    className="font-mono text-xs bg-white dark:bg-[#1E1E1E]"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        navigator.clipboard.writeText(`${window.location.origin}/api/technical/status`);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 2000);
                      }
                    }}
                    className="w-full sm:w-auto shrink-0 gap-1.5 text-xs"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedUrl ? "Copiado!" : "Copiar URL"}</span>
                  </Button>
                </div>

                <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
                  Envie a senha cadastrada abaixo no cabeçalho{" "}
                  <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">Authorization: Bearer &lt;SENHA&gt;</code>{" "}
                  ou{" "}
                  <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">X-Technical-Password: &lt;SENHA&gt;</code>.
                  A resposta retorna apenas contato de suporte e status de funcionamento dos gateways de pagamento, e-mail e vídeo.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Dados de Suporte e Acesso à API</CardTitle>
                  <CardDescription className="text-xs mt-1">
                    Salvos na tabela dedicada de suporte (<code>SupportMonitoringConfig</code>): nome, telefone e e-mail ficam legíveis para suporte, enquanto apenas a senha é criptografada. Todos os demais dados do banco permanecem criptografados em repouso (AES-256-GCM).
                  </CardDescription>
                </div>
                <Badge variant="outline" className="gap-1">
                  <Lock className="h-3 w-3" />
                  <span>Banco Criptografado</span>
                </Badge>
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSaveSupportConfig} className="space-y-4">
                {supportConfigMessage && (
                  <Alert variant={supportConfigMessage.type === "error" ? "destructive" : "success"}>
                    <div className="flex items-center gap-2 text-xs">
                      {supportConfigMessage.type === "error" ? (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      )}
                      <span>{supportConfigMessage.text}</span>
                    </div>
                  </Alert>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-contact-name"
                      className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5]"
                    >
                      Nome para Contato
                    </label>
                    <Input
                      id="support-contact-name"
                      type="text"
                      required
                      value={supportContactName}
                      onChange={(e) => setSupportContactName(e.target.value)}
                      placeholder="Ex.: Dr. Rômulo Mafra"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-contact-phone"
                      className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5]"
                    >
                      Telefone para Contato
                    </label>
                    <Input
                      id="support-contact-phone"
                      type="tel"
                      required
                      value={supportContactPhone}
                      onChange={(e) => setSupportContactPhone(e.target.value)}
                      placeholder="Ex.: (11) 99999-9999"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-contact-email"
                      className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5]"
                    >
                      E-mail para Contato
                    </label>
                    <Input
                      id="support-contact-email"
                      type="email"
                      required
                      value={supportContactEmail}
                      onChange={(e) => setSupportContactEmail(e.target.value)}
                      placeholder="Ex.: suporte@consultorio.com.br"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="support-api-password"
                        className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5]"
                      >
                        Senha de Acesso à API
                      </label>
                      {hasSupportApiPassword && (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          Configurada (criptografada)
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        id="support-api-password"
                        type={showSupportApiPassword ? "text" : "password"}
                        required={!hasSupportApiPassword}
                        value={supportApiPassword}
                        onChange={(e) => setSupportApiPassword(e.target.value)}
                        placeholder={
                          hasSupportApiPassword
                            ? "Deixe em branco para manter ou digite nova senha"
                            : "Defina a senha da API (mín. 6 caracteres)"
                        }
                        className="pr-10"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSupportApiPassword((prev) => !prev)}
                        aria-label={showSupportApiPassword ? "Ocultar senha" : "Mostrar senha"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors"
                      >
                        {showSupportApiPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
                  <p className="text-[11px] text-[#737373] dark:text-[#A6A6A6]">
                    A senha nunca é exibida novamente após salva; basta digitar uma nova para alterá-la.
                  </p>
                  <Button
                    type="submit"
                    disabled={isSavingSupportConfig}
                    className="gap-2 text-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {isSavingSupportConfig ? "Salvando..." : "Salvar Dados de Suporte"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================= ABA 5: INFO & SOBRE O SISTEMA ================= */}
      {activeTab === "info" && (
        <div className="space-y-6">
          {/* Header Principal de Apresentação */}
          <Card className="border-[var(--primary)]/30 bg-gradient-to-br from-white via-white to-[var(--primary)]/5 dark:from-[#1A1A1A] dark:via-[#161616] dark:to-[#1A1A1A] shadow-xs">
            <CardContent className="p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <KagendaLogo size={56} />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-heading font-bold text-[#171717] dark:text-[#F5F5F5] tracking-tight">
                      Chamada Fisio
                    </h2>
                    <Badge variant="success" className="font-semibold text-xs">
                      Versão 1.0
                    </Badge>
                  </div>
                  <p className="text-xs sm:text-sm text-[#737373] dark:text-[#A6A6A6] leading-relaxed">
                    Sistema de gestão clínica dedicado para psicólogos e psiquiatras com proteção de prontuários, faturamento inteligente e teleconsultas integradas.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Dados Técnicos e Autoria */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                  <Info className="h-4 w-4 text-[var(--primary)]" />
                  <span>Especificações da Aplicação</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Identificação do sistema e versão instalada
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373] dark:text-[#8C8C8C]">Nome do Aplicativo:</span>
                    <span className="font-bold text-[#171717] dark:text-[#F5F5F5]">Chamada Fisio</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373] dark:text-[#8C8C8C]">Edição / Versão:</span>
                    <span className="font-mono font-semibold text-[var(--primary)]">Versão 1.0</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373] dark:text-[#8C8C8C]">Status do Ambiente:</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      Operacional (Produção)
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-[#E5E5E5] dark:border-[#262626]">
                    <span className="text-[#737373] dark:text-[#8C8C8C]">Criado e Desenvolvido por:</span>
                    <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Kelvyn Khrystian</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373] dark:text-[#8C8C8C]">Função:</span>
                    <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">Desenvolvedor FullStack</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Card de Contato Direto e Suporte */}
            <Card className="border-emerald-500/30 bg-gradient-to-br from-white via-white to-emerald-500/5 dark:from-[#141414] dark:via-[#141414] dark:to-emerald-950/20 shadow-xs flex flex-col justify-between">
              <div>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <WhatsAppIcon className="h-4 w-4" variant="original" />
                    <span>Contato para Suporte Técnico</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Atendimento e assistência técnica direta com o desenvolvedor
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-[#525252] dark:text-[#C0C0C0] leading-relaxed">
                    Para tirar dúvidas, solicitar suporte na operação do Chamada Fisio, requisitar novas funcionalidades ou reportar eventuais instabilidades, utilize nosso canal direto via WhatsApp:
                  </p>

                  <div className="p-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-emerald-500/20 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[#737373] dark:text-[#8C8C8C]">WhatsApp Suporte:</span>
                      <span className="font-mono font-bold text-[#171717] dark:text-[#F5F5F5]">+55 (98) 99105-4292</span>
                    </div>
                    <div className="text-[11px] text-[#737373] dark:text-[#8C8C8C] italic">
                      Mensagem padrão: &quot;Olá, vim do Chamada Fisio, preciso de suporte&quot;
                    </div>
                  </div>
                </CardContent>
              </div>

              <div className="p-6 pt-0">
                <a
                  href="https://wa.me/5598991054292?text=Ol%C3%A1%2C%20vim%20do%20Chamada%20Fisio%2C%20preciso%20de%20suporte"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white font-heading font-bold text-xs sm:text-sm shadow-md transition-all hover:scale-[1.01] active:scale-[0.99]"
                >
                  <WhatsAppIcon className="h-4.5 w-4.5" variant="white" />
                  <span>Falar com o Suporte no WhatsApp</span>
                </a>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

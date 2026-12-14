"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Menu,
  ArrowLeft,
  X,
  LogIn,
  LogOut,
  LayoutDashboard,
  MapPin,
  Sparkles,
  Heart,
  Brain,
  HelpCircle,
  Home,
  ChevronRight,
  Stethoscope,
} from "pulsoicon-react";
import { extractFirstName, getUserInitials } from "@/lib/header-profile";
import { CHAMADA_FISIO, MARIANA_HEADER_LOGO, publicBrandName } from "@/lib/mariana-brand";

export interface HeaderUser {
  name: string;
  role: "ADMIN" | "PATIENT";
}

export interface MiniSiteHeaderProps {
  logoHorizontalUrl?: string | null;
  logoUrl?: string | null;
  logoFallbackStyle?: "display";
  clinicName?: string;
  professionalName?: string;
  crpCrm?: string | null;
  shouldShowLocation?: boolean;
  visibleSections?: {
    atendimentos?: boolean;
    diferenciais?: boolean;
    comoFunciona?: boolean;
  };
  currentUser?: HeaderUser | null;
  onBack?: () => void;
  backLink?: { href: string; transitionTypes: string[] };
}

export function MiniSiteHeader({
  logoHorizontalUrl: rawLogoHorizontalUrl,
  logoUrl: rawLogoUrl,
  logoFallbackStyle,
  clinicName,
  professionalName,
  crpCrm,
  shouldShowLocation = false,
  visibleSections,
  currentUser = null,
  onBack,
  backLink,
}: MiniSiteHeaderProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [user, setUser] = useState<HeaderUser | null>(currentUser);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("inicio");
  const [failedLogoUrls, setFailedLogoUrls] = useState<string[]>([]);
  const isInnerPage = Boolean(onBack || backLink);

  useEffect(() => {
    setFailedLogoUrls([]);
  }, [rawLogoHorizontalUrl, rawLogoUrl]);

  const usesDefaultLogo = !rawLogoHorizontalUrl && !rawLogoUrl;
  const horizontalLogo = usesDefaultLogo ? MARIANA_HEADER_LOGO : rawLogoHorizontalUrl;
  const logoHorizontalUrl = horizontalLogo && !failedLogoUrls.includes(horizontalLogo) ? horizontalLogo : null;
  const logoUrl = rawLogoUrl && !failedLogoUrls.includes(rawLogoUrl) ? rawLogoUrl : null;

  const handleLogoError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const failedUrl = event.currentTarget.getAttribute("src");
    if (failedUrl) setFailedLogoUrls((urls) => urls.includes(failedUrl) ? urls : [...urls, failedUrl]);
  };

  const headerRef = useRef<HTMLElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const mobileLogoRef = useRef<HTMLAnchorElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const authRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // A imagem pode falhar antes de React conectar o evento onError.
    const failedSources = [mobileLogoRef.current, logoRef.current]
      .map((container) => container?.querySelector("img"))
      .filter((img) => img?.complete && img.naturalWidth === 0)
      .map((img) => img?.getAttribute("src"))
      .filter((src): src is string => Boolean(src));
    if (failedSources.length > 0) {
      setFailedLogoUrls((urls) => [...new Set([...urls, ...failedSources])]);
    }
  }, [logoHorizontalUrl, logoUrl]);

  const neutralFallbackName = publicBrandName(clinicName) || publicBrandName(professionalName) || CHAMADA_FISIO;
  const useDisplayFallback = logoFallbackStyle === "display" || usesDefaultLogo;
  const displayFallbackClass = "minisite-name truncate text-lg text-[#49613c]";

  // Sincroniza sessão no cliente de forma silenciosa caso tenha ocorrido login/logout em outra aba
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.authenticated && data?.user && (data.role === "ADMIN" || data.role === "PATIENT")) {
          const savedName = data.user.name ?? data.user.fullName;
          setUser({
            name: typeof savedName === "string" ? savedName : "",
            role: data.role,
          });
        } else {
          setUser(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Monitora scroll para ativar efeito de sombra e fundo translúcido
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Detecção automática da seção ativa conforme a rolagem da página
  useEffect(() => {
    if (isInnerPage) return;
    const sectionIds = ["inicio"];
    if (visibleSections?.atendimentos !== false) sectionIds.push("atendimentos");
    sectionIds.push("sobre");
    if (visibleSections?.diferenciais !== false) sectionIds.push("diferenciais");
    if (visibleSections?.comoFunciona !== false) sectionIds.push("como-funciona");
    if (shouldShowLocation) sectionIds.push("localizacao");

    const handleScroll = () => {
      const scrollPosition = window.scrollY + 130;
      let current = "inicio";

      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el) {
          const top = el.offsetTop;
          if (scrollPosition >= top) {
            current = id;
          }
        }
      }
      setActiveSection(current);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [
    isInnerPage,
    shouldShowLocation,
    visibleSections?.atendimentos,
    visibleSections?.diferenciais,
    visibleSections?.comoFunciona,
  ]);

  // Fecha o menu móvel ao redimensionar para telas desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && isMenuOpen) {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isMenuOpen]);

  // Fecha o menu ao pressionar a tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMenuOpen) {
        setIsMenuOpen(false);
      }
    };

    if (isMenuOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMenuOpen]);

  // Previne rolagem excessiva do fundo quando o menu móvel está aberto
  useEffect(() => {
    if (!isMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMenuOpen]);

  const handleLinkClick = () => {
    setIsMenuOpen(false);
  };

  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    handleLinkClick();

    if (typeof window !== "undefined" && window.location.pathname === "/") {
      e.preventDefault();
      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior: ScrollBehavior = prefersReduced ? "auto" : "smooth";
      const heroEl = document.getElementById("inicio");
      const targetTop = heroEl
        ? Math.max(0, heroEl.getBoundingClientRect().top + window.scrollY - 84)
        : 0;

      window.scrollTo({
        top: targetTop,
        behavior,
      });

      if (window.location.hash) {
        window.history.replaceState(null, "", "/");
      }
      setActiveSection("inicio");
    }
  };

  const handleMobileNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    handleLinkClick();
    scrollToSection(e, id, 76);
  };

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string, headerOffset = 84) => {
    if (isInnerPage || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
      setActiveSection(id);
    }
  };

  const sectionHref = (id: string) => isInnerPage ? `/#${id}` : `#${id}`;
  const backClassName = "grid size-11 shrink-0 place-items-center rounded-full text-slate-800 transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[var(--primary)]";
  const backButton = backLink ? (
    <Link
      href={backLink.href}
      transitionTypes={backLink.transitionTypes}
      prefetch
      onClick={handleLinkClick}
      aria-label="Voltar"
      className={backClassName}
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
    </Link>
  ) : onBack && (
    <button
      type="button"
      onClick={() => {
        handleLinkClick();
        onBack();
      }}
      aria-label="Voltar"
      className={backClassName}
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
    </button>
  );

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setIsMenuOpen(false);
      window.location.href = "/";
    }
  };

  const hasDashboardAccess = user?.role === "ADMIN" || user?.role === "PATIENT";
  const firstName = user ? extractFirstName(user.name) : "";
  const initials = user ? getUserInitials(user.name) : "";
  const dashboardUrl = user?.role === "ADMIN" ? "/admin" : "/paciente";

  const mobileNavItems = [
    { id: "inicio", label: "Início", icon: Home },
    { id: "atendimentos", label: "Atendimentos", icon: Brain },
    { id: "sobre", label: "Sobre Mim", icon: Heart },
    { id: "diferenciais", label: "Diferenciais", icon: Sparkles },
    { id: "como-funciona", label: "Como Funciona", icon: HelpCircle },
    ...(shouldShowLocation ? [{ id: "localizacao", label: "Localização", icon: MapPin }] : []),
  ].filter((item) => {
    if (item.id === "atendimentos" && visibleSections?.atendimentos === false) return false;
    if (item.id === "diferenciais" && visibleSections?.diferenciais === false) return false;
    if (item.id === "como-funciona" && visibleSections?.comoFunciona === false) return false;
    return true;
  });
  const desktopNavItems = mobileNavItems.filter(
    ({ id }) => id !== "atendimentos" && id !== "diferenciais"
  );

  return (
    <header
      ref={headerRef}
      className={`fixed top-0 left-0 right-0 w-full bg-transparent border-none shadow-none pointer-events-none ${isMenuOpen ? "z-[60]" : "z-50"}`}
    >
      {/* ================= 1. CABEÇALHO MOBILE ================= */}
      <div
        id="hero-header-mobile"
        className={`pointer-events-none relative z-50 flex w-full bg-transparent px-[var(--minisite-mobile-gutter,5%)] md:hidden ${isMenuOpen ? "pb-0" : "pb-2"}`}
        style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top, 0px))" }}
      >
        <div
          id="hero-header-mobile-bar"
          className={`relative z-50 flex items-center justify-between gap-1.5 sm:gap-2 w-full min-h-11 px-4 py-0.5 pointer-events-auto transition-[background-color,border-color,box-shadow] duration-[250ms] ease-out motion-reduce:transition-none ${
            isMenuOpen
              ? "rounded-t-2xl rounded-b-none border border-slate-200/90 border-b-slate-100 bg-white shadow-none"
              : `rounded-full border border-black/5 bg-white/95 supports-[backdrop-filter]:backdrop-blur-xl supports-[backdrop-filter]:backdrop-saturate-150 ${
                  isScrolled
                    ? "shadow-[0_6px_20px_rgba(0,0,0,0.12)] supports-[backdrop-filter]:bg-white/75"
                    : "shadow-[0_3px_12px_rgba(0,0,0,0.07)] supports-[backdrop-filter]:bg-white/60"
                }`
          }`}
        >
          {backButton}
          <Link
            id="hero-header-mobile-logo"
            ref={mobileLogoRef}
            href="/"
            onClick={handleLogoClick}
            className={`min-h-[44px] min-w-[44px] flex items-center gap-2 shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50 cursor-pointer ${isInnerPage ? "absolute left-1/2 -translate-x-1/2 justify-center" : ""}`}
            aria-label="Voltar ao início"
          >
            {logoHorizontalUrl ? (
              <img
                src={logoHorizontalUrl}
                alt={neutralFallbackName}
                onError={handleLogoError}
                className={`${useDisplayFallback ? "h-7 w-auto max-w-[min(58vw,12.5rem)] object-contain" : "h-[21px] sm:h-6 w-auto max-w-[128px] sm:max-w-[158px] object-contain"} transition-transform active:scale-98`}
              />
            ) : logoUrl ? (
              <img
                src={logoUrl}
                alt={neutralFallbackName}
                onError={handleLogoError}
                className={`w-auto max-w-[98px] object-contain rounded-sm ${useDisplayFallback ? "h-8" : "h-[21px] sm:h-6"}`}
              />
            ) : useDisplayFallback ? (
              <span className={`max-w-[12rem] ${displayFallbackClass}`}>{neutralFallbackName}</span>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-6 h-6 rounded bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center font-serif font-black text-[15px] shrink-0">
                  <Stethoscope className="size-4" aria-hidden="true" />
                </div>
                <span className="text-[15px] sm:text-[16px] font-semibold tracking-tight text-slate-900 truncate max-w-[96px] min-[375px]:max-w-[128px] sm:max-w-[190px]">
                  {neutralFallbackName}
                </span>
              </div>
            )}
          </Link>

          {/* LADO DIREITO: Botão Hamburguer com ícone reduzido em 30% (40px -> 28px) e alvo tátil acessível (>= 44x44px) */}
          <button
            id="hero-header-mobile-toggle"
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-label={isMenuOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation-menu"
            className="-mr-2 ml-auto w-11 h-11 inline-flex items-center justify-center rounded-full bg-transparent text-slate-800 hover:text-slate-950 hover:bg-black/5 active:bg-black/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 cursor-pointer shrink-0"
          >
            {isMenuOpen ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
          </button>
        </div>
      </div>

      {/* ================= 2. CABEÇALHO DESKTOP ================= */}
      <div id="hero-header-desktop" className="hidden w-full px-4 pt-3.5 md:block lg:pt-4">
        <div
          className={`pointer-events-auto mx-auto grid w-full max-w-6xl items-center gap-2 rounded-full border border-black/5 px-3 py-1.5 backdrop-blur-md transition-[background-color,box-shadow] duration-[250ms] lg:gap-4 lg:px-4 ${
            isInnerPage
              ? "grid-cols-[1fr_auto_1fr]"
              : "grid-cols-[minmax(7rem,1fr)_minmax(0,max-content)_minmax(5.25rem,1fr)] lg:grid-cols-[minmax(9rem,1fr)_minmax(0,max-content)_minmax(9rem,1fr)]"
          } ${
            isScrolled
              ? "bg-[var(--public-accent-soft)]/75 shadow-[0_8px_25px_rgba(0,0,0,0.1)]"
              : "bg-[var(--public-accent-soft)]/55 shadow-[0_4px_16px_rgba(0,0,0,0.07)]"
          }`}
        >
          {isInnerPage && <div className="justify-self-start">{backButton}</div>}

          <div id="hero-header-logo" ref={logoRef} className="flex min-w-0 items-center">
            <Link
              href="/"
              onClick={handleLogoClick}
              className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg font-heading font-bold text-[var(--public-accent-ink)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
              aria-label="Voltar ao início"
            >
              {logoHorizontalUrl || logoUrl ? (
                <img
                  src={logoHorizontalUrl || logoUrl || undefined}
                  onError={handleLogoError}
                  alt={neutralFallbackName}
                  className={`h-8 w-auto min-w-0 object-contain ${useDisplayFallback && logoHorizontalUrl ? "max-w-[min(100%,224px)]" : "max-w-[min(100%,150px)] lg:max-w-[min(100%,192px)]"}`}
                />
              ) : (
                <span className={useDisplayFallback ? displayFallbackClass : "truncate text-sm"}>{neutralFallbackName}</span>
              )}
            </Link>
          </div>

          {!isInnerPage && (
            <nav
              id="hero-header-pill"
              ref={pillRef}
              aria-label="Navegação principal"
              className="flex min-w-0 items-center gap-0.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]"
            >
              {desktopNavItems.map(({ id, label }) => {
                const isActive = activeSection === id;
                return (
                  <Link
                    key={id}
                    href={sectionHref(id)}
                    onClick={(e) => scrollToSection(e, id)}
                    aria-current={isActive ? "location" : undefined}
                    className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)] lg:px-3.5 lg:text-sm ${
                      isActive
                        ? "bg-[var(--button-bg,var(--primary))] text-white"
                        : "text-[var(--public-accent-ink)] hover:bg-[var(--primary)]/10 hover:text-slate-950"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          )}

          <div id="hero-header-auth" ref={authRef} className="flex min-w-0 items-center justify-end">
            {user ? (
              <div data-testid="minisite-profile-pill" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--button-bg,var(--primary))] p-1 text-white">
                {hasDashboardAccess ? (
                  <Link
                    href={dashboardUrl}
                    title="Acessar painel"
                    aria-label="Acessar painel"
                    data-testid="minisite-profile-avatar-link"
                    className="inline-flex size-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <span aria-hidden="true">{initials}</span>
                  </Link>
                ) : (
                  <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold">{initials}</span>
                )}
                <span className="h-4 w-px bg-white/35" aria-hidden="true" />
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  title="Sair da conta"
                  aria-label="Sair da conta"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                data-testid="minisite-login-pill"
                className="public-action inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--button-bg,var(--primary))] px-3.5 text-xs font-bold text-white transition-[filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] lg:text-sm"
              >
                <LogIn className="size-4" aria-hidden="true" />
                <span>Login</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* ================= 3. MENU MÓVEL EXPANSÍVEL (DRAWER OVERLAY) ================= */}
      {isMenuOpen && (
        <>
          {/* Fundo Escurecido com Fechamento ao Tocar (abaixo do header flutuante z-30) */}
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs z-30 md:hidden animate-backdrop-fade pointer-events-auto cursor-pointer"
            onClick={handleLinkClick}
            aria-hidden="true"
          />

          {/* Painel de Navegação Móvel unificado imediatamente abaixo do header */}
          <div
            id="mobile-navigation-menu"
            className="absolute top-full inset-x-[var(--minisite-mobile-gutter,5%)] bg-white rounded-b-2xl rounded-t-none border border-t-0 border-slate-200/90 shadow-2xl z-40 md:hidden animate-menu-drawer flex flex-col overflow-y-auto pointer-events-auto"
            style={{
              maxHeight: "calc(100dvh - 5.5rem - env(safe-area-inset-top, 0px))",
              paddingBottom: "max(1.5rem, env(safe-area-inset-bottom, 0px))",
            }}
          >
            <div className="px-5 py-5 space-y-4">
              {/* Lista de Seções com Animação em Blocos Sequenciais */}
              <div className="flex flex-col space-y-1.5">
                {mobileNavItems.map((item, index) => {
                  const Icon = item.icon;
                  const isActive = !isInnerPage && activeSection === item.id;
                  return (
                    <a
                      key={item.id}
                      href={sectionHref(item.id)}
                      onClick={(e) => handleMobileNavClick(e, item.id)}
                      className={`animate-block-stagger flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[var(--primary)]/10 text-[var(--primary)] font-bold shadow-xs"
                          : "text-slate-800 hover:bg-slate-100/80 active:bg-slate-200/70 hover:text-[var(--primary)]"
                      }`}
                      style={{ animationDelay: `${index * 55 + 40}ms` }}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-[var(--primary)]" />
                        <span>{item.label}</span>
                      </span>
                      <ChevronRight className={`h-4 w-4 ${isActive ? "text-[var(--primary)]" : "text-slate-400"}`} />
                    </a>
                  );
                })}
              </div>

              {/* Divisor com fade */}
              <div
                className="pt-2 border-t border-slate-100 animate-block-stagger"
                style={{ animationDelay: `${mobileNavItems.length * 55 + 60}ms` }}
              />

              {/* Autenticação no Mobile (Bloco Sequencial Final) */}
              <div
                className="pt-1 pb-2 animate-block-stagger"
                style={{ animationDelay: `${mobileNavItems.length * 55 + 90}ms` }}
              >
                {user ? (
                  <div className="space-y-2">
                    {hasDashboardAccess ? (
                      <Link
                        href={dashboardUrl}
                        onClick={handleLinkClick}
                        title="Acessar painel"
                        aria-label={`Acessar painel (${firstName})`}
                        className="group flex items-center justify-between gap-2 px-3.5 sm:px-4 py-3 rounded-xl text-sm font-bold text-slate-800 bg-[var(--primary)]/8 hover:bg-[var(--primary)]/15 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <span
                            aria-hidden="true"
                            className="w-8 h-8 rounded-full bg-[var(--primary)] text-white flex items-center justify-center font-heading font-bold text-xs shrink-0"
                          >
                            {initials}
                          </span>
                          <span className="truncate text-slate-900">{firstName}</span>
                        </span>
                        <span
                          data-testid="minisite-mobile-panel-action"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--primary)] text-white font-heading font-semibold text-xs leading-none tracking-[0.02em] shrink-0 whitespace-nowrap shadow-xs group-hover:brightness-110 transition-[filter]"
                        >
                          <LayoutDashboard className="h-3 w-3 text-white shrink-0" aria-hidden="true" />
                          <span>Painel</span>
                        </span>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-3 rounded-xl text-sm font-bold text-slate-800 bg-[var(--primary)]/8">
                        <span
                          aria-hidden="true"
                          className="w-8 h-8 rounded-full bg-[var(--primary)] text-white flex items-center justify-center font-heading font-bold text-xs shrink-0"
                        >
                          {initials}
                        </span>
                        <span className="truncate text-slate-900">{firstName}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      aria-label="Sair da conta"
                      className="public-action w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold border border-[var(--primary)]/50 hover:border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)]/8 active:bg-[var(--primary)]/15 disabled:opacity-60 transition-all duration-200 cursor-pointer shadow-xs"
                    >
                      <LogOut className="h-4 w-4 text-[var(--primary)]" />
                      <span>Sair da conta</span>
                    </button>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    onClick={handleLinkClick}
                    className="public-action inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--public-accent-border)] bg-white px-3 py-2.5 font-semibold text-[var(--primary-text,var(--primary))] shadow-xs hover:bg-[var(--public-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
                  >
                    <LogIn className="size-4" aria-hidden="true" />
                    <span>Login</span>
                  </Link>
                )}
                {crpCrm && (
                  <p id="mobile-navigation-crp" className="mt-3 px-2 text-center text-xs font-medium leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
                    {professionalName?.trim() ? `${professionalName.trim()} - ${crpCrm}` : crpCrm}
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}

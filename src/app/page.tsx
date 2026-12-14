export const dynamic = "force-dynamic";

import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { DiferenciaisRail } from "./diferenciais-rail";
import { MarianaHero } from "./mariana-hero";
import atendimentosStyles from "./atendimentos.module.css";
import diferenciaisStyles from "./diferenciais.module.css";
import { prisma } from "@/lib/prisma";
import { buildHomeSeo, getPublishedHomeSeo } from "@/lib/home-seo";
import { getSession } from "@/lib/auth";
import { formatBRL } from "@/lib/utils";
import { MARIANA_ABOUT, MARIANA_BENEFITS, MARIANA_LOGO, MARIANA_NAME, MARIANA_PORTRAIT, MARIANA_SUBTITLE, MARIANA_TITLE, publicBrandName } from "@/lib/mariana-brand";
import { resolveHeroBackgroundColor } from "@/lib/hero-background";
import { Card, CardContent } from "@/components/ui/card";
import { MiniSiteMediaPlayer } from "@/components/minisite/media-player";
import { BookingPageTransition } from "@/components/minisite/booking-page-transition";
import { MiniSiteHeader } from "@/components/minisite/header";
import { MiniSiteFloatingControls } from "@/components/minisite/floating-controls";
import { MiniSiteMotionController } from "@/components/minisite/motion-controller";
import { MiniSitePreloader } from "@/components/minisite/site-preloader";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import { ComoFuncionaStepIcon } from "@/components/minisite/como-funciona-step-icon";
import { TestimonialsCarousel } from "@/components/minisite/testimonials-carousel";
import { HeroScrollIndicator } from "@/components/minisite/hero-scroll-indicator";
import { CookieBanner } from "@/components/cookie-consent/cookie-banner";
import { CookiePreferencesTrigger } from "@/components/cookie-consent/cookie-preferences-trigger";
import { DEFAULT_HERO_BENEFITS, HeroBenefitItem } from "@/lib/minisite-icons";
import { detectExistingFrames, getLocalMediaDimensions } from "@/lib/minisite-media";
import { getDiferencialPortrait, getServicePortraits, orderSiteServices, parseSiteSectionsConfig, DEVELOPER_ATTRIBUTION } from "@/lib/site-sections";
import {
  formatFullAddress,
  getGoogleMapsDestinationUrl,
  getGoogleMapsEmbedSrc,
  buildWhatsAppChatUrl,
} from "@/lib/minisite-helpers";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import {
  Calendar,
  Clock,
  MapPin,
  Phone,
  Mail,
  Instagram,
  ShieldCheck,
  ArrowRight,
  Heart,
  Video,
  Sparkles,
  Brain,
  Flower2,
  Target,
  CheckCircle2,
  Compass,
  MessageCircle,
  ExternalLink,
  Lock,
  User,
  Star,
  Quote,
} from "@/components/ui/pulso-server-icons";

const bookingCtaClassName =
  "public-action inline-flex min-h-[54px] max-w-full items-center justify-center gap-2 bg-[var(--button-bg,var(--primary))] px-3 py-3.5 text-center font-heading font-semibold text-[var(--button-fg,#ffffff)] shadow-md transition-all [overflow-wrap:anywhere] hover:shadow-lg hover:brightness-110 active:scale-[0.98] min-[360px]:px-6 sm:px-7 lg:min-h-12";

function hexToRgbTriplet(hex: string): string {
  const match = /^#([0-9A-Fa-f]{6})$/.exec(hex.trim());
  if (!match) return "250, 247, 242";
  const value = parseInt(match[1], 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

const DEFAULT_COMO_FUNCIONA_HEADER_FALLBACK = {
  eyebrow: "PASSO A PASSO",
  title: "Como Funciona?",
  subtitle:
    "Da avaliação inicial ao acompanhamento, veja como funciona o atendimento de fisioterapia.",
} as const;

const DEFAULT_COMO_FUNCIONA_FALLBACK_STEPS = [
  {
    id: "step-1",
    number: "01",
    icon: "CalendarDays",
    title: "Agende sua consulta",
    description:
      "Escolha o horário e a modalidade ideal diretamente pelo nosso sistema online com praticidade e segurança.",
  },
  {
    id: "step-2",
    number: "02",
    icon: "MessagesSquare",
    title: "Realize sua avaliação inicial",
    description:
      "Converse sobre seu histórico, suas queixas e seus objetivos na primeira avaliação.",
  },
  {
    id: "step-3",
    number: "03",
    icon: "HandHeart",
    title: "Inicie seu acompanhamento",
    description:
      "Sua jornada de cuidado, com sessões contínuas e um plano terapêutico personalizado, no seu ritmo e de forma consistente.",
  },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getPublishedHomeSeo();
  if (!seo) return { title: `${MARIANA_NAME} | Fisioterapeuta`, description: MARIANA_SUBTITLE };

  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: seo.url.href },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      url: seo.url.href,
      siteName: seo.name,
      title: seo.title,
      description: seo.description,
    },
  };
}

export default async function HomePage() {
  let site, profile, services, session, publishedLegalPages;
  try {
    [site, profile, services, session, publishedLegalPages] = await Promise.all([
      prisma.siteSettings.findUnique({ where: { id: "default" } }),
      prisma.professionalProfile.findUnique({ where: { id: "default" } }),
      prisma.service.findMany({
        where: { isActive: true },
        orderBy: { priceCents: "asc" },
      }),
      getSession(),
      prisma.legalPage.findMany({
        where: { isPublished: true },
        select: { id: true, title: true },
      }),
    ]);
  } catch (error: any) {
    console.error("[Chamada Fisio] Falha ao consultar banco de dados:", error?.message || error);
    if (
      error?.name === "PrismaClientInitializationError" ||
      error?.code === "P1001" ||
      error?.message?.includes("Can't reach database server")
    ) {
      return (
        <main className="min-h-screen flex items-center justify-center p-6 bg-slate-50 text-slate-800">
          <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-rose-200 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-xl">
              !
            </div>
            <h1 className="text-xl font-bold text-slate-900">Banco de Dados Indisponível</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Não foi possível estabelecer conexão com o servidor de banco de dados MySQL local. Certifique-se de que o serviço MySQL (XAMPP) está iniciado na porta 3306.
            </p>
          </div>
        </main>
      );
    }
    throw error;
  }

  const publishedPageIds = new Set(publishedLegalPages.map((p) => p.id));

  const currentUser = session
    ? {
        name: session.name,
        role: session.role,
      }
    : null;

  const configuredName = profile?.displayName?.trim() || profile?.fullName?.trim();
  const publicProfessionalName = publicBrandName(configuredName);
  const usesInheritedSetup = !publicProfessionalName;
  const professionalName = publicProfessionalName || MARIANA_NAME;
  const clinicName = publicBrandName(site?.clinicName) || professionalName;
  const professionalTitle = usesInheritedSetup ? MARIANA_TITLE : profile?.title || MARIANA_TITLE;
  const crpCrm = profile?.crpCrm?.trim();
  const isMarianaSite = professionalName.toLocaleLowerCase("pt-BR") === MARIANA_NAME.toLocaleLowerCase("pt-BR");
  const clinicLogo = site?.logoUrl || MARIANA_LOGO;
  const useMarianaHero =
    (!site?.heroMediaUrl || site.heroMediaUrl === MARIANA_PORTRAIT) &&
    (!site?.heroMobileMediaUrl || site.heroMobileMediaUrl === MARIANA_PORTRAIT) &&
    !site?.heroFramesJson && !site?.heroMobileFramesJson;
  const savedHeroSubtitle = site?.heroSubtitle?.trim();
  const inheritedHeroSubtitle = usesInheritedSetup &&
    savedHeroSubtitle === "Agende sua sessão presencial ou online com praticidade, comodidade e sigilo profissional.";
  const heroSubtitle = savedHeroSubtitle && !inheritedHeroSubtitle && savedHeroSubtitle !== "Subtítulo do Hero Original"
    ? savedHeroSubtitle
    : MARIANA_SUBTITLE;
  const publicBio = profile?.bio?.trim();
  const publicAbout = site?.aboutText?.trim();
  const aboutText =
    (publicBio === "Atendimento clínico acolhedor, ético e baseado em evidências." && usesInheritedSetup ? null : publicBio) ||
    (publicAbout === "Nosso consultório oferece um espaço acolhedor, seguro e confidencial para o cuidado da sua saúde emocional." && usesInheritedSetup ? null : publicAbout) ||
    MARIANA_ABOUT;

  // Frames da Animação do MiniSite (Fase 3/5 & Suporte a Mídias Reais)
  let heroFrames: string[] = [];
  if (site?.heroFramesJson) {
    try {
      heroFrames = JSON.parse(site.heroFramesJson);
    } catch {}
  }
  let heroMediaType = site?.heroMediaType || (profile?.avatarUrl ? "IMAGE" : "IMAGE");
  let heroMediaUrl = site?.heroMediaUrl || profile?.avatarUrl;
  let heroPosterUrl = site?.heroPosterUrl;

  // Fallback inteligente: se não configurado explicitamente ou sem frames, busca mídias em storage/minisite/top
  if (!useMarianaHero && heroFrames.length === 0 && (!site?.heroMediaUrl || site?.heroMediaType === "FRAME_ANIMATION")) {
    const detectedHero = await detectExistingFrames("hero");
    if (detectedHero && detectedHero.frames.length > 0) {
      heroFrames = detectedHero.frames;
      heroMediaType = "FRAME_ANIMATION";
      heroMediaUrl = heroMediaUrl || detectedHero.frames[0];
      heroPosterUrl = heroPosterUrl || detectedHero.posterUrl;
    }
  }

  let aboutFrames: string[] = [];
  if (site?.aboutFramesJson) {
    try {
      aboutFrames = JSON.parse(site.aboutFramesJson);
    } catch {}
  }
  let aboutMediaType = site?.aboutMediaType || "IMAGE";
  let aboutMediaUrl = site?.aboutMediaUrl;
  let aboutPosterUrl = site?.aboutPosterUrl;

  // Fallback inteligente: se não configurado explicitamente ou sem frames, busca mídias em storage/minisite/sobre
  if (aboutFrames.length === 0 && (!site?.aboutMediaUrl || site?.aboutMediaType === "FRAME_ANIMATION")) {
    const detectedAbout = await detectExistingFrames("about");
    if (detectedAbout && detectedAbout.frames.length > 0) {
      aboutFrames = detectedAbout.frames;
      aboutMediaType = "FRAME_ANIMATION";
      aboutMediaUrl = aboutMediaUrl || detectedAbout.frames[0];
      aboutPosterUrl = aboutPosterUrl || detectedAbout.posterUrl;
    }
  }

  const heroDimensionsSource =
    heroMediaType === "FRAME_ANIMATION" && heroFrames.length > 0
      ? heroPosterUrl && !/\.(mp4|webm|mov|avi)(\?|#|$)/i.test(heroPosterUrl)
        ? heroPosterUrl
        : heroFrames[0]
      : heroMediaUrl;
  const heroDimensions = await getLocalMediaDimensions(heroDimensionsSource);

  const hasAboutMedia =
    aboutMediaType === "FRAME_ANIMATION"
      ? aboutFrames.length > 0
      : Boolean(aboutMediaUrl);
  const showAboutLogo = !hasAboutMedia || (aboutMediaType === "IMAGE" && aboutMediaUrl === MARIANA_LOGO);
  const hasAboutPhoto = hasAboutMedia && aboutMediaType === "IMAGE" && !showAboutLogo;
  const aboutDimensionsSource = hasAboutMedia
    ? aboutMediaType === "FRAME_ANIMATION" && aboutFrames.length > 0
      ? aboutPosterUrl && !/\.(mp4|webm|mov|avi)(\?|#|$)/i.test(aboutPosterUrl)
        ? aboutPosterUrl
        : aboutFrames[0]
      : aboutMediaUrl
    : null;
  const aboutDimensions = hasAboutMedia
    ? await getLocalMediaDimensions(aboutDimensionsSource)
    : null;

  // Mídia independente do Hero Mobile (com fallback para o Hero Desktop quando vazia)
  let heroMobileFrames: string[] = [];
  if (site?.heroMobileFramesJson) {
    try {
      heroMobileFrames = JSON.parse(site.heroMobileFramesJson);
    } catch {}
  }
  const heroMobileMediaType = site?.heroMobileMediaType || "IMAGE";
  const heroMobileMediaUrl = site?.heroMobileMediaUrl || null;
  const heroMobilePosterUrl = site?.heroMobilePosterUrl || null;
  const hasMobileHeroMedia =
    heroMobileMediaType === "FRAME_ANIMATION"
      ? heroMobileFrames.length > 0
      : Boolean(heroMobileMediaUrl);

  const heroMobileDimensionsSource = hasMobileHeroMedia
    ? heroMobileMediaType === "FRAME_ANIMATION" && heroMobileFrames.length > 0
      ? heroMobilePosterUrl && !/\.(mp4|webm|mov|avi)(\?|#|$)/i.test(heroMobilePosterUrl)
        ? heroMobilePosterUrl
        : heroMobileFrames[0]
      : heroMobileMediaUrl
    : null;
  const heroMobileDimensions = hasMobileHeroMedia
    ? await getLocalMediaDimensions(heroMobileDimensionsSource)
    : null;

  // Indicadores de Benefício do Hero (Fase 4/5)
  let benefits: HeroBenefitItem[] = useMarianaHero ? MARIANA_BENEFITS : DEFAULT_HERO_BENEFITS;
  if (site?.benefitsJson) {
    try {
      const parsed = JSON.parse(site.benefitsJson);
      if (Array.isArray(parsed)) {
        benefits = parsed;
      }
    } catch {}
  }
  const activeBenefits = benefits
    .filter((b) => b.isVisible !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  // WhatsApp Inteligente com Mensagem Customizável (Fase 4/5 & Floating Controls)
  const defaultWhatsAppMsg =
    "Olá! Conheci seu trabalho pelo site e gostaria de saber mais sobre os atendimentos e como agendar uma consulta.";
  const whatsappUrl = buildWhatsAppChatUrl(
    site?.whatsappNumber || site?.phone,
    site?.whatsappDefaultMessage || defaultWhatsAppMsg,
    professionalName
  );

  const instagramHandle = site?.instagram?.trim().match(/^(?:https:\/\/(?:www\.)?instagram\.com\/|@)?([a-z0-9._]+)\/?$/i)?.[1];
  const instagramUrl = instagramHandle ? `https://instagram.com/${instagramHandle}` : null;
  const contactEmail = site?.email?.trim();
  const contactLinks = [
    { label: "WhatsApp", href: whatsappUrl, external: true, icon: <WhatsAppIcon className="size-5" variant="monochrome" /> },
    { label: "Instagram", href: instagramUrl, external: true, icon: <Instagram className="size-5" aria-hidden="true" /> },
    { label: "E-mail", href: contactEmail ? `mailto:${encodeURIComponent(contactEmail).replace("%40", "@")}` : null, external: false, icon: <Mail className="size-5" aria-hidden="true" /> },
  ];

  // Localização do Consultório & Google Maps Seguro (Fase 4/5)
  const formattedAddress = formatFullAddress(site);
  const mapsDestinationUrl = getGoogleMapsDestinationUrl(site);
  const mapsEmbedSrc = getGoogleMapsEmbedSrc(site);
  const shouldShowLocation = site?.showLocation !== false && !!(formattedAddress || mapsDestinationUrl);

  // Configurações Dinâmicas das Seções do Site
  const sections = parseSiteSectionsConfig(site?.sectionsConfigJson);
  const orderedServices = orderSiteServices(services, sections.siteServiceOrder);
  const servicePortraits = getServicePortraits(sections.diferenciais.items, professionalName);
  const visibleDiferenciais = sections.diferenciais.items.filter(
    (item) => item.isVisible && item.title.trim().length > 0
  );
  const comoFuncionaSteps =
    sections.comoFunciona.steps.length === 3
      ? sections.comoFunciona.steps
      : DEFAULT_COMO_FUNCIONA_FALLBACK_STEPS.map((step) => ({
          id: step.id,
          number: step.number,
          icon: step.icon,
          title: step.title,
          description: step.description,
        }));
  const publishedTestimonials = sections.depoimentos.items
    .filter((item) => item.isVisible && item.consentConfirmed && item.quote.trim().length > 0)
    .slice(0, 5);
  const hasFooterPrivacyLink = publishedPageIds.has("privacy") && sections.rodape.showPrivacyLink;
  const hasFooterTermsLink = publishedPageIds.has("terms") && sections.rodape.showTermsLink;
  const hasFooterLgpdLink = publishedPageIds.has("lgpd") && sections.rodape.showLgpdLink;
  const hasFooterEthicsLink = publishedPageIds.has("ethics") && sections.rodape.showEthicsLink;
  const footerCopyrightText =
    sections.rodape.copyrightText.trim() ||
    `© ${new Date().getFullYear()} ${clinicName}. Todos os direitos reservados.`;

  const effectiveHeroBgColor = resolveHeroBackgroundColor(site);
  const mobileHeroBgRgb = hexToRgbTriplet(effectiveHeroBgColor);
  const seo = buildHomeSeo(site, profile);

  const content = (
    <div
      data-theme="light"
      data-mariana-hero={useMarianaHero || undefined}
      className="minisite-root light min-h-screen flex flex-col bg-[var(--theme-bg,#FDFCFB)] text-slate-900 selection:bg-[var(--primary)] selection:text-white font-sans overflow-x-hidden"
    >
      {seo && (
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: seo.name,
            url: seo.url.href,
            description: seo.description,
            inLanguage: "pt-BR",
          }).replace(/</g, "\\u003c")}
        </script>
      )}
      {/* ================= TELA DE CARREGAMENTO DO SITE ================= */}
      <MiniSitePreloader
        brandLabel={professionalName}
        brandLogoUrl={useMarianaHero ? clinicLogo : undefined}
        durationMs={2000}
      />

      {/* ================= TOP NAVIGATION (DESKTOP & MOBILE STICKY HEADER) ================= */}
      <MiniSiteHeader
        logoHorizontalUrl={site?.logoHorizontalUrl}
        logoUrl={site?.logoUrl}
        logoFallbackStyle={isMarianaSite ? "display" : undefined}
        clinicName={clinicName}
        professionalName={professionalName}
        crpCrm={crpCrm}
        shouldShowLocation={shouldShowLocation}
        visibleSections={{
          atendimentos: sections.atendimentos.isVisible,
          diferenciais: sections.diferenciais.isVisible && visibleDiferenciais.length > 0,
          comoFunciona: sections.comoFunciona.isVisible,
        }}
        currentUser={currentUser}
      />

      <main id="main-content" className="flex-1">
      {useMarianaHero ? (
        <MarianaHero
          name={professionalName}
          title={professionalTitle}
          subtitle={heroSubtitle}
          logoUrl={clinicLogo}
          portraitUrl={MARIANA_PORTRAIT}
          benefits={activeBenefits}
          registration={crpCrm}
          whatsappUrl={whatsappUrl}
        />
      ) : (
      <>
      {/* ================= 1. HERO SECTION (Referência Visual) ================= */}
      <section
        id="inicio"
        style={
          {
            "--hero-background-color": effectiveHeroBgColor,
          } as React.CSSProperties
        }
        className="relative min-h-[auto] lg:min-h-screen flex flex-col justify-center px-0 overflow-hidden bg-[var(--hero-background-color)] pt-[calc(3.25rem+4px+env(safe-area-inset-top,0px))] md:pt-24 lg:pt-28 pb-12 lg:pb-16 scroll-mt-24 transition-colors duration-300"
      >
        {/* Padrão orgânico ondulado de fundo (Curvas suaves) */}
        <div className="absolute inset-0 pointer-events-none opacity-30 overflow-hidden lg:hidden" aria-hidden="true">
          <svg
            className="w-full h-full text-[var(--primary)]"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0,100 C150,200 350,0 500,100 C650,200 850,50 1000,150 L1000,0 L0,0 Z"
              fill="currentColor"
              fillOpacity="0.04"
            />
            <path
              d="M0,400 C200,300 400,500 600,400 C800,300 900,450 1000,400 L1000,0 L0,0 Z"
              fill="currentColor"
              fillOpacity="0.03"
            />
            <path
              d="M0,800 C300,750 500,900 700,800 C900,700 950,850 1000,800 L1000,0 L0,0 Z"
              fill="currentColor"
              fillOpacity="0.02"
            />
          </svg>
        </div>

        {/* Camada de fundo sólido no desktop (abaixo da mídia) para garantir que o lado direito nunca fique transparente.
            Nenhuma sobreposição, gradiente ou filtro é aplicado SOBRE a mídia: ela é exibida com cores, brilho e opacidade originais. */}
        <div
          className="hidden lg:block absolute inset-0 z-0 pointer-events-none transition-colors duration-300"
          style={{ backgroundColor: effectiveHeroBgColor }}
          aria-hidden="true"
        />

        {/* Topo do Hero: No mobile (< md) o CRP fica dentro do menu aberto;
            no tablet (md..lg) acima da mídia; no desktop (lg+) alinhado à esquerda acima do nome */}
        {crpCrm && <div
          id="hero-badge-wrapper"
          className="hidden md:flex w-full max-w-3xl mx-auto px-4 sm:px-6 lg:max-w-none lg:mx-0 lg:pl-[7vw] xl:pl-[8vw] lg:pr-8 relative z-20 lg:z-10 order-1 flex-col items-center lg:items-start text-center lg:text-left pointer-events-none mb-2 md:mb-3 lg:mb-4"
        >
          <div
            id="hero-badge"
            className="inline-block pointer-events-auto px-5 py-1.5 rounded-full bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] text-white font-heading font-semibold text-xs uppercase tracking-wider shadow-xs"
          >
            {crpCrm}
          </div>
        </div>}

        {/* MEDIA SLOT 1: Imagem/Vídeo/Frames Principal (Mobile: 100% largura em fluxo com degradê inferior suave; Desktop: background absoluto cobrindo a seção com fundo sólido) */}
        <div
          id="hero-media-container"
          className="order-2 relative w-full z-10 overflow-hidden lg:absolute lg:inset-0 lg:w-full lg:h-full lg:z-0 lg:overflow-hidden bg-[var(--hero-background-color)] flex items-center justify-center p-0 m-0 border-0 shadow-none rounded-none pointer-events-none transition-colors duration-300"
        >
          <div id="hero-bg-leaves" className="hidden" aria-hidden="true" />

          {/* Camada Parallax Responsiva: Altura expandida (115%) no Desktop para absorver deslocamento sem frestas */}
          <div
            id="hero-parallax-layer"
            className="w-full h-auto lg:h-[115%] lg:w-full lg:absolute lg:-top-[5%] lg:left-0 flex items-center justify-center p-0 m-0 pointer-events-none will-change-transform"
          >
            {/* Container Responsivo de Mídia (Hero Desktop com fallback automático no Mobile se Hero Mobile estiver vazio) */}
            {!hasMobileHeroMedia ? (
              <MiniSiteMediaPlayer
                slot="hero"
                mediaType={heroMediaType}
                mediaUrl={heroMediaUrl}
                posterUrl={heroPosterUrl}
                frames={heroFrames}
                fps={site?.heroFps ?? 24}
                playbackSpeed={site?.heroPlaybackSpeed ?? 1}
                loop={false}
                autoplay={site?.heroAutoplay ?? true}
                waitForPreloader
                playbackMode={site?.heroPlaybackMode || "AUTOMATIC"}
                playbackDirection={site?.heroPlaybackDirection || "FORWARD"}
                positioning={site?.heroPositioning || "center"}
                intrinsicWidth={heroDimensions?.width}
                intrinsicHeight={heroDimensions?.height}
                altText={professionalName}
                className="w-full h-auto lg:h-full lg:w-full p-0 m-0 border-0 shadow-none rounded-none"
              />
            ) : (
              <>
                <div className="hidden lg:block w-full h-full p-0 m-0">
                  <MiniSiteMediaPlayer
                    slot="hero"
                    mediaType={heroMediaType}
                    mediaUrl={heroMediaUrl}
                    posterUrl={heroPosterUrl}
                    frames={heroFrames}
                    fps={site?.heroFps ?? 24}
                    playbackSpeed={site?.heroPlaybackSpeed ?? 1}
                    loop={false}
                    autoplay={site?.heroAutoplay ?? true}
                    waitForPreloader
                    playbackMode={site?.heroPlaybackMode || "AUTOMATIC"}
                    playbackDirection={site?.heroPlaybackDirection || "FORWARD"}
                    positioning={site?.heroPositioning || "center"}
                    intrinsicWidth={heroDimensions?.width}
                    intrinsicHeight={heroDimensions?.height}
                    altText={professionalName}
                    className="w-full h-auto lg:h-full lg:w-full p-0 m-0 border-0 shadow-none rounded-none"
                  />
                </div>
                <div
                  style={
                    {
                      "--hero-background-color": effectiveHeroBgColor,
                    } as React.CSSProperties
                  }
                  className="w-full block lg:hidden p-0 m-0 border-0 shadow-none rounded-none"
                >
                  <MiniSiteMediaPlayer
                    slot="hero_mobile"
                    mediaType={heroMobileMediaType}
                    mediaUrl={heroMobileMediaUrl}
                    posterUrl={heroMobilePosterUrl}
                    frames={heroMobileFrames}
                    fps={site?.heroMobileFps ?? 24}
                    playbackSpeed={site?.heroMobilePlaybackSpeed ?? 1}
                    loop={false}
                    autoplay={site?.heroMobileAutoplay ?? true}
                    waitForPreloader
                    playbackMode={site?.heroMobilePlaybackMode || "AUTOMATIC"}
                    playbackDirection={site?.heroMobilePlaybackDirection || "FORWARD"}
                    positioning={site?.heroMobilePositioning || "center"}
                    intrinsicWidth={heroMobileDimensions?.width}
                    intrinsicHeight={heroMobileDimensions?.height}
                    altText={professionalName}
                    className="w-full h-auto p-0 m-0 border-0 shadow-none rounded-none"
                  />
                </div>
              </>
            )}
          </div>

          {/* Degradê vertical inferior exclusivamente no Mobile (funde suavemente os 15–25% inferiores da mídia à cor de fundo do Hero) */}
          <div
            id="hero-mobile-bottom-fade"
            className="block lg:hidden absolute inset-x-0 -bottom-px h-[22%] z-10 pointer-events-none"
            style={{
              background: `linear-gradient(to bottom, rgba(${mobileHeroBgRgb}, 0) 0%, rgba(${mobileHeroBgRgb}, 0.14) 32%, rgba(${mobileHeroBgRgb}, 0.45) 62%, rgba(${mobileHeroBgRgb}, 0.84) 84%, rgba(${mobileHeroBgRgb}, 1) 100%)`,
            }}
            aria-hidden="true"
          />
        </div>

        {/* Conteúdo Textual e Ações do Hero: Mobile centralizado e próximo à base suavizada da mídia; Desktop alinhado à esquerda sobre a mídia */}
        <div id="hero-content" className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:max-w-none lg:mx-0 lg:pl-[7vw] xl:pl-[8vw] lg:pr-8 relative z-20 lg:z-10 order-3 lg:order-2 flex flex-col items-center lg:items-start text-center lg:text-left -mt-3 sm:-mt-4 lg:mt-0">
          <div className="w-full lg:max-w-xl xl:max-w-2xl flex flex-col items-center lg:items-start text-center lg:text-left lg:[text-shadow:0_1px_3px_rgba(255,255,255,0.6)]">
            {/* Nome, Especialidade e Linha Decorativa com Tipografia Elegante */}
            <div id="hero-title-group" className="space-y-1.5 pt-0 lg:pt-1 mb-4 sm:mb-5 flex flex-col items-center lg:items-start text-center lg:text-left">
              <h1
                id="hero-name"
                className="text-[40px] min-[375px]:text-[41px] sm:text-[54px] lg:text-5xl xl:text-6xl font-display italic text-[var(--primary)] font-semibold lg:font-bold tracking-tight lg:drop-shadow-2xs leading-[1.15] lg:leading-tight hero-name-font"
              >
                <span className="sr-only">{professionalName}</span>
                <span id="hero-name-text" aria-hidden="true" className="hero-typewriter-text">
                  {professionalName}
                </span>
              </h1>
              <p
                id="hero-title"
                className="text-[13.5px] sm:text-[16px] lg:text-sm font-heading font-bold tracking-[0.18em] sm:tracking-[0.2em] lg:tracking-[0.2em] text-slate-800 uppercase hero-specialty-font"
              >
                <span className="sr-only">{professionalTitle}</span>
                <span id="hero-title-text" aria-hidden="true" className="block hero-typewriter-text">
                  {professionalTitle}
                </span>
              </p>
              {/* Linha decorativa horizontal abaixo da especialidade com a cor primária oficial (Mobile) */}
              <div
                id="hero-accent-line"
                className="block lg:hidden w-14 h-[3px] rounded-full bg-[var(--primary)] mx-auto mt-1.5 mb-0.5"
                aria-hidden="true"
              />
            </div>

            {/* Subtítulo / Frase de Acolhimento */}
            <p id="hero-subtitle" className="text-sm sm:text-base text-slate-600 max-w-lg mx-auto lg:mx-0 lg:text-left leading-relaxed mb-5 sm:mb-6">
              <span className="sr-only">{heroSubtitle}</span>
              <span id="hero-subtitle-text" aria-hidden="true" className="block hero-typewriter-text">
                {heroSubtitle}
              </span>
            </p>

            {/* Botões de Ação Hero */}
            <div
              id="hero-cta"
              className="flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-3 sm:gap-3.5 w-full max-w-md lg:max-w-none pt-1 mb-3.5 sm:mb-4"
            >
              <div className="hero-cta-item w-full lg:w-auto shrink-0">
                <Link
                  href="/agendar"
                  transitionTypes={["booking-forward"]}
                  className={`${bookingCtaClassName} w-full rounded-full lg:w-auto`}
                >
                  <Calendar className="h-5 w-5 lg:h-4 lg:w-4 shrink-0" aria-hidden="true" />
                  <span>Agende sua sessão aqui!</span>
                </Link>
              </div>

              {whatsappUrl && (
                <div className="hero-cta-item w-full lg:w-auto shrink-0">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="public-action w-full lg:w-auto inline-flex items-center justify-center gap-2 lg:gap-2 h-[54px] lg:h-12 py-3.5 px-3 min-[360px]:px-6 sm:px-7 rounded-full font-heading font-semibold text-white bg-[#221B16] hover:bg-[#181310] shadow-sm hover:shadow-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <WhatsAppIcon className="h-[22px] w-[22px] lg:h-4.5 lg:w-4.5 text-white shrink-0" variant="white" />
                    <span className="text-white whitespace-nowrap">Chamar no WhatsApp</span>
                  </a>
                </div>
              )}
            </div>

            {/* Indicadores de Benefício Configuráveis (Fase 4/5) - Abaixo dos botões no mobile e desktop */}
            {activeBenefits.length > 0 && (
              <div
                id="hero-benefits"
                className={`w-full max-w-xl lg:max-w-[565px] xl:max-w-none border-t border-slate-200/70 pt-3.5 mt-0 sm:pt-4 ${
                  activeBenefits.length === 1
                    ? "grid grid-cols-1 max-w-xs lg:flex lg:flex-row lg:items-start lg:justify-start"
                    : activeBenefits.length === 2
                    ? "grid grid-cols-2 max-w-sm lg:flex lg:flex-row lg:items-start lg:justify-start lg:gap-8 xl:gap-10"
                    : "grid grid-cols-3 lg:flex lg:flex-row lg:items-start lg:justify-start lg:gap-5 xl:gap-8"
                } gap-3 sm:gap-5`}
              >
                {activeBenefits.map((item) => (
                  <div
                    key={item.id}
                    className="hero-benefit-item group flex flex-col items-center text-center space-y-2 p-2 lg:p-0 lg:flex-row lg:items-center lg:text-left lg:space-y-0 lg:gap-3.5 xl:gap-4 rounded-2xl transition-colors min-w-0"
                  >
                    <div className="w-13 h-13 sm:w-14 sm:h-14 lg:w-[58px] lg:h-[58px] xl:w-[62px] xl:h-[62px] rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center transition-transform group-hover:scale-105 shadow-2xs shrink-0">
                      <ThemeIcon
                        iconName={item.icon}
                        customIconUrl={item.customIconUrl}
                        className="h-6.5 w-6.5 sm:h-7 sm:w-7 lg:h-[29px] lg:w-[29px] xl:h-[31px] xl:w-[31px] text-[var(--primary)]"
                        alt={item.title}
                      />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs sm:text-sm lg:text-[15px] xl:text-[17px] font-heading font-bold uppercase tracking-tight text-slate-800 leading-tight">
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className="text-[11px] sm:text-xs lg:text-[13px] xl:text-[14px] text-slate-500 font-normal leading-snug line-clamp-1 lg:line-clamp-2">
                          {item.subtitle}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ================= INDICADOR DE SCROLL ANIMADO NO DESKTOP ================= */}
        {/* Posicionado no extremo direito (~50% da altura visível do Hero desktop), fora do elemento animado pelo GSAP */}
        <div
          id="hero-scroll-indicator-position"
          className="hidden lg:flex absolute top-1/2 -translate-y-1/2 right-6 xl:right-8 z-20 w-[52px] items-center justify-center pointer-events-none"
        >
          <HeroScrollIndicator
            targetSectionId="atendimentos"
            className="pointer-events-auto"
          />
        </div>

        {/* ================= TRANSIÇÃO GRADIENTE INFERIOR NO DESKTOP ================= */}
        {sections.atendimentos.isVisible && (
          <div
            id="hero-bottom-gradient-mobile"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-9 bg-linear-to-b from-white/0 to-white lg:hidden"
            aria-hidden="true"
          />
        )}

        {/* Suave fusão vertical na base (inferior 15-25%) conectando o Hero à seção seguinte (#atendimentos, bg-white).
            Preserva o lado direito e topo da mídia 100% visíveis, sem véu ou gradientes horizontais. */}
        <div
          id="hero-bottom-gradient"
          className="hidden lg:block absolute inset-x-0 bottom-0 h-32 sm:h-40 xl:h-48 z-[2] pointer-events-none bg-gradient-to-t from-white via-white/50 to-transparent transition-opacity duration-300"
          aria-hidden="true"
        />
      </section>

      {/* Divisor Ondulado Orgânico 1 (Oculto no Mobile e preservado no código-fonte; no Desktop a fusão ocorre via gradiente vertical suave para white) */}
      <div
        id="hero-mobile-divider"
        className="hidden w-full overflow-hidden leading-none -mt-1"
        style={{ color: effectiveHeroBgColor }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-8 fill-current">
          <path d="M0,0 C300,90 900,-30 1200,60 L1200,120 L0,120 Z" />
        </svg>
      </div>
      </>
      )}

      {/* ================= 2. PRINCIPAIS DEMANDAS & ATENDIMENTOS ================= */}
      {sections.atendimentos.isVisible && (
        <section id="atendimentos" className="py-16 px-4 bg-white scroll-mt-20">
          <div className="max-w-5xl mx-auto space-y-10">
            <div id="atendimentos-header" className="text-center space-y-2.5">
              {sections.atendimentos.eyebrow && (
                <span className="text-xs font-heading font-bold uppercase tracking-[0.25em] text-[var(--primary-text,var(--button-bg,var(--primary)))]">
                  — {sections.atendimentos.eyebrow} —
                </span>
              )}
              <h2 data-reveal-title className="font-heading text-2xl sm:text-4xl font-bold tracking-tight text-slate-900">
                {sections.atendimentos.title}
              </h2>
              {sections.atendimentos.subtitle && (
                <p className="text-xs sm:text-base text-slate-600 max-w-lg mx-auto leading-relaxed">
                  {sections.atendimentos.subtitle}
                </p>
              )}
            </div>

            {/* Cards de atendimentos cadastrados (2 colunas no desktop) */}
            <div id="services-list" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-7 lg:px-2">
              {orderedServices.map((service, index) => {
                const icons = [Brain, Heart, Compass, Sparkles, User];
                const IconComponent = icons[index % icons.length];
                const media = sections.atendimentos.cardMedia[service.id];
                const portrait = media?.mediaMode === "icon"
                  ? null
                  : media?.portraitUrl ?? servicePortraits[index % servicePortraits.length];
                const modalityLabel =
                  service.modality === "ONLINE"
                    ? "Teleconsulta"
                    : service.modality === "PRESENTIAL"
                    ? "Presencial"
                    : "Presencial & Online";

                return (
                  <Link
                    key={service.id}
                    href={`/agendar?serviceId=${service.id}`}
                    transitionTypes={["booking-forward"]}
                    className={`${atendimentosStyles.card} grid h-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-5 py-5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:px-6 lg:py-6`}
                  >
                    {portrait ? (
                      <div className="relative h-24 w-12 min-[375px]:w-14 lg:h-28 lg:w-16">
                        <Image src={portrait} alt="" fill sizes="(min-width: 1024px) 64px, 56px" className="object-contain" />
                      </div>
                    ) : (
                      <div className="grid size-12 place-items-center rounded-xl bg-[var(--service-icon-bg)] text-[var(--service-icon)] lg:size-14">
                        {media?.icon ? <ThemeIcon iconName={media.icon} className="size-7" alt="" /> : <IconComponent className="size-7" aria-hidden="true" />}
                      </div>
                    )}
                    <div className="min-w-0 space-y-1.5 border-s border-[var(--service-line)] ps-4">
                      <h3 data-reveal-title className="font-heading text-lg font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere] lg:text-xl xl:text-[1.4rem]">
                        {service.name}
                      </h3>
                      <p className="text-xs font-semibold">{modalityLabel}</p>
                      <p data-reveal-part className="text-xs leading-relaxed [overflow-wrap:anywhere]">
                        {service.description || "Atendimento fisioterapêutico personalizado."}
                      </p>
                    </div>
                    <div className="col-span-2 flex items-center justify-between gap-2 border-t border-[var(--service-line)] pt-3 lg:col-span-1 lg:flex-col lg:items-end lg:border-s lg:border-t-0 lg:ps-4 lg:pt-0">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-bold">
                        <Clock className="size-4" aria-hidden="true" />
                        {service.durationMinutes} min
                      </span>
                      {service.isFree || service.priceCents === 0 ? (
                        <span className="text-sm font-extrabold text-[var(--service-free-text)]">
                          Gratuito
                        </span>
                      ) : (
                        <span className="whitespace-nowrap rounded-full bg-[var(--public-accent-soft)] px-3 py-1 font-heading text-sm font-extrabold text-[var(--primary-text,var(--primary))] tabular-nums">
                          {formatBRL(service.priceCents)}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>

            <div id="atendimentos-cta" className="text-center pt-2">
              <Link href="/agendar" transitionTypes={["booking-forward"]} className={`${bookingCtaClassName} rounded-2xl`}>
                <Calendar className="h-5 w-5 lg:h-4 lg:w-4 shrink-0" aria-hidden="true" />
                <span>{sections.atendimentos.ctaLabel}</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ================= 3. SOBRE MIM (Referência Visual) ================= */}
      <section id="sobre" className="py-16 px-4 public-floral-background border-y border-slate-200/60 scroll-mt-20">
        <div className="max-w-4xl mx-auto">
          <div className="p-6 sm:p-10 rounded-3xl bg-white border border-[#EFE9DF] shadow-xs flex flex-col md:flex-row items-center gap-8 lg:gap-10">
            {/* MEDIA SLOT 2: Ambiente do Consultório / Segundo Retrato Independente */}
            <div id="sobre-media" className="relative isolate w-full max-w-sm shrink-0 px-3 pt-2 pb-3 md:w-5/12">
              <div
                aria-hidden="true"
                className="absolute inset-x-3 inset-y-4 z-0 -translate-x-1.5 translate-y-1 -rotate-9 rounded-[1.75rem] bg-linear-to-br from-[var(--primary)] to-[var(--button-bg,var(--primary))]"
              />
              <div
                className={`relative z-10 flex w-full -rotate-4 items-center justify-center overflow-hidden rounded-[1.75rem] border-2 border-[var(--public-accent-soft)] bg-linear-to-br from-white to-[var(--public-accent-tint)] shadow-[0_8px_22px_var(--public-accent-shadow)] ${
                  hasAboutPhoto
                    ? "aspect-square [&_img]:size-full [&_img]:object-cover [&_img]:mix-blend-multiply"
                    : hasAboutMedia ? "max-h-[500px]" : "aspect-4/3"
                }`}
              >
                {showAboutLogo ? (
                  <Image
                    src={aboutMediaUrl || clinicLogo}
                    alt={`Logo de ${professionalName}`}
                    unoptimized
                    width={1292}
                    height={1217}
                    sizes="(min-width: 768px) 210px, 55vw"
                    className="h-auto w-[62%] object-contain"
                  />
                ) : (
                  <MiniSiteMediaPlayer
                    slot="about"
                    mediaType={aboutMediaType}
                    mediaUrl={aboutMediaUrl}
                    posterUrl={aboutPosterUrl}
                    frames={aboutFrames}
                    fps={site?.aboutFps ?? 24}
                    playbackSpeed={site?.aboutPlaybackSpeed ?? 1}
                    loop={site?.aboutLoop ?? true}
                    autoplay={site?.aboutAutoplay ?? true}
                    waitForPreloader
                    playbackMode={site?.aboutPlaybackMode || "AUTOMATIC"}
                    playbackDirection={site?.aboutPlaybackDirection || "FORWARD"}
                    positioning={site?.aboutPositioning || "center"}
                    intrinsicWidth={aboutDimensions?.width}
                    intrinsicHeight={aboutDimensions?.height}
                    altText="Consultório e Espaço Terapêutico"
                    className={hasAboutPhoto ? "h-full" : undefined}
                  />
                )}
              </div>
            </div>

            {/* Conteúdo Biográfico */}
            <div id="sobre-content" className="w-full md:w-7/12 space-y-4">
              <div className="space-y-1">
                {sections.sobre.eyebrow && (
                  <span className="text-xs font-heading font-bold uppercase tracking-[0.2em] text-[var(--primary-text,var(--button-bg,var(--primary)))]">
                    {sections.sobre.eyebrow}
                  </span>
                )}
                <h2 data-reveal-title className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  {sections.sobre.title}
                </h2>
              </div>

              <p data-reveal-part className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {aboutText}
              </p>

              <div data-reveal-part className="pt-2 flex flex-wrap items-center gap-3">
                <Link href="/agendar" transitionTypes={["booking-forward"]}>
                  <span className="public-action inline-flex items-center gap-1.5 font-heading font-bold text-[var(--primary-text,var(--button-bg,var(--primary)))] hover:underline">
                    <span>{sections.sobre.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </div>
              <ul aria-label="Canais de contato" data-reveal-part className="flex flex-wrap gap-2">
                {contactLinks.map(({ label, href, external, icon }) => {
                  const iconClassName = "inline-flex size-11 items-center justify-center rounded-full border border-[var(--primary)]/25 bg-[var(--public-accent-soft)] text-[var(--primary-text,var(--primary))]";

                  return (
                    <li key={label}>
                      {href ? (
                        <a
                          href={href}
                          target={external ? "_blank" : undefined}
                          rel={external ? "noopener noreferrer" : undefined}
                          aria-label={label}
                          title={label}
                          className={`${iconClassName} transition-colors hover:bg-[var(--public-accent-tint)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]`}
                        >
                          {icon}
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          aria-label={`${label} indisponível`}
                          title={`${label} ainda não configurado`}
                          className={`${iconClassName} opacity-65`}
                        >
                          {icon}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 4. DIFERENCIAIS ================= */}
      {sections.diferenciais.isVisible && visibleDiferenciais.length > 0 && (
        <section id="diferenciais" className="py-16 px-4 bg-white scroll-mt-20">
          <div className="max-w-6xl mx-auto space-y-10">
            <div id="diferenciais-header" className="text-center space-y-2.5">
              {sections.diferenciais.eyebrow && (
                <span className="text-xs font-heading font-bold uppercase tracking-[0.25em] text-[var(--primary-text,var(--button-bg,var(--primary)))]">
                  — {sections.diferenciais.eyebrow} —
                </span>
              )}
              <h2 id="diferenciais-title" data-reveal-title className="font-heading text-2xl sm:text-4xl font-bold tracking-tight text-slate-900">
                {sections.diferenciais.title}
              </h2>
            </div>

            <DiferenciaisRail>
              {visibleDiferenciais.map((item, index) => {
                const portrait = item.mediaMode === "icon" ? null : getDiferencialPortrait(item, professionalName);

                return (
                  <div
                    key={item.id}
                    data-variant={index % 2 === 0 ? "orange" : "cream"}
                    className={`${diferenciaisStyles.card} isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border`}
                  >
                    <h3 data-reveal-title className="relative z-0 px-4 pt-5 text-center font-heading text-[clamp(1.4rem,4.8vw,1.85rem)] font-black uppercase leading-none tracking-tight [overflow-wrap:anywhere] lg:text-[1.45rem] xl:text-[1.7rem]">
                      {item.title}
                    </h3>
                    {portrait ? (
                      <div className="relative z-10 -mt-1.5 h-[clamp(14.5rem,56vw,17.5rem)] grow shrink-0 lg:h-64 lg:grow-0 xl:h-72">
                        <Image
                          src={portrait}
                          alt=""
                          fill
                          sizes="(min-width: 1280px) 270px, (min-width: 1024px) 24vw, (min-width: 640px) 46vw, 92vw"
                          className="object-contain object-bottom"
                        />
                      </div>
                    ) : (
                      <div className="flex min-h-24 grow items-center justify-center px-5 py-4" aria-hidden="true">
                        {isMarianaSite && !item.customIconUrl ? (
                          <Image
                            src={MARIANA_LOGO}
                            alt=""
                            width={104}
                            height={98}
                            className={diferenciaisStyles.brandLogo}
                          />
                        ) : (
                          <ThemeIcon
                            iconName={item.icon}
                            customIconUrl={item.customIconUrl}
                            className="size-8"
                            alt=""
                          />
                        )}
                      </div>
                    )}
                    {item.description && (
                      <p
                        data-reveal-part
                        className={`relative z-20 px-5 pb-5 text-xs font-extrabold uppercase leading-snug tracking-wide [overflow-wrap:anywhere] ${portrait ? `${diferenciaisStyles.caption} lg:grow` : "grow pt-3"}`}
                      >
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </DiferenciaisRail>
          </div>
        </section>
      )}

      {/* ================= 5. COMO FUNCIONA (Referência Visual) ================= */}
      {sections.comoFunciona.isVisible && (
        <section id="como-funciona" className="py-16 px-4 public-floral-background scroll-mt-20">
          <div className="max-w-6xl mx-auto">
            <div
              id="como-funciona-card"
              className="p-3.5 pt-7 sm:p-8 lg:p-10 rounded-3xl bg-white border border-[#EFE9DF] shadow-xs space-y-8"
            >
              <div id="como-funciona-header" className="text-center space-y-2">
                {sections.comoFunciona.eyebrow && (
                  <span
                    id="como-funciona-eyebrow"
                    className="text-xs font-heading font-bold uppercase tracking-[0.25em] text-[var(--primary-text,var(--button-bg,var(--primary)))]"
                  >
                    — {sections.comoFunciona.eyebrow} —
                  </span>
                )}
                <h2
                  id="como-funciona-title"
                  data-reveal-title
                  className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight"
                >
                  {sections.comoFunciona.title || DEFAULT_COMO_FUNCIONA_HEADER_FALLBACK.title}
                </h2>
                {(sections.comoFunciona.subtitle ?? DEFAULT_COMO_FUNCIONA_HEADER_FALLBACK.subtitle) && (
                  <p
                    id="como-funciona-subtitle"
                    data-reveal-part
                    className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed"
                  >
                    {sections.comoFunciona.subtitle ?? DEFAULT_COMO_FUNCIONA_HEADER_FALLBACK.subtitle}
                  </p>
                )}
              </div>

              <div id="como-funciona-steps" className="mx-auto grid max-w-xl grid-cols-1 gap-4 lg:max-w-none lg:grid-cols-3 lg:gap-5 lg:py-2">
                {comoFuncionaSteps.map((step, index) => (
                  <div
                    key={step.id || step.number || index}
                    data-step={step.number}
                    data-icon-trigger
                    className={`${atendimentosStyles.card} ${atendimentosStyles.stepCard} como-funciona-step flex min-w-0 flex-col gap-3 px-4 pb-5 pt-4 sm:px-5 sm:pb-6`}
                  >
                    <span className="grid size-8 place-items-center self-end rounded-full bg-[var(--public-accent-soft)] text-base font-black tabular-nums text-[var(--primary-text,var(--primary))] ring-1 ring-[var(--service-inset)]">
                      <span className="sr-only">Passo </span>{index + 1}
                    </span>
                    <div className="flex min-w-0 items-center gap-3">
                      <div aria-hidden="true" className="shrink-0 border-r border-[var(--service-line)] pr-3">
                        <ComoFuncionaStepIcon iconName={step.icon} stepIndex={index} className="size-8 sm:size-9" />
                      </div>
                      <h3 data-reveal-title className="min-w-0 font-heading text-base leading-tight font-black uppercase tracking-tight [overflow-wrap:anywhere] xl:text-lg">
                        {step.title}
                      </h3>
                    </div>
                    <p data-reveal-part className="text-sm leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                ))}
              </div>

              <div id="como-funciona-cta" className="text-center pt-2">
                <Link
                  href="/agendar"
                  transitionTypes={["booking-forward"]}
                  className="public-action max-sm:[--public-action-font-size:14px] inline-flex items-center justify-center gap-2 px-5 sm:px-8 py-3 min-h-[46px] rounded-2xl bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] hover:brightness-110 active:brightness-95 active:scale-[0.98] font-heading font-semibold shadow-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-white select-none"
                >
                  <span>{sections.comoFunciona.ctaLabel || "Iniciar Agendamento Online"}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================= 6. DEPOIMENTOS (Referência Visual & Ética) ================= */}
      {sections.depoimentos.isVisible && publishedTestimonials.length > 0 && (
        <section id="depoimentos" className="py-16 sm:py-20 px-4 bg-white">
          <div className="max-w-2xl mx-auto space-y-8 text-center">
            <div id="depoimentos-header" className="space-y-2">
              {sections.depoimentos.eyebrow && (
                <span className="text-xs font-heading font-bold uppercase tracking-[0.25em] text-[var(--primary-text,var(--button-bg,var(--primary)))]">
                  — {sections.depoimentos.eyebrow} —
                </span>
              )}
              <h2 id="depoimentos-title" data-reveal-title className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {sections.depoimentos.title}
              </h2>
            </div>

            <div id="depoimentos-carrossel" className="space-y-4">
              <TestimonialsCarousel>
                {publishedTestimonials.map((dep, index) => {
                  const starCount = Math.min(5, Math.max(1, Number(dep.rating) || 5));
                  return (
                    <figure key={dep.id || index} className="depoimento-card flex w-full min-w-0 flex-col justify-between gap-5 rounded-3xl border border-[var(--public-accent-border)] bg-linear-to-br from-white to-[var(--public-accent-soft)] p-5 text-left sm:p-8">
                      <div className="space-y-3">
                        <Quote className="size-7 text-[var(--primary-text,var(--primary))]" aria-hidden="true" />
                        <blockquote data-reveal-part className="font-heading text-base font-medium leading-relaxed text-[var(--public-accent-ink)] [overflow-wrap:anywhere] sm:text-lg">
                          {dep.quote}
                        </blockquote>
                      </div>
                      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--public-accent-border)] pt-4">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--public-accent-ink)] [overflow-wrap:anywhere]">{dep.author}</p>
                          {dep.roleLabel?.trim() && <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">{dep.roleLabel}</p>}
                        </div>
                        <span role="img" className="flex items-center gap-0.5 text-[var(--primary-text,var(--primary))]" aria-label={`${starCount} de 5 estrelas`}>
                          {Array.from({ length: starCount }, (_, i) => <Star key={i} className="size-3.5 fill-current" aria-hidden="true" />)}
                        </span>
                      </figcaption>
                    </figure>
                  );
                })}
              </TestimonialsCarousel>
              <p className="flex items-start justify-center gap-1.5 text-xs text-slate-600">
                <Lock className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                {publishedTestimonials.length === 1
                  ? "Depoimento publicado sob consentimento livre e esclarecido, em conformidade com o Código de Ética Profissional (CFP)."
                  : "Depoimentos publicados sob consentimento livre e esclarecido, em conformidade com o Código de Ética Profissional (CFP)."}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ================= 7. LOCALIZAÇÃO DO CONSULTÓRIO (Fase 4/5: Opcional e Configurável) ================= */}
      {shouldShowLocation && (
        <section id="localizacao" className="py-16 sm:py-20 px-4 public-floral-background border-t border-slate-200/60 scroll-mt-20">
          <div className="max-w-4xl mx-auto space-y-8">
            <div id="localizacao-header" className="text-center space-y-2">
              {sections.localizacao.eyebrow && (
                <span className="text-xs font-heading font-bold uppercase tracking-[0.25em] text-[var(--primary-text,var(--button-bg,var(--primary)))]">
                  — {sections.localizacao.eyebrow} —
                </span>
              )}
              <h2 data-reveal-title className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {sections.localizacao.title}
              </h2>
              {sections.localizacao.subtitle && (
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  {sections.localizacao.subtitle}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* Informações de Endereço e Contato */}
              <div id="localizacao-info" className="p-6 rounded-3xl bg-white border border-[#EFE9DF] shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div data-reveal-part className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                      <MapPin className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-xs sm:text-sm text-slate-900">
                        Endereço Oficial
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        {formattedAddress || site?.address || "Endereço sob consulta prévia para agendamentos presenciais."}
                      </p>
                    </div>
                  </div>

                  <div data-reveal-part className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                      <WhatsAppIcon className="h-5 w-5 text-[var(--primary)]" variant="monochrome" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-xs sm:text-sm text-slate-900">
                        Telefone & WhatsApp
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {site?.phone || site?.whatsappNumber || "(11) 99999-9999"}
                      </p>
                    </div>
                  </div>

                  <div data-reveal-part className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-xs sm:text-sm text-slate-900">
                        E-mail Institucional
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {site?.email || "contato@consultorio.com.br"}
                      </p>
                    </div>
                  </div>
                </div>

                {mapsDestinationUrl && (
                  <a
                    data-reveal-part
                    href={mapsDestinationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="public-action max-sm:[--public-action-font-size:14px] inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white hover:bg-[var(--primary)]/[0.04] text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] border border-[var(--primary)]/30 hover:border-[var(--primary)]/60 font-heading font-semibold shadow-2xs transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-current" />
                    <span>Como Chegar via Google Maps</span>
                  </a>
                )}
              </div>

              {/* Container de Mapa Interativo (Embed Seguro ou Card Informativo) */}
              <div id="localizacao-map" className="p-2 sm:p-3 rounded-3xl bg-white border border-[#EFE9DF] shadow-xs flex flex-col items-center justify-center text-center overflow-hidden min-h-[280px]">
                {mapsEmbedSrc ? (
                  <iframe
                    src={mapsEmbedSrc}
                    width="100%"
                    height="100%"
                    className="w-full h-full min-h-[260px] rounded-2xl border-0"
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                    title={`Mapa de localização - ${clinicName}`}
                  />
                ) : (
                  <div className="p-6 flex flex-col items-center justify-center text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                      <MapPin className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <h3 data-reveal-title className="font-heading font-bold text-xs sm:text-sm text-slate-800">
                        Mapa Interativo do Consultório
                      </h3>
                      <p data-reveal-part className="text-xs text-slate-600 max-w-xs leading-relaxed">
                        Próximo a transporte público, pontos de referência e fácil acesso.
                      </p>
                    </div>
                    {mapsDestinationUrl && (
                      <a
                        href={mapsDestinationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="public-action font-heading font-bold text-[var(--primary-text,var(--button-bg,var(--primary)))] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Abrir visualização no Google Maps</span>
                        <ArrowRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================= 8. FINAL CTA (Referência Visual: Banner Destaque) ================= */}
      {sections.chamadaFinal.isVisible && (
        <section id="cta-final" className="py-14 sm:py-16 px-4 bg-white">
          <div className="max-w-4xl mx-auto">
            <div
              id="cta-final-box"
              className="p-6 min-[375px]:p-7 sm:p-10 rounded-3xl shadow-xl flex flex-col md:flex-row items-center justify-between gap-5 md:gap-6 relative overflow-hidden bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)]"
            >
              {/* Brilho decorativo sutil */}
              <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full bg-white/10 blur-xl pointer-events-none" aria-hidden="true" />

              <div className="flex flex-col md:flex-row items-center gap-3.5 md:gap-4 text-center md:text-left relative z-10 w-full md:w-auto">
                <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 shadow-xs">
                  <Calendar className="h-6 w-6 md:h-7 md:w-7 text-white" />
                </div>
                <div className="space-y-1.5 md:space-y-1 max-w-full">
                  <h2 data-reveal-title className="font-heading text-lg min-[360px]:text-xl md:text-2xl font-extrabold text-white tracking-tight leading-snug">
                    {sections.chamadaFinal.mobileHeading === "Agende sua consulta!" ? (
                      <span className="md:hidden">Agende sua consulta!</span>
                    ) : (
                      <span className="md:hidden">{sections.chamadaFinal.mobileHeading}</span>
                    )}
                    {sections.chamadaFinal.heading === "Agende sua consulta agora" ? (
                      <span className="hidden md:inline">Agende sua consulta agora</span>
                    ) : (
                      <span className="hidden md:inline">{sections.chamadaFinal.heading}</span>
                    )}
                  </h2>
                  {(sections.chamadaFinal.mobileSubtitle || sections.chamadaFinal.subtitle) && (
                    <p data-reveal-part className="text-[13px] min-[360px]:text-sm text-white/95 md:text-white/90 leading-relaxed">
                      {sections.chamadaFinal.mobileSubtitle === "Bem-estar e independência emocional." ? (
                        <span className="md:hidden">Bem-estar e independência emocional.</span>
                      ) : (
                        <span className="md:hidden">{sections.chamadaFinal.mobileSubtitle}</span>
                      )}
                      {sections.chamadaFinal.subtitle === "Dê o primeiro passo para o seu bem-estar emocional." ? (
                        <span className="hidden md:inline">Dê o primeiro passo para o seu bem-estar emocional.</span>
                      ) : (
                        <span className="hidden md:inline">{sections.chamadaFinal.subtitle}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>

              <div data-reveal-part className="w-full md:w-auto flex justify-center md:justify-end shrink-0 relative z-10">
                <Link
                  href="/agendar"
                  transitionTypes={["booking-forward"]}
                  className="public-action flex w-full items-center justify-center gap-2 rounded-2xl border border-white bg-white text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] px-4 py-3.5 text-center font-heading font-bold tracking-tight shadow-md transition-all hover:bg-white/95 hover:shadow-lg active:scale-[0.98] sm:w-auto sm:px-6 lg:whitespace-nowrap"
                >
                  {sections.chamadaFinal.mobileCtaLabel === "Agenda agora pelo app!" ? (
                    <span className="md:hidden">Agenda agora pelo app!</span>
                  ) : (
                    <span className="md:hidden">{sections.chamadaFinal.mobileCtaLabel}</span>
                  )}
                  {sections.chamadaFinal.ctaLabel === "Agendar agora sua consulta pelo app" ? (
                    <span className="hidden md:inline">Agendar agora sua consulta pelo app</span>
                  ) : (
                    <span className="hidden md:inline">{sections.chamadaFinal.ctaLabel}</span>
                  )}
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}
      </main>

      {/* ================= 9. FOOTER ================= */}
      <footer id="contato" className="border-t border-[#EFE9DF] public-floral-background pt-14 pb-44 sm:py-14 px-4 text-xs text-slate-600">
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Dados do Consultório e Ética */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-5 text-center sm:text-left text-slate-600">
            <div className="space-y-1">
              <p data-reveal-title className="font-heading font-bold text-slate-800 text-sm">{clinicName}</p>
              <p className="text-xs text-slate-600">
                {professionalName}{crpCrm && ` • ${crpCrm}`}
              </p>
              {sections.rodape.showDescription && sections.rodape.description.trim() && (
                <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                  {sections.rodape.description.trim()}
                </p>
              )}
            </div>

            {(hasFooterPrivacyLink ||
              hasFooterTermsLink ||
              hasFooterLgpdLink ||
              hasFooterEthicsLink ||
              sections.rodape.showCookiePreferences) && (
              <div data-reveal-part className="flex flex-col items-center sm:items-end gap-1 text-xs font-medium">
                {(hasFooterPrivacyLink || hasFooterTermsLink || hasFooterLgpdLink) && (
                  <div className="flex flex-wrap justify-center sm:justify-end items-center gap-x-4 gap-y-1">
                    {hasFooterPrivacyLink && (
                      <Link href="/politica-de-privacidade" className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline">
                        Política de Privacidade
                      </Link>
                    )}
                    {hasFooterTermsLink && (
                      <Link href="/termos-de-uso" className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline">
                        Termos de Uso
                      </Link>
                    )}
                    {hasFooterLgpdLink && (
                      <Link href="/protecao-de-dados" className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline">
                        LGPD
                      </Link>
                    )}
                  </div>
                )}
                {(hasFooterEthicsLink || sections.rodape.showCookiePreferences) && (
                  <div className="flex flex-wrap justify-center sm:justify-end items-center gap-x-4 gap-y-1">
                    {hasFooterEthicsLink && (
                      <Link href="/etica-profissional" className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline">
                        Ética Profissional
                      </Link>
                    )}
                    {sections.rodape.showCookiePreferences && <CookiePreferencesTrigger />}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#EFE9DF] text-center space-y-1.5 text-xs text-slate-600">
            <p>{footerCopyrightText}</p>
            <p id="footer-developer-attribution" className="text-xs text-slate-600 leading-relaxed">
              {DEVELOPER_ATTRIBUTION.prefix}{" "}
              <a
                href={DEVELOPER_ATTRIBUTION.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-slate-700 underline decoration-slate-400/70 underline-offset-2 hover:text-[var(--primary)] hover:decoration-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50 focus-visible:rounded-xs transition-colors"
              >
                {DEVELOPER_ATTRIBUTION.brandName}
              </a>
            </p>
          </div>
        </div>
      </footer>

      {/* ================= CONTROLES FLUTUANTES (WHATSAPP + VOLTAR AO TOPO) ================= */}
      <MiniSiteFloatingControls
        whatsappUrl={whatsappUrl}
        showFloatingWhatsApp={Boolean(site?.showFloatingWhatsApp !== false && whatsappUrl)}
      />

      {/* ================= BANNER DE CONSENTIMENTO DE COOKIES ================= */}
      <CookieBanner />

      {/* ================= CONTROLADOR DE ANIMAÇÃO GSAP (SITE) ================= */}
      <MiniSiteMotionController legacyHeroEntrance={!useMarianaHero} />
    </div>
  );

  return <BookingPageTransition>{content}</BookingPageTransition>;
}

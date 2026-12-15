import type { Metadata } from "next";
import Script from "next/script";
import { Plus_Jakarta_Sans, Inter, Playfair_Display, Manrope } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { FeedbackProvider } from "@/components/ui/feedback-provider";
import { prisma } from "@/lib/prisma";
import { CHAMADA_FISIO, MARIANA_LOGO, MARIANA_PALETTE, publicBrandName, usesInheritedPalette } from "@/lib/mariana-brand";
import { resolveHeroBackgroundColor } from "@/lib/hero-background";
import { calculateContrastRatio, resolveAccessibleButtonBg } from "@/lib/theme-presets";
import "./globals.css";

const headingFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

const sansFont = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "900"],
});

const playfairFont = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
  style: ["normal", "italic"],
  weight: ["500", "600", "700"],
});

const manropeFont = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
  weight: ["500", "600", "700"],
});

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const site = await prisma.siteSettings.findUnique({ where: { id: "default" } });
    const clinicName = publicBrandName(site?.clinicName);
    return {
      title: clinicName && clinicName !== CHAMADA_FISIO ? `${clinicName} — ${CHAMADA_FISIO}` : "Chamada Fisio — Gestão de Consultórios",
      description:
        "Sistema completo e seguro para gestão de consultórios, agendamentos, prontuários eletrônicos e teleconsultas.",
      robots: { index: false, follow: true },
      icons: { icon: site?.faviconUrl || MARIANA_LOGO },
    };
  } catch {
    return {
      title: "Chamada Fisio — Gestão de Consultórios",
      description:
        "Sistema completo e seguro para gestão de consultórios, agendamentos, prontuários eletrônicos e teleconsultas.",
      robots: { index: false, follow: true },
      icons: { icon: MARIANA_LOGO },
    };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let site = null;
  try {
    site = await prisma.siteSettings.findUnique({ where: { id: "default" } });
  } catch {
    // Fail gracefully if DB connection is unavailable during build
  }

  // Reconhece a paleta integral gravada pelo setup herdado sem descartar uma paleta personalizada.
  const palette = usesInheritedPalette(site) ? MARIANA_PALETTE : site;
  const primary = palette?.primaryColor || palette?.buttonColor || MARIANA_PALETTE.primaryColor;
  const buttonBg = palette?.buttonColor || primary;
  const accessibleButtonBg = resolveAccessibleButtonBg(buttonBg, 4.6);
  const accessiblePrimaryText = resolveAccessibleButtonBg(primary, 8);
  const secondary = palette?.secondaryColor || MARIANA_PALETTE.secondaryColor;
  const accent = palette?.accentColor || MARIANA_PALETTE.accentColor;
  const bgColor = palette?.backgroundColor || MARIANA_PALETTE.backgroundColor;
  const textColor = palette?.textColor || MARIANA_PALETTE.textColor;

  // Cálculo automático de contraste acessível (WCAG AA >= 4.5:1)
  const primaryForeground = calculateContrastRatio("#ffffff", primary) >= 4.5 ? "#ffffff" : "#111111";
  const buttonForeground = "#ffffff";
  const darkAccentVivid = primary;
  const darkAccentSafe = resolveAccessibleButtonBg(darkAccentVivid, 4.6);

  const dynamicCss = `
    :root {
      --primary: ${primary};
      --primary-text: ${accessiblePrimaryText};
      --foreground: ${accessiblePrimaryText};
      --primary-tint: color-mix(in srgb, ${primary} 8%, white);
      --primary-foreground: ${primaryForeground};
      --secondary: ${secondary};
      --accent: ${accent};
      --button-bg: ${accessibleButtonBg};
      --button-fg: ${buttonForeground};
      --button-secondary-bg: #ffffff;
      --button-secondary-fg: ${accessiblePrimaryText};
      --button-outline-bg: #ffffff;
      --button-outline-fg: ${accessiblePrimaryText};
      --button-ghost-bg: transparent;
      --button-ghost-fg: ${accessiblePrimaryText};
      --ring: ${primary};
      --theme-bg: ${bgColor};
      --public-page-bg: ${resolveHeroBackgroundColor({ ...site, backgroundColor: bgColor })};
      --theme-text: ${textColor};
      --color-primary: ${primary};
      --color-primary-hover: ${accessibleButtonBg};
      --color-secondary: ${secondary};
      --color-accent: ${accent};
      --color-background: ${bgColor};
      --color-surface: #ffffff;
      --color-text: ${textColor};
      --color-text-muted: #737373;
      --color-border: #e5e5e5;
    }
    [data-theme="light"], .minisite-root {
      --foreground: ${accessiblePrimaryText};
    }
    .dark, [data-theme="dark"] {
      --foreground: #f5f5f5;
      --primary: ${darkAccentVivid};
      --primary-foreground: #ffffff;
      --button-bg: ${darkAccentSafe};
      --button-fg: #ffffff;
      --button-hover: ${darkAccentVivid};
      --button-secondary-bg: #242424;
      --button-secondary-fg: #f5f5f5;
      --button-outline-bg: #1e1e1e;
      --button-outline-fg: #f5f5f5;
      --button-ghost-bg: transparent;
      --button-ghost-fg: #d0d0d0;
      --dark-accent: ${darkAccentSafe};
      --dark-accent-vivid: ${darkAccentVivid};
      --ring: ${darkAccentVivid};
      --color-primary: ${darkAccentVivid};
      --color-primary-hover: ${darkAccentSafe};
      --color-secondary: #242424;
      --color-accent: #242424;
      --color-background: #0c0c0c;
      --color-surface: #202020;
      --color-elevated: #292929;
      --color-hover: #333333;
      --color-sidebar: #141414;
      --color-header: #141414;
      --color-input: #141414;
      --color-text: #f5f5f5;
      --color-text-secondary: #cccccc;
      --color-text-muted: #a6a6a6;
      --color-icons: #c0c0c0;
      --color-border: #2c2c2c;
    }
  `;

  return (
    <html
      lang="pt-BR"
      className={`${headingFont.variable} ${sansFont.variable} ${playfairFont.variable} ${manropeFont.variable}`}
      suppressHydrationWarning
    >
      <head>
        <style id="psi-theme-vars" dangerouslySetInnerHTML={{ __html: dynamicCss }} />
        <script
          id="psi-hero-anim-prep"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  if (window.location.pathname !== '/' && window.location.pathname !== '/site') return;
                  document.documentElement.setAttribute('data-home-preload', '');
                  if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    document.documentElement.classList.add('hero-anim-pending');
                    window.__psiHeroPendingTimer = setTimeout(function() {
                      document.documentElement.classList.remove('hero-anim-pending');
                    }, 1500);
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#F8F8F8] dark:bg-[#0C0C0C] text-[#171717] dark:text-[#F5F5F5] antialiased selection:bg-[var(--primary)] selection:text-white">
        <Script
          id="psi-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var path = window.location.pathname;
                  var isAuth = path.startsWith('/admin') || path.startsWith('/paciente');
                  if (isAuth) {
                    var isAdminPath = path.startsWith('/admin');
                    var saved = isAdminPath
                      ? (localStorage.getItem('psi_theme_admin') || localStorage.getItem('psi_theme'))
                      : localStorage.getItem('psi_theme_patient');
                    var isDark = saved === 'dark' || (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
                    if (isDark) {
                      document.documentElement.classList.add('dark');
                      document.documentElement.setAttribute('data-theme', 'dark');
                    } else {
                      document.documentElement.classList.remove('dark');
                      document.documentElement.setAttribute('data-theme', 'light');
                    }
                  } else {
                    document.documentElement.classList.remove('dark');
                    document.documentElement.setAttribute('data-theme', 'light');
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
        <ThemeProvider>
          <FeedbackProvider>{children}</FeedbackProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { THEME_PRESETS } from "@/lib/theme-presets";
import { MARIANA_PALETTE, MARIANA_SITE_DEFAULTS, MARIANA_THEME, usesInheritedPalette } from "@/lib/mariana-brand";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { cleanupReplacedSiteMediaAfterSave } from "@/lib/site-media-cleanup";

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor hexadecimal inválida");

const updateAppearanceSchema = z.object({
  scope: z.enum(["theme", "images", "all"]).optional().default("all"),
  logoUrl: z.string().nullable().optional(),
  logoHorizontalUrl: z.string().nullable().optional(),
  faviconUrl: z.string().nullable().optional(),
  abandonedUrls: z.array(z.string()).optional(),
  themeName: z.string().optional().default(MARIANA_THEME),
  primaryColor: hexColorSchema.optional(),
  secondaryColor: hexColorSchema.optional(),
  accentColor: hexColorSchema.optional(),
  buttonColor: hexColorSchema.optional(),
  backgroundColor: hexColorSchema.optional(),
  textColor: hexColorSchema.optional(),
});

export async function GET() {
  try {
    await requireAdmin();

    const site = await prisma.siteSettings.findUnique({
      where: { id: "default" },
    });

    const storedPalette = usesInheritedPalette(site) ? null : site;
    return NextResponse.json({
      logoUrl: site?.logoUrl || (site?.logoHorizontalUrl ? null : MARIANA_SITE_DEFAULTS.logoUrl),
      logoHorizontalUrl: site?.logoHorizontalUrl || (site?.logoUrl ? null : MARIANA_SITE_DEFAULTS.logoHorizontalUrl),
      faviconUrl: site?.faviconUrl || MARIANA_SITE_DEFAULTS.faviconUrl,
      themeName: storedPalette?.themeName || MARIANA_THEME,
      primaryColor: storedPalette?.primaryColor || MARIANA_PALETTE.primaryColor,
      secondaryColor: storedPalette?.secondaryColor || MARIANA_PALETTE.secondaryColor,
      accentColor: storedPalette?.accentColor || MARIANA_PALETTE.accentColor,
      buttonColor: storedPalette?.buttonColor || storedPalette?.primaryColor || MARIANA_PALETTE.buttonColor,
      backgroundColor: storedPalette?.backgroundColor || MARIANA_PALETTE.backgroundColor,
      textColor: storedPalette?.textColor || MARIANA_PALETTE.textColor,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao obter configurações de aparência:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const body = await req.json();
    const result = updateAppearanceSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Dados inválidos", details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const {
      scope,
      logoUrl,
      logoHorizontalUrl,
      faviconUrl,
      abandonedUrls,
      themeName,
      primaryColor,
      secondaryColor,
      accentColor,
      buttonColor,
      backgroundColor,
      textColor,
    } = result.data;
    const imageFields = { logoUrl, logoHorizontalUrl, faviconUrl };

    let previousBrandingUrls: string[] = [];
    if (scope === "images" || scope === "all") {
      const prevSite = await prisma.siteSettings.findUnique({
        where: { id: "default" },
        select: {
          logoUrl: true,
          logoHorizontalUrl: true,
          faviconUrl: true,
        },
      });
      if (prevSite) {
        previousBrandingUrls = [
          prevSite.logoUrl,
          prevSite.logoHorizontalUrl,
          prevSite.faviconUrl,
        ].filter((u): u is string => Boolean(u));
      }
    }

    if (scope === "images") {
      const updated = await prisma.siteSettings.upsert({
        where: { id: "default" },
        update: imageFields,
        create: {
          id: "default",
          ...MARIANA_SITE_DEFAULTS,
          logoUrl: logoUrl ?? null,
          logoHorizontalUrl: logoHorizontalUrl ?? null,
          faviconUrl: faviconUrl ?? null,
        },
      });

      const cleanup = await cleanupReplacedSiteMediaAfterSave({
        db: prisma,
        previousUrls: previousBrandingUrls,
        abandonedUrls,
        adminUserId: adminSession.userId,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        reason: "SUBSTITUICAO_IMAGENS_IDENTIDADE",
      }).catch((cleanErr) => {
        console.warn("Aviso não-crítico ao limpar imagens substituídas:", cleanErr);
        return null;
      });

      try {
        revalidatePath("/", "layout");
        revalidatePath("/");
        revalidatePath("/agendar");
      } catch (revalErr) {
        console.warn("Aviso ao revalidar caminhos de cache:", revalErr);
      }

      return NextResponse.json({
        success: true,
        message: "Imagens do sistema atualizadas com sucesso.",
        appearance: updated,
        cleanup,
      });
    }

    const fallbackPreset = THEME_PRESETS[MARIANA_THEME];
    let finalPrimary = primaryColor || fallbackPreset.primaryColor;
    let finalButton = buttonColor || finalPrimary;
    let finalSecondary = secondaryColor || fallbackPreset.secondaryColor;
    let finalAccent = accentColor || fallbackPreset.accentColor;
    let finalBg = backgroundColor || fallbackPreset.backgroundColor;
    let finalTxt = textColor || fallbackPreset.textColor;

    // Se o tema for um preset pré-definido, sincroniza os tokens oficiais autoritativos
    if (themeName && themeName !== "PERSONALIZADO" && THEME_PRESETS[themeName]) {
      const preset = THEME_PRESETS[themeName];
      finalPrimary = preset.primaryColor;
      finalButton = preset.buttonColor;
      finalSecondary = preset.secondaryColor;
      finalAccent = preset.accentColor;
      finalBg = preset.backgroundColor;
      finalTxt = preset.textColor;
    } else if (!primaryColor) {
      return NextResponse.json(
        { error: "Informe a cor primária para salvar o tema personalizado." },
        { status: 400 }
      );
    } else if (themeName === "PERSONALIZADO" && !buttonColor) {
      finalButton = finalPrimary;
    }

    const themeFields = {
      themeName,
      primaryColor: finalPrimary,
      secondaryColor: finalSecondary,
      accentColor: finalAccent,
      buttonColor: finalButton,
      backgroundColor: finalBg,
      textColor: finalTxt,
    };

    const updated =
      scope === "theme"
        ? await prisma.siteSettings.upsert({
            where: { id: "default" },
            update: themeFields,
            create: {
              id: "default",
              ...MARIANA_SITE_DEFAULTS,
              ...themeFields,
            },
          })
        : await prisma.siteSettings.upsert({
            where: { id: "default" },
            update: { ...imageFields, ...themeFields },
            create: {
              id: "default",
              ...MARIANA_SITE_DEFAULTS,
              logoUrl: logoUrl ?? null,
              logoHorizontalUrl: logoHorizontalUrl ?? null,
              faviconUrl: faviconUrl ?? null,
              ...themeFields,
            },
          });

    const cleanup =
      scope === "all"
        ? await cleanupReplacedSiteMediaAfterSave({
            db: prisma,
            previousUrls: previousBrandingUrls,
            abandonedUrls,
            adminUserId: adminSession.userId,
            ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
            reason: "SUBSTITUICAO_APARENCIA_COMPLETA",
          }).catch((cleanErr) => {
            console.warn("Aviso não-crítico ao limpar imagens substituídas:", cleanErr);
            return null;
          })
        : null;

    // Invalida o cache das páginas públicas para propagar as cores instantaneamente
    try {
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/agendar");
    } catch (revalErr) {
      console.warn("Aviso ao revalidar caminhos de cache:", revalErr);
    }

    return NextResponse.json({
      success: true,
      message: scope === "theme" ? "Tema atualizado com sucesso." : "Aparência atualizada com sucesso.",
      appearance: updated,
      cleanup,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao atualizar aparência:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { stat } from "node:fs/promises";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { normalizeWhatsAppNumber } from "@/lib/phone-utils";
import { BUILTIN_ICONS } from "@/lib/minisite-icons";
import { MARIANA_PROFILE_DEFAULTS, MARIANA_SITE_DEFAULTS, MARIANA_TITLE } from "@/lib/mariana-brand";
import { siteSectionsConfigSchema, parseSiteSectionsConfig, serviceCardMediaSchema, siteServiceOrderSchema } from "@/lib/site-sections";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import {
  cleanupReplacedSiteMediaAfterSave,
  extractSiteSettingsSlotUrls,
  resolveManagedSiteMediaUrl,
} from "@/lib/site-media-cleanup";

const siteSettingsSchema = z.object({
  clinicName: z.string().trim().min(2, "Nome do consultório deve ter pelo menos 2 caracteres.").optional(),
  tagline: z.string().optional(),
  heroTitle: z.string().trim().min(2).optional(),
  heroSubtitle: z.string().optional(),
  aboutText: z.string().optional(),
  primaryColor: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional().nullable(),
  whatsappNumber: z.string().optional().nullable(),
  email: z
    .string()
    .trim()
    .email("E-mail público de contato inválido.")
    .optional()
    .or(z.literal(""))
    .nullable(),
  instagram: z.string().optional().nullable(),
  // Site: Ícones do Hero, Localização, WhatsApp & Seções
  benefits: z
    .array(
      z.object({
        id: z.string(),
        icon: z.string(),
        customIconUrl: z.string().nullable().optional(),
        title: z.string(),
        subtitle: z.string().nullable().optional(),
        isVisible: z.boolean().default(true),
        order: z.number().default(1),
      })
    )
    .optional(),
  benefitsJson: z.string().optional(),
  sectionsConfig: siteSectionsConfigSchema.omit({ siteServiceOrder: true }).partial().optional(),
  siteServiceOrder: siteServiceOrderSchema.optional(),
  sectionsConfigJson: z.string().optional(),
  addressNumber: z.string().optional(),
  addressComplement: z.string().optional(),
  addressNeighborhood: z.string().optional(),
  addressCity: z.string().optional(),
  addressState: z.string().optional(),
  addressPostalCode: z.string().optional(),
  googleMapsUrl: z.string().optional(),
  googleMapsEmbedUrl: z.string().optional(),
  showLocation: z.boolean().optional(),
  whatsappDefaultMessage: z.string().optional(),
  showFloatingWhatsApp: z.boolean().optional(),
  // Professional Profile (identificação pública e bio do Site)
  displayName: z.string().optional().nullable(),
  professionalName: z.string().trim().min(2).optional(),
  professionalTitle: z.string().optional(),
  crpCrm: z.string().optional(),
  bio: z.string().optional(),
  abandonedUrls: z.array(z.string()).optional(),
}).superRefine((data, context) => {
  for (const [id, media] of Object.entries(data.sectionsConfig?.atendimentos?.cardMedia ?? {})) {
    if (media.icon && !BUILTIN_ICONS.some((icon) => icon.key === media.icon)) {
      context.addIssue({
        code: "custom",
        path: ["sectionsConfig", "atendimentos", "cardMedia", id, "icon"],
        message: "Escolha um ícone da biblioteca.",
      });
    }
  }
});

function formatInstagramHandle(instagram?: string | null): string | null {
  let clean = instagram ? instagram.trim() : "";
  if (clean.startsWith("@")) {
    clean = clean.substring(1);
  }
  return clean ? `@${clean}` : null;
}

async function portraitExists(url: string) {
  const media = resolveManagedSiteMediaUrl(url);
  const file = media && await stat(media.absPath).catch(() => null);
  return Boolean(file?.isFile());
}

const serviceCardUpdateSchema = z.object({
  serviceId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  media: serviceCardMediaSchema,
}).refine(({ media }) => !media.icon || BUILTIN_ICONS.some((icon) => icon.key === media.icon), {
  message: "Escolha um ícone da biblioteca.",
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const parsed = serviceCardUpdateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Mídia do serviço inválida." }, { status: 400 });
    }

    const { serviceId, media } = parsed.data;
    if (media.mediaMode === "photo" && media.portraitUrl && !await portraitExists(media.portraitUrl)) {
      return NextResponse.json({ error: "A foto selecionada não está mais disponível. Envie a foto novamente." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (db) => {
      const service = await db.service.findUnique({ where: { id: serviceId }, select: { id: true } });
      if (!service) return null;
      const site = await db.siteSettings.findUnique({ where: { id: "default" }, select: { sectionsConfigJson: true } });
      const config = parseSiteSectionsConfig(site?.sectionsConfigJson);
      const oldPortrait = config.atendimentos.cardMedia[serviceId]?.portraitUrl;
      const sectionsConfigJson = JSON.stringify({
        ...config,
        atendimentos: {
          ...config.atendimentos,
          cardMedia: { ...config.atendimentos.cardMedia, [serviceId]: media },
        },
      });
      await db.siteSettings.upsert({
        where: { id: "default" },
        update: { sectionsConfigJson },
        create: { id: "default", ...MARIANA_SITE_DEFAULTS, sectionsConfigJson },
      });
      await db.auditLog.create({
        data: {
          userId: admin.userId,
          userRole: admin.role,
          action: "UPDATE_SERVICE_CARD_MEDIA",
          resource: "Service",
          resourceId: serviceId,
        },
      });
      return { oldPortrait };
    }, { isolationLevel: "Serializable" });

    if (!result) return NextResponse.json({ error: "Serviço não encontrado." }, { status: 404 });

    if (result.oldPortrait && result.oldPortrait !== media.portraitUrl) {
      await cleanupReplacedSiteMediaAfterSave({
        db: prisma,
        previousUrls: [result.oldPortrait],
        adminUserId: admin.userId,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        reason: "SUBSTITUICAO_FOTO_SERVICO",
      }).catch((error) => console.warn("Erro ao limpar foto anterior do serviço:", error));
    }

    revalidatePath("/");
    revalidatePath("/site");
    revalidatePath("/agendar");
    revalidatePath("/admin/minisite");
    return NextResponse.json({ media });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") {
      return NextResponse.json({ error: "Houve outra atualização no site. Tente salvar novamente." }, { status: 409 });
    }
    console.error("Erro ao publicar mídia do serviço:", error);
    return NextResponse.json({ error: "Não foi possível publicar a mídia do serviço." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const body = await req.json();
    const result = siteSettingsSchema.safeParse(body);

    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const fieldPath = firstIssue?.path?.length ? firstIssue.path.join(".") : "";
      const friendlyError = firstIssue?.message
        ? fieldPath
          ? `Dados inválidos (${fieldPath}): ${firstIssue.message}`
          : `Dados inválidos: ${firstIssue.message}`
        : "Dados inválidos";
      return NextResponse.json(
        { error: friendlyError, details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = result.data;

    const previousSite = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: {
        benefitsJson: true,
        sectionsConfigJson: true,
      },
    });
    const previousIconUrls = previousSite
      ? extractSiteSettingsSlotUrls({
          benefitsJson: previousSite.benefitsJson,
          sectionsConfigJson: previousSite.sectionsConfigJson,
        })
      : [];

    const computedBenefitsJson = data.benefits
      ? JSON.stringify(data.benefits)
      : data.benefitsJson !== undefined
      ? data.benefitsJson
      : undefined;

    // Se sectionsConfig fornecido parcialmente, faz merge com o existente no banco (ou padrão)
    const currentConfig = parseSiteSectionsConfig(previousSite?.sectionsConfigJson);
    const updatedSectionsConfig =
      data.sectionsConfig || data.sectionsConfigJson !== undefined || data.siteServiceOrder !== undefined
        ? {
            ...(data.sectionsConfigJson !== undefined && !data.sectionsConfig
              ? parseSiteSectionsConfig(data.sectionsConfigJson)
              : currentConfig),
            ...data.sectionsConfig,
            siteServiceOrder: data.siteServiceOrder ?? currentConfig.siteServiceOrder,
          }
        : undefined;
    const computedSectionsConfigJson = updatedSectionsConfig ? JSON.stringify(updatedSectionsConfig) : undefined;

    const currentPortraits = new Set([
      ...currentConfig.diferenciais.items.map((item) => item.portraitUrl),
      ...Object.values(currentConfig.atendimentos.cardMedia).map((item) => item.portraitUrl),
    ]);
    const nextPortraits = [
      ...(updatedSectionsConfig?.diferenciais.items ?? []),
      ...Object.values(updatedSectionsConfig?.atendimentos.cardMedia ?? {}),
    ];
    for (const { portraitUrl } of nextPortraits) {
      if (portraitUrl && !currentPortraits.has(portraitUrl)) {
        if (!await portraitExists(portraitUrl)) {
          return NextResponse.json({ error: "Uma foto selecionada não está mais disponível. Envie a foto novamente." }, { status: 400 });
        }
      }
    }

    const normalizedWhatsApp =
      data.whatsappNumber !== undefined
        ? normalizeWhatsAppNumber(data.whatsappNumber) || null
        : undefined;
    const formattedInstagram =
      data.instagram !== undefined ? formatInstagramHandle(data.instagram) : undefined;
    const normalizedPhone =
      data.phone !== undefined ? (data.phone || "").trim() || null : undefined;
    const normalizedEmail =
      data.email !== undefined ? (data.email || "").trim() || null : undefined;
    const normalizedDisplayName =
      data.displayName !== undefined ? (data.displayName || "").trim() || null : undefined;

    const [updatedSite, updatedProfile] = await prisma.$transaction([
      prisma.siteSettings.upsert({
        where: { id: "default" },
        update: {
          ...(data.clinicName !== undefined ? { clinicName: data.clinicName.trim() } : {}),
          ...(data.tagline !== undefined ? { tagline: data.tagline.trim() } : {}),
          ...(data.heroTitle !== undefined ? { heroTitle: data.heroTitle } : {}),
          ...(data.heroSubtitle !== undefined ? { heroSubtitle: data.heroSubtitle } : {}),
          ...(data.aboutText !== undefined ? { aboutText: data.aboutText } : {}),
          ...(data.primaryColor !== undefined ? { primaryColor: data.primaryColor } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.addressNumber !== undefined ? { addressNumber: data.addressNumber } : {}),
          ...(data.addressComplement !== undefined ? { addressComplement: data.addressComplement } : {}),
          ...(data.addressNeighborhood !== undefined ? { addressNeighborhood: data.addressNeighborhood } : {}),
          ...(data.addressCity !== undefined ? { addressCity: data.addressCity } : {}),
          ...(data.addressState !== undefined ? { addressState: data.addressState } : {}),
          ...(data.addressPostalCode !== undefined ? { addressPostalCode: data.addressPostalCode } : {}),
          ...(data.googleMapsUrl !== undefined ? { googleMapsUrl: data.googleMapsUrl } : {}),
          ...(data.googleMapsEmbedUrl !== undefined ? { googleMapsEmbedUrl: data.googleMapsEmbedUrl } : {}),
          ...(data.showLocation !== undefined ? { showLocation: data.showLocation } : {}),
          ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
          ...(normalizedWhatsApp !== undefined ? { whatsappNumber: normalizedWhatsApp } : {}),
          ...(data.whatsappDefaultMessage !== undefined
            ? { whatsappDefaultMessage: data.whatsappDefaultMessage }
            : {}),
          ...(data.showFloatingWhatsApp !== undefined
            ? { showFloatingWhatsApp: data.showFloatingWhatsApp }
            : {}),
          ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
          ...(formattedInstagram !== undefined ? { instagram: formattedInstagram } : {}),
          ...(computedBenefitsJson !== undefined ? { benefitsJson: computedBenefitsJson } : {}),
          ...(computedSectionsConfigJson !== undefined
            ? { sectionsConfigJson: computedSectionsConfigJson }
            : {}),
        },
        create: {
          ...MARIANA_SITE_DEFAULTS,
          id: "default",
          clinicName: data.clinicName || MARIANA_SITE_DEFAULTS.clinicName,
          tagline: data.tagline ?? MARIANA_SITE_DEFAULTS.tagline,
          heroTitle: data.heroTitle || MARIANA_SITE_DEFAULTS.heroTitle,
          heroSubtitle: data.heroSubtitle ?? MARIANA_SITE_DEFAULTS.heroSubtitle,
          aboutText: data.aboutText ?? MARIANA_SITE_DEFAULTS.aboutText,
          primaryColor: data.primaryColor || MARIANA_SITE_DEFAULTS.primaryColor,
          address: data.address || "",
          addressNumber: data.addressNumber || "",
          addressComplement: data.addressComplement || "",
          addressNeighborhood: data.addressNeighborhood || "",
          addressCity: data.addressCity || "",
          addressState: data.addressState || "",
          addressPostalCode: data.addressPostalCode || "",
          googleMapsUrl: data.googleMapsUrl || "",
          googleMapsEmbedUrl: data.googleMapsEmbedUrl || "",
          showLocation: data.showLocation ?? true,
          phone: normalizedPhone || null,
          whatsappNumber: normalizedWhatsApp || null,
          whatsappDefaultMessage: data.whatsappDefaultMessage || "",
          showFloatingWhatsApp: data.showFloatingWhatsApp ?? true,
          email: normalizedEmail || null,
          instagram: formattedInstagram || null,
          benefitsJson: computedBenefitsJson ?? MARIANA_SITE_DEFAULTS.benefitsJson,
          sectionsConfigJson: computedSectionsConfigJson || null,
        },
      }),

      prisma.professionalProfile.upsert({
        where: { id: "default" },
        update: {
          ...(normalizedDisplayName !== undefined ? { displayName: normalizedDisplayName } : {}),
          ...(data.professionalName !== undefined ? { fullName: data.professionalName } : {}),
          ...(data.professionalTitle !== undefined ? { title: data.professionalTitle.trim() } : {}),
          ...(data.crpCrm !== undefined ? { crpCrm: data.crpCrm.trim() } : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
        },
        create: {
          ...MARIANA_PROFILE_DEFAULTS,
          id: "default",
          fullName: data.professionalName || MARIANA_PROFILE_DEFAULTS.fullName,
          displayName: normalizedDisplayName ?? null,
          title: (data.professionalTitle || "").trim() || MARIANA_TITLE,
          crpCrm: (data.crpCrm || "").trim(),
          bio: data.bio ?? MARIANA_PROFILE_DEFAULTS.bio,
        },
      }),
      ...(data.professionalName !== undefined || data.crpCrm !== undefined
        ? [prisma.adminAccount.update({
            where: { id: adminSession.userId },
            data: {
              ...(data.professionalName !== undefined ? { name: data.professionalName } : {}),
              ...(data.crpCrm !== undefined ? { crpCrm: data.crpCrm.trim() } : {}),
            },
          })]
        : []),
      prisma.auditLog.create({
        data: {
          userId: adminSession.userId,
          userRole: adminSession.role,
          action: "UPDATE_PUBLIC_SITE_SETTINGS",
          resource: "SiteSettings",
          resourceId: "default",
        },
      }),
    ]);

    const cleanup = await cleanupReplacedSiteMediaAfterSave({
      db: prisma,
      previousUrls: previousIconUrls,
      abandonedUrls: data.abandonedUrls,
      adminUserId: adminSession.userId,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      reason: "SUBSTITUICAO_ICONES_E_SECOES_SITE",
    }).catch((cleanErr) => {
      console.warn("Aviso não-crítico ao limpar ícones substituídos:", cleanErr);
      return null;
    });

    try {
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/site");
      revalidatePath("/agendar");
      revalidatePath("/login");
      revalidatePath("/cadastro");
      revalidatePath("/recuperar-senha");
      revalidatePath("/admin/minisite");
    } catch {
      // Silencioso em execuções de teste fora do servidor Next
    }

    return NextResponse.json({
      success: true,
      site: updatedSite,
      profile: updatedProfile,
      sectionsConfig: parseSiteSectionsConfig(updatedSite.sectionsConfigJson),
      cleanup,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro ao atualizar configurações do site:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

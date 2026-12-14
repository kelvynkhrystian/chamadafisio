import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";
import { createEncryptedPrismaClient, isEncryptedDbString } from "../src/lib/db-encryption.ts";
import {
  MARIANA_PALETTE,
  MARIANA_PROFILE_DEFAULTS,
  MARIANA_SITE_DEFAULTS,
  MARIANA_THEME,
  publicBrandName,
  usesInheritedPalette,
} from "../src/lib/mariana-brand.ts";

if (existsSync(".env")) loadEnvFile(".env");

const connection = new PrismaClient();
const prisma = createEncryptedPrismaClient(connection);
const action = "INITIALIZE_CHAMADA_FISIO_BRANDING";
const singleton = { id: "default" };

function isMissingOrInherited(value, ...inherited) {
  return !value?.trim() || inherited.includes(value.trim());
}

function siteUpdates(site) {
  const updates = {};
  if (!publicBrandName(site.clinicName)) updates.clinicName = MARIANA_SITE_DEFAULTS.clinicName;
  if (usesInheritedPalette(site)) Object.assign(updates, MARIANA_PALETTE, { themeName: MARIANA_THEME });
  if (isMissingOrInherited(site.tagline, "Cuidado humanizado e escuta qualificada para o seu bem-estar.", "Atendimento ético, acolhedor e humanizado.")) {
    updates.tagline = MARIANA_SITE_DEFAULTS.tagline;
  }
  if (isMissingOrInherited(site.heroTitle, "Sua jornada de acolhimento e cuidado começa aqui", "Cuidando da sua saúde mental com excelência", "Atendimento Psicológico e Psiquiátrico Especializado")) {
    updates.heroTitle = MARIANA_SITE_DEFAULTS.heroTitle;
  }
  if (isMissingOrInherited(site.heroSubtitle, "Agende sua sessão presencial ou online com praticidade, comodidade e sigilo profissional.", "Agende sua consulta presencial ou online com praticidade e total sigilo.", "Subtítulo do Hero Original")) {
    updates.heroSubtitle = MARIANA_SITE_DEFAULTS.heroSubtitle;
  }
  if (isMissingOrInherited(site.aboutText, "Nosso consultório oferece um espaço acolhedor, seguro e confidencial para o cuidado da sua saúde emocional.")) {
    updates.aboutText = MARIANA_SITE_DEFAULTS.aboutText;
  }
  if (!site.logoUrl && !site.logoHorizontalUrl) {
    updates.logoUrl = MARIANA_SITE_DEFAULTS.logoUrl;
    updates.logoHorizontalUrl = MARIANA_SITE_DEFAULTS.logoHorizontalUrl;
  }
  if (!site.faviconUrl) updates.faviconUrl = site.logoUrl || MARIANA_SITE_DEFAULTS.faviconUrl;
  if (site.heroMediaType === "IMAGE" && !site.heroMediaUrl && !site.heroPosterUrl && !site.heroFramesJson &&
      site.heroMobileMediaType === "IMAGE" && !site.heroMobileMediaUrl && !site.heroMobilePosterUrl && !site.heroMobileFramesJson) {
    updates.heroMediaUrl = MARIANA_SITE_DEFAULTS.heroMediaUrl;
    updates.heroMobileMediaUrl = MARIANA_SITE_DEFAULTS.heroMobileMediaUrl;
  }
  if (site.aboutMediaType === "IMAGE" && !site.aboutMediaUrl && !site.aboutPosterUrl && !site.aboutFramesJson) {
    updates.aboutMediaUrl = MARIANA_SITE_DEFAULTS.aboutMediaUrl;
  }
  if (!site.benefitsJson) updates.benefitsJson = MARIANA_SITE_DEFAULTS.benefitsJson;
  return updates;
}

function profileUpdates(profile, fullName) {
  const updates = {};
  if (!publicBrandName(profile.fullName)) updates.fullName = fullName;
  if (!publicBrandName(profile.displayName)) {
    updates.displayName = publicBrandName(profile.fullName) || fullName;
  }
  if (isMissingOrInherited(profile.title, "Psicólogo(a) Clínico(a)", "Psicólogo(a)")) {
    updates.title = MARIANA_PROFILE_DEFAULTS.title;
  }
  if (isMissingOrInherited(profile.bio, "Atendimento clínico acolhedor, ético e baseado em evidências.")) {
    updates.bio = MARIANA_PROFILE_DEFAULTS.bio;
  }
  return updates;
}

try {
  const updated = await prisma.$transaction(async (tx) => {
    const admin = await tx.adminAccount.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
    if (!admin || await tx.auditLog.findFirst({ where: { action }, select: { id: true } })) return false;

    const site = await tx.siteSettings.findUnique({ where: singleton });
    const profile = await tx.professionalProfile.findUnique({ where: singleton });
    if ([admin.name, site?.clinicName, profile?.fullName].some(isEncryptedDbString)) {
      throw new Error("Não foi possível ler a identidade atual. Confira a chave de criptografia desta instalação.");
    }
    const fullName = publicBrandName(profile?.fullName) || publicBrandName(admin.name) || MARIANA_PROFILE_DEFAULTS.fullName;

    if (site) {
      const data = siteUpdates(site);
      if (Object.keys(data).length > 0) await tx.siteSettings.update({ where: singleton, data });
    } else {
      await tx.siteSettings.create({ data: { ...MARIANA_SITE_DEFAULTS, ...singleton } });
    }

    if (profile) {
      const data = profileUpdates(profile, fullName);
      if (Object.keys(data).length > 0) await tx.professionalProfile.update({ where: singleton, data });
    } else {
      await tx.professionalProfile.create({ data: { ...MARIANA_PROFILE_DEFAULTS, ...singleton, fullName, displayName: fullName } });
    }

    if (!publicBrandName(admin.name)) {
      await tx.adminAccount.update({ where: { id: admin.id }, data: { name: fullName } });
    }

    await tx.auditLog.create({ data: { userId: admin.id, userRole: "ADMIN", action, resource: "SiteSettings", resourceId: singleton.id } });
    return true;
  }, { isolationLevel: "Serializable" });
  console.log(updated ? "Identidade padrão do Chamada Fisio sincronizada." : "Identidade do Chamada Fisio já atualizada ou aguardando instalação.");
} finally {
  await connection.$disconnect();
}

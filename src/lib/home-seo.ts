import { prisma } from "./prisma";
import { resolvePublicOrigin } from "./public-origin";
import { publicBrandName } from "./mariana-brand";

export function getHomeCanonicalUrl(): URL | null {
  const url = new URL("/", resolvePublicOrigin());
  const host = url.hostname;
  return host.includes(".") && !/^[\d.]+$/.test(host) && !host.endsWith(".localhost") ? url : null;
}

function normalizeSeoText(value?: string | null): string {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

export function buildHomeSeo(
  site: { clinicName: string; showLocation: boolean; address: string | null; addressCity: string | null } | null,
  profile: { title: string } | null
) {
  const url = getHomeCanonicalUrl();
  const name = normalizeSeoText(publicBrandName(site?.clinicName));
  const specialty = normalizeSeoText(profile?.title);
  if (!url || !name || !specialty) return null;

  const city = site?.showLocation && site.address?.trim() ? normalizeSeoText(site.addressCity) : "";
  const specialtyAndLocation = city ? `${specialty} em ${city}` : specialty;

  return {
    url,
    name,
    title: `${name} | ${specialty}`,
    description: `${name}. ${specialtyAndLocation}. Conheça os atendimentos e veja como agendar uma consulta.`,
  };
}

export async function getPublishedHomeSeo() {
  try {
    const [site, profile] = await Promise.all([
      prisma.siteSettings.findUnique({
        where: { id: "default" },
        select: { clinicName: true, showLocation: true, address: true, addressCity: true },
      }),
      prisma.professionalProfile.findUnique({ where: { id: "default" }, select: { title: true } }),
    ]);
    return buildHomeSeo(site, profile);
  } catch (error) {
    console.error("Não foi possível carregar o SEO da página inicial.", error);
    return null;
  }
}

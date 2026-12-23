import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildWhatsAppChatUrl, formatFullAddress, getGoogleMapsDestinationUrl } from "@/lib/minisite-helpers";
import { prisma } from "@/lib/prisma";
import { getServicePortraits, orderSiteServices, parseSiteSectionsConfig } from "@/lib/site-sections";
import { MARIANA_ABOUT, MARIANA_HEADER_LOGO, MARIANA_LOGO, MARIANA_NAME, MARIANA_PORTRAIT, MARIANA_SUBTITLE, MARIANA_TITLE, publicBrandName } from "@/lib/mariana-brand";

const pageFile = path.join(process.cwd(), "src", "app", "site2", "index.html");

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function imageUrl(value?: string | null) {
  const url = value?.trim();
  if (!url || /\.(mp4|webm|mov|avi)([?#]|$)/i.test(url)) return undefined;
  if (/^\/(?!\/)[^\\\r\n]*$/.test(url) || /^https:\/\//i.test(url)) return url;
  return undefined;
}

export async function GET() {
  const [template, site, profile, activeServices] = await Promise.all([
    readFile(pageFile, "utf8"),
    prisma.siteSettings.findUnique({ where: { id: "default" } }),
    prisma.professionalProfile.findUnique({ where: { id: "default" } }),
    prisma.service.findMany({ where: { isActive: true }, orderBy: { priceCents: "asc" } }),
  ]);

  const name = publicBrandName(profile?.displayName) || publicBrandName(profile?.fullName) || MARIANA_NAME;
  const brand = publicBrandName(site?.clinicName) || name;
  const title = publicBrandName(profile?.title) || MARIANA_TITLE;
  const intro = publicBrandName(site?.heroSubtitle) || MARIANA_SUBTITLE;
  const bio = publicBrandName(profile?.bio) || publicBrandName(site?.aboutText) || MARIANA_ABOUT;
  const credentials = [title, profile?.crpCrm?.trim()].filter(Boolean).join(" · ");
  const logo = imageUrl(site?.logoUrl) || MARIANA_HEADER_LOGO;
  const favicon = imageUrl(site?.faviconUrl);
  const portrait = imageUrl(site?.heroPosterUrl)
    || imageUrl(site?.heroMediaType === "IMAGE" ? site.heroMediaUrl : undefined)
    || imageUrl(profile?.avatarUrl)
    || MARIANA_PORTRAIT;
  const aboutPhoto = site?.aboutMediaUrl === MARIANA_LOGO ? portrait : imageUrl(site?.aboutMediaType === "IMAGE" ? site.aboutMediaUrl : site?.aboutPosterUrl) || portrait;
  const sections = parseSiteSectionsConfig(site?.sectionsConfigJson);
  const services = sections.atendimentos.isVisible ? orderSiteServices(activeServices, sections.siteServiceOrder) : [];
  const servicePhotos = getServicePortraits(sections.diferenciais.items, name).map((photo) => photo?.includes("/helena-cardoso/") ? null : photo);
  const cards = services.map((service, index) => {
    const configured = sections.atendimentos.cardMedia[service.id];
    const photo = configured?.mediaMode === "icon"
      ? undefined
      : imageUrl(configured?.portraitUrl || servicePhotos[index % servicePhotos.length]);
    const url = `/agendar?serviceId=${encodeURIComponent(service.id)}`;
    return `<article class="card reveal" id="servico-${index}">
      ${photo ? `<div class="card__img ph"><img src="${escapeHtml(photo)}" alt="" loading="lazy"></div>` : ""}
      <div class="card__body">
        <h3><a class="card__link" href="${url}">${escapeHtml(service.name)}</a></h3>
        ${service.description ? `<p>${escapeHtml(service.description)}</p>` : ""}
        <a class="card__cta btn btn--ghost btn--sm" href="${url}">Ver horários →</a>
      </div>
    </article>`;
  }).join("\n");
  const steps = sections.comoFunciona.isVisible ? sections.comoFunciona.steps : [];
  const testimonials = sections.depoimentos.isVisible
    ? sections.depoimentos.items.filter((item) => item.isVisible && item.consentConfirmed && item.quote.trim())
    : [];
  const whatsapp = buildWhatsAppChatUrl(site?.whatsappNumber || site?.phone, site?.whatsappDefaultMessage, name);
  const address = site?.showLocation === false ? "" : formatFullAddress(site);
  const maps = address ? getGoogleMapsDestinationUrl(site) : null;

  const values: Record<string, string> = {
    brand: escapeHtml(brand),
    name: escapeHtml(name),
    title: escapeHtml(title),
    intro: escapeHtml(intro),
    bio: escapeHtml(bio),
    portrait: escapeHtml(portrait),
    aboutPhoto: escapeHtml(aboutPhoto),
    credentials: escapeHtml(credentials),
    favicon: favicon ? `<link rel="icon" href="${escapeHtml(favicon)}">` : "",
    logo: logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(brand)}">` : escapeHtml(brand),
    whatsapp: whatsapp ? `<a class="link" href="${escapeHtml(whatsapp)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : "",
    address: address ? `<p class="lead">${escapeHtml(address)}</p>` : "",
    directions: maps?.startsWith("https://") ? `<a class="link" href="${escapeHtml(maps)}" target="_blank" rel="noopener noreferrer">Como chegar</a>` : "",
    servicesNav: services.length ? `<li class="has-sub"><a href="#especialidades">Atendimentos</a>
      <div class="submenu"><ul class="submenu__box">${services.map((service, index) => `<li><a href="#servico-${index}">${escapeHtml(service.name)}</a></li>`).join("")}</ul></div></li>` : "",
    stepsNav: steps.length ? '<li><a href="#como-funciona">Como funciona</a></li>' : "",
    services: cards ? `<section class="section" id="especialidades" aria-labelledby="esp-titulo">
      <span class="ghost" aria-hidden="true" data-speed="-.14" data-axis="x">cuidado</span>
      <div class="wrap"><div class="section__head reveal"><h2 id="esp-titulo" class="split">Atendimentos</h2></div>
      <div class="cards">${cards}</div></div>
    </section>` : "",
    steps: steps.length ? `<section class="section section--sand" id="como-funciona" aria-labelledby="como-titulo">
      <div class="wrap"><div class="section__head section__head--center reveal">
        <h2 id="como-titulo" class="split">Como funciona</h2></div>
        <ol class="steps">${steps.map((step, index) => `<li class="step reveal">
          <span class="step__n">${String(index + 1).padStart(2, "0")}</span>
          <h3>${escapeHtml(step.title)}</h3><p>${escapeHtml(step.description)}</p>
        </li>`).join("")}</ol></div>
    </section>` : "",
    testimonials: testimonials.length ? `<section class="section" id="depoimentos" aria-labelledby="dep-titulo">
      <div class="wrap"><div class="section__head reveal"><h2 id="dep-titulo" class="split">Depoimentos</h2></div>
        <div class="site2-testimonials">${testimonials.map((item) => `<figure class="reveal">
          <blockquote>${escapeHtml(item.quote)}</blockquote><figcaption>${escapeHtml(item.author)}</figcaption>
        </figure>`).join("")}</div></div>
    </section>` : "",
  };

  return new Response(template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? ""), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": [
        "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox",
        "default-src 'none'", "base-uri 'none'", "form-action 'none'",
        "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:", "img-src 'self' data: https:",
      ].join("; "),
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

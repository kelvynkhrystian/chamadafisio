"use client";

import React from "react";
import Link from "next/link";
import { CookieBanner } from "@/components/cookie-consent/cookie-banner";
import { CookiePreferencesTrigger } from "@/components/cookie-consent/cookie-preferences-trigger";
import { CHAMADA_FISIO, publicBrandName } from "@/lib/mariana-brand";
import {
  DEFAULT_SITE_SECTIONS_CONFIG,
  DEVELOPER_ATTRIBUTION,
  SiteSectionsConfig,
} from "@/lib/site-sections";

interface SiteFooterProps {
  clinicName?: string | null;
  professionalName?: string | null;
  crpCrm?: string | null;
  rodapeConfig?: SiteSectionsConfig["rodape"] | null;
  publishedLegalPageIds?: string[] | null;
  extraMobileBottomPadding?: boolean;
  includeCookieBanner?: boolean;
}

const DEFAULT_PUBLISHED_LEGAL_IDS = ["privacy", "terms", "lgpd", "ethics"];

export function SiteFooter({
  clinicName,
  professionalName,
  crpCrm,
  rodapeConfig,
  publishedLegalPageIds,
  extraMobileBottomPadding = false,
  includeCookieBanner = true,
}: SiteFooterProps) {
  const rodape = rodapeConfig || DEFAULT_SITE_SECTIONS_CONFIG.rodape;
  const publishedSet = new Set(
    Array.isArray(publishedLegalPageIds) ? publishedLegalPageIds : DEFAULT_PUBLISHED_LEGAL_IDS
  );

  const resolvedClinicName = publicBrandName(clinicName) || CHAMADA_FISIO;
  const resolvedProfessionalName = publicBrandName(professionalName) || "";
  const resolvedCrpCrm = crpCrm || "";

  const hasFooterPrivacyLink = publishedSet.has("privacy") && rodape.showPrivacyLink;
  const hasFooterTermsLink = publishedSet.has("terms") && rodape.showTermsLink;
  const hasFooterLgpdLink = publishedSet.has("lgpd") && rodape.showLgpdLink;
  const hasFooterEthicsLink = publishedSet.has("ethics") && rodape.showEthicsLink;

  const footerCopyrightText =
    rodape.copyrightText?.trim() ||
    `© ${new Date().getFullYear()} ${resolvedClinicName}. Todos os direitos reservados.`;

  return (
    <>
      <footer
        id="contato"
        className={`border-t border-[#EFE9DF] public-floral-background ${
          extraMobileBottomPadding ? "pt-12 pb-28 sm:py-14" : "py-12 sm:py-14"
        } px-4 text-xs text-slate-600 relative z-10`}
      >
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Dados do Consultório e Ética */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-5 text-center sm:text-left text-slate-600">
            <div className="space-y-1">
              <p className="font-heading font-bold text-slate-800 text-sm">{resolvedClinicName}</p>
              {(resolvedProfessionalName || resolvedCrpCrm) && (
                <p className="text-xs text-slate-600">
                  {[resolvedProfessionalName, resolvedCrpCrm].filter(Boolean).join(" • ")}
                </p>
              )}
              {rodape.showDescription && rodape.description?.trim() && (
                <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                  {rodape.description.trim()}
                </p>
              )}
            </div>

            {(hasFooterPrivacyLink ||
              hasFooterTermsLink ||
              hasFooterLgpdLink ||
              hasFooterEthicsLink ||
              rodape.showCookiePreferences) && (
              <div className="flex flex-col items-center sm:items-end gap-1 text-xs font-medium">
                {(hasFooterPrivacyLink || hasFooterTermsLink || hasFooterLgpdLink) && (
                  <div className="flex flex-wrap justify-center sm:justify-end items-center gap-x-4 gap-y-1">
                    {hasFooterPrivacyLink && (
                      <Link
                        href="/politica-de-privacidade"
                        className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline"
                      >
                        Política de Privacidade
                      </Link>
                    )}
                    {hasFooterTermsLink && (
                      <Link
                        href="/termos-de-uso"
                        className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline"
                      >
                        Termos de Uso
                      </Link>
                    )}
                    {hasFooterLgpdLink && (
                      <Link
                        href="/protecao-de-dados"
                        className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline"
                      >
                        LGPD
                      </Link>
                    )}
                  </div>
                )}
                {(hasFooterEthicsLink || rodape.showCookiePreferences) && (
                  <div className="flex flex-wrap justify-center sm:justify-end items-center gap-x-4 gap-y-1">
                    {hasFooterEthicsLink && (
                      <Link
                        href="/etica-profissional"
                        className="inline-flex items-center min-h-[36px] py-1.5 hover:text-[var(--primary)] hover:underline"
                      >
                        Ética Profissional
                      </Link>
                    )}
                    {rodape.showCookiePreferences && (
                      <CookiePreferencesTrigger className="inline-flex items-center min-h-[36px] py-1.5" />
                    )}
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

      {includeCookieBanner && <CookieBanner />}
    </>
  );
}

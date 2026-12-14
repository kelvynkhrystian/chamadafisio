"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";
import { X } from "pulsoicon-react";

export interface ClinicalMoodOption {
  val: number;
  label: string;
  shortLabel: string;
  description: string;
  toneBg: string;
  toneText: string;
  toneBorder: string;
}

export const CLINICAL_MOOD_SCALE: ReadonlyArray<ClinicalMoodOption> = [
  {
    val: 1,
    label: "Angustiado / Crise",
    shortLabel: "Crise",
    description: "Sofrimento emocional intenso ou desregulação aguda.",
    toneBg: "bg-rose-500/12 dark:bg-rose-500/15",
    toneText: "text-rose-700 dark:text-rose-300",
    toneBorder: "border-rose-500/35",
  },
  {
    val: 2,
    label: "Muito Triste",
    shortLabel: "Muito triste",
    description: "Abatimento profundo, choro frequente ou desesperança.",
    toneBg: "bg-rose-500/10 dark:bg-rose-500/12",
    toneText: "text-rose-700 dark:text-rose-300",
    toneBorder: "border-rose-400/35",
  },
  {
    val: 3,
    label: "Triste",
    shortLabel: "Triste",
    description: "Humor deprimido, baixa energia ou fragilidade emocional.",
    toneBg: "bg-orange-500/10 dark:bg-orange-500/12",
    toneText: "text-orange-700 dark:text-orange-300",
    toneBorder: "border-orange-400/35",
  },
  {
    val: 4,
    label: "Desanimado",
    shortLabel: "Desanimado",
    description: "Desmotivação leve, cansaço mental ou apatia pontual.",
    toneBg: "bg-amber-500/10 dark:bg-amber-500/12",
    toneText: "text-amber-700 dark:text-amber-300",
    toneBorder: "border-amber-400/35",
  },
  {
    val: 5,
    label: "Neutro / Estável",
    shortLabel: "Estável",
    description: "Equilíbrio basal, sem oscilações expressivas na sessão.",
    toneBg: "bg-amber-500/10 dark:bg-amber-500/12",
    toneText: "text-amber-700 dark:text-amber-300",
    toneBorder: "border-amber-400/35",
  },
  {
    val: 6,
    label: "Levemente Animado",
    shortLabel: "Animado",
    description: "Disposição positiva e abertura gradual ao processo clínico.",
    toneBg: "bg-yellow-500/12 dark:bg-yellow-500/15",
    toneText: "text-yellow-700 dark:text-yellow-300",
    toneBorder: "border-yellow-500/35",
  },
  {
    val: 7,
    label: "Bem / Animado",
    shortLabel: "Bem",
    description: "Bom engajamento, afetos regulados e perspectiva construtiva.",
    toneBg: "bg-lime-500/12 dark:bg-lime-500/15",
    toneText: "text-lime-700 dark:text-lime-300",
    toneBorder: "border-lime-500/35",
  },
  {
    val: 8,
    label: "Muito Bem",
    shortLabel: "Muito bem",
    description: "Vitalidade elevada, alívio consistente e boa autonomia.",
    toneBg: "bg-emerald-500/12 dark:bg-emerald-500/15",
    toneText: "text-emerald-700 dark:text-emerald-300",
    toneBorder: "border-emerald-500/35",
  },
  {
    val: 9,
    label: "Produtivo / Otimista",
    shortLabel: "Otimista",
    description: "Alta clareza emocional, entusiasmo e conquistas perceptíveis.",
    toneBg: "bg-emerald-500/14 dark:bg-emerald-500/18",
    toneText: "text-emerald-700 dark:text-emerald-300",
    toneBorder: "border-emerald-500/40",
  },
  {
    val: 10,
    label: "Eufórico / Radiante",
    shortLabel: "Radiante",
    description: "Bem-estar pleno, celebração ou pico de energia emocional.",
    toneBg: "bg-amber-400/18 dark:bg-amber-400/18",
    toneText: "text-amber-700 dark:text-amber-200",
    toneBorder: "border-amber-400/50",
  },
];

export function getClinicalMoodInfo(val?: number | null): ClinicalMoodOption | undefined {
  if (typeof val !== "number") return undefined;
  return CLINICAL_MOOD_SCALE.find((m) => m.val === val);
}

/**
 * Ilustração facial expressiva com sombreamento 3D/glossy autoral (escala clínica 1 a 10).
 * Gradientes radiais, brilho especular suave, volume dimensional e expressões distintas por nível.
 */
export function ClinicalMoodFace({
  value,
  size = 36,
  className,
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const level = Math.min(10, Math.max(1, Math.round(value)));

  // Paleta de esfera 3D sutilmente modulada pela valência emocional (fria/tensa -> âmbar-ouro -> solar)
  const palette: Record<
    number,
    { top: string; mid: string; edge: string; stroke: string; blush?: string }
  > = {
    1: { top: "#FFE8B6", mid: "#F3B65B", edge: "#C96A3B", stroke: "#B5522A" },
    2: { top: "#FFEAB8", mid: "#F5BE5E", edge: "#D57D3A", stroke: "#BC6428" },
    3: { top: "#FFEDBA", mid: "#F7C459", edge: "#DC8D35", stroke: "#C17424" },
    4: { top: "#FFF0BE", mid: "#F9CB57", edge: "#E09B34", stroke: "#C47F22" },
    5: { top: "#FFF3C4", mid: "#FCD354", edge: "#E4A430", stroke: "#C9871E", blush: "#F6947A" },
    6: { top: "#FFF5C8", mid: "#FDD752", edge: "#E8A92C", stroke: "#CB8B1A", blush: "#F89A82" },
    7: { top: "#FFF6CB", mid: "#FEDB50", edge: "#EBA928", stroke: "#CE8C18", blush: "#FF8F7A" },
    8: { top: "#FFF7CE", mid: "#FFDF4E", edge: "#EEAA24", stroke: "#D08D16", blush: "#FF8472" },
    9: { top: "#FFF8D2", mid: "#FFE14D", edge: "#F0A820", stroke: "#D28B14", blush: "#FF7D6E" },
    10: { top: "#FFFAD6", mid: "#FFE552", edge: "#F2A91E", stroke: "#D48C12", blush: "#FF7868" },
  };

  const p = palette[level];
  const baseGrad = `mood-base-${uid}`;
  const glossGrad = `mood-gloss-${uid}`;
  const rimGrad = `mood-rim-${uid}`;
  const tearGrad = `mood-tear-${uid}`;
  const starGrad = `mood-star-${uid}`;
  const mouthGrad = `mood-mouth-${uid}`;
  const shadowId = `mood-shadow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 select-none overflow-visible", className)}
      aria-hidden="true"
    >
      <defs>
        {/* Esfera volumétrica principal */}
        <radialGradient id={baseGrad} cx="38%" cy="28%" r="68%" fx="34%" fy="24%">
          <stop offset="0%" stopColor={p.top} />
          <stop offset="52%" stopColor={p.mid} />
          <stop offset="88%" stopColor={p.edge} />
          <stop offset="100%" stopColor={p.stroke} />
        </radialGradient>

        {/* Brilho especular superior (acabamento glossy 3D) */}
        <radialGradient id={glossGrad} cx="50%" cy="20%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>

        {/* Reflexo inferior suave para dar peso tridimensional */}
        <radialGradient id={rimGrad} cx="50%" cy="88%" r="48%">
          <stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFF7D6" stopOpacity="0" />
        </radialGradient>

        {/* Gradiente da lágrima (níveis 1 e 2) */}
        <linearGradient id={tearGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>

        {/* Gradiente das estrelas brilhantes (níveis 9 e 10) */}
        <linearGradient id={starGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF9A3C" />
          <stop offset="50%" stopColor="#F95738" />
          <stop offset="100%" stopColor="#D62828" />
        </linearGradient>

        {/* Interior da boca aberta */}
        <linearGradient id={mouthGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#5C2312" />
          <stop offset="100%" stopColor="#8E3219" />
        </linearGradient>

        <filter id={shadowId} x="-10%" y="-8%" width="120%" height="124%">
          <feDropShadow dx="0" dy="2.2" stdDeviation="2.2" floodColor="#000000" floodOpacity="0.22" />
        </filter>
      </defs>

      {/* Corpo esférico com sombra suave */}
      <g filter={`url(#${shadowId})`}>
        <circle cx="32" cy="32" r="27" fill={`url(#${baseGrad})`} />
        <circle cx="32" cy="32" r="26.3" stroke={p.stroke} strokeOpacity="0.35" strokeWidth="1.4" />
      </g>

      {/* Camada de brilho especular no topo */}
      <ellipse cx="32" cy="18.5" rx="18.5" ry="11.5" fill={`url(#${glossGrad})`} />

      {/* Reflexo suave na base da esfera */}
      <ellipse cx="32" cy="48" rx="18" ry="8" fill={`url(#${rimGrad})`} />

      {/* Bochechas rosadas nos níveis positivos/estáveis */}
      {p.blush && (
        <>
          <ellipse
            cx="17.5"
            cy="37"
            rx={level >= 8 ? 5.6 : 4.6}
            ry={level >= 8 ? 3.4 : 2.8}
            fill={p.blush}
            opacity={level >= 7 ? 0.45 : 0.25}
          />
          <ellipse
            cx="46.5"
            cy="37"
            rx={level >= 8 ? 5.6 : 4.6}
            ry={level >= 8 ? 3.4 : 2.8}
            fill={p.blush}
            opacity={level >= 7 ? 0.45 : 0.25}
          />
        </>
      )}

      {/* === EXPRESSÃO 1: ANGUSTIADO / CRISE === */}
      {level === 1 && (
        <g>
          {/* Sobrancelhas tensas erguidas ao centro */}
          <path d="M15.5 23.5C19 22 22.5 20 25.5 18" stroke="#6B3410" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M48.5 23.5C45 22 41.5 20 38.5 18" stroke="#6B3410" strokeWidth="2.8" strokeLinecap="round" />
          {/* Olhos fortemente apertados > < */}
          <path d="M17.5 26.5L25.5 30.5L17.5 34.5" stroke="#5A2B0C" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M46.5 26.5L38.5 30.5L46.5 34.5" stroke="#5A2B0C" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Gota de angústia */}
          <path d="M51 24.5C51 24.5 55.5 30 55.5 33.2C55.5 35.7 53.5 37.5 51 37.5C48.5 37.5 46.5 35.7 46.5 33.2C46.5 30 51 24.5 51 24.5Z" fill={`url(#${tearGrad})`} />
          <ellipse cx="49.7" cy="32.2" rx="1.1" ry="2" fill="#FFFFFF" opacity="0.7" />
          {/* Boca tensa em sofrimento */}
          <path d="M21 47C23.2 40.5 27.5 38.5 32 38.5C36.5 38.5 40.8 40.5 43 47C43.4 48.2 42.3 49.4 41.1 49C37.8 47.8 35 47.2 32 47.2C29 47.2 26.2 47.8 22.9 49C21.7 49.4 20.6 48.2 21 47Z" fill={`url(#${mouthGrad})`} />
          <path d="M26 42.2C28 41.4 30 41 32 41C34 41 36 41.4 38 42.2" stroke="#FFF4E6" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
        </g>
      )}

      {/* === EXPRESSÃO 2: MUITO TRISTE === */}
      {level === 2 && (
        <g>
          <path d="M16 24.5C19.5 23.2 23 21.3 25.5 19.5" stroke="#6B3410" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M48 24.5C44.5 23.2 41 21.3 38.5 19.5" stroke="#6B3410" strokeWidth="2.6" strokeLinecap="round" />
          {/* Olhos marejados com brilho */}
          <ellipse cx="22.5" cy="31" rx="3.4" ry="4" fill="#4A220A" />
          <circle cx="21.4" cy="29.4" r="1.2" fill="#FFFFFF" />
          <ellipse cx="41.5" cy="31" rx="3.4" ry="4" fill="#4A220A" />
          <circle cx="40.4" cy="29.4" r="1.2" fill="#FFFFFF" />
          {/* Lágrima escorrendo */}
          <path d="M19.5 35.5C19.5 35.5 23 40.2 23 42.8C23 44.8 21.4 46.3 19.5 46.3C17.6 46.3 16 44.8 16 42.8C16 40.2 19.5 35.5 19.5 35.5Z" fill={`url(#${tearGrad})`} />
          <ellipse cx="18.5" cy="42" rx="0.9" ry="1.6" fill="#FFFFFF" opacity="0.7" />
          {/* Boca triste curvada */}
          <path d="M23.5 46.5C26 42 29 40.5 32 40.5C35 40.5 38 42 40.5 46.5" stroke="#5A2B0C" strokeWidth="3.2" strokeLinecap="round" />
        </g>
      )}

      {/* === EXPRESSÃO 3: TRISTE === */}
      {level === 3 && (
        <g>
          <path d="M16.5 24C19.5 22.8 22.8 21.6 25 20.5" stroke="#6B3410" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M47.5 24C44.5 22.8 41.2 21.6 39 20.5" stroke="#6B3410" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="22.5" cy="30.5" rx="3.2" ry="3.8" fill="#4A220A" />
          <circle cx="21.4" cy="29" r="1.15" fill="#FFFFFF" />
          <ellipse cx="41.5" cy="30.5" rx="3.2" ry="3.8" fill="#4A220A" />
          <circle cx="40.4" cy="29" r="1.15" fill="#FFFFFF" />
          <path d="M23 45.5C25.8 41.8 28.8 40.8 32 40.8C35.2 40.8 38.2 41.8 41 45.5" stroke="#5A2B0C" strokeWidth="3.1" strokeLinecap="round" />
        </g>
      )}

      {/* === EXPRESSÃO 4: DESANIMADO === */}
      {level === 4 && (
        <g>
          <path d="M17 23.2C20 22.5 23 22 25.5 22" stroke="#6B3410" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M47 23.2C44 22.5 41 22 38.5 22" stroke="#6B3410" strokeWidth="2.3" strokeLinecap="round" />
          {/* Olhos levemente cansados */}
          <ellipse cx="22.5" cy="30.5" rx="3.1" ry="3.4" fill="#4A220A" />
          <circle cx="21.5" cy="29.3" r="1.1" fill="#FFFFFF" />
          <ellipse cx="41.5" cy="30.5" rx="3.1" ry="3.4" fill="#4A220A" />
          <circle cx="40.5" cy="29.3" r="1.1" fill="#FFFFFF" />
          {/* Boca levemente caída assimétrica */}
          <path d="M23.5 44C27 42.3 33.5 42 40.5 43.2" stroke="#5A2B0C" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {/* === EXPRESSÃO 5: NEUTRO / ESTÁVEL === */}
      {level === 5 && (
        <g>
          <path d="M17.5 22.5C20 21.2 23 21.2 25.5 22.5" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M38.5 22.5C41 21.2 44 21.2 46.5 22.5" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          {/* Olhos calmos serenos */}
          <ellipse cx="22.5" cy="30" rx="3.1" ry="3.5" fill="#4A220A" />
          <circle cx="21.5" cy="28.8" r="1.15" fill="#FFFFFF" />
          <ellipse cx="41.5" cy="30" rx="3.1" ry="3.5" fill="#4A220A" />
          <circle cx="40.5" cy="28.8" r="1.15" fill="#FFFFFF" />
          {/* Linha tranquila e serena */}
          <path d="M24 43C27 43.8 37 43.8 40 43" stroke="#5A2B0C" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {/* === EXPRESSÃO 6: LEVEMENTE ANIMADO === */}
      {level === 6 && (
        <g>
          <path d="M17.5 21.8C20 20.4 23 20.4 25.5 21.8" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M38.5 21.8C41 20.4 44 20.4 46.5 21.8" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="22.5" cy="29.8" rx="3.2" ry="3.8" fill="#4A220A" />
          <circle cx="21.4" cy="28.4" r="1.25" fill="#FFFFFF" />
          <ellipse cx="41.5" cy="29.8" rx="3.2" ry="3.8" fill="#4A220A" />
          <circle cx="40.4" cy="28.4" r="1.25" fill="#FFFFFF" />
          {/* Sorriso gentil */}
          <path d="M22.5 41.5C25.5 45.2 28.8 46.5 32 46.5C35.2 46.5 38.5 45.2 41.5 41.5" stroke="#5A2B0C" strokeWidth="3.1" strokeLinecap="round" />
        </g>
      )}

      {/* === EXPRESSÃO 7: BEM / ANIMADO === */}
      {level === 7 && (
        <g>
          <path d="M17 21C20 19.3 23.2 19.3 25.8 21" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M38.2 21C40.8 19.3 44 19.3 47 21" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          {/* Olhos sorridentes arqueados */}
          <path d="M17.8 30.5C19.2 26.8 25.3 26.8 26.8 30.5" stroke="#4A220A" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M37.2 30.5C38.7 26.8 44.8 26.8 46.2 30.5" stroke="#4A220A" strokeWidth="3.2" strokeLinecap="round" />
          {/* Sorriso caloroso */}
          <path d="M21 40.5C24 45.5 27.8 47.5 32 47.5C36.2 47.5 40 45.5 43 40.5" stroke="#5A2B0C" strokeWidth="3.2" strokeLinecap="round" />
        </g>
      )}

      {/* === EXPRESSÃO 8: MUITO BEM === */}
      {level === 8 && (
        <g>
          <path d="M17 20.5C19.8 18.8 23 18.8 25.5 20.5" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M38.5 20.5C41 18.8 44.2 18.8 47 20.5" stroke="#6B3410" strokeWidth="2.2" strokeLinecap="round" />
          {/* Olhos alegres cheios de brilho */}
          <ellipse cx="22.5" cy="28.8" rx="3.4" ry="4.1" fill="#4A220A" />
          <circle cx="21.3" cy="27.2" r="1.4" fill="#FFFFFF" />
          <circle cx="23.7" cy="30.2" r="0.7" fill="#FFFFFF" opacity="0.7" />
          <ellipse cx="41.5" cy="28.8" rx="3.4" ry="4.1" fill="#4A220A" />
          <circle cx="40.3" cy="27.2" r="1.4" fill="#FFFFFF" />
          <circle cx="42.7" cy="30.2" r="0.7" fill="#FFFFFF" opacity="0.7" />
          {/* Sorriso largo aberto com dentes brilhantes e língua */}
          <path d="M19.5 39C20.2 38.2 21.2 38.2 22.3 38.5C25.5 39.4 28.8 39.8 32 39.8C35.2 39.8 38.5 39.4 41.7 38.5C42.8 38.2 43.8 38.2 44.5 39C44.8 44.8 39.5 50 32 50C24.5 50 19.2 44.8 19.5 39Z" fill={`url(#${mouthGrad})`} />
          <path d="M21.8 40.3C25.2 41.2 28.6 41.6 32 41.6C35.4 41.6 38.8 41.2 42.2 40.3C41.8 42.2 37.5 43.2 32 43.2C26.5 43.2 22.2 42.2 21.8 40.3Z" fill="#FFFFFF" />
          <path d="M26.5 47.4C28.2 45.7 30.1 45 32 45C33.9 45 35.8 45.7 37.5 47.4C35.9 48.8 34 49.5 32 49.5C30 49.5 28.1 48.8 26.5 47.4Z" fill="#F26A6A" />
        </g>
      )}

      {/* === EXPRESSÃO 9: PRODUTIVO / OTIMISTA (OLHOS DE ESTRELA 3D) === */}
      {level === 9 && (
        <g>
          {/* Olho esquerdo estrela facetada */}
          <path
            d="M21.8 20.2L24.1 25.1L29.5 25.8L25.5 29.5L26.6 34.8L21.8 32.1L17 34.8L18.1 29.5L14.1 25.8L19.5 25.1L21.8 20.2Z"
            fill={`url(#${starGrad})`}
            stroke="#9E1E1E"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <circle cx="20.4" cy="26.2" r="1.1" fill="#FFFFFF" opacity="0.65" />
          {/* Olho direito estrela facetada */}
          <path
            d="M42.2 20.2L44.5 25.1L49.9 25.8L45.9 29.5L47 34.8L42.2 32.1L37.4 34.8L38.5 29.5L34.5 25.8L39.9 25.1L42.2 20.2Z"
            fill={`url(#${starGrad})`}
            stroke="#9E1E1E"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <circle cx="40.8" cy="26.2" r="1.1" fill="#FFFFFF" opacity="0.65" />
          {/* Sorriso aberto entusiasmado */}
          <path d="M19.5 39.2C20.2 38.4 21.2 38.4 22.3 38.7C25.5 39.6 28.8 40 32 40C35.2 40 38.5 39.6 41.7 38.7C42.8 38.4 43.8 38.4 44.5 39.2C44.8 45 39.5 50.2 32 50.2C24.5 50.2 19.2 45 19.5 39.2Z" fill={`url(#${mouthGrad})`} />
          <path d="M21.8 40.5C25.2 41.4 28.6 41.8 32 41.8C35.4 41.8 38.8 41.4 42.2 40.5C41.8 42.3 37.5 43.3 32 43.3C26.5 43.3 22.2 42.3 21.8 40.5Z" fill="#FFFFFF" />
          <path d="M26.5 47.6C28.2 45.9 30.1 45.2 32 45.2C33.9 45.2 35.8 45.9 37.5 47.6C35.9 49 34 49.7 32 49.7C30 49.7 28.1 49 26.5 47.6Z" fill="#F26A6A" />
        </g>
      )}

      {/* === EXPRESSÃO 10: EUFÓRICO / RADIANTE (SORRISO PLENO + BRILHOS SOLARES) === */}
      {level === 10 && (
        <g>
          {/* Olhos felizes fechados em arco radiante */}
          <path d="M16.8 29.8C18.5 24.8 25.5 24.8 27.2 29.8" stroke="#4A220A" strokeWidth="3.3" strokeLinecap="round" />
          <path d="M36.8 29.8C38.5 24.8 45.5 24.8 47.2 29.8" stroke="#4A220A" strokeWidth="3.3" strokeLinecap="round" />
          {/* Sorriso radiante */}
          <path d="M18.8 38.5C19.6 37.7 20.8 37.7 22 38C25.4 39 28.7 39.4 32 39.4C35.3 39.4 38.6 39 42 38C43.2 37.7 44.4 37.7 45.2 38.5C45.5 44.8 39.8 50.6 32 50.6C24.2 50.6 18.5 44.8 18.8 38.5Z" fill={`url(#${mouthGrad})`} />
          <path d="M21.2 40C24.8 41 28.4 41.4 32 41.4C35.6 41.4 39.2 41 42.8 40C42.3 42.1 37.7 43.2 32 43.2C26.3 43.2 21.7 42.1 21.2 40Z" fill="#FFFFFF" />
          <path d="M26 47.7C27.9 45.8 30 45 32 45C34 45 36.1 45.8 38 47.7C36.3 49.2 34.2 50 32 50C29.8 50 27.7 49.2 26 47.7Z" fill="#F26A6A" />
          {/* Brilhos dourados flutuando nas bordas */}
          <path d="M53.5 9L54.8 12.7L58.5 14L54.8 15.3L53.5 19L52.2 15.3L48.5 14L52.2 12.7L53.5 9Z" fill="#FBBF24" stroke="#FFFBEB" strokeWidth="0.7" />
          <path d="M10.5 11.5L11.4 14L14 14.9L11.4 15.8L10.5 18.3L9.6 15.8L7 14.9L9.6 14L10.5 11.5Z" fill="#FBBF24" stroke="#FFFBEB" strokeWidth="0.6" />
          <circle cx="55.5" cy="24" r="1.6" fill="#FDE68A" />
        </g>
      )}
    </svg>
  );
}

interface ClinicalMoodPickerProps {
  value?: number;
  onChange: (value: number | undefined) => void;
  compact?: boolean;
}

/**
 * Seletor visual de Escala de Humor Clínica (1 a 10).
 * Grade 5x2 confortável com feedback imediato do estado emocional selecionado.
 */
export function ClinicalMoodPicker({
  value,
  onChange,
  compact = false,
}: ClinicalMoodPickerProps) {
  const selected = getClinicalMoodInfo(value);

  return (
    <div className="space-y-3">
      {/* Cartão-resumo vivo do estado emocional selecionado */}
      <div
        className={cn(
          "rounded-2xl border p-3 sm:p-3.5 transition-all flex items-center justify-between gap-3",
          selected
            ? `${selected.toneBg} ${selected.toneBorder}`
            : "border-[#E5E5E5] dark:border-[#303030] bg-[#F8F8F8] dark:bg-[#171717]"
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          {selected ? (
            <ClinicalMoodFace value={selected.val} size={compact ? 42 : 48} />
          ) : (
            <div className="w-11 h-11 rounded-full border border-dashed border-[#D4D4D4] dark:border-[#404040] bg-white/60 dark:bg-[#222222] flex items-center justify-center shrink-0">
              <ClinicalMoodFace value={5} size={30} className="opacity-45 grayscale-[35%]" />
            </div>
          )}

          <div className="min-w-0">
            {selected ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={cn("text-xs sm:text-sm font-bold leading-tight", selected.toneText)}>
                    {selected.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums border",
                      selected.toneBg,
                      selected.toneText,
                      selected.toneBorder
                    )}
                  >
                    {selected.val}/10
                  </span>
                </div>
                <p className="text-[11px] text-[#525252] dark:text-[#BDBDBD] mt-0.5 leading-snug">
                  {selected.description}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Selecione o estado emocional observado (opcional)
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#9A9A9A] mt-0.5">
                  Toque em uma das expressões abaixo de 1 (crise) a 10 (radiante).
                </p>
              </>
            )}
          </div>
        </div>

        {selected && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            title="Limpar escala de humor"
            aria-label="Limpar escala de humor"
            className="p-1.5 rounded-lg text-[#737373] hover:text-[#171717] dark:text-[#A6A6A6] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Grade 5x2 espaçosa para leitura rápida (Lei de Hick + Chunking) */}
      <div className="grid grid-cols-5 gap-2">
        {CLINICAL_MOOD_SCALE.map((m) => {
          const isSelected = value === m.val;
          return (
            <button
              key={m.val}
              type="button"
              onClick={() => onChange(isSelected ? undefined : m.val)}
              aria-pressed={isSelected}
              title={`${m.val}/10 — ${m.label}`}
              className={cn(
                "group relative flex flex-col items-center justify-center rounded-2xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
                compact ? "py-2 px-1" : "py-2.5 px-1.5",
                isSelected
                  ? "border-[var(--primary)] bg-[var(--primary)]/10 dark:bg-[var(--primary)]/15 ring-2 ring-[var(--primary)]/30 shadow-sm -translate-y-0.5"
                  : "border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#191919] hover:border-[var(--primary)]/45 hover:bg-[#FAFAFA] dark:hover:bg-[#232323] hover:-translate-y-0.5"
              )}
            >
              <ClinicalMoodFace
                value={m.val}
                size={compact ? 34 : 40}
                className={cn(
                  "transition-transform duration-150",
                  isSelected ? "scale-110" : "group-hover:scale-105"
                )}
              />
              <span
                className={cn(
                  "mt-1.5 text-[11px] font-bold tabular-nums leading-none",
                  isSelected
                    ? "text-[var(--primary)]"
                    : "text-[#262626] dark:text-[#E5E5E5]"
                )}
              >
                {m.val}
              </span>
              <span className="mt-0.5 text-[10px] text-[#737373] dark:text-[#9A9A9A] leading-tight truncate max-w-full px-0.5 hidden sm:block">
                {m.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

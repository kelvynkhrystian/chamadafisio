"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_HERO_BACKGROUND } from "@/lib/hero-background";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/feedback-provider";

export interface SiteMediaState {
  // Hero Desktop
  heroMediaType: string;
  heroMediaUrl: string | null;
  heroPosterUrl: string | null;
  heroFps: number;
  heroPlaybackSpeed: number;
  heroLoop: boolean;
  heroAutoplay: boolean;
  heroPlaybackMode: string;
  heroPlaybackDirection: string;
  heroPositioning: string;
  heroFrameCount: number;
  heroFrames: string[];
  heroBgMode: "AUTO" | "MANUAL";
  heroBgDetectedColor: string | null;
  heroBgCustomColor: string;
  heroBgStatus: string;
  heroBgMediaRef: string | null;

  // Hero Mobile
  heroMobileMediaType: string;
  heroMobileMediaUrl: string | null;
  heroMobilePosterUrl: string | null;
  heroMobileFps: number;
  heroMobilePlaybackSpeed: number;
  heroMobileLoop: boolean;
  heroMobileAutoplay: boolean;
  heroMobilePlaybackMode: string;
  heroMobilePlaybackDirection: string;
  heroMobilePositioning: string;
  heroMobileFrameCount: number;
  heroMobileFrames: string[];
  heroMobileBgDetectedColor: string | null;
  heroMobileBgStatus: string;
  heroMobileBgMediaRef: string | null;

  // Sobre Mim
  aboutMediaType: string;
  aboutMediaUrl: string | null;
  aboutPosterUrl: string | null;
  aboutFps: number;
  aboutPlaybackSpeed: number;
  aboutLoop: boolean;
  aboutAutoplay: boolean;
  aboutPlaybackMode: string;
  aboutPlaybackDirection: string;
  aboutPositioning: string;
  aboutFrameCount: number;
  aboutFrames: string[];
}

function buildHeroMediaSnapshot(params: {
  heroMediaType: string;
  heroMediaUrl: string | null;
  heroPosterUrl: string | null;
  heroPlaybackSpeed: number;
  heroBgMode: string;
  heroBgDetectedColor: string | null;
  heroBgCustomColor: string;
  heroBgMediaRef: string | null;
  heroMobileMediaType: string;
  heroMobileMediaUrl: string | null;
  heroMobilePosterUrl: string | null;
  heroMobilePlaybackSpeed: number;
  heroMobileBgDetectedColor: string | null;
  heroMobileBgMediaRef: string | null;
}) {
  return JSON.stringify(params);
}

function buildAboutMediaSnapshot(params: {
  aboutMediaType: string;
  aboutMediaUrl: string | null;
  aboutPosterUrl: string | null;
  aboutPlaybackSpeed: number;
}) {
  return JSON.stringify(params);
}

export function useSiteMedia() {
  const router = useRouter();
  const { toast } = useToast();

  const [heroMediaType, setHeroMediaType] = useState<string>("IMAGE");
  const [heroMediaUrl, setHeroMediaUrl] = useState<string | null>(null);
  const [heroPosterUrl, setHeroPosterUrl] = useState<string | null>(null);
  const [heroFps, setHeroFps] = useState<number>(24);
  const [heroPlaybackSpeed, setHeroPlaybackSpeed] = useState<number>(1);
  const [heroLoop, setHeroLoop] = useState<boolean>(true);
  const [heroAutoplay, setHeroAutoplay] = useState<boolean>(true);
  const [heroPlaybackMode, setHeroPlaybackMode] = useState<string>("AUTOMATIC");
  const [heroPlaybackDirection, setHeroPlaybackDirection] = useState<string>("FORWARD");
  const [heroPositioning, setHeroPositioning] = useState<string>("center");
  const [heroFrameCount, setHeroFrameCount] = useState<number>(0);
  const [heroFrames, setHeroFrames] = useState<string[]>([]);
  const [heroBgMode, setHeroBgMode] = useState<"AUTO" | "MANUAL">("AUTO");
  const [heroBgDetectedColor, setHeroBgDetectedColor] = useState<string | null>(null);
  const [heroBgCustomColor, setHeroBgCustomColor] = useState<string>(DEFAULT_HERO_BACKGROUND);
  const [heroBgStatus, setHeroBgStatus] = useState<string>("IDLE");
  const [heroBgMediaRef, setHeroBgMediaRef] = useState<string | null>(null);

  const [heroMobileMediaType, setHeroMobileMediaType] = useState<string>("IMAGE");
  const [heroMobileMediaUrl, setHeroMobileMediaUrl] = useState<string | null>(null);
  const [heroMobilePosterUrl, setHeroMobilePosterUrl] = useState<string | null>(null);
  const [heroMobileFps, setHeroMobileFps] = useState<number>(24);
  const [heroMobilePlaybackSpeed, setHeroMobilePlaybackSpeed] = useState<number>(1);
  const [heroMobileLoop, setHeroMobileLoop] = useState<boolean>(true);
  const [heroMobileAutoplay, setHeroMobileAutoplay] = useState<boolean>(true);
  const [heroMobilePlaybackMode, setHeroMobilePlaybackMode] = useState<string>("AUTOMATIC");
  const [heroMobilePlaybackDirection, setHeroMobilePlaybackDirection] = useState<string>("FORWARD");
  const [heroMobilePositioning, setHeroMobilePositioning] = useState<string>("center");
  const [heroMobileFrameCount, setHeroMobileFrameCount] = useState<number>(0);
  const [heroMobileFrames, setHeroMobileFrames] = useState<string[]>([]);
  const [heroMobileBgDetectedColor, setHeroMobileBgDetectedColor] = useState<string | null>(null);
  const [heroMobileBgStatus, setHeroMobileBgStatus] = useState<string>("IDLE");
  const [heroMobileBgMediaRef, setHeroMobileBgMediaRef] = useState<string | null>(null);

  const [aboutMediaType, setAboutMediaType] = useState<string>("IMAGE");
  const [aboutMediaUrl, setAboutMediaUrl] = useState<string | null>(null);
  const [aboutPosterUrl, setAboutPosterUrl] = useState<string | null>(null);
  const [aboutFps, setAboutFps] = useState<number>(24);
  const [aboutPlaybackSpeed, setAboutPlaybackSpeed] = useState<number>(1);
  const [aboutLoop, setAboutLoop] = useState<boolean>(true);
  const [aboutAutoplay, setAboutAutoplay] = useState<boolean>(true);
  const [aboutPlaybackMode, setAboutPlaybackMode] = useState<string>("AUTOMATIC");
  const [aboutPlaybackDirection, setAboutPlaybackDirection] = useState<string>("FORWARD");
  const [aboutPositioning, setAboutPositioning] = useState<string>("center");
  const [aboutFrameCount, setAboutFrameCount] = useState<number>(0);
  const [aboutFrames, setAboutFrames] = useState<string[]>([]);

  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [detectingColorSlot, setDetectingColorSlot] = useState<"hero" | "hero_mobile" | null>(null);
  const [mediaFeedback, setMediaFeedback] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isSavingMedia, setIsSavingMedia] = useState<boolean>(false);
  const [savedHeroSnapshot, setSavedHeroSnapshot] = useState<string>("");
  const [savedAboutSnapshot, setSavedAboutSnapshot] = useState<string>("");

  const pendingHeroColorRef = useRef<Promise<string | null> | null>(null);
  const pendingHeroMobileColorRef = useRef<Promise<string | null> | null>(null);
  const abandonedMediaUrlsRef = useRef<Set<string>>(new Set());

  const trackAbandonedUrls = (...urls: Array<string | null | undefined>) => {
    for (const url of urls) {
      if (typeof url === "string" && url.trim().length > 0) {
        abandonedMediaUrlsRef.current.add(url.trim());
      }
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/admin/minisite/media/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((mediaData) => {
        if (!active || !mediaData) return;

        const nextHeroType = mediaData.hero?.mediaType || "IMAGE";
        const nextHeroUrl = mediaData.hero?.mediaUrl || null;
        const nextHeroPoster = mediaData.hero?.posterUrl || null;
        const nextHeroSpeed = mediaData.hero?.playbackSpeed ?? 1;
        const nextHeroBgMode = mediaData.hero?.bgMode === "MANUAL" ? "MANUAL" : "AUTO";
        const nextHeroBgDetected = mediaData.hero?.bgDetectedColor || null;
        const nextHeroBgCustom = mediaData.hero?.bgCustomColor || DEFAULT_HERO_BACKGROUND;
        const nextHeroBgRef = mediaData.hero?.bgMediaRef || null;

        if (mediaData.hero) {
          setHeroMediaType(nextHeroType);
          setHeroMediaUrl(nextHeroUrl);
          setHeroPosterUrl(nextHeroPoster);
          setHeroFps(mediaData.hero.fps ?? 24);
          setHeroPlaybackSpeed(nextHeroSpeed);
          setHeroLoop(mediaData.hero.loop ?? true);
          setHeroAutoplay(mediaData.hero.autoplay ?? true);
          setHeroPlaybackMode(mediaData.hero.playbackMode || "AUTOMATIC");
          setHeroPlaybackDirection(mediaData.hero.playbackDirection || "FORWARD");
          setHeroPositioning(mediaData.hero.positioning || "center");
          setHeroFrameCount(mediaData.hero.frameCount ?? 0);
          setHeroFrames(mediaData.hero.frames || []);
          setHeroBgMode(nextHeroBgMode);
          setHeroBgDetectedColor(nextHeroBgDetected);
          setHeroBgCustomColor(nextHeroBgCustom);
          setHeroBgStatus(mediaData.hero.bgStatus || "IDLE");
          setHeroBgMediaRef(nextHeroBgRef);
        }

        const nextMobType = mediaData.heroMobile?.mediaType || "IMAGE";
        const nextMobUrl = mediaData.heroMobile?.mediaUrl || null;
        const nextMobPoster = mediaData.heroMobile?.posterUrl || null;
        const nextMobSpeed = mediaData.heroMobile?.playbackSpeed ?? 1;
        const nextMobBgDetected = mediaData.heroMobile?.bgDetectedColor || null;
        const nextMobBgRef = mediaData.heroMobile?.bgMediaRef || null;

        if (mediaData.heroMobile) {
          setHeroMobileMediaType(nextMobType);
          setHeroMobileMediaUrl(nextMobUrl);
          setHeroMobilePosterUrl(nextMobPoster);
          setHeroMobileFps(mediaData.heroMobile.fps ?? 24);
          setHeroMobilePlaybackSpeed(nextMobSpeed);
          setHeroMobileLoop(mediaData.heroMobile.loop ?? true);
          setHeroMobileAutoplay(mediaData.heroMobile.autoplay ?? true);
          setHeroMobilePlaybackMode(mediaData.heroMobile.playbackMode || "AUTOMATIC");
          setHeroMobilePlaybackDirection(mediaData.heroMobile.playbackDirection || "FORWARD");
          setHeroMobilePositioning(mediaData.heroMobile.positioning || "center");
          setHeroMobileFrameCount(mediaData.heroMobile.frameCount ?? 0);
          setHeroMobileFrames(mediaData.heroMobile.frames || []);
          setHeroMobileBgDetectedColor(nextMobBgDetected);
          setHeroMobileBgStatus(mediaData.heroMobile.bgStatus || "IDLE");
          setHeroMobileBgMediaRef(nextMobBgRef);
        }

        const nextAboutType = mediaData.about?.mediaType || "IMAGE";
        const nextAboutUrl = mediaData.about?.mediaUrl || null;
        const nextAboutPoster = mediaData.about?.posterUrl || null;
        const nextAboutSpeed = mediaData.about?.playbackSpeed ?? 1;

        if (mediaData.about) {
          setAboutMediaType(nextAboutType);
          setAboutMediaUrl(nextAboutUrl);
          setAboutPosterUrl(nextAboutPoster);
          setAboutFps(mediaData.about.fps ?? 24);
          setAboutPlaybackSpeed(nextAboutSpeed);
          setAboutLoop(mediaData.about.loop ?? true);
          setAboutAutoplay(mediaData.about.autoplay ?? true);
          setAboutPlaybackMode(mediaData.about.playbackMode || "AUTOMATIC");
          setAboutPlaybackDirection(mediaData.about.playbackDirection || "FORWARD");
          setAboutPositioning(mediaData.about.positioning || "center");
          setAboutFrameCount(mediaData.about.frameCount ?? 0);
          setAboutFrames(mediaData.about.frames || []);
        }

        setSavedHeroSnapshot(
          buildHeroMediaSnapshot({
            heroMediaType: nextHeroType,
            heroMediaUrl: nextHeroUrl,
            heroPosterUrl: nextHeroPoster,
            heroPlaybackSpeed: nextHeroSpeed,
            heroBgMode: nextHeroBgMode,
            heroBgDetectedColor: nextHeroBgDetected,
            heroBgCustomColor: nextHeroBgCustom,
            heroBgMediaRef: nextHeroBgRef,
            heroMobileMediaType: nextMobType,
            heroMobileMediaUrl: nextMobUrl,
            heroMobilePosterUrl: nextMobPoster,
            heroMobilePlaybackSpeed: nextMobSpeed,
            heroMobileBgDetectedColor: nextMobBgDetected,
            heroMobileBgMediaRef: nextMobBgRef,
          })
        );
        setSavedAboutSnapshot(
          buildAboutMediaSnapshot({
            aboutMediaType: nextAboutType,
            aboutMediaUrl: nextAboutUrl,
            aboutPosterUrl: nextAboutPoster,
            aboutPlaybackSpeed: nextAboutSpeed,
          })
        );
      })
      .catch((err) => {
        console.error("Erro ao carregar mídias do Site:", err);
      });

    return () => {
      active = false;
    };
  }, []);

  // Extrai múltiplos quadros representativos de um vídeo no navegador para estimativa automática de cor de fundo
  const extractAndAnalyzeVideoFrames = (
    videoUrl: string,
    targetSlot: "hero" | "hero_mobile"
  ): Promise<string | null> => {
    const ref = targetSlot === "hero" ? pendingHeroColorRef : pendingHeroMobileColorRef;
    const previousValidColor =
      targetSlot === "hero" ? heroBgDetectedColor : heroMobileBgDetectedColor;

    const run = async (): Promise<string | null> => {
      if (typeof window === "undefined") return previousValidColor || DEFAULT_HERO_BACKGROUND;

      const video = document.createElement("video");
      video.crossOrigin = "anonymous";
      video.src = videoUrl;
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";

      try {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(() => {
            video.onloadeddata = null;
            video.onerror = null;
            resolve();
          }, 6000);

          video.onloadeddata = () => {
            clearTimeout(timeout);
            resolve();
          };
          video.onerror = () => {
            clearTimeout(timeout);
            resolve();
          };
        });

        const canvas = document.createElement("canvas");
        canvas.width = 120;
        canvas.height = 120;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return previousValidColor || DEFAULT_HERO_BACKGROUND;
        }

        const framesBase64: string[] = [];
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

        if (duration > 0.3) {
          const fractions = [0.08, 0.28, 0.5, 0.72, 0.9];
          for (const frac of fractions) {
            const targetTime = Math.min(duration - 0.05, Math.max(0, duration * frac));
            await new Promise<void>((resolve) => {
              const seekTimeout = setTimeout(() => {
                video.onseeked = null;
                resolve();
              }, 1500);
              video.onseeked = () => {
                clearTimeout(seekTimeout);
                resolve();
              };
              try {
                video.currentTime = targetTime;
              } catch {
                clearTimeout(seekTimeout);
                resolve();
              }
            });
            try {
              ctx.clearRect(0, 0, 120, 120);
              ctx.drawImage(video, 0, 0, 120, 120);
              framesBase64.push(canvas.toDataURL("image/png"));
            } catch {
              // Ignora falha pontual em quadro isolado
            }
          }
        } else {
          try {
            ctx.drawImage(video, 0, 0, 120, 120);
            framesBase64.push(canvas.toDataURL("image/png"));
          } catch {}
        }

        if (framesBase64.length === 0) {
          const fallback = previousValidColor || DEFAULT_HERO_BACKGROUND;
          if (targetSlot === "hero") {
            setHeroBgDetectedColor(fallback);
            setHeroBgStatus("FALLBACK");
            setHeroBgMediaRef(videoUrl);
          } else {
            setHeroMobileBgDetectedColor(fallback);
            setHeroMobileBgStatus("FALLBACK");
            setHeroMobileBgMediaRef(videoUrl);
          }
          return fallback;
        }

        const res = await fetch("/api/admin/minisite/hero-color", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "analyze-frames",
            slot: targetSlot,
            framesBase64,
          }),
        });

        const resData = await res.json();
        const detected = resData.hex || resData.detectedColor || null;

        if (res.ok && detected) {
          if (targetSlot === "hero") {
            setHeroBgMode("AUTO");
            setHeroBgDetectedColor(detected);
            setHeroBgStatus(resData.status || "SUCCESS");
            setHeroBgMediaRef(videoUrl);
          } else {
            setHeroMobileBgDetectedColor(detected);
            setHeroMobileBgStatus(resData.status || "SUCCESS");
            setHeroMobileBgMediaRef(videoUrl);
          }
          return detected;
        }

        const fallback = previousValidColor || DEFAULT_HERO_BACKGROUND;
        if (targetSlot === "hero") {
          setHeroBgDetectedColor(fallback);
          setHeroBgStatus("FALLBACK");
          setHeroBgMediaRef(videoUrl);
        } else {
          setHeroMobileBgDetectedColor(fallback);
          setHeroMobileBgStatus("FALLBACK");
          setHeroMobileBgMediaRef(videoUrl);
        }
        return fallback;
      } catch (err) {
        console.warn("Não foi possível analisar quadros do vídeo:", err);
        const fallback = previousValidColor || DEFAULT_HERO_BACKGROUND;
        if (targetSlot === "hero") {
          setHeroBgDetectedColor(fallback);
          setHeroBgStatus("FALLBACK");
          setHeroBgMediaRef(videoUrl);
        } else {
          setHeroMobileBgDetectedColor(fallback);
          setHeroMobileBgStatus("FALLBACK");
          setHeroMobileBgMediaRef(videoUrl);
        }
        return fallback;
      } finally {
        video.removeAttribute("src");
        video.load();
      }
    };

    const promise = run().finally(() => {
      if (ref.current === promise) {
        ref.current = null;
      }
    });
    ref.current = promise;
    return promise;
  };

  // Re-detecta manualmente a cor de fundo a partir da mídia atual (vídeo, imagem ou ZIP)
  const handleDetectHeroColor = async (slot: "hero" | "hero_mobile") => {
    setDetectingColorSlot(slot);
    setMediaError(null);
    setMediaFeedback(null);

    const slotLabel = slot === "hero" ? "Hero — Desktop" : "Hero — Mobile";
    const slotType = slot === "hero" ? heroMediaType : heroMobileMediaType;
    const slotUrl = slot === "hero" ? heroMediaUrl : heroMobileMediaUrl;
    const slotFrames = slot === "hero" ? heroFrames : heroMobileFrames;

    try {
      const hasMedia =
        slotType === "FRAME_ANIMATION" ? slotFrames.length > 0 : Boolean(slotUrl);

      if (!hasMedia) {
        setMediaError(`Envie uma mídia em ${slotLabel} antes de detectar a cor de fundo.`);
        return;
      }

      if (slotType === "VIDEO" && slotUrl) {
        const detected = await extractAndAnalyzeVideoFrames(slotUrl, slot);
        if (detected) {
          setHeroBgMode("AUTO");
          setHeroBgDetectedColor(detected);
          setMediaFeedback(
            `Cor de fundo detectada para ${slotLabel}: ${detected}. Clique em "Salvar Mídias do Site" para aplicar.`
          );
        } else {
          setMediaError(`Não foi possível detectar a cor automaticamente no vídeo de ${slotLabel}.`);
        }
        return;
      }

      const res = await fetch("/api/admin/minisite/hero-color", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyze-current",
          slot,
        }),
      });
      const data = await res.json().catch(() => null);
      const detected = data?.hex || data?.detectedColor || null;

      if (res.ok && detected) {
        setHeroBgMode("AUTO");
        setHeroBgDetectedColor(detected);
        setHeroBgStatus(data?.status || "SUCCESS");
        if (slot === "hero_mobile") {
          setHeroMobileBgDetectedColor(detected);
          setHeroMobileBgStatus(data?.status || "SUCCESS");
        }
        setMediaFeedback(
          `Cor de fundo detectada para ${slotLabel}: ${detected}. Clique em "Salvar Mídias do Site" para aplicar.`
        );
      } else {
        setMediaError(
          data?.error || `Não foi possível detectar a cor de fundo em ${slotLabel}.`
        );
      }
    } catch {
      setMediaError(`Erro de comunicação ao detectar cor de fundo de ${slotLabel}.`);
    } finally {
      setDetectingColorSlot(null);
    }
  };

  const handleUploadSlotMedia = async (
    slot: "hero" | "hero_mobile" | "about",
    file: File
  ) => {
    setUploadingSlot(slot);
    setMediaFeedback(null);
    setMediaError(null);
    try {
      const formData = new FormData();
      formData.append("slot", slot);
      formData.append("file", file);

      const res = await fetch("/api/admin/minisite/media/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setMediaError(`Erro no upload: ${data.error}`);
        return;
      }

      const detectedType = data.mediaType as string;
      const areaLabel =
        slot === "hero"
          ? "Hero — Desktop"
          : slot === "hero_mobile"
          ? "Hero — Mobile"
          : "Sobre Mim";

      if (slot === "hero") {
        trackAbandonedUrls(heroMediaUrl, heroPosterUrl, heroBgMediaRef, ...heroFrames);
        setHeroMediaType(detectedType);
        setHeroPlaybackSpeed(1);
        setHeroLoop(true);
        setHeroAutoplay(true);
        setHeroBgMode("AUTO");

        if (detectedType === "FRAME_ANIMATION") {
          setHeroFrameCount(data.frameCount || 0);
          setHeroFrames(data.frames || []);
          setHeroPosterUrl(data.posterUrl || null);
          setHeroMediaUrl(data.frames?.[0] || null);
          const color = data.detectedBgColor || heroBgDetectedColor || DEFAULT_HERO_BACKGROUND;
          setHeroBgDetectedColor(color);
          setHeroBgStatus(data.detectedBgColor ? data.detectionStatus || "SUCCESS" : "FALLBACK");
          setHeroBgMediaRef(data.frames?.[0] || null);
        } else if (detectedType === "VIDEO") {
          setHeroFrames([]);
          setHeroFrameCount(0);
          setHeroMediaUrl(data.url);
          setHeroPosterUrl(data.url);
          if (data.url) {
            extractAndAnalyzeVideoFrames(data.url, "hero");
          }
        } else {
          setHeroFrames([]);
          setHeroFrameCount(0);
          setHeroMediaUrl(data.url);
          setHeroPosterUrl(data.url);
          const color = data.detectedBgColor || heroBgDetectedColor || DEFAULT_HERO_BACKGROUND;
          setHeroBgDetectedColor(color);
          setHeroBgStatus(data.detectedBgColor ? data.detectionStatus || "SUCCESS" : "FALLBACK");
          setHeroBgMediaRef(data.url || null);
        }
      } else if (slot === "hero_mobile") {
        trackAbandonedUrls(
          heroMobileMediaUrl,
          heroMobilePosterUrl,
          heroMobileBgMediaRef,
          ...heroMobileFrames
        );
        setHeroMobileMediaType(detectedType);
        setHeroMobilePlaybackSpeed(1);
        setHeroMobileLoop(true);
        setHeroMobileAutoplay(true);

        if (detectedType === "FRAME_ANIMATION") {
          setHeroMobileFrameCount(data.frameCount || 0);
          setHeroMobileFrames(data.frames || []);
          setHeroMobilePosterUrl(data.posterUrl || null);
          setHeroMobileMediaUrl(data.frames?.[0] || null);
          const color = data.detectedBgColor || heroMobileBgDetectedColor || DEFAULT_HERO_BACKGROUND;
          setHeroMobileBgDetectedColor(color);
          setHeroMobileBgStatus(
            data.detectedBgColor ? data.detectionStatus || "SUCCESS" : "FALLBACK"
          );
          setHeroMobileBgMediaRef(data.frames?.[0] || null);
        } else if (detectedType === "VIDEO") {
          setHeroMobileFrames([]);
          setHeroMobileFrameCount(0);
          setHeroMobileMediaUrl(data.url);
          setHeroMobilePosterUrl(data.url);
          if (data.url) {
            extractAndAnalyzeVideoFrames(data.url, "hero_mobile");
          }
        } else {
          setHeroMobileFrames([]);
          setHeroMobileFrameCount(0);
          setHeroMobileMediaUrl(data.url);
          setHeroMobilePosterUrl(data.url);
          const color = data.detectedBgColor || heroMobileBgDetectedColor || DEFAULT_HERO_BACKGROUND;
          setHeroMobileBgDetectedColor(color);
          setHeroMobileBgStatus(
            data.detectedBgColor ? data.detectionStatus || "SUCCESS" : "FALLBACK"
          );
          setHeroMobileBgMediaRef(data.url || null);
        }
      } else {
        trackAbandonedUrls(aboutMediaUrl, aboutPosterUrl, ...aboutFrames);
        setAboutMediaType(detectedType);
        setAboutPlaybackSpeed(1);
        setAboutLoop(true);
        setAboutAutoplay(true);

        if (detectedType === "FRAME_ANIMATION") {
          setAboutFrameCount(data.frameCount || 0);
          setAboutFrames(data.frames || []);
          setAboutPosterUrl(data.posterUrl || null);
          setAboutMediaUrl(data.frames?.[0] || null);
        } else {
          setAboutFrames([]);
          setAboutFrameCount(0);
          setAboutMediaUrl(data.url);
          setAboutPosterUrl(data.url);
        }
      }

      const formatLabel =
        detectedType === "FRAME_ANIMATION"
          ? `animação ZIP (${data.frameCount} quadros)`
          : detectedType === "VIDEO"
          ? "vídeo"
          : "imagem";

      setMediaFeedback(
        `Mídia enviada para "${areaLabel}" e reconhecida como ${formatLabel}. Clique em "Salvar Mídias do Site" ou salve a seção para publicar.`
      );
    } catch {
      setMediaError("Erro de conexão ao enviar arquivo de mídia.");
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleRemoveSlotMedia = (slot: "hero" | "hero_mobile" | "about") => {
    setMediaError(null);
    if (slot === "hero") {
      trackAbandonedUrls(heroMediaUrl, heroPosterUrl, heroBgMediaRef, ...heroFrames);
      setHeroMediaUrl(null);
      setHeroPosterUrl(null);
      setHeroFrames([]);
      setHeroFrameCount(0);
      setHeroMediaType("IMAGE");
      setHeroPlaybackSpeed(1);
      setHeroBgDetectedColor(null);
      setHeroBgStatus("IDLE");
      setHeroBgMediaRef(null);
    } else if (slot === "hero_mobile") {
      trackAbandonedUrls(
        heroMobileMediaUrl,
        heroMobilePosterUrl,
        heroMobileBgMediaRef,
        ...heroMobileFrames
      );
      setHeroMobileMediaUrl(null);
      setHeroMobilePosterUrl(null);
      setHeroMobileFrames([]);
      setHeroMobileFrameCount(0);
      setHeroMobileMediaType("IMAGE");
      setHeroMobilePlaybackSpeed(1);
      setHeroMobileBgDetectedColor(null);
      setHeroMobileBgStatus("IDLE");
      setHeroMobileBgMediaRef(null);
    } else {
      trackAbandonedUrls(aboutMediaUrl, aboutPosterUrl, ...aboutFrames);
      setAboutMediaUrl(null);
      setAboutPosterUrl(null);
      setAboutFrames([]);
      setAboutFrameCount(0);
      setAboutMediaType("IMAGE");
      setAboutPlaybackSpeed(1);
    }
    setMediaFeedback(
      'Mídia removida da prévia. Clique em "Salvar Mídias do Site" ou salve a seção para confirmar.'
    );
  };

  const handleSaveMediaSettings = async (): Promise<boolean> => {
    if (isSavingMedia || uploadingSlot !== null) return false;
    setIsSavingMedia(true);
    setMediaFeedback(null);
    setMediaError(null);
    try {
      let resolvedHeroBgColor = heroBgDetectedColor;
      let resolvedHeroBgStatus = heroBgStatus;
      if (pendingHeroColorRef.current) {
        const computed = await pendingHeroColorRef.current;
        if (computed) {
          resolvedHeroBgColor = computed;
          resolvedHeroBgStatus = "SUCCESS";
        }
      }

      let resolvedHeroMobileBgColor = heroMobileBgDetectedColor;
      let resolvedHeroMobileBgStatus = heroMobileBgStatus;
      if (pendingHeroMobileColorRef.current) {
        const computed = await pendingHeroMobileColorRef.current;
        if (computed) {
          resolvedHeroMobileBgColor = computed;
          resolvedHeroMobileBgStatus = "SUCCESS";
        }
      }

      const resolvedHeroBgMode = heroBgMode === "MANUAL" ? "MANUAL" : "AUTO";
      const res = await fetch("/api/admin/minisite/media/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hero: {
            mediaType: heroMediaType,
            mediaUrl: heroMediaUrl,
            posterUrl: heroPosterUrl,
            fps: heroFps,
            playbackSpeed: heroPlaybackSpeed,
            loop: heroLoop,
            autoplay: heroAutoplay,
            playbackMode: heroPlaybackMode,
            playbackDirection: heroPlaybackDirection,
            positioning: heroPositioning,
            frameCount: heroFrameCount,
            frames: heroFrames,
            bgMode: resolvedHeroBgMode,
            bgDetectedColor: resolvedHeroBgColor,
            bgCustomColor: heroBgCustomColor,
            bgStatus: resolvedHeroBgStatus,
            bgMediaRef: heroBgMediaRef,
          },
          heroMobile: {
            mediaType: heroMobileMediaType,
            mediaUrl: heroMobileMediaUrl,
            posterUrl: heroMobilePosterUrl,
            fps: heroMobileFps,
            playbackSpeed: heroMobilePlaybackSpeed,
            loop: heroMobileLoop,
            autoplay: heroMobileAutoplay,
            playbackMode: heroMobilePlaybackMode,
            playbackDirection: heroMobilePlaybackDirection,
            positioning: heroMobilePositioning,
            frameCount: heroMobileFrameCount,
            frames: heroMobileFrames,
            bgDetectedColor: resolvedHeroMobileBgColor,
            bgStatus: resolvedHeroMobileBgStatus,
            bgMediaRef: heroMobileBgMediaRef,
          },
          about: {
            mediaType: aboutMediaType,
            mediaUrl: aboutMediaUrl,
            posterUrl: aboutPosterUrl,
            fps: aboutFps,
            playbackSpeed: aboutPlaybackSpeed,
            loop: aboutLoop,
            autoplay: aboutAutoplay,
            playbackMode: aboutPlaybackMode,
            playbackDirection: aboutPlaybackDirection,
            positioning: aboutPositioning,
            frameCount: aboutFrameCount,
            frames: aboutFrames,
          },
          abandonedUrls: Array.from(abandonedMediaUrlsRef.current),
        }),
      });

      const data = await res.json();
      if (res.ok) {
        abandonedMediaUrlsRef.current.clear();
        setHeroBgMode(resolvedHeroBgMode);
        setHeroBgDetectedColor(resolvedHeroBgColor);
        setHeroBgStatus(resolvedHeroBgStatus);
        setHeroMobileBgDetectedColor(resolvedHeroMobileBgColor);
        setHeroMobileBgStatus(resolvedHeroMobileBgStatus);
        setSavedHeroSnapshot(
          buildHeroMediaSnapshot({
            heroMediaType,
            heroMediaUrl,
            heroPosterUrl,
            heroPlaybackSpeed,
            heroBgMode: resolvedHeroBgMode,
            heroBgDetectedColor: resolvedHeroBgColor,
            heroBgCustomColor,
            heroBgMediaRef,
            heroMobileMediaType,
            heroMobileMediaUrl,
            heroMobilePosterUrl,
            heroMobilePlaybackSpeed,
            heroMobileBgDetectedColor: resolvedHeroMobileBgColor,
            heroMobileBgMediaRef,
          })
        );
        setSavedAboutSnapshot(
          buildAboutMediaSnapshot({
            aboutMediaType,
            aboutMediaUrl,
            aboutPosterUrl,
            aboutPlaybackSpeed,
          })
        );
        const okMsg = "Configurações de mídia do Site salvas e publicadas com sucesso!";
        setMediaFeedback(okMsg);
        toast.success(okMsg);
        router.refresh();
        return true;
      }
      const errMsg = data.error || "Erro ao salvar mídias.";
      setMediaError(errMsg);
      toast.error(errMsg);
      return false;
    } catch {
      const errMsg = "Erro de rede ao salvar configurações de mídia.";
      setMediaError(errMsg);
      toast.error(errMsg);
      return false;
    } finally {
      setIsSavingMedia(false);
    }
  };

  const currentHeroSnapshot = buildHeroMediaSnapshot({
    heroMediaType,
    heroMediaUrl,
    heroPosterUrl,
    heroPlaybackSpeed,
    heroBgMode,
    heroBgDetectedColor,
    heroBgCustomColor,
    heroBgMediaRef,
    heroMobileMediaType,
    heroMobileMediaUrl,
    heroMobilePosterUrl,
    heroMobilePlaybackSpeed,
    heroMobileBgDetectedColor,
    heroMobileBgMediaRef,
  });
  const currentAboutSnapshot = buildAboutMediaSnapshot({
    aboutMediaType,
    aboutMediaUrl,
    aboutPosterUrl,
    aboutPlaybackSpeed,
  });

  const isHeroMediaDirty = savedHeroSnapshot !== "" && currentHeroSnapshot !== savedHeroSnapshot;
  const isAboutMediaDirty = savedAboutSnapshot !== "" && currentAboutSnapshot !== savedAboutSnapshot;
  const isMediaDirty = isHeroMediaDirty || isAboutMediaDirty;

  return {
    // Hero Desktop
    heroMediaType,
    heroMediaUrl,
    heroPosterUrl,
    heroFps,
    heroPlaybackSpeed,
    setHeroPlaybackSpeed,
    heroLoop,
    heroAutoplay,
    heroPlaybackMode,
    heroPlaybackDirection,
    heroPositioning,
    heroFrames,
    heroBgMode,
    setHeroBgMode,
    heroBgDetectedColor,
    setHeroBgDetectedColor,
    heroBgCustomColor,
    setHeroBgCustomColor,
    heroBgStatus,
    // Hero Mobile
    heroMobileMediaType,
    heroMobileMediaUrl,
    heroMobilePosterUrl,
    heroMobileFps,
    heroMobilePlaybackSpeed,
    setHeroMobilePlaybackSpeed,
    heroMobileLoop,
    heroMobileAutoplay,
    heroMobilePlaybackMode,
    heroMobilePlaybackDirection,
    heroMobilePositioning,
    heroMobileFrames,
    heroMobileBgDetectedColor,
    setHeroMobileBgDetectedColor,
    heroMobileBgStatus,
    // Sobre Mim
    aboutMediaType,
    aboutMediaUrl,
    aboutPosterUrl,
    aboutFps,
    aboutPlaybackSpeed,
    setAboutPlaybackSpeed,
    aboutLoop,
    aboutAutoplay,
    aboutPlaybackMode,
    aboutPlaybackDirection,
    aboutPositioning,
    aboutFrames,
    // Status & Handlers
    uploadingSlot,
    detectingColorSlot,
    mediaFeedback,
    setMediaFeedback,
    mediaError,
    isSavingMedia,
    isHeroMediaDirty,
    isAboutMediaDirty,
    isMediaDirty,
    handleDetectHeroColor,
    handleUploadSlotMedia,
    handleRemoveSlotMedia,
    handleSaveMediaSettings,
  };
}

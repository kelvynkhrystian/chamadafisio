"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useConfirm, useToast } from "@/components/ui/feedback-provider";
import { HealthMonitorCard } from "@/components/admin/health-monitor-card";
import {
  Video,
  Activity,
  Check,
  Calendar,
  Unlink,
  Link2,
  Info,
  ChevronDown,
  Copy,
  Save,
} from "pulsoicon-react";

export function VideoProvidersTab() {
  const router = useRouter();
  const confirm = useConfirm();
  const { toast } = useToast();

  // Estados dos Provedores de Vídeo
  const [videoProviders, setVideoProviders] = useState<any[]>([]);
  const [activeVideoKey, setActiveVideoKey] = useState<string>("PEERJS");
  const [jitsiDomain, setJitsiDomain] = useState<string>("meet.jit.si");
  const [isTestingJitsi, setIsTestingJitsi] = useState(false);
  const [jitsiTestFeedback, setJitsiTestFeedback] = useState<{ success: boolean; message: string } | null>(null);

  // PeerJS
  const [peerJsHost, setPeerJsHost] = useState("");
  const [peerJsPort, setPeerJsPort] = useState<number | string>(9000);
  const [peerJsPath, setPeerJsPath] = useState("/peerjs");
  const [peerJsSecure, setPeerJsSecure] = useState(false);
  const [isTestingPeerJs, setIsTestingPeerJs] = useState(false);
  const [peerJsTestFeedback, setPeerJsTestFeedback] = useState<{
    success: boolean;
    message: string;
    date?: string;
  } | null>(null);
  const activePeerTestRef = useRef<any>(null);

  // Google Meet
  const [googleMeetClientId, setGoogleMeetClientId] = useState("");
  const [googleMeetClientSecret, setGoogleMeetClientSecret] = useState("");
  const [googleMeetAccountEmail, setGoogleMeetAccountEmail] = useState<string | null>(null);
  const [googleMeetConnectedAt, setGoogleMeetConnectedAt] = useState<string | null>(null);
  const [googleMeetStatus, setGoogleMeetStatus] = useState<string | null>(null);
  const [isTestingGoogleMeet, setIsTestingGoogleMeet] = useState(false);
  const [googleMeetFeedback, setGoogleMeetFeedback] = useState<{
    success: boolean;
    message: string;
    meetUrl?: string;
  } | null>(null);
  const [isDisconnectingGoogle, setIsDisconnectingGoogle] = useState(false);
  const [isGoogleGuideOpen, setIsGoogleGuideOpen] = useState(false);
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  // Ações globais da seção
  const [videoFeedback, setVideoFeedback] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [isSavingVideo, setIsSavingVideo] = useState(false);
  const [savedVideoSnapshot, setSavedVideoSnapshot] = useState("");

  const buildVideoSnapshot = (p: {
    activeVideoKey: string;
    jitsiDomain: string;
    googleMeetClientId: string;
    googleMeetClientSecret: string;
  }) => JSON.stringify(p);

  const isVideoDirty =
    buildVideoSnapshot({
      activeVideoKey,
      jitsiDomain,
      googleMeetClientId,
      googleMeetClientSecret,
    }) !== savedVideoSnapshot;

  const refreshVideoProviders = async () => {
    try {
      const vidRes = await fetch("/api/admin/video-providers");
      if (!vidRes.ok) return;
      const vidData = await vidRes.json();
      setVideoProviders(vidData.providers || []);
      const nextActiveVideo = vidData.activeVideoProvider || "JITSI";
      setActiveVideoKey(nextActiveVideo);

      const jitsi = vidData.providers?.find((p: any) => p.key === "JITSI");
      const nextJitsiDomain = jitsi?.config?.domain || "meet.jit.si";
      if (jitsi) setJitsiDomain(nextJitsiDomain);

      const peer = vidData.providers?.find((p: any) => p.key === "PEERJS");
      if (peer) {
        setPeerJsHost(peer?.config?.host || "");
        setPeerJsPort(peer?.config?.port || 9000);
        setPeerJsPath(peer?.config?.path || "/peerjs");
        setPeerJsSecure(peer?.config?.secure ?? false);
      }

      const gmeet = vidData.providers?.find((p: any) => p.key === "GOOGLE_MEET");
      const nextGmeetId = gmeet?.config?.clientId || "";
      const nextGmeetSecret = gmeet?.config?.clientSecret || "";
      if (gmeet) {
        setGoogleMeetClientId(nextGmeetId);
        setGoogleMeetClientSecret(nextGmeetSecret);
        setGoogleMeetAccountEmail(gmeet.config?.accountEmail || null);
        setGoogleMeetConnectedAt(gmeet.config?.connectedAt || null);
        setGoogleMeetStatus(gmeet.status || gmeet.config?.status || null);
      }

      setSavedVideoSnapshot(
        buildVideoSnapshot({
          activeVideoKey: nextActiveVideo,
          jitsiDomain: nextJitsiDomain,
          googleMeetClientId: nextGmeetId,
          googleMeetClientSecret: nextGmeetSecret,
        })
      );
    } catch {
      // Silencioso em atualização secundária
    }
  };

  useEffect(() => {
    refreshVideoProviders();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const googleConnected = params.get("google_connected");
      const errorParam = params.get("error");

      if (googleConnected === "1") {
        setGoogleMeetFeedback({
          success: true,
          message:
            'Conta Google conectada com sucesso via OAuth! Clique em "Testar Emissão" ou defina o Google Meet como provedor ativo.',
        });
      } else if (errorParam && (errorParam.toLowerCase().includes("google") || errorParam.toLowerCase().includes("oauth"))) {
        setGoogleMeetFeedback({
          success: false,
          message: errorParam,
        });
      }
    }
  }, []);

  // Conectar Conta Google OAuth
  const handleConnectGoogle = () => {
    window.location.href = "/api/admin/integrations/google/auth";
  };

  // Desconectar Conta Google
  const handleDisconnectGoogle = async () => {
    const ok = await confirm({
      title: "Desconectar conta Google?",
      description:
        "O Google Meet deixará de gerar links automaticamente para novas teleconsultas até que você conecte a conta novamente.",
      confirmLabel: "Desconectar",
      variant: "danger",
    });
    if (!ok) return;

    setIsDisconnectingGoogle(true);
    setGoogleMeetFeedback(null);
    try {
      const res = await fetch("/api/admin/integrations/google/disconnect", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        const msg = data.message || "Conta Google desconectada com sucesso.";
        setGoogleMeetFeedback({ success: true, message: msg });
        toast.success(msg);
        await refreshVideoProviders();
      } else {
        const msg = data.error || "Erro ao desconectar conta Google.";
        setGoogleMeetFeedback({ success: false, message: msg });
        toast.error(msg);
      }
    } catch {
      const msg = "Erro de rede ao desconectar conta Google.";
      setGoogleMeetFeedback({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setIsDisconnectingGoogle(false);
    }
  };

  // Testar Integração Google Meet
  const handleTestGoogleMeet = async () => {
    setIsTestingGoogleMeet(true);
    setGoogleMeetFeedback(null);
    try {
      const res = await fetch("/api/admin/video-providers/google/test", {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setGoogleMeetFeedback({
          success: true,
          message: data.message || "Integração Google Meet validada com sucesso!",
          meetUrl: data.meetUrl,
        });
        await refreshVideoProviders();
      } else {
        setGoogleMeetFeedback({
          success: false,
          message: data.error || "Falha ao validar integração com Google Meet.",
        });
      }
    } catch {
      setGoogleMeetFeedback({
        success: false,
        message: "Erro de rede ao testar Google Meet.",
      });
    } finally {
      setIsTestingGoogleMeet(false);
    }
  };

  // Testar Conexão Jitsi Meet
  const handleTestJitsi = async () => {
    setIsTestingJitsi(true);
    setJitsiTestFeedback(null);
    try {
      const res = await fetch("/api/admin/video-providers/jitsi/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: jitsiDomain }),
      });
      const data = await res.json();
      if (res.ok) {
        setJitsiTestFeedback({
          success: true,
          message: data.message || "Servidor Jitsi acessível e operacional!",
        });
      } else {
        setJitsiTestFeedback({
          success: false,
          message: data.error || "Falha ao alcançar o servidor Jitsi.",
        });
      }
    } catch {
      setJitsiTestFeedback({
        success: false,
        message: "Erro de rede ao testar servidor Jitsi.",
      });
    } finally {
      setIsTestingJitsi(false);
    }
  };

  // Testar Conexão Real de Sinalização PeerJS (WebRTC Signaling Test)
  const handleTestPeerJs = async () => {
    if (isTestingPeerJs) return;

    if (activePeerTestRef.current) {
      try {
        activePeerTestRef.current.destroy();
      } catch {}
      activePeerTestRef.current = null;
    }

    setIsTestingPeerJs(true);
    setPeerJsTestFeedback(null);

    let isCompleted = false;
    let timeoutId: NodeJS.Timeout | null = null;
    let peerInstance: any = null;

    const cleanup = () => {
      if (isCompleted) return;
      isCompleted = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (peerInstance) {
        try {
          peerInstance.removeAllListeners();
          peerInstance.destroy();
        } catch (e) {
          console.warn("[PSI WebRTC Test] Erro ao destruir peer de teste:", e);
        }
        peerInstance = null;
      }
      activePeerTestRef.current = null;
    };

    try {
      const { default: Peer } = await import("peerjs");

      const testPromise = new Promise<{ success: boolean; message: string; date: string }>((resolve, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error("TIMEOUT"));
        }, 7000);

        try {
          const isCloud = !peerJsHost || peerJsHost === "0.peerjs.com";
          const testPeer = isCloud
            ? new Peer()
            : new Peer({
                host: peerJsHost,
                port: Number(peerJsPort) || 9000,
                path: peerJsPath || "/peerjs",
                secure: peerJsSecure,
              });

          peerInstance = testPeer;
          activePeerTestRef.current = testPeer;

          testPeer.on("open", (assignedId) => {
            console.log(`[PSI WebRTC Test] Conexão validada. ID temporário: ${assignedId}`);
            resolve({
              success: true,
              message: "Sinalização disponível e conectada com sucesso.",
              date: new Date().toISOString(),
            });
          });

          testPeer.on("error", (err: any) => {
            console.warn("[PSI WebRTC Test] Erro reportado pelo PeerJS:", err);
            const errType = err?.type || "";
            let userMsg = "Não foi possível conectar à sinalização.";
            if (errType === "network" || errType === "disconnected") {
              userMsg = "Falha de rede ao conectar à sinalização.";
            } else if (errType === "server-error" || errType === "socket-error" || errType === "socket-closed") {
              userMsg = "Serviço de sinalização temporariamente indisponível.";
            } else if (err?.message) {
              userMsg = `Falha na sinalização (${err.message})`;
            }
            resolve({
              success: false,
              message: userMsg,
              date: new Date().toISOString(),
            });
          });
        } catch (initErr: any) {
          reject(initErr);
        }
      });

      const result = await testPromise;
      cleanup();

      setPeerJsTestFeedback({
        success: result.success,
        message: result.message,
        date: result.date,
      });

      await fetch("/api/admin/video-providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientTestStatus: result.success ? "SUCCESS" : "FAILED",
          clientErrorMessage: result.success ? undefined : result.message,
        }),
      }).catch(() => {});

      await refreshVideoProviders();
    } catch (err: any) {
      cleanup();
      const isTimeout = err?.message === "TIMEOUT";
      const errorMsg = isTimeout
        ? "Tempo limite de conexão esgotado ao contatar o servidor de sinalização."
        : "Não foi possível conectar à sinalização.";

      setPeerJsTestFeedback({
        success: false,
        message: errorMsg,
        date: new Date().toISOString(),
      });

      await fetch("/api/admin/video-providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientTestStatus: "FAILED",
          clientErrorMessage: errorMsg,
        }),
      }).catch(() => {});

      await refreshVideoProviders();
    } finally {
      setIsTestingPeerJs(false);
    }
  };

  // Salva Provedores de Vídeo
  const handleSaveVideoProviders = async () => {
    if (isSavingVideo) return;
    setIsSavingVideo(true);
    setVideoFeedback(null);
    setVideoError(null);

    try {
      const res = await fetch("/api/admin/video-providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activeVideoProvider: activeVideoKey,
          jitsiDomain,
          googleMeetClientId: googleMeetClientId || null,
          googleMeetClientSecret: googleMeetClientSecret || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setVideoError(data.error || "Erro ao salvar provedor de vídeo.");
      } else {
        await refreshVideoProviders();
        setVideoFeedback("Configurações de teleconsulta atualizadas com sucesso.");
        router.refresh();
      }
    } catch {
      setVideoError("Erro ao atualizar provedor de vídeo.");
    } finally {
      setIsSavingVideo(false);
    }
  };

  const googleProvider = videoProviders.find((p) => p.key === "GOOGLE_MEET");

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/20 text-xs text-[#171717] dark:text-[#F5F5F5] space-y-1">
        <p className="font-semibold flex items-center gap-1.5">
          <Video className="h-4 w-4 text-[var(--primary)]" />
          <span>Opções de Teleconsulta e Provedores de Vídeo</span>
        </p>
        <p>
          O Chamada PSI oferece suporte a 3 provedores de videoconferência com redundância inteligente. Apenas{" "}
          <strong>um provedor padrão ativo</strong> é selecionado por instalação. Alterar o padrão afeta novos
          atendimentos, preservando as consultas já agendadas com seus links originais.
        </p>
      </div>

      {/* Monitor de Disponibilidade 12h — Específico de Consultas Virtuais */}
      <HealthMonitorCard mode="video" onRefreshParent={refreshVideoProviders} />

      {videoFeedback && <Alert variant="success">{videoFeedback}</Alert>}
      {videoError && <Alert variant="destructive">{videoError}</Alert>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
        {/* ================= CARD 1: PSI TELECONSULTA (PEERJS) ================= */}
        <Card
          className={`flex flex-col justify-between transition-all ${
            activeVideoKey === "PEERJS"
              ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-[var(--primary)]/10"
              : "border-[#E5E5E5] dark:border-[#2C2C2C]"
          }`}
        >
          <div className="flex-1 flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-bold">PSI Teleconsulta</CardTitle>
                  <Badge
                    variant="outline"
                    className="border-[var(--primary)]/30 text-[var(--primary-text,var(--primary))] dark:text-[var(--primary)] bg-[var(--primary)]/10 text-[10px] font-semibold"
                  >
                    Padrão PSI
                  </Badge>
                </div>
                {activeVideoKey === "PEERJS" ? (
                  <Badge variant="success" className="text-[10px]">
                    Provedor Ativo
                  </Badge>
                ) : isTestingPeerJs ? (
                  <Badge variant="outline" className="text-[10px] animate-pulse">
                    Verificando conexão...
                  </Badge>
                ) : peerJsTestFeedback?.success === true ? (
                  <Badge variant="success" className="text-[10px]">
                    Sinalização disponível
                  </Badge>
                ) : peerJsTestFeedback?.success === false ? (
                  <Badge variant="destructive" className="text-[10px]">
                    Sinalização indisponível
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Pronto para Uso
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs pt-1 leading-relaxed">
                Videochamadas integradas diretamente ao PSI com criptografia ponto a ponto (WebRTC).
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3 text-xs pt-0 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestPeerJs}
                  disabled={isTestingPeerJs}
                  className="w-full gap-2 text-xs"
                >
                  <Activity className={`h-3.5 w-3.5 ${isTestingPeerJs ? "animate-spin" : ""}`} />
                  <span>
                    {isTestingPeerJs ? "Verificando conexão..." : "Verificar Conexão de Sinalização"}
                  </span>
                </Button>

                {peerJsTestFeedback && (
                  <Alert
                    variant={peerJsTestFeedback.success ? "success" : "destructive"}
                    title={peerJsTestFeedback.success ? "Sinalização Disponível" : "Sinalização Indisponível"}
                  >
                    <div className="text-[11px] space-y-0.5">
                      <p>{peerJsTestFeedback.message}</p>
                      {peerJsTestFeedback.date && (
                        <p className="text-[10px] opacity-75">
                          Verificado em: {new Date(peerJsTestFeedback.date).toLocaleString("pt-BR")}
                        </p>
                      )}
                    </div>
                  </Alert>
                )}
              </div>
            </CardContent>
          </div>

          <div className="p-4 pt-0">
            <Button
              type="button"
              variant={activeVideoKey === "PEERJS" ? "primary" : "secondary"}
              onClick={() => {
                setActiveVideoKey("PEERJS");
                setVideoError(null);
                setVideoFeedback(
                  'Provedor padrão alterado para "PSI Teleconsulta". Clique em "Salvar Alterações" para persistir.'
                );
              }}
              className="w-full text-xs gap-1.5"
            >
              {activeVideoKey === "PEERJS" ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Provedor Ativo</span>
                </>
              ) : (
                <span>Definir como Padrão</span>
              )}
            </Button>
          </div>
        </Card>

        {/* ================= CARD 2: JITSI MEET ================= */}
        <Card
          className={`flex flex-col justify-between transition-all ${
            activeVideoKey === "JITSI"
              ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-[var(--primary)]/10"
              : "border-[#E5E5E5] dark:border-[#2C2C2C]"
          }`}
        >
          <div className="flex-1 flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-bold">Jitsi Meet</CardTitle>
                {activeVideoKey === "JITSI" ? (
                  <Badge variant="success" className="text-[10px]">
                    Provedor Ativo
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Alternativa
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs pt-1 leading-relaxed">
                Salas abertas ou servidor dedicado Jitsi Meet.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3 text-xs pt-0 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="font-medium text-[#404040] dark:text-[#D0D0D0]">
                    Domínio Jitsi Meet
                  </label>
                  <Input
                    placeholder="meet.jit.si"
                    value={jitsiDomain}
                    onChange={(e) => {
                      setJitsiDomain(e.target.value);
                      setVideoFeedback(null);
                      setVideoError(null);
                    }}
                  />
                  <p className="text-[10px] text-[#737373] dark:text-[#A6A6A6]">
                    Padrão público <code>meet.jit.si</code> ou servidor corporativo dedicado.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestJitsi}
                  disabled={isTestingJitsi || !jitsiDomain}
                  className="w-full gap-2 text-xs"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>{isTestingJitsi ? "Testando Jitsi..." : "Testar Servidor Jitsi"}</span>
                </Button>

                {jitsiTestFeedback && (
                  <Alert
                    variant={jitsiTestFeedback.success ? "success" : "destructive"}
                    title={jitsiTestFeedback.success ? "Jitsi Operacional" : "Falha na Conexão Jitsi"}
                  >
                    <p className="text-[11px]">{jitsiTestFeedback.message}</p>
                  </Alert>
                )}
              </div>
            </CardContent>
          </div>

          <div className="p-4 pt-0">
            <Button
              type="button"
              variant={activeVideoKey === "JITSI" ? "primary" : "secondary"}
              onClick={() => {
                setActiveVideoKey("JITSI");
                setVideoError(null);
                setVideoFeedback(
                  'Provedor padrão alterado para "Jitsi Meet". Clique em "Salvar Alterações" para persistir.'
                );
              }}
              className="w-full text-xs gap-1.5"
            >
              {activeVideoKey === "JITSI" ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Provedor Ativo</span>
                </>
              ) : (
                <span>Definir como Padrão</span>
              )}
            </Button>
          </div>
        </Card>

        {/* ================= CARD 3: GOOGLE MEET ================= */}
        <Card
          className={`flex flex-col justify-between transition-all ${
            activeVideoKey === "GOOGLE_MEET"
              ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/20 bg-[var(--primary)]/10"
              : "border-[#E5E5E5] dark:border-[#2C2C2C]"
          }`}
        >
          <div className="flex-1 flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-bold">Google Meet</CardTitle>
                {activeVideoKey === "GOOGLE_MEET" ? (
                  <Badge variant="success" className="text-[10px]">
                    Provedor Ativo
                  </Badge>
                ) : googleMeetStatus === "CONNECTED" ? (
                  <Badge variant="success" className="text-[10px]">
                    Conectado
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Alternativa
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs pt-1 leading-relaxed">
                Geração de links de reunião via Google Calendar com integração OAuth 2.0.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3 text-xs pt-0 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="font-medium text-[#404040] dark:text-[#D0D0D0]">
                    Client ID Google Cloud (OAuth 2.0)
                  </label>
                  <Input
                    placeholder="ex: 123456789-xxxx.apps.googleusercontent.com"
                    value={googleMeetClientId}
                    onChange={(e) => setGoogleMeetClientId(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-[#404040] dark:text-[#D0D0D0]">
                    Client Secret Google Cloud
                  </label>
                  <Input
                    type="password"
                    placeholder={
                      googleProvider?.config?.hasClientSecret ? "••••••••" : "Cole o Client Secret aqui"
                    }
                    value={googleMeetClientSecret}
                    onChange={(e) => setGoogleMeetClientSecret(e.target.value)}
                  />
                  <p className="text-[10px] text-[#737373] dark:text-[#A6A6A6]">
                    Armazenado com segurança criptografada no servidor. Nunca exposto na interface.
                  </p>
                </div>

                {googleMeetStatus === "CONNECTED" && googleMeetAccountEmail ? (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        Conta Google Conectada
                      </span>
                      <Badge variant="success" className="text-[10px]">
                        Ativo
                      </Badge>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 break-words">
                      <strong className="break-all">{googleMeetAccountEmail}</strong>
                      {googleMeetConnectedAt && (
                        <span className="block text-[10px] opacity-75 mt-0.5">
                          Conectado em: {new Date(googleMeetConnectedAt).toLocaleString("pt-BR")}
                        </span>
                      )}
                    </p>

                    <div className="pt-1 flex flex-col sm:flex-row gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleTestGoogleMeet}
                        disabled={isTestingGoogleMeet}
                        className="flex-1 gap-1.5 text-xs"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>{isTestingGoogleMeet ? "Testando..." : "Testar Emissão"}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={handleDisconnectGoogle}
                        disabled={isDisconnectingGoogle}
                        className="w-full sm:w-auto gap-1.5 text-xs"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        <span>{isDisconnectingGoogle ? "Desconectando..." : "Desconectar"}</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-1">
                    <Button
                      type="button"
                      onClick={handleConnectGoogle}
                      disabled={
                        !googleMeetClientId ||
                        (!googleMeetClientSecret && !googleProvider?.config?.hasClientSecret)
                      }
                      className="w-full gap-2 text-xs"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Conectar Conta Google via OAuth</span>
                    </Button>
                    {(!googleMeetClientId ||
                      (!googleMeetClientSecret && !googleProvider?.config?.hasClientSecret)) && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1.5 text-center">
                        * Preencha e salve o Client ID e Client Secret antes de autorizar.
                      </p>
                    )}
                  </div>
                )}

                {googleMeetFeedback && (
                  <Alert
                    variant={googleMeetFeedback.success ? "success" : "destructive"}
                    title={googleMeetFeedback.success ? "Integração Validada" : "Falha na Validação"}
                  >
                    <div className="text-[11px] space-y-1">
                      <p>{googleMeetFeedback.message}</p>
                      {googleMeetFeedback.meetUrl && (
                        <p className="text-[10px] font-mono break-all text-[var(--primary)]">
                          Sala gerada com sucesso: {googleMeetFeedback.meetUrl}
                        </p>
                      )}
                    </div>
                  </Alert>
                )}
              </div>
            </CardContent>
          </div>

          <div className="p-4 pt-0">
            <Button
              type="button"
              variant={activeVideoKey === "GOOGLE_MEET" ? "primary" : "secondary"}
              onClick={() => {
                setActiveVideoKey("GOOGLE_MEET");
                setVideoError(null);
                setVideoFeedback(
                  'Provedor padrão alterado para "Google Meet". Clique em "Salvar Alterações" para persistir.'
                );
              }}
              disabled={googleMeetStatus !== "CONNECTED"}
              className="w-full text-xs gap-1.5"
            >
              {activeVideoKey === "GOOGLE_MEET" ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Provedor Ativo</span>
                </>
              ) : (
                <span>Definir como Padrão</span>
              )}
            </Button>

            {googleMeetStatus !== "CONNECTED" && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400 text-center pt-1.5 leading-tight">
                * Requer conta Google conectada via OAuth.
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* ================= GUIA GOOGLE MEET ================= */}
      <Card className="border-[#E5E5E5] dark:border-[#2C2C2C] overflow-hidden">
        <button
          type="button"
          onClick={() => setIsGoogleGuideOpen((prev) => !prev)}
          className="w-full flex items-center justify-between p-4 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[var(--primary)] shrink-0" />
            <span className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5]">
              Como configurar o Google Meet (Google Cloud Console)
            </span>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-[#737373] transition-transform duration-200 ${
              isGoogleGuideOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {isGoogleGuideOpen && (
          <CardContent className="p-4 text-xs text-[#525252] dark:text-[#A6A6A6] space-y-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <ol className="list-decimal list-inside space-y-2">
              <li>
                Acesse o{" "}
                <a
                  href="https://console.cloud.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--primary)] underline font-medium"
                >
                  Google Cloud Console
                </a>{" "}
                e crie ou selecione um projeto.
              </li>
              <li>
                Ative a <strong>Google Calendar API</strong> no menu <em>APIs e Serviços &gt; Biblioteca</em>.
              </li>
              <li>
                Em <em>Tela de consentimento OAuth</em>, selecione o tipo de usuário Externo, informe o nome do aplicativo e inclua seu e-mail de contato.
              </li>
              <li>
                Em <em>Credenciais &gt; Criar Credenciais &gt; ID do cliente OAuth</em>, selecione <strong>Aplicativo da Web</strong>.
              </li>
              <li>
                Adicione a seguinte <strong>URI de redirecionamento autorizada</strong>:
                <div className="mt-1.5 flex items-center gap-2 p-2 bg-[#F5F5F5] dark:bg-[#1A1A1A] rounded-lg border border-[#E5E5E5] dark:border-[#333333]">
                  <code className="text-[11px] font-mono text-[#171717] dark:text-[#F5F5F5] break-all flex-1">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/api/admin/integrations/google/callback`
                      : "http://localhost:3000/api/admin/integrations/google/callback"}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const uri = `${window.location.origin}/api/admin/integrations/google/callback`;
                      navigator.clipboard.writeText(uri);
                      setCopiedRedirectUri(true);
                      setTimeout(() => setCopiedRedirectUri(false), 2000);
                    }}
                    className="h-7 px-2 text-xs shrink-0"
                  >
                    {copiedRedirectUri ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copiar URI</span>
                      </>
                    )}
                  </Button>
                </div>
              </li>
              <li>
                Copie o <strong>Client ID</strong> e o <strong>Client Secret</strong> gerados, cole-os no cartão do Google Meet acima, clique em <strong>Salvar Alterações</strong> e, em seguida, em <strong>Conectar Conta Google via OAuth</strong>.
              </li>
            </ol>
          </CardContent>
        )}
      </Card>

      <div className="flex justify-end pt-2">
        <Button
          type="button"
          onClick={handleSaveVideoProviders}
          disabled={!isVideoDirty || isSavingVideo}
          isLoading={isSavingVideo}
          className="w-full sm:w-auto gap-2 text-xs"
        >
          {!isSavingVideo && <Save className="h-4 w-4" />}
          <span>{isSavingVideo ? "Salvando..." : "Salvar Alterações"}</span>
        </Button>
      </div>
    </div>
  );
}

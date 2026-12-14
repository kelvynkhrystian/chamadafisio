"use client";

import { RemindersNav } from "@/components/admin/reminders-nav";
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Eye, Save, RotateCcw, BellRing } from "pulsoicon-react";

interface NotificationTemplate {
  id: string;
  eventType: string;
  title: string;
  body: string;
  deliveryMode: "APP_ONLY" | "APP_EMAIL" | "ALL_CHANNELS";
}

const groups = [
  { label: "Consultas", includes: (key: string) => key.startsWith("APPOINTMENT_") },
  { label: "Pagamentos", includes: (key: string) => key.startsWith("PAYMENT_") },
  { label: "Pacotes", includes: (key: string) => key.startsWith("PACKAGE_") },
  { label: "Documentos e formulários", includes: (key: string) => /^(ANAMNESIS|DOCUMENT)_/.test(key) },
  { label: "Avisos ao profissional", includes: (key: string) => key.startsWith("ADMIN_") },
];

export default function AdminRemindersPage() {
  const [professionalName, setProfessionalName] = useState("Profissional");
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [selectedEventType, setSelectedEventType] = useState<string>("");
  const [editedTitle, setEditedTitle] = useState("");
  const [editedBody, setEditedBody] = useState("");
  const [editedMode, setEditedMode] = useState<"APP_ONLY" | "APP_EMAIL">("APP_ONLY");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateFeedback, setTemplateFeedback] = useState<string | null>(null);

  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/admin/notification-templates");
      if (res.ok) {
        const { templates: data, identity }: { templates: NotificationTemplate[]; identity: { professionalName: string } } = await res.json();
        setProfessionalName(identity.professionalName);
        setTemplates(data);
        if (data.length > 0) {
          setSelectedEventType(data[0].eventType);
          setEditedTitle(data[0].title);
          setEditedBody(data[0].body);
          setEditedMode(data[0].deliveryMode === "APP_ONLY" ? "APP_ONLY" : "APP_EMAIL");
        }
      }
    } catch (e) {
      console.error("Falha ao carregar templates de lembretes:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const handleSelectTemplate = (evt: string) => {
    setSelectedEventType(evt);
    const found = templates.find((t) => t.eventType === evt);
    if (found) {
      setEditedTitle(found.title);
      setEditedBody(found.body);
      setEditedMode(found.deliveryMode === "APP_ONLY" ? "APP_ONLY" : "APP_EMAIL");
    }
    setTemplateFeedback(null);
  };

  const handleSaveTemplate = async () => {
    if (!selectedEventType) return;
    setIsSavingTemplate(true);
    setTemplateFeedback(null);

    try {
      const res = await fetch(`/api/admin/notification-templates/${selectedEventType}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editedTitle,
          body: editedBody,
          deliveryMode: editedMode,
        }),
      });

      if (res.ok) {
        setTemplates((prev) =>
          prev.map((t) =>
            t.eventType === selectedEventType
              ? { ...t, title: editedTitle, body: editedBody, deliveryMode: editedMode }
              : t
          )
        );
        setTemplateFeedback("Template de mensagem atualizado com sucesso!");
        setTimeout(() => setTemplateFeedback(null), 4000);
      }
    } catch (e) {
      console.error("Erro ao salvar template:", e);
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleRestoreTemplateDefault = async () => {
    if (!selectedEventType) return;
    setIsSavingTemplate(true);
    try {
      const res = await fetch("/api/admin/notification-templates/restore-default", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventType: selectedEventType }),
      });
      if (res.ok) {
        const data = await res.json();
        setEditedTitle(data.template.title);
        setEditedBody(data.template.body);
        setEditedMode(data.template.deliveryMode);
        setTemplates((prev) =>
          prev.map((t) => (t.eventType === selectedEventType ? data.template : t))
        );
        setTemplateFeedback("Template restaurado para o padrão do sistema.");
        setTimeout(() => setTemplateFeedback(null), 4000);
      }
    } catch (e) {
      console.error("Erro ao restaurar template padrão:", e);
    } finally {
      setIsSavingTemplate(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 w-full">
        <div className="h-8 w-60 bg-[#E5E5E5] dark:bg-[#242424] rounded animate-pulse" />
        <div className="h-20 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-96 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
          <div className="lg:col-span-2 h-96 bg-[#E5E5E5] dark:bg-[#242424] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const previewVariables: Record<string, string> = {
    nome_paciente: "Nome do paciente",
    nome_profissional: professionalName,
    servico: "Psicoterapia Individual",
    data: "20/12/2026",
    hora: "14:30",
    valor: "R$ 180,00",
    local: "Sala virtual",
    link_consulta: "Link da consulta",
  };
  const renderPreview = (value: string) =>
    value.replace(/\{(\w+)\}/g, (token, key: string) => previewVariables[key] ?? token);
  const previewTitle = renderPreview(editedTitle);
  const previewBody = renderPreview(editedBody);

  return (
    <div className="space-y-6 w-full">
      <div>
        <div className="flex items-center gap-2">
          <BellRing className="h-6 w-6 text-[var(--primary)]" />
          <h1 className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">Lembretes & Mensagens</h1>
        </div>
        <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-1">
          Configure as mensagens e os lembretes enviados pelo aplicativo e por e-mail.
        </p>
      </div>

      <RemindersNav active="templates" />

      {templateFeedback && <Alert variant="success">{templateFeedback}</Alert>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Seletor de Eventos */}
        <div className="space-y-3">
          <h3 className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">Selecione o Evento</h3>
          <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
            {groups.map((group) => (
              <section key={group.label} className="space-y-1.5 pb-3">
                <h4 className="px-1 text-xs font-semibold text-[#737373] dark:text-[#A6A6A6]">{group.label}</h4>
                {templates.filter((tpl) => group.includes(tpl.eventType)).map((tpl) => (
                  <button
                    key={tpl.eventType}
                    onClick={() => handleSelectTemplate(tpl.eventType)}
                    className={`w-full text-left p-3.5 rounded-xl border text-xs transition-colors flex flex-col gap-1.5 ${
                      selectedEventType === tpl.eventType
                        ? "border-[var(--primary)] bg-[var(--primary)]/10 font-semibold text-[var(--primary)] dark:border-[#525252] dark:bg-[#292929] dark:text-[#FFFFFF]"
                        : "border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020] hover:bg-[#F5F5F5] dark:hover:bg-[#292929] text-[#171717] dark:text-[#F5F5F5]"
                    }`}
                  >
                    <span>{tpl.title}</span>
                    <span className="text-[10px] text-[#737373] dark:text-[#A6A6A6] font-normal truncate">
                      {tpl.deliveryMode === "APP_ONLY" ? "Somente aplicativo" : "Aplicativo + e-mail"}
                    </span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>

        {/* Editor de Mensagem e Modo de Entrega */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Editar Mensagem do Evento</CardTitle>
              <CardDescription className="text-xs">
                Disparo: <strong>{templates.find((t) => t.eventType === selectedEventType)?.title || selectedEventType}</strong>
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5 text-xs">
              <div className="space-y-2">
                <label className="font-semibold block text-[#404040] dark:text-[#E5E5E5]">
                  Modo de entrega
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`p-3.5 sm:p-4 rounded-xl border cursor-pointer flex flex-col gap-2 transition-colors ${
                      editedMode === "APP_ONLY"
                        ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] font-semibold dark:border-[#525252] dark:bg-[#292929] dark:text-[#FFFFFF]"
                        : "border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020] hover:border-[#CCCCCC] dark:hover:border-[#525252] text-[#171717] dark:text-[#F5F5F5]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="deliveryMode"
                        value="APP_ONLY"
                        checked={editedMode === "APP_ONLY"}
                        onChange={() => setEditedMode("APP_ONLY")}
                        className="accent-[var(--primary)] dark:accent-[#737373]"
                      />
                      <span>Somente no aplicativo</span>
                    </div>
                    <span className="text-[10px] text-[#737373] dark:text-[#A6A6A6] font-normal leading-relaxed">
                      Gera apenas alerta no sininho interno.
                    </span>
                  </label>

                  <label
                    className={`p-3.5 sm:p-4 rounded-xl border cursor-pointer flex flex-col gap-2 transition-colors ${
                      editedMode === "APP_EMAIL"
                        ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] font-semibold dark:border-[#525252] dark:bg-[#292929] dark:text-[#FFFFFF]"
                        : "border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#202020] hover:border-[#CCCCCC] dark:hover:border-[#525252] text-[#171717] dark:text-[#F5F5F5]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="deliveryMode"
                        value="APP_EMAIL"
                        checked={editedMode === "APP_EMAIL"}
                        onChange={() => setEditedMode("APP_EMAIL")}
                        className="accent-[var(--primary)] dark:accent-[#737373]"
                      />
                      <span>Aplicativo + e-mail</span>
                    </div>
                    <span className="text-[10px] text-[#737373] dark:text-[#A6A6A6] font-normal leading-relaxed">
                      Salva no app e envia a mesma mensagem por e-mail.
                    </span>
                  </label>

                </div>
              </div>

              {/* Título */}
              <div className="space-y-2">
                <label className="font-semibold block text-[#404040] dark:text-[#E5E5E5]">
                  Título da Notificação
                </label>
                <Input
                  value={editedTitle}
                  onChange={(e) => setEditedTitle(e.target.value)}
                  placeholder="Ex: Consulta confirmada"
                />
              </div>

              {/* Corpo */}
              <div className="space-y-2">
                <label className="font-semibold block text-[#404040] dark:text-[#E5E5E5]">
                  Mensagem Completa (Corpo)
                </label>
                <textarea
                  rows={4}
                  value={editedBody}
                  onChange={(e) => setEditedBody(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#393939] bg-white dark:bg-[#1B1B1B] p-3.5 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#737373] outline-none focus:ring-2 focus:ring-[var(--primary)]/30 focus:border-[var(--primary)] dark:focus:ring-[#525252]/40 dark:focus:border-[#525252] transition-all shadow-2xs"
                  placeholder="Escreva a mensagem..."
                />
              </div>

              {/* Tags / Variáveis Dinâmicas */}
              <div className="p-4 bg-[#F8F8F8] dark:bg-[#1B1B1B] rounded-xl space-y-2 border border-[#E5E5E5] dark:border-[#393939]">
                <span className="font-semibold text-[#404040] dark:text-[#E5E5E5] block">
                  Variáveis Dinâmicas Disponíveis:
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    "{nome_paciente}",
                    "{nome_profissional}",
                    "{servico}",
                    "{data}",
                    "{hora}",
                    "{valor}",
                    "{local}",
                    "{link_consulta}",
                  ].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setEditedBody((prev) => `${prev} ${v}`)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#202020] border border-[var(--primary)]/25 dark:border-[#393939] font-mono text-[11px] font-medium text-[var(--button-outline-fg,var(--button-bg,var(--primary)))] dark:text-[#D0D0D0] hover:bg-[var(--primary)]/[0.05] dark:hover:bg-[#292929] hover:border-[var(--primary)]/50 dark:hover:border-[#525252] transition-colors cursor-pointer"
                      title="Clique para adicionar ao texto"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prévia Dinâmica */}
              <div className="space-y-2 pt-2">
                <span className="font-semibold text-[#404040] dark:text-[#E5E5E5] flex items-center gap-1.5">
                  <Eye className="h-4 w-4 text-[var(--primary)] dark:text-[#C0C0C0]" />
                  <span>Prévia do Destinatário:</span>
                </span>
                <div className="p-4 sm:p-5 rounded-xl bg-[#F8F8F8] dark:bg-[#1B1B1B] border border-[#E5E5E5] dark:border-[#393939] space-y-2">
                  <p className="font-bold text-[#171717] dark:text-[#F5F5F5]">{previewTitle}</p>
                  <p className="text-[#525252] dark:text-[#A6A6A6] leading-relaxed">{previewBody}</p>
                </div>
              </div>

              {/* Ações */}
              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-between pt-4 border-t border-[#E5E5E5] dark:border-[#393939] gap-2.5 sm:gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleRestoreTemplateDefault}
                  disabled={isSavingTemplate}
                  className="text-xs gap-1.5 w-full sm:w-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  <span>Restaurar Padrão</span>
                </Button>

                <Button
                  onClick={handleSaveTemplate}
                  disabled={isSavingTemplate}
                  className="gap-2 text-xs w-full sm:w-auto"
                >
                  <Save className="h-4 w-4 shrink-0" />
                  <span>{isSavingTemplate ? "Salvando..." : "Salvar Template"}</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

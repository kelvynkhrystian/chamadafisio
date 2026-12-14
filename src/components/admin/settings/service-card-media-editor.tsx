"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { IconPickerModal } from "@/components/minisite/icon-picker-modal";
import { ThemeIcon } from "@/components/minisite/theme-icon";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/feedback-provider";
import { diferencialPortraitUrlSchema, type ServiceCardMedia } from "@/lib/site-sections";

interface Props {
  service: { id: string; name: string };
  current?: ServiceCardMedia;
  defaultPortrait: string | null;
  defaultIcon: string;
  onSave: (media: ServiceCardMedia) => void;
  onClose: () => void;
}

export function ServiceCardMediaEditor({ service, current, defaultPortrait, defaultIcon, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<ServiceCardMedia>(current ?? {
    mediaMode: defaultPortrait ? "photo" : "icon",
  });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const portrait = draft.mediaMode === "photo" ? (file && preview) || draft.portraitUrl || defaultPortrait : null;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      let media = draft;
      if (file && draft.mediaMode === "photo") {
        const form = new FormData();
        form.set("file", file);
        form.set("section", "sec-2");
        form.set("id", service.id);
        const upload = await fetch("/api/admin/minisite/diferenciais/upload", { method: "POST", body: form });
        const data = await upload.json();
        if (!upload.ok) throw new Error(data.error || "Não foi possível enviar a foto.");
        media = { ...media, portraitUrl: diferencialPortraitUrlSchema.parse(data.url) };
        setDraft(media);
        setFile(null);
      }
      const response = await fetch("/api/admin/site/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId: service.id, media }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar a aparência.");
      toast.success("Aparência do serviço salva.");
      onSave(data.media);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar a aparência.");
    } finally {
      setSaving(false);
    }
  }

  if (pickingIcon) {
    return (
      <IconPickerModal
        isOpen
        currentIconKey={draft.icon || defaultIcon}
        onClose={() => setPickingIcon(false)}
        onSelect={(icon) => {
          setFile(null);
          setDraft({ ...draft, mediaMode: "icon", icon });
          setPickingIcon(false);
        }}
      />
    );
  }

  return (
    <Modal isOpen onClose={onClose} preventClose={saving} title="Foto ou ícone do serviço" description={service.name}>
      <div className="space-y-4">
        <div className="flex items-center gap-4 rounded-xl bg-[var(--primary)]/8 p-3">
          <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-[var(--primary)]/10 text-[var(--primary)]">
            {portrait ? (
              <Image src={portrait} alt="" fill sizes="64px" unoptimized={Boolean(preview)} className="object-contain" />
            ) : (
              <ThemeIcon iconName={draft.icon || defaultIcon} className="size-7" alt="" />
            )}
          </div>
          <p className="text-sm">Esta mídia é usada em Atendimentos no site e na escolha do serviço em Agendar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => setPickingIcon(true)}>
            Escolher ícone
          </Button>
          {draft.portraitUrl || defaultPortrait ? (
            <Button type="button" variant="outline" disabled={saving} onClick={() => {
              setFile(null);
              setDraft({ ...draft, mediaMode: "photo" });
            }}>
              Usar foto atual
            </Button>
          ) : null}
        </div>
        <label className="block space-y-2 text-sm font-medium">
          <span>Enviar imagem (JPG, PNG ou WebP, até 5 MB)</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={saving}
            className="block w-full cursor-pointer rounded-xl border border-[var(--border)] p-2 text-sm file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[var(--primary)]/10 file:px-2 file:py-1 file:text-current disabled:cursor-not-allowed disabled:file:cursor-not-allowed"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) {
                setFile(selected);
                setDraft({ ...draft, mediaMode: "photo" });
              }
            }}
          />
        </label>
        {error && <Alert variant="destructive">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button type="button" isLoading={saving} onClick={save}>Salvar aparência</Button>
        </div>
      </div>
    </Modal>
  );
}

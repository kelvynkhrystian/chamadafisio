"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback-provider";
import { Modal } from "@/components/ui/modal";
import { orderSiteServices, siteServiceOrderSchema } from "@/lib/site-sections";

interface ServiceSiteOrderProps {
  services: readonly { id: string; name: string; priceCents: number; isActive: boolean }[];
  onClose: () => void;
}

export function ServiceSiteOrder({ services, onClose }: ServiceSiteOrderProps) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    async function loadOrder() {
      try {
        const response = await fetch("/api/site/settings", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        const saved = siteServiceOrderSchema.parse(data.sectionsConfig?.siteServiceOrder ?? []);
        if (!controller.signal.aborted) setOrder(saved);
      } catch {
        if (!controller.signal.aborted) setError("Não foi possível carregar a ordem do site. Feche e tente novamente.");
      }
    }
    void loadOrder();
    return () => controller.abort();
  }, []);

  const ordered = orderSiteServices(services.filter((service) => service.isActive), order ?? []);

  function move(index: number, offset: -1 | 1) {
    const next = index + offset;
    const ids = ordered.map((service) => service.id);
    if (!ids[index] || !ids[next]) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    setOrder(ids);
  }

  async function save() {
    if (order === null || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/site/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteServiceOrder: ordered.map((service) => service.id) }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Não foi possível salvar a ordem.");
        return;
      }
      toast.success("Ordem dos atendimentos salva no site.");
      onClose();
    } catch {
      setError("Não foi possível salvar a ordem. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      preventClose={isSaving}
      title="Ordem dos atendimentos no site"
      description="O primeiro card é laranja, o segundo é claro e as cores se alternam nas posições seguintes."
      maxWidth="lg"
    >
      <div className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}
        {order === null && !error && <p role="status" className="text-sm">Carregando ordem…</p>}
        {order !== null && (
          <ol className="space-y-2">
            {ordered.map((service, index) => (
              <li key={service.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E5E5] p-3 dark:border-[#393939]">
                <span className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
                  {index + 1}. {service.name}
                </span>
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="sm" aria-label={`Subir ${service.name}`} disabled={isSaving || index === 0} onClick={() => move(index, -1)}>Subir</Button>
                  <Button type="button" variant="outline" size="sm" aria-label={`Descer ${service.name}`} disabled={isSaving || index === ordered.length - 1} onClick={() => move(index, 1)}>Descer</Button>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>Cancelar</Button>
          <Button type="button" disabled={order === null || isSaving || ordered.length === 0} isLoading={isSaving} onClick={save}>Salvar ordem</Button>
        </div>
      </div>
    </Modal>
  );
}

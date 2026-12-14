"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Mail, Search, Send } from "pulsoicon-react";
import { RemindersNav } from "@/components/admin/reminders-nav";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/feedback-provider";
import { Input } from "@/components/ui/input";

type Recipient = { id: string; fullName: string; email: string };
type Result = { id: string; status: string; message?: string };
type Batch = { id: string; ids: string[]; subject: string; message: string; results: Result[] };

const textAreaClass = "min-h-44 w-full rounded-xl border border-[#E5E5E5] bg-white p-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 disabled:opacity-70 dark:border-[#393939] dark:bg-[#1B1B1B]";
const preparationTags = ["{nome_paciente}", "{nome_profissional}", "{nome_consultorio}"] as const;

export default function BulkEmailPage() {
  const confirm = useConfirm();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [senderName, setSenderName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [professionalName, setProfessionalName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<Batch | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/bulk-email", { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw Error();
      const data = await response.json();
      setRecipients(data.recipients);
      setSenderName(data.senderName);
      setClinicName(data.clinicName);
      setProfessionalName(data.professionalName);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Não foi possível carregar os pacientes. Recarregue a página para tentar novamente.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const query = search.trim().toLocaleLowerCase("pt-BR");
  const filtered = recipients.filter(({ fullName, email }) => `${fullName} ${email}`.toLocaleLowerCase("pt-BR").includes(query));
  const selectedIds = new Set(selected);
  const first = recipients.find((patient) => selectedIds.has(patient.id));
  const preview = (text: string) => text
    .replaceAll("{nome_paciente}", first?.fullName || "Nome do paciente")
    .replaceAll("{nome_profissional}", professionalName)
    .replaceAll("{nome_consultorio}", clinicName);
  const isDone = batch !== null && batch.results.length === batch.ids.length;

  async function send(current?: Batch) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (!current) {
        const approved = await confirm({
          title: selected.length === 1 ? "Enviar para 1 paciente?" : `Enviar para ${selected.length} pacientes?`,
          description: "Cada paciente receberá um e-mail separado. Mantenha a página aberta enquanto os envios são processados.",
          confirmLabel: "Enviar e-mails",
        });
        if (!approved) return;
        current = { id: crypto.randomUUID(), ids: [...selected], subject, message, results: [] };
        setBatch(current);
      }

      for (let offset = current.results.length; offset < current.ids.length; offset += 3) {
        const response: Response = await fetch("/api/admin/bulk-email", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchId: current.id, patientIds: current.ids.slice(offset, offset + 3), subject: current.subject, message: current.message }),
        });
        const data: { results?: Result[]; error?: string } | null = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(data?.results)) throw Error(data?.error || "Não foi possível continuar o envio.");
        current = { ...current, results: [...current.results, ...data.results] };
        setBatch(current);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha de comunicação durante o envio.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Send className="h-6 w-6 text-[var(--primary)]" aria-hidden="true" />Envios em massa</h1>
        <p className="mt-1 text-sm text-[#666] dark:text-[#AAA]">Envie avisos por e-mail para um ou mais pacientes.</p>
      </div>
      <RemindersNav active="bulk" />
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Destinatários</CardTitle>
            <CardDescription>{selected.length} selecionados · {recipients.length} pacientes ativos com e-mail</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-0 sm:pt-0">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#777]" aria-hidden="true" /><Input type="search" aria-label="Buscar paciente" placeholder="Buscar por nome ou e-mail" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || batch !== null || recipients.length === 0} onClick={() => setSelected(recipients.map((patient) => patient.id))}>Selecionar todos</Button>
              {query && <Button size="sm" variant="ghost" disabled={busy || batch !== null || filtered.length === 0} onClick={() => setSelected((ids) => [...new Set([...ids, ...filtered.map((patient) => patient.id)])])}>Selecionar resultados</Button>}
              {selected.length > 0 && <Button size="sm" variant="ghost" disabled={busy || batch !== null} onClick={() => setSelected([])}>Limpar</Button>}
            </div>
            <div className="max-h-96 overflow-y-auto rounded-xl border border-[#E5E5E5] dark:border-[#393939]">
              {loading ? <p role="status" className="p-4 text-sm">Carregando pacientes…</p> : filtered.length === 0 ? <p className="p-4 text-sm">Nenhum paciente disponível.</p> : filtered.map((patient) => (
                <label key={patient.id} className="flex cursor-pointer items-center gap-3 border-b border-[#E5E5E5] px-3 py-2.5 last:border-0 hover:bg-[var(--primary)]/5 dark:border-[#333]">
                  <input type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--primary)]" checked={selectedIds.has(patient.id)} disabled={busy || batch !== null}
                    onChange={() => setSelected((ids) => ids.includes(patient.id) ? ids.filter((id) => id !== patient.id) : [...ids, patient.id])} />
                  <span className="min-w-0 break-words text-sm"><strong className="block">{patient.fullName}</strong><span className="text-xs text-[#666] dark:text-[#AAA]">{patient.email}</span></span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Escrever e-mail</CardTitle>
            {senderName && <CardDescription>Remetente: {senderName}</CardDescription>}
          </CardHeader>
          <CardContent className="space-y-4 pt-0 sm:pt-0">
            <Input label="Assunto" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={160} disabled={busy || batch !== null} />
            <div className="space-y-2"><label className="block text-sm font-medium" htmlFor="bulk-message">Mensagem</label><textarea id="bulk-message" className={textAreaClass} value={message} onChange={(event) => setMessage(event.target.value)} maxLength={6000} disabled={busy || batch !== null} /></div>
            <div className="flex flex-wrap gap-2">
              {preparationTags.map((tag) => <Button key={tag} variant="outline" size="sm" disabled={busy || batch !== null} onClick={() => setMessage((value) => `${value}${value ? " " : ""}${tag}`.slice(0, 6000))}>{tag}</Button>)}
            </div>
            {message.trim() && <details className="rounded-xl border border-[#E5E5E5] p-3.5 text-sm dark:border-[#393939]"><summary className="cursor-pointer font-semibold">Prévia do e-mail</summary><div className="mt-3 space-y-2 break-words"><strong>{preview(subject)}</strong><p className="whitespace-pre-wrap">{preview(message)}</p></div></details>}
            {batch && <div role="status" className="space-y-2 rounded-xl border border-[#E5E5E5] p-3.5 text-sm dark:border-[#393939]">
              <p className="font-semibold">{batch.results.length} de {batch.ids.length} processados</p>
              <p>{batch.results.filter((item) => ["ACCEPTED", "DELIVERED"].includes(item.status)).length} aceitos pelo provedor · {batch.results.filter((item) => ["FAILED", "SKIPPED"].includes(item.status)).length} com falha ou indisponíveis · {batch.results.filter((item) => item.status === "PROCESSING").length} a verificar</p>
              {batch.results.find((item) => item.message)?.message && <p>{batch.results.find((item) => item.message)?.message}</p>}
              <Link className="font-semibold underline" href="/admin/lembretes/registros">Ver registros de e-mail</Link>
            </div>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5E5E5] pt-4 dark:border-[#393939]">
              {!batch ? <Button disabled={selected.length === 0 || !subject.trim() || !message.trim()} isLoading={busy} onClick={() => void send()}><Send className="h-4 w-4" aria-hidden="true" />Revisar envio</Button>
                : isDone ? <Button variant="outline" onClick={() => { setBatch(null); setSubject(""); setMessage(""); setSelected([]); setError(""); }}><Mail className="h-4 w-4" aria-hidden="true" />Novo e-mail</Button>
                : <Button isLoading={busy} onClick={() => void send(batch)}>Continuar envio</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

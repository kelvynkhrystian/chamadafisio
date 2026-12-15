"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import type { PublicAnswer, PublicForm } from "@/lib/form-response";

const fieldClass = "w-full rounded-lg border border-slate-300 px-3 py-2";

export default function FormResponsePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const endpoint = `/api/formularios/${encodeURIComponent(token)}`;
  const [form, setForm] = useState<PublicForm | null>(null);
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Não foi possível abrir o formulário.");
        setCompleted(data.status === "COMPLETED");
        setForm(data.form ?? null);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Formulário indisponível.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || sending) return;
    const fields = new FormData(event.currentTarget);
    const answers: Record<string, PublicAnswer> = {};
    for (const question of form.questions) {
      if (question.type === "INFO_SECTION") continue;
      const values = fields.getAll(question.id).map(String);
      answers[question.id] = question.type === "MULTIPLE_CHOICE" ? values : values[0] || "";
    }
    setSending(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível enviar as respostas.");
      setCompleted(true);
      setForm(null);
      window.scrollTo(0, 0);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível enviar as respostas.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="public-floral-background min-h-screen px-4 py-10 text-slate-900">
      <section className="mx-auto max-w-2xl space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        {loading ? <p role="status">Carregando formulário…</p> : completed ? (
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Formulário já respondido</h1>
            <p>As respostas foram recebidas pelo consultório.</p>
          </div>
        ) : (
          <>
            {error && <Alert variant="destructive">{error}</Alert>}
            {form && (
              <form onSubmit={submit} className="space-y-6">
                <header className="space-y-2">
                  <h1 className="text-2xl font-bold">{form.title}</h1>
                  {form.description && <p className="whitespace-pre-wrap">{form.description}</p>}
                  {form.instructions && <p className="whitespace-pre-wrap text-sm text-slate-600">{form.instructions}</p>}
                </header>
                {form.questions.map((question) => {
                  const { id, type, label, description, placeholder, isRequired } = question;
                  const options = type === "YES_NO" ? ["Sim", "Não"] : question.options || [];
                  if (type === "INFO_SECTION") {
                    return <div key={id}><h2 className="font-semibold">{label}</h2>{description && <p className="whitespace-pre-wrap text-sm">{description}</p>}</div>;
                  }
                  return (
                    <fieldset key={id} className="space-y-2 border-t border-slate-200 pt-4">
                      <legend className="pr-2 font-semibold">{label}{isRequired ? " *" : ""}</legend>
                      {description && <p className="whitespace-pre-wrap text-sm text-slate-600">{description}</p>}
                      {type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE" || type === "YES_NO" ? options.map((option, index) => (
                        <label key={option} className="flex items-center gap-2 text-sm">
                          <input type={type === "MULTIPLE_CHOICE" ? "checkbox" : "radio"} name={id} value={option} required={isRequired && type !== "MULTIPLE_CHOICE" && index === 0} />
                          {option}
                        </label>
                      )) : type === "DROPDOWN" ? (
                        <select name={id} required={isRequired} className={fieldClass} aria-label={label} defaultValue="">
                          <option value="">Selecione uma opção</option>
                          {options.map((option) => <option key={option}>{option}</option>)}
                        </select>
                      ) : type === "LONG_TEXT" ? (
                        <textarea name={id} required={isRequired} placeholder={placeholder ?? undefined} aria-label={label} maxLength={10000} rows={4} className={fieldClass} />
                      ) : (
                        <input name={id} type={type === "DATE" ? "date" : type === "NUMBER" ? "number" : "text"} step={type === "NUMBER" ? "any" : undefined} required={isRequired} placeholder={placeholder ?? undefined} aria-label={label} maxLength={10000} className={fieldClass} />
                      )}
                    </fieldset>
                  );
                })}
                <p className="text-sm text-slate-600">O link aceita um único envio. Revise suas respostas antes de enviar.</p>
                <Button type="submit" isLoading={sending} disabled={sending}>Enviar respostas</Button>
              </form>
            )}
          </>
        )}
      </section>
    </main>
  );
}

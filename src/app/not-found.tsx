import Link from "next/link";
import { PublicFlowMotion } from "@/components/minisite/public-flow-motion";
import { FileQuestion, Home, ArrowLeft } from "@/components/ui/pulso-server-icons";

const actionClass = "public-action inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

export default function NotFound() {
  return (
    <main data-theme="light" className="public-flow-root grid min-h-screen place-items-center bg-[var(--public-page-bg)] py-12 text-center text-slate-900">
      <PublicFlowMotion />
      <div data-flow-reveal className="w-[90%] max-w-md rounded-3xl border border-[var(--public-accent-border)]/55 bg-white p-6 shadow-sm sm:p-9">
        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-[var(--public-accent-tint)] text-[var(--primary-text,var(--primary))]">
          <FileQuestion className="size-7" aria-hidden="true" />
        </div>
        <p className="mb-1 text-xs font-semibold text-[var(--primary-text,var(--primary))]">Erro 404</p>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Página não encontrada</h1>
        <p data-flow-reveal className="mt-2 text-sm leading-relaxed text-slate-600">
          O endereço que você tentou acessar não existe, foi movido ou está temporariamente indisponível.
        </p>
        <div data-flow-reveal className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/" className={`${actionClass} bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#fff)] hover:brightness-110`}>
            <Home className="size-4" aria-hidden="true" />
            Página inicial
          </Link>
          <Link href="/login" className={`${actionClass} border border-[var(--public-accent-border)] bg-white text-[var(--primary-text,var(--primary))] hover:bg-[var(--public-accent-soft)]`}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Acessar conta
          </Link>
        </div>
      </div>
    </main>
  );
}

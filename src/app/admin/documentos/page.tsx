"use client";

import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";
import React, { useEffect, useState } from "react";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/feedback-provider";
import { Input } from "@/components/ui/input";
import {
  FileText,
  FileImage,
  Archive,
  Search,
  Download,
  Eye,
  Trash2,
  FolderLock,
  User,
  ShieldCheck,
  RefreshCw,
  Calendar,
} from "pulsoicon-react";

interface DocumentItem {
  id: string;
  title?: string | null;
  originalName: string;
  description?: string | null;
  mimeType: string;
  sizeBytes: number;
  category: string;
  clinicalRecordId?: string | null;
  createdAt: string;
  shares: Array<{
    id: string;
    patientId: string;
    canDownload: boolean;
    expiresAt?: string | null;
    revokedAt?: string | null;
    patient: {
      id: string;
      fullName: string;
      email: string;
    };
  }>;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${(kb < 10 ? kb.toFixed(1) : Math.round(kb).toString()).replace(".", ",")} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(mb < 10 ? 2 : 1).replace(".", ",")} MB`;
}

function getFilePresentation(mimeType: string, originalName: string, category: string): {
  extLabel: string;
  kind: "pdf" | "image" | "backup" | "file";
} {
  const mime = (mimeType || "").toLowerCase();
  const extMatch = originalName?.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1].toUpperCase() : "";

  if (category === "SYSTEM_BACKUP" || mime.includes("zip") || mime.includes("gzip") || ext === "ZIP") {
    return { extLabel: ext || "ZIP", kind: "backup" };
  }
  if (mime.includes("pdf") || ext === "PDF") {
    return { extLabel: "PDF", kind: "pdf" };
  }
  if (mime.startsWith("image/")) {
    const sub = mime.split("/")[1]?.replace("jpeg", "jpg").toUpperCase();
    return { extLabel: ext || sub || "IMG", kind: "image" };
  }
  return { extLabel: ext || "ARQ", kind: "file" };
}

function renderFileMedallion(kind: "pdf" | "image" | "backup" | "file") {
  if (kind === "image") {
    return (
      <div className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
        <FileImage className="h-5 w-5" />
      </div>
    );
  }
  if (kind === "backup") {
    return (
      <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
        <Archive className="h-5 w-5" />
      </div>
    );
  }
  return (
    <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0">
      <FileText className="h-5 w-5" />
    </div>
  );
}

const CATEGORIES = [
  { id: "ALL", label: "Todos" },
  { id: "PATIENT_DOCUMENT", label: "Pacientes" },
  { id: "CLINICAL_NOTE_EXPORT", label: "Prontuários" },
  { id: "SYSTEM_BACKUP", label: "Backups" },
] as const;

export default function AdminDocumentsPage() {
  const { toast } = useToast();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);

  // Estados de Exclusão
  const [documentToDelete, setDocumentToDelete] = useState<DocumentItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchDocuments = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (selectedCategory !== "ALL") params.set("category", selectedCategory);

      const res = await fetch(`/api/admin/documents?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error("Erro ao buscar documentos:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [search, selectedCategory]);

  const confirmDeleteDocument = async () => {
    if (!documentToDelete) return;
    setIsDeleting(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/files/${documentToDelete.id}`, {
        method: "DELETE",
      });

      const data = await res.json();

      if (res.ok) {
        const msg = data.message || "Documento excluído com sucesso.";
        setFeedback({ type: "success", message: msg });
        toast.success(msg);
        setDocuments((prev) => prev.filter((d) => d.id !== documentToDelete.id));
        setDocumentToDelete(null);
      } else {
        const msg = data.error || "Não foi possível excluir o documento.";
        setFeedback({ type: "error", message: msg });
        toast.error(msg);
      }
    } catch {
      const msg = "Erro de comunicação ao excluir o documento.";
      setFeedback({ type: "error", message: msg });
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 w-full pb-12">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
            Documentos & Arquivos
          </h1>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-0.5">
            Gestão segura de documentos, relatórios em PDF e declarações vinculadas a pacientes.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchDocuments}
          disabled={isLoading}
          className="h-10 px-4 gap-2 w-full sm:w-auto text-xs font-medium bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#2C2C2C] text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#1E1E1E]"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[var(--primary)] ${isLoading ? "animate-spin" : ""}`} />
          <span>Atualizar Lista</span>
        </Button>
      </div>

      {feedback && (
        <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
          {feedback.message}
        </Alert>
      )}

      {/* Barra de Busca e Filtro Segmentado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="w-full md:max-w-md flex-1">
          <Input
            placeholder="Buscar por nome do arquivo ou descrição..."
            leftIcon={<Search className="h-4 w-4 text-[#737373] dark:text-[#8E8E8E]" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 rounded-xl bg-white dark:bg-[#141414] border-[#E5E5E5] dark:border-[#262626] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#8E8E8E]"
          />
        </div>

        <HorizontalSubnav fitMobile aria-label="Categorias de documentos" activeValue={selectedCategory}>
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none whitespace-nowrap text-center ${
                  active
                    ? "bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#ffffff)] shadow-xs"
                    : "text-[#525252] dark:text-[#A6A6A6] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-white/60 dark:hover:bg-[#1F1F1F]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </HorizontalSubnav>
      </div>

      {/* Lista de Documentos */}
      {isLoading ? (
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] divide-y divide-[#E5E5E5] dark:divide-[#242424] overflow-hidden">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-4 sm:p-5 flex items-center gap-3.5 animate-pulse">
              <div className="w-10 h-10 rounded-xl bg-[#E5E5E5] dark:bg-[#242424] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 rounded bg-[#E5E5E5] dark:bg-[#242424]" />
                <div className="h-3 w-72 max-w-full rounded bg-[#EFEFEF] dark:bg-[#202020]" />
              </div>
              <div className="hidden sm:flex gap-2">
                <div className="h-8 w-24 rounded-lg bg-[#E5E5E5] dark:bg-[#242424]" />
                <div className="h-8 w-20 rounded-lg bg-[#E5E5E5] dark:bg-[#242424]" />
              </div>
            </div>
          ))}
        </div>
      ) : documents.length > 0 ? (
        <div className="rounded-2xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-white dark:bg-[#191919] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] overflow-hidden shadow-2xs">
          {/* Cabeçalho Discreto da Lista */}
          <div className="px-4 sm:px-5 py-2.5 bg-[#F8F8F8] dark:bg-[#141414] border-b border-[#E5E5E5] dark:border-[#242424] flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
            <span>Arquivo & Detalhes</span>
            <span className="tabular-nums normal-case font-medium text-[#525252] dark:text-[#A6A6A6]">
              {documents.length} {documents.length === 1 ? "arquivo" : "arquivos"}
            </span>
          </div>

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#242424]">
            {documents.map((doc) => {
              const isProtected = !!doc.clinicalRecordId || doc.category === "CLINICAL_NOTE_EXPORT";
              const isBackup = doc.category === "SYSTEM_BACKUP";
              const patient = doc.shares[0]?.patient;
              const displayTitle = doc.title?.trim() || doc.originalName;
              const showOriginalFilename =
                Boolean(doc.title?.trim()) &&
                doc.title!.trim().toLowerCase() !== doc.originalName.trim().toLowerCase();
              const fileMeta = getFilePresentation(doc.mimeType, doc.originalName, doc.category);

              return (
                <div
                  key={doc.id}
                  className="group p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-[#FAFAFA] dark:hover:bg-[#1F1F1F] transition-colors"
                >
                  {/* Identidade e Metadados */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {renderFileMedallion(fileMeta.kind)}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#171717] dark:text-[#F5F5F5] break-words group-hover:text-[var(--primary)] transition-colors">
                          {displayTitle}
                        </span>

                        <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-[#F2F2F2] dark:bg-[#242424] border border-[#E5E5E5] dark:border-[#303030] text-[#525252] dark:text-[#CCCCCC] tabular-nums">
                          {fileMeta.extLabel}
                        </span>

                        {isProtected && (
                          <Badge variant="warning" className="text-[10px] px-2 py-0.5 gap-1">
                            <ShieldCheck className="h-3 w-3 shrink-0" />
                            <span>Retenção Prontuário</span>
                          </Badge>
                        )}

                        {isBackup && (
                          <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                            Backup
                          </Badge>
                        )}
                      </div>

                      {doc.description && (
                        <p className="text-xs text-[#737373] dark:text-[#A6A6A6] line-clamp-1">
                          {doc.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#737373] dark:text-[#9A9A9A] pt-0.5">
                        {patient && (
                          <span className="inline-flex items-center gap-1.5 text-[var(--primary)] font-medium">
                            <User className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[200px] sm:max-w-none">{patient.fullName}</span>
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="h-3 w-3 shrink-0 text-[#8E8E8E]" />
                          <span>{formatDate(doc.createdAt)}</span>
                        </span>

                        <span className="tabular-nums font-medium text-[#525252] dark:text-[#CCCCCC]">
                          {formatFileSize(doc.sizeBytes)}
                        </span>

                        {showOriginalFilename && (
                          <span
                            className="font-mono text-[10px] text-[#8E8E8E] truncate max-w-[220px]"
                            title={doc.originalName}
                          >
                            {doc.originalName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ações Equilibradas */}
                  <div className="flex items-center gap-2 shrink-0 w-full lg:w-auto pt-2.5 lg:pt-0 border-t lg:border-t-0 border-[#E5E5E5]/70 dark:border-[#242424]">
                    <a
                      href={`/api/files/${doc.id}/download?view=inline`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 lg:flex-none"
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full lg:w-auto h-8 px-3 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#404040] dark:text-[#E5E5E5] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        <span>Visualizar</span>
                      </Button>
                    </a>

                    <a
                      href={`/api/files/${doc.id}/download`}
                      download
                      className="flex-1 lg:flex-none"
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full lg:w-auto h-8 px-3 text-xs gap-1.5 rounded-lg bg-[#F8F8F8] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2E2E2E] text-[#404040] dark:text-[#E5E5E5] hover:border-[#CCCCCC] dark:hover:border-[#404040] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Baixar</span>
                      </Button>
                    </a>

                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 rounded-lg text-[#737373] dark:text-[#A6A6A6] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 shrink-0 cursor-pointer"
                      onClick={() => setDocumentToDelete(doc)}
                      title="Excluir documento"
                      aria-label="Excluir documento"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-dashed border-[#D0D0D0] dark:border-[#2C2C2C] bg-white/70 dark:bg-[#191919]">
          <div className="w-14 h-14 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mb-4">
            <FolderLock className="h-7 w-7" />
          </div>
          <h3 className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">
            Nenhum documento encontrado
          </h3>
          <p className="text-sm text-[#737373] dark:text-[#A6A6A6] mt-1.5 max-w-md leading-relaxed">
            {search || selectedCategory !== "ALL"
              ? "Nenhum arquivo corresponde aos filtros selecionados."
              : "Os documentos em PDF e arquivos internos vinculados aos pacientes aparecerão centralizados aqui."}
          </p>
          {(search || selectedCategory !== "ALL") && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setSearch("");
                setSelectedCategory("ALL");
              }}
            >
              Limpar filtros
            </Button>
          )}
        </div>
      )}

      {/* Modal de Confirmação de Exclusão de Documento */}
      <Modal
        isOpen={!!documentToDelete}
        onClose={() => !isDeleting && setDocumentToDelete(null)}
        title="Excluir Documento"
      >
        <div className="space-y-4 pt-1">
          <p className="text-sm text-[#525252] dark:text-[#D0D0D0] leading-relaxed">
            Tem certeza que deseja excluir este documento? Esta ação poderá ser irreversível.
          </p>

          {documentToDelete && (
            <div className="p-3.5 bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] rounded-xl space-y-1">
              <div className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                {documentToDelete.title || documentToDelete.originalName}
              </div>
              <div className="text-[11px] text-[#737373] dark:text-[#A6A6A6] font-mono tabular-nums break-all">
                {documentToDelete.originalName} · {formatFileSize(documentToDelete.sizeBytes)}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDocumentToDelete(null)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>

            <Button
              type="button"
              variant="destructive"
              size="sm"
              isLoading={isDeleting}
              onClick={confirmDeleteDocument}
              className="w-full sm:w-auto gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Excluir documento</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

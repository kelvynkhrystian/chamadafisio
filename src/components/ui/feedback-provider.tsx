"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Trash2,
  X,
  XCircle,
} from "pulsoicon-react";
import { Button } from "@/components/ui/button";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  title?: string;
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  title?: string;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "primary";
  details?: string;
}

interface ConfirmState {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

interface FeedbackContextValue {
  showToast: (options: ToastOptions) => void;
  dismissToast: (id: string) => void;
  toast: {
    success: (message: string, title?: string, durationMs?: number) => void;
    error: (message: string, title?: string, durationMs?: number) => void;
    warning: (message: string, title?: string, durationMs?: number) => void;
    info: (message: string, title?: string, durationMs?: number) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

const DEFAULT_TOAST_DURATION_MS = 3500;
const ERROR_TOAST_DURATION_MS = 4500;

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const variant = options.variant ?? "info";
      const durationMs =
        options.durationMs ??
        (variant === "error" ? ERROR_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS);
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => {
        const next = [...prev, { id, title: options.title, message: options.message, variant, durationMs }];
        return next.slice(-4);
      });

      const timer = setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleCloseConfirm = useCallback((confirmed: boolean) => {
    setConfirmState((current) => {
      if (current) {
        current.resolve(confirmed);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!confirmState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleCloseConfirm(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmState, handleCloseConfirm]);

  const toast = useMemo(
    () => ({
      success: (message: string, title?: string, durationMs?: number) =>
        showToast({ variant: "success", message, title, durationMs }),
      error: (message: string, title?: string, durationMs?: number) =>
        showToast({ variant: "error", message, title, durationMs }),
      warning: (message: string, title?: string, durationMs?: number) =>
        showToast({ variant: "warning", message, title, durationMs }),
      info: (message: string, title?: string, durationMs?: number) =>
        showToast({ variant: "info", message, title, durationMs }),
    }),
    [showToast]
  );

  const contextValue = useMemo<FeedbackContextValue>(
    () => ({
      showToast,
      dismissToast,
      toast,
      confirm,
    }),
    [showToast, dismissToast, toast, confirm]
  );

  const confirmVariant = confirmState?.options.variant ?? "danger";

  return (
    <FeedbackContext.Provider value={contextValue}>
      {children}

      {/* Modal Global de Confirmação (empilha acima de outros modais com z-[90]) */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => handleCloseConfirm(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="psi-confirm-title"
            aria-describedby="psi-confirm-description"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#202020] border border-[#E5E5E5] dark:border-[#393939] p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-150 space-y-4"
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  confirmVariant === "danger"
                    ? "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-200/80 dark:border-rose-500/25"
                    : confirmVariant === "warning"
                    ? "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/25"
                    : "bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/20"
                }`}
              >
                {confirmVariant === "danger" ? (
                  <Trash2 className="h-5 w-5" />
                ) : confirmVariant === "warning" ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <Info className="h-5 w-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2
                  id="psi-confirm-title"
                  className="font-heading text-base sm:text-lg font-semibold text-[#171717] dark:text-[#F5F5F5] leading-snug"
                >
                  {confirmState.options.title}
                </h2>
                <p
                  id="psi-confirm-description"
                  className="text-xs sm:text-sm text-[#525252] dark:text-[#B5B5B5] mt-1.5 leading-relaxed"
                >
                  {confirmState.options.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleCloseConfirm(false)}
                aria-label="Fechar aviso"
                className="rounded-xl p-1.5 text-[#737373] hover:text-[#171717] dark:text-[#A6A6A6] dark:hover:text-white hover:bg-[#F2F2F2] dark:hover:bg-[#333333] transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmState.options.details && (
              <div className="rounded-xl px-3.5 py-2.5 text-xs leading-relaxed bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#2C2C2C] text-[#525252] dark:text-[#CCCCCC]">
                {confirmState.options.details}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCloseConfirm(false)}
                className="w-full sm:w-auto"
              >
                {confirmState.options.cancelLabel || "Cancelar"}
              </Button>
              <Button
                type="button"
                variant={confirmVariant === "danger" ? "destructive" : "primary"}
                onClick={() => handleCloseConfirm(true)}
                className={
                  confirmVariant === "warning"
                    ? "w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white"
                    : "w-full sm:w-auto"
                }
              >
                {confirmState.options.confirmLabel || "Confirmar"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Container Global de Toasts (canto inferior direito, ~3.5s) */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 left-4 sm:left-auto z-[100] flex flex-col gap-2.5 pointer-events-none sm:w-[370px] max-w-full"
      >
        {toasts.map((item) => {
          const isSuccess = item.variant === "success";
          const isError = item.variant === "error";
          const isWarning = item.variant === "warning";

          return (
            <div
              key={item.id}
              role={isError ? "alert" : "status"}
              className={`pointer-events-auto relative overflow-hidden rounded-2xl border bg-white/95 dark:bg-[#1C1C1C]/95 backdrop-blur-md shadow-2xl p-3.5 pr-10 animate-in fade-in slide-in-from-bottom-3 duration-200 ${
                isSuccess
                  ? "border-emerald-200 dark:border-emerald-500/30"
                  : isError
                  ? "border-rose-200 dark:border-rose-500/35"
                  : isWarning
                  ? "border-amber-200 dark:border-amber-500/35"
                  : "border-[#E5E5E5] dark:border-[#333333]"
              }`}
            >
              <div
                className={`absolute left-0 top-0 bottom-0 w-1 ${
                  isSuccess
                    ? "bg-emerald-500"
                    : isError
                    ? "bg-rose-500"
                    : isWarning
                    ? "bg-amber-500"
                    : "bg-[var(--primary)]"
                }`}
              />

              <div className="flex items-start gap-3 pl-1">
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    isSuccess
                      ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : isError
                      ? "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400"
                      : isWarning
                      ? "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      : "bg-[var(--primary)]/10 text-[var(--primary)]"
                  }`}
                >
                  {isSuccess ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : isError ? (
                    <XCircle className="h-4 w-4" />
                  ) : isWarning ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : (
                    <Info className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {item.title && (
                    <p className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5] leading-snug">
                      {item.title}
                    </p>
                  )}
                  <p
                    className={`text-xs leading-relaxed ${
                      item.title
                        ? "text-[#525252] dark:text-[#BDBDBD] mt-0.5"
                        : "font-medium text-[#171717] dark:text-[#F5F5F5]"
                    }`}
                  >
                    {item.message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Fechar notificação"
                className="absolute top-2.5 right-2.5 h-6 w-6 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#171717] dark:text-[#999999] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedback must be used within a FeedbackProvider");
  }
  return ctx;
}

export function useToast() {
  const { toast, showToast, dismissToast } = useFeedback();
  return { toast, showToast, dismissToast };
}

export function useConfirm() {
  const { confirm } = useFeedback();
  return confirm;
}

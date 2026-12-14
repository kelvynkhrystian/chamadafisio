"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { CHAMADA_FISIO, MARIANA_HEADER_LOGO } from "@/lib/mariana-brand";
import { PublicFlowMotion } from "@/components/minisite/public-flow-motion";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { KeyRound, ArrowLeft, CheckCircle2 } from "pulsoicon-react";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const token = searchParams.get("token") || "";
  const emailParam = searchParams.get("email") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    !token || !emailParam
      ? "Link de redefinição incompleto ou inválido. Solicite uma nova recuperação."
      : null
  );
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !emailParam) {
      setError("Parâmetros de redefinição ausentes.");
      return;
    }

    if (password.length < 8) {
      setError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas não coincidem. Digite novamente.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailParam,
          token,
          newPassword: password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível redefinir a senha.");
      } else {
        setSuccess(true);
      }
    } catch {
      setError("Falha de comunicação com o servidor. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main data-theme="light" className="public-flow-root grid min-h-screen place-items-center public-floral-background py-12">
      <PublicFlowMotion />
      <div data-flow-reveal className="w-[90%] max-w-md">
        <Link href="/" aria-label="Voltar ao início" className="mx-auto mb-5 flex w-fit rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
          <Image src={MARIANA_HEADER_LOGO} alt={CHAMADA_FISIO} width={200} height={25} />
        </Link>
        <Card className="rounded-3xl border border-[var(--public-accent-border)]/55 bg-white shadow-sm">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--public-accent-tint)] text-[var(--primary-text,var(--primary))]">
              <KeyRound className="size-6" aria-hidden="true" />
            </div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">Redefinir senha</h1>
            <CardDescription>
              {emailParam
                ? `Defina a nova senha para ${emailParam}`
                : "Informe os dados para criar uma nova senha"}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {success ? (
              <div className="space-y-4 py-2 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-semibold text-base text-[#171717]">
                    Senha alterada com sucesso!
                  </h2>
                  <p className="text-xs text-[#737373]">
                    Sua nova credencial já está ativa e pronta para uso.
                  </p>
                </div>
                <Button
                  onClick={() => router.push("/login")}
                  className="mt-4 h-11 w-full rounded-xl"
                >
                  Entrar no Sistema
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <Alert variant="destructive" className="text-xs py-2.5">
                    {error}
                  </Alert>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#404040]">
                    Nova Senha
                  </label>
                  <Input
                    type="password"
                    placeholder="Mínimo de 8 caracteres"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={isLoading || !token || !emailParam}
                    minLength={8}
                    className="h-10 text-sm rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#404040]">
                    Confirmar Nova Senha
                  </label>
                  <Input
                    type="password"
                    placeholder="Repita a nova senha"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    disabled={isLoading || !token || !emailParam}
                    minLength={8}
                    className="h-10 text-sm rounded-xl"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isLoading || !token || !emailParam}
                  className="mt-2 h-11 w-full rounded-xl shadow-sm"
                >
                  {isLoading ? "Salvando..." : "Salvar Nova Senha"}
                </Button>
              </form>
            )}

            <div className="mt-6 pt-4 border-t border-[#E5E5E5] text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[var(--primary)] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar para o login
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="grid min-h-screen place-items-center public-floral-background">
          <div className="text-sm text-slate-600">Carregando...</div>
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}

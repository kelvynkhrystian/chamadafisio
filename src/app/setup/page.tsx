"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import Image from "next/image";
import { CHAMADA_FISIO, MARIANA_LOGO } from "@/lib/mariana-brand";
import {
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
  Lock,
} from "pulsoicon-react";

export default function InitialSetupPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupCodeConfigured, setSetupCodeConfigured] = useState(true);

  const [setupCode, setSetupCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/setup", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setNeedsSetup(Boolean(data.needsSetup));
        setSetupCodeConfigured(Boolean(data.setupCodeConfigured));
      })
      .catch(() => {
        setError("Não foi possível verificar o estado da instalação.");
      })
      .finally(() => setIsLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("A confirmação de senha não confere.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupCode,
          email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Não foi possível concluir a configuração inicial.");
        setIsSubmitting(false);
        return;
      }

      router.replace(data.redirectTo || "/admin");
    } catch {
      setError("Erro de comunicação ao enviar o cadastro inicial.");
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0D0D0D] text-[#F5F5F5] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <Image src={MARIANA_LOGO} alt={CHAMADA_FISIO} width={64} height={60} />
          <p className="text-xs text-[#A0A0A0]">
            Instalação Dedicada • Configuração Inicial do Consultório
          </p>
        </div>

        <Card className="border-[#262626] bg-[#141414] rounded-2xl shadow-2xl">
          {isLoading ? (
            <CardContent className="p-10 flex flex-col items-center justify-center gap-3 text-xs text-[#A0A0A0]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
              <span>Verificando estado da instalação...</span>
            </CardContent>
          ) : !needsSetup ? (
            <>
              <CardHeader className="text-center pb-3">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-2">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <CardTitle className="text-lg text-white">Instalação Já Concluída</CardTitle>
                <CardDescription className="text-xs text-[#A0A0A0]">
                  Esta instância do Chamada Fisio já possui um profissional titular configurado e o setup inicial foi bloqueado por segurança.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Alert variant="info" className="text-xs bg-[#1A1A1A] border-[#2C2C2C] text-[#CCCCCC]">
                  Para alterar o e-mail administrativo futuramente, acesse <strong>Configurações → Perfil</strong> autenticado com sua senha atual e o código <code>ADMIN_SETUP_CODE</code> da <code>.env</code>.
                </Alert>
                <div className="flex justify-center">
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] text-white font-heading font-bold text-xs hover:opacity-95 transition-opacity"
                  >
                    <span>Ir para o Login</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </CardContent>
            </>
          ) : (
            <>
              <CardHeader className="pb-4 border-b border-[#242424]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base text-white">
                      Criar Conta do Profissional Titular
                    </CardTitle>
                    <CardDescription className="text-xs text-[#A0A0A0]">
                      Configure o acesso administrativo limpo (sem dados fictícios) protegido pelo código da <code>.env</code>.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-5">
                {!setupCodeConfigured && (
                  <Alert variant="warning" className="mb-4 text-xs">
                    A variável <code>ADMIN_SETUP_CODE</code> ainda não foi definida na <code>.env</code> da hospedagem (Hostinger). Defina-a e reinicie o aplicativo antes de prosseguir.
                  </Alert>
                )}

                {error && (
                  <Alert variant="destructive" className="mb-4 text-xs">
                    {error}
                  </Alert>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Código da .env */}
                  <div className="p-3.5 rounded-xl bg-[#1A1A1A] border border-[var(--primary)]/30 space-y-1.5">
                    <label className="text-xs font-bold text-white flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>Código de Instalação (ADMIN_SETUP_CODE da .env) *</span>
                    </label>
                    <div className="relative">
                      <Input
                        type={showCode ? "text" : "password"}
                        placeholder="Digite o código secreto configurado na Hostinger"
                        value={setupCode}
                        onChange={(e) => setSetupCode(e.target.value)}
                        required
                        className="h-10 text-sm pr-10 !bg-[#121212] !text-[#F5F5F5] placeholder:!text-[#8A8A8A] border-[#2E2E2E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCode((p) => !p)}
                        className="absolute right-3 top-2.5 text-[#A0A0A0] hover:text-white cursor-pointer"
                      >
                        {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Credenciais de Login */}
                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#E5E5E5] block">
                        E-mail Administrativo de Acesso *
                      </label>
                      <Input
                        type="email"
                        placeholder="Ex: contato@seuconsultorio.com.br"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="h-10 text-sm !bg-[#121212] !text-[#F5F5F5] placeholder:!text-[#8A8A8A] border-[#2E2E2E]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#E5E5E5] block">
                        Senha Definitiva (mín. 8 caracteres) *
                      </label>
                      <div className="relative">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="Crie uma senha forte"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          minLength={8}
                          className="h-10 text-sm pr-10 !bg-[#121212] !text-[#F5F5F5] placeholder:!text-[#8A8A8A] border-[#2E2E2E]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((p) => !p)}
                          className="absolute right-3 top-2.5 text-[#A0A0A0] hover:text-white cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#E5E5E5] block">
                        Confirmar Senha *
                      </label>
                      <div className="relative">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="Repita a senha"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                          minLength={8}
                          className="h-10 text-sm pr-10 !bg-[#121212] !text-[#F5F5F5] placeholder:!text-[#8A8A8A] border-[#2E2E2E]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((p) => !p)}
                          className="absolute right-3 top-2.5 text-[#A0A0A0] hover:text-white cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={isSubmitting}
                      disabled={isSubmitting || !setupCodeConfigured}
                      className="w-full h-11 text-xs font-bold gap-2 rounded-xl"
                    >
                      {!isSubmitting && <Lock className="h-4 w-4" />}
                      <span>Concluir Instalação e Acessar o Painel</span>
                    </Button>
                  </div>
                </form>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </main>
  );
}

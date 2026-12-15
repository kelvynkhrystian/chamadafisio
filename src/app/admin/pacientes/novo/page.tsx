"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { AdminPatientRegistrationForm, type RegisteredPatient } from "@/components/admin/patient-registration-form";
import {
  ArrowLeft,
  User,
  CheckCircle2,
  UserPlus,
} from "pulsoicon-react";

export default function AdminNovoPacientePage() {
  const router = useRouter();

  const [createdPatient, setCreatedPatient] = useState<RegisteredPatient | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // Proteção contra saída com dados não salvos
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const handleCancel = () => {
    if (isDirty && !createdPatient) {
      setShowExitConfirm(true);
    } else {
      router.push("/admin/pacientes");
    }
  };

  if (createdPatient) {
    return (
      <div className="w-full space-y-6 py-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#E5E5E5] dark:border-[#333333]">
          <Link href="/admin/pacientes">
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar para Pacientes</span>
            </Button>
          </Link>
        </div>

        <Card className="border-emerald-200 dark:border-emerald-900/50 shadow-sm">
          <CardHeader className="text-center pb-4 border-b border-[#E5E5E5] dark:border-[#2C2C2C]">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Paciente Cadastrado com Sucesso</CardTitle>
            <CardDescription className="text-xs">
              <strong>{createdPatient.fullName}</strong> foi adicionado ao cadastro interno.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-[#E5E5E5] dark:border-[#2C2C2C]">
              <Button
                type="button"
                variant="outline"
                onClick={() => { setCreatedPatient(null); setIsDirty(false); }}
                className="gap-1.5 text-xs"
              >
                <UserPlus className="h-4 w-4" />
                <span>Cadastrar Outro Paciente</span>
              </Button>
              <Link href={`/admin/pacientes/${createdPatient.id}`} className="w-full sm:w-auto">
                <Button variant="primary" className="w-full gap-1.5 text-xs">
                  <User className="h-4 w-4" />
                  <span>Abrir Ficha do Paciente</span>
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Barra de Retorno */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E5E5E5] dark:border-[#333333]">
        <div className="flex items-center gap-2">
          <Link href="/admin/pacientes">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={(e) => {
                if (isDirty) {
                  e.preventDefault();
                  setShowExitConfirm(true);
                }
              }}
              className="gap-1.5 text-xs px-2 sm:px-3"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar para Pacientes</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Título */}
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
          Cadastro de Novo Paciente
        </h1>
        <p className="text-xs sm:text-sm text-[#525252] dark:text-[#A6A6A6] mt-1">
          Cadastre o paciente para organizar as consultas e acompanhar seu histórico.
        </p>
      </div>

      <AdminPatientRegistrationForm
        onCreated={setCreatedPatient}
        onCancel={handleCancel}
        onDirtyChange={setIsDirty}
      />

      {/* Modal de confirmação ao sair */}
      <Modal
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        title="Descartar Cadastro?"
        description="Você preencheu informações que ainda não foram salvas."
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#737373] dark:text-[#A6A6A6]">
            Se você sair agora, os dados preenchidos serão perdidos. Deseja continuar cadastrando ou sair?
          </p>
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#333333]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowExitConfirm(false)}
            >
              Continuar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setShowExitConfirm(false);
                router.push("/admin/pacientes");
              }}
            >
              Sair sem Salvar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

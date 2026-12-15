"use client";

import { useState } from "react";
import Link from "next/link";
import type { AppointmentStatus } from "@prisma/client";
import { Calendar as CalendarIcon, ChevronDown, Pencil, Search } from "pulsoicon-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { isAppointmentPaymentOutstanding } from "@/lib/appointment-payment";
import { formatAppointmentStatus, formatBRL, formatDate, formatModality, formatPaymentMethod, formatPaymentStatus, formatTime, toLocalDateString } from "@/lib/utils";

interface ListAppointment {
  id: string;
  patientId: string;
  startAt: string;
  endAt: string;
  createdAt: string;
  status: AppointmentStatus;
  modality: string;
  publicRequest?: boolean;
  patient: { fullName: string; email: string | null; phone: string };
  service: { name: string; durationMinutes: number; priceCents: number };
  payment?: { status: string; amountCents: number; method: string } | null;
}

const editableStatuses: AppointmentStatus[] = ["PENDING_CONFIRMATION", "CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"];

export function describeAppointmentPayment(payment: ListAppointment["payment"], servicePrice: number) {
  if (!payment) return servicePrice === 0 ? "Gratuito" : "Sem cobrança vinculada";
  if (payment.status === "APPROVED") return payment.amountCents === 0 ? "Gratuito" : "Pago";
  return payment.status === "PENDING" ? "A pagar" : formatPaymentStatus(payment.status);
}

export function describeAgendaStatus(status: AppointmentStatus, payment?: ListAppointment["payment"]) {
  return status === "PENDING_CONFIRMATION" && isAppointmentPaymentOutstanding(payment)
    ? "Aguardando pagamento" : formatAppointmentStatus(status);
}

export function AppointmentList<T extends ListAppointment>({ appointments, timezone, isLoading, updatingId, onEdit, onStatusChange }: {
  appointments: T[];
  timezone: string;
  isLoading: boolean;
  updatingId: string | null;
  onEdit: (appointment: T) => void;
  onStatusChange: (appointment: T, status: AppointmentStatus) => void;
}) {
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const showLoading = isLoading && appointments.length === 0;
  const needle = query.trim().toLocaleLowerCase("pt-BR");
  const byDay = new Map<string, T[]>();
  for (const appointment of appointments) {
    const { patient, service, startAt } = appointment;
    if (needle && ![patient.fullName, patient.email, service.name].some((value) => value?.toLocaleLowerCase("pt-BR").includes(needle))) continue;
    const day = toLocalDateString(startAt, timezone);
    const group = byDay.get(day);
    if (group) group.push(appointment);
    else byDay.set(day, [appointment]);
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="gap-3 border-b border-[#E5E5E5] p-4 sm:p-5 dark:border-[#393939]">
        <div>
          <CardTitle className="text-lg">Consultas da semana</CardTitle>
          {!showLoading && <CardDescription>{appointments.length === 1 ? "1 consulta" : `${appointments.length} consultas`}</CardDescription>}
        </div>
        <div className="relative max-w-lg">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#737373]" />
          <Input type="search" aria-label="Buscar consultas por paciente ou serviço" placeholder="Buscar paciente ou serviço" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
        </div>
      </CardHeader>
      <CardContent aria-busy={showLoading || updatingId !== null} className="space-y-5 px-4 pb-5 pt-5 sm:px-5 sm:pt-6">
        {showLoading && <p role="status" className="text-sm text-[#646464] dark:text-[#AEAEAE]">Carregando consultas…</p>}
        {!showLoading && byDay.size === 0 && (
          <EmptyState icon={<CalendarIcon className="h-6 w-6 text-[var(--primary)]" />} title="Nenhuma consulta encontrada" description="Ajuste a busca, o status ou a semana selecionada." />
        )}
        {[...byDay].map(([day, group]) => (
          <section key={day} aria-labelledby={`agenda-day-${day}`}>
            <h3 id={`agenda-day-${day}`} className="mb-2 flex items-center gap-2 rounded-lg bg-[#F4F4F4] px-3 py-2 text-sm font-semibold text-[#404040] dark:bg-[#242424] dark:text-[#DDD]">
              <CalendarIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              <time dateTime={day}>{new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: timezone }).format(new Date(group[0].startAt))}</time>
            </h3>
            <div className="divide-y divide-[#E5E5E5] overflow-hidden rounded-xl border border-[#E5E5E5] dark:divide-[#333333] dark:border-[#333333]">
              {group.map((appointment) => {
                const { id, patient, payment, service, status } = appointment;
                const expanded = expandedId === id;
                const editable = status === "PENDING_CONFIRMATION" || status === "CONFIRMED";
                const unpaid = isAppointmentPaymentOutstanding(payment);
                const awaitingReview = appointment.publicRequest && status === "PENDING_CONFIRMATION";
                const paymentLabel = describeAppointmentPayment(payment, service.priceCents);
                const variant = unpaid ? "warning" : payment?.status === "APPROVED" ? "success" : "default";
                return (
                  <article key={id} className="bg-white dark:bg-[#1B1B1B]">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 p-3 sm:p-3.5 2xl:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,.9fr)_minmax(5.5rem,auto)_minmax(10rem,auto)_auto]">
                      <div className="col-span-2 flex items-center gap-2 text-xs font-medium tabular-nums text-[#525252] dark:text-[#BDBDBD] 2xl:col-span-1 2xl:block">
                        <time dateTime={appointment.startAt} className="text-base font-semibold text-[#171717] dark:text-[#F5F5F5]">{formatTime(appointment.startAt, timezone)}</time>
                        <span className="2xl:block">até {formatTime(appointment.endAt, timezone)}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold">{patient.fullName}</p>
                        <p className="break-words text-xs text-[#646464] dark:text-[#AEAEAE] 2xl:hidden">{service.name} · {service.durationMinutes} min</p>
                      </div>
                      <div className="hidden min-w-0 2xl:block">
                        <p className="break-words text-sm font-medium">{service.name}</p>
                        <p className="text-xs text-[#646464] dark:text-[#AEAEAE]">{service.durationMinutes} min · {formatModality(appointment.modality)}</p>
                      </div>
                      <div className="text-right 2xl:text-left">
                        <p className="font-semibold tabular-nums">{formatBRL(payment?.amountCents ?? service.priceCents)}</p>
                        <Badge variant={variant}>{paymentLabel}</Badge>
                      </div>
                      <Select
                        id={`agenda-status-${id}`}
                        aria-label={`Status da consulta de ${patient.fullName} às ${formatTime(appointment.startAt, timezone)}`}
                        className="h-9 min-w-0 text-xs"
                        value={status}
                        disabled={!editable || updatingId !== null}
                        onChange={(event) => onStatusChange(appointment, event.target.value as AppointmentStatus)}
                      >
                        {(editable ? editableStatuses : [status]).map((option) => (
                          <option key={option} value={option} disabled={(option === "CONFIRMED" && unpaid && !appointment.publicRequest) || (awaitingReview && (option === "COMPLETED" || option === "NO_SHOW"))}>
                            {awaitingReview && option === "PENDING_CONFIRMATION" ? "Solicitação do site" : option === "CONFIRMED" && unpaid && !appointment.publicRequest ? "Confirmado após pagamento" : describeAgendaStatus(option, payment)}
                          </option>
                        ))}
                      </Select>
                      <div className="flex items-center justify-end gap-1">
                        <Button type="button" size="icon" variant="ghost" aria-label="Editar consulta" title="Editar consulta" onClick={() => onEdit(appointment)}>
                          <Pencil aria-hidden="true" className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" aria-label={expanded ? "Recolher detalhes" : "Expandir detalhes"} aria-expanded={expanded} aria-controls={`agenda-details-${id}`} onClick={() => setExpandedId(expanded ? null : id)}>
                          <ChevronDown aria-hidden="true" className={`h-4 w-4 motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`} />
                        </Button>
                      </div>
                    </div>
                    <div id={`agenda-details-${id}`} hidden={!expanded} className="border-t border-[#E5E5E5] bg-[#F8F8F8] p-3.5 dark:border-[#333333] dark:bg-[#161616]">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm lg:grid-cols-3">
                        {[
                          ["E-mail", patient.email], ["Telefone", patient.phone],
                          ["Modalidade", formatModality(appointment.modality)], ["Criado em", formatDate(appointment.createdAt, timezone)],
                          ["Forma de pagamento", payment ? formatPaymentMethod(payment.method) : null], ["Pagamento", paymentLabel],
                        ].map(([label, value]) => (
                          <div key={label} className={label === "E-mail" ? "col-span-2 min-w-0 sm:col-span-1" : "min-w-0"}>
                            <dt className="text-xs font-medium text-[#646464] dark:text-[#AEAEAE]">{label}</dt>
                            <dd className="mt-0.5 break-words">{value || "—"}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-[var(--button-bg,var(--primary))] dark:text-[var(--dark-accent-vivid,var(--primary))]">
                        <Link href={`/admin/pacientes/${appointment.patientId}`} className="underline-offset-4 hover:underline">Abrir ficha</Link>
                        {payment && <Link href={`/admin/pacientes/${appointment.patientId}?tab=payments`} className="underline-offset-4 hover:underline">Ver financeiro do paciente</Link>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </CardContent>
    </Card>
  );
}

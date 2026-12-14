"use client";

import React, { useState, useEffect, useMemo } from "react";
import { ChevronLeft, ChevronRight, Clock, Calendar, AlertCircle, Check } from "pulsoicon-react";
import { toLocalDateString } from "@/lib/utils";

export interface Slot {
  startAt: string;
  endAt: string;
  formattedTime: string;
  available: boolean;
  reason?: string;
}

export interface BookingDateTimePickerProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  slots: Slot[];
  selectedSlot: Slot | null;
  onSelectSlot: (slot: Slot) => void;
  isLoadingSlots: boolean;
  slotError: string | null;
  timezone?: string;
  autoSelectedNotice?: string | null;
  maxWeeks?: number;
  alreadySelectedStartAts?: string[];
  compact?: boolean;
  availabilityServiceId?: string;
}

function parseDateYMD(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function formatCalendarDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay(); // 0 domingo, 1 segunda...
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  date.setHours(12, 0, 0, 0);
  return date;
}

export function BookingDateTimePicker({
  selectedDate,
  onSelectDate,
  slots,
  selectedSlot,
  onSelectSlot,
  isLoadingSlots,
  slotError,
  timezone = "America/Sao_Paulo",
  autoSelectedNotice = null,
  maxWeeks = 4,
  alreadySelectedStartAts = [],
  compact = false,
  availabilityServiceId,
}: BookingDateTimePickerProps) {
  const todayStr = useMemo(() => toLocalDateString(new Date(), timezone), [timezone]);
  const baseMonday = useMemo(() => getMonday(parseDateYMD(todayStr)), [todayStr]);

  const alreadySelectedSet = useMemo(
    () => new Set(alreadySelectedStartAts),
    [alreadySelectedStartAts]
  );

  // Controla o deslocamento da semana (0 = esta semana, 1 = próxima semana...)
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [showUnavailable, setShowUnavailable] = useState<boolean>(false);
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const [checkedWeek, setCheckedWeek] = useState<{
    key: string;
    dates: Record<string, boolean | null>;
  } | null>(null);

  // Sincroniza a semana exibida caso selectedDate avance automaticamente (Lei de Tesler)
  useEffect(() => {
    if (!selectedDate) return;
    const selDate = parseDateYMD(selectedDate);
    const selMonday = getMonday(selDate);
    const diffWeeks = Math.round(
      (selMonday.getTime() - baseMonday.getTime()) / (7 * 24 * 60 * 60 * 1000)
    );
    if (diffWeeks >= 0 && diffWeeks <= maxWeeks && diffWeeks !== weekOffset) {
      setWeekOffset(diffWeeks);
    }
  }, [selectedDate, baseMonday, maxWeeks]);

  useEffect(() => {
    setShowUnavailable(false);
  }, [selectedDate]);

  // Calcula a segunda-feira da semana ativa
  const currentMonday = useMemo(() => {
    return addDays(baseMonday, weekOffset * 7);
  }, [baseMonday, weekOffset]);

  const weekAvailabilityKey = `${availabilityServiceId}:${timezone}:${todayStr}:${weekOffset}:${availabilityAttempt}`;
  const checkedDates = checkedWeek?.key === weekAvailabilityKey ? checkedWeek.dates : undefined;
  const isCheckingWeek = Boolean(availabilityServiceId && !checkedDates);
  const hasWeekCheckError = checkedDates && Object.values(checkedDates).includes(null);

  useEffect(() => {
    if (!availabilityServiceId) return;

    const controller = new AbortController();
    const dates = Array.from({ length: 7 }, (_, index) =>
      formatCalendarDate(addDays(currentMonday, index))
    ).filter((date) => date >= todayStr);

    void Promise.all(dates.map(async (date) => {
      try {
        const params = new URLSearchParams({ date, serviceId: availabilityServiceId });
        const response = await fetch(`/api/availability/slots?${params}`, { signal: controller.signal });
        const result: unknown = response.ok ? await response.json() : null;
        return [date, Array.isArray(result) ? result.some((slot: Slot) => slot.available) : null] as const;
      } catch {
        return [date, null] as const;
      }
    })).then((entries) => {
      if (!controller.signal.aborted) {
        setCheckedWeek({ key: weekAvailabilityKey, dates: Object.fromEntries(entries) });
      }
    });

    return () => controller.abort();
  }, [availabilityServiceId, currentMonday, todayStr, weekAvailabilityKey]);

  // Gera os 7 dias da semana exibida
  const weekDays = useMemo(() => {
    const dayNames = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
    const fullDayNames = [
      "Segunda-feira",
      "Terça-feira",
      "Quarta-feira",
      "Quinta-feira",
      "Sexta-feira",
      "Sábado",
      "Domingo",
    ];

    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(currentMonday, i);
      const dateStr = formatCalendarDate(d);
      const isPast = dateStr < todayStr;
      const isToday = dateStr === todayStr;
      const isSelected = selectedDate === dateStr;

      return {
        date: d,
        dateStr,
        dayNumber: d.getDate(),
        dayName: dayNames[i],
        fullDayName: fullDayNames[i],
        isPast,
        isToday,
        isSelected,
      };
    });
  }, [currentMonday, todayStr, selectedDate]);

  // Título e intervalo de datas da semana atual
  const { weekTitle, dateRangeText } = useMemo(() => {
    const sunday = addDays(currentMonday, 6);
    const monthNames = [
      "janeiro",
      "fevereiro",
      "março",
      "abril",
      "maio",
      "junho",
      "julho",
      "agosto",
      "setembro",
      "outubro",
      "novembro",
      "dezembro",
    ];

    const range =
      currentMonday.getMonth() === sunday.getMonth()
        ? `${currentMonday.getDate()} a ${sunday.getDate()} de ${monthNames[currentMonday.getMonth()]}`
        : `${currentMonday.getDate()} de ${monthNames[currentMonday.getMonth()]} a ${sunday.getDate()} de ${monthNames[sunday.getMonth()]}`;

    const title =
      weekOffset === 0
        ? "Esta semana"
        : weekOffset === 1
        ? "Próxima semana"
        : `Semana de ${currentMonday.getDate()} de ${monthNames[currentMonday.getMonth()]}`;

    return { weekTitle: title, dateRangeText: range };
  }, [currentMonday, weekOffset]);

  // Se nenhuma data foi selecionada ainda, seleciona a primeira data válida da semana
  useEffect(() => {
    if (!selectedDate) {
      const firstValid = weekDays.find((d) => !d.isPast);
      if (firstValid) {
        onSelectDate(firstValid.dateStr);
      }
    }
  }, [selectedDate, weekDays, onSelectDate]);

  const handlePrevWeek = () => {
    if (weekOffset > 0) {
      setWeekOffset((prev) => prev - 1);
    }
  };

  const handleNextWeek = () => {
    if (weekOffset < maxWeeks) {
      setWeekOffset((prev) => prev + 1);
    }
  };

  // Formata o cabeçalho do dia selecionado
  const selectedDayFormatted = useMemo(() => {
    if (!selectedDate) return "";
    try {
      const d = parseDateYMD(selectedDate);
      return new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(d);
    } catch {
      return selectedDate;
    }
  }, [selectedDate]);

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      {/* Seletor Semanal de Datas (Mobile-First + Light/Dark) */}
      <div
        className={`bg-white dark:bg-[#141414] border border-slate-200/90 dark:border-[#2C2C2C] rounded-2xl shadow-xs space-y-3.5 ${
          compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5"
        }`}
      >
        {/* Cabeçalho da Semana com Navegação */}
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-[#262626]">
          <div>
            <span className="text-[11px] font-heading font-bold text-[var(--primary)] uppercase tracking-wider block">
              {weekTitle}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-[#F5F5F5]">
              {dateRangeText}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevWeek}
              disabled={weekOffset <= 0}
              aria-label="Semana anterior"
              className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-[#333333] bg-white dark:bg-[#1C1C1C] text-slate-700 dark:text-[#E5E5E5] hover:bg-slate-50 dark:hover:bg-[#262626] active:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextWeek}
              disabled={weekOffset >= maxWeeks}
              aria-label="Próxima semana"
              className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-[#333333] bg-white dark:bg-[#1C1C1C] text-slate-700 dark:text-[#E5E5E5] hover:bg-slate-50 dark:hover:bg-[#262626] active:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Grade com os 7 Dias da Semana */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {weekDays.map((day) => {
            const hasSlots = checkedDates?.[day.dateStr] === true && day.isSelected && !isLoadingSlots && !slotError
              ? slots.some((slot) => slot.available)
              : checkedDates?.[day.dateStr];
            const isClickable = !day.isPast && (!availabilityServiceId || hasSlots === true);
            const isSelected = day.isSelected && isClickable;
            const title = day.isPast
              ? "Data no passado"
              : hasSlots === false
                ? "Sem horários disponíveis"
                : hasSlots === null
                  ? "Disponibilidade não confirmada"
                  : isCheckingWeek ? "Consultando horários" : day.fullDayName;

            return (
              <button
                key={day.dateStr}
                type="button"
                disabled={!isClickable}
                onClick={() => onSelectDate(day.dateStr)}
                className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl transition-all duration-150 select-none ${
                  isSelected
                    ? "bg-[var(--primary)] text-white shadow-sm ring-2 ring-[var(--primary)]/30 font-bold cursor-pointer"
                    : isClickable
                    ? "bg-slate-50/70 dark:bg-[#1B1B1B] border border-slate-200/80 dark:border-[#2C2C2C] hover:border-[var(--primary)]/50 hover:bg-white dark:hover:bg-[#242424] text-slate-800 dark:text-[#F5F5F5] cursor-pointer"
                    : "opacity-35 bg-slate-50 dark:bg-[#121212] border border-transparent text-slate-400 dark:text-[#666666] cursor-not-allowed"
                }`}
                title={title}
                aria-label={`${day.fullDayName}, ${day.dayNumber}${!isClickable ? `, ${title}` : ""}`}
                aria-pressed={isSelected}
              >
                <span
                  className={`text-[11px] leading-tight ${
                    isSelected
                      ? "text-white/90 font-medium"
                      : "text-slate-500 dark:text-[#A6A6A6] font-normal"
                  }`}
                >
                  {day.dayName}
                </span>

                <span
                  className={`font-heading text-sm sm:text-base font-bold tabular-nums mt-0.5 leading-none ${
                    isSelected ? "text-white" : "text-slate-900 dark:text-[#F5F5F5]"
                  }`}
                >
                  {day.dayNumber}
                </span>

                {day.isToday && isClickable && !isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] mt-1" />
                )}
              </button>
            );
          })}
        </div>
        {isCheckingWeek && <p role="status" className="text-xs text-slate-500">Consultando horários da semana…</p>}
        {hasWeekCheckError && (
          <p role="status" className="text-xs text-slate-600">
            Algumas datas não puderam ser verificadas. {" "}
            <button type="button" onClick={() => setAvailabilityAttempt((attempt) => attempt + 1)} className="font-semibold underline">
              Tentar novamente
            </button>
          </p>
        )}
      </div>

      {/* Aviso discreto quando o próximo dia livre foi selecionado automaticamente (Lei de Tesler) */}
      {autoSelectedNotice && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[var(--primary)]/[0.06] dark:bg-[var(--primary)]/10 border border-[var(--primary)]/20 text-xs text-slate-700 dark:text-[#E5E5E5] flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
          <span>{autoSelectedNotice}</span>
        </div>
      )}

      {/* Seção de Horários Disponíveis */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-heading font-bold text-slate-900 dark:text-[#F5F5F5] flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[var(--primary)]" />
            <span>Horários disponíveis</span>
          </h2>
          {selectedDate && (
            <span className="text-xs text-slate-500 dark:text-[#A6A6A6] font-medium capitalize">
              {selectedDayFormatted}
            </span>
          )}
        </div>

        {/* Estado: Carregando (Limiar de Doherty — skeletons imediatos) */}
        {isLoadingSlots ? (
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-slate-100 dark:bg-[#1E1E1E] animate-pulse border border-slate-200/50 dark:border-[#2C2C2C]"
              />
            ))}
          </div>
        ) : slotError ? (
          /* Estado: Erro */
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{slotError}</span>
          </div>
        ) : (() => {
            const availableSlots = slots.filter((s) => s.available);
            const unavailableSlots = slots.filter((s) => !s.available);

            if (availableSlots.length === 0) {
              return (
                <div className="py-7 px-4 bg-slate-50/70 dark:bg-[#141414] border border-dashed border-slate-200 dark:border-[#2C2C2C] rounded-2xl text-center space-y-2">
                  <Calendar className="w-8 h-8 text-slate-300 dark:text-[#525252] mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]">
                    Nenhum horário disponível para esta data
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#A6A6A6] max-w-xs mx-auto">
                    Selecione outro dia da semana acima para consultar os horários livres na agenda.
                  </p>
                </div>
              );
            }

            return (
              <div className="space-y-3">
                {/* Apenas horários livres em destaque (tipografia geométrica maior e nítida) */}
                <div className="grid grid-cols-3 gap-2.5">
                  {availableSlots.map((slot) => {
                    const isAlreadyPicked = alreadySelectedSet.has(slot.startAt);
                    const isSelected = selectedSlot?.startAt === slot.startAt;

                    return (
                      <button
                        key={slot.startAt}
                        type="button"
                        disabled={isAlreadyPicked}
                        onClick={() => onSelectSlot(slot)}
                        title={
                          isAlreadyPicked
                            ? "Horário já incluído neste pacote"
                            : `Selecionar ${slot.formattedTime}`
                        }
                        className={`min-h-[48px] py-3 px-2.5 rounded-xl text-center font-heading text-base sm:text-[17px] font-semibold tabular-nums tracking-[-0.01em] transition-all duration-150 select-none flex items-center justify-center gap-1.5 ${
                          isAlreadyPicked
                            ? "bg-emerald-500/12 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-not-allowed"
                            : isSelected
                            ? "bg-[var(--primary)] border-2 border-[var(--primary)] text-white shadow-sm ring-2 ring-[var(--primary)]/25 cursor-pointer"
                            : "bg-white dark:bg-[#1A1A1A] border border-slate-200 dark:border-[#303030] text-slate-900 dark:text-[#F5F5F5] hover:border-[var(--primary)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/[0.04] dark:hover:bg-[var(--primary)]/10 active:scale-[0.98] cursor-pointer"
                        }`}
                      >
                        {isAlreadyPicked && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>{slot.formattedTime}</span>
                      </button>
                    );
                  })}
                </div>

                {unavailableSlots.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowUnavailable((v) => !v)}
                      className="text-xs font-medium text-slate-500 dark:text-[#A6A6A6] hover:text-slate-700 dark:hover:text-[#E5E5E5] transition-colors cursor-pointer"
                    >
                      {showUnavailable
                        ? "Ocultar horários já encerrados ou ocupados"
                        : `Mostrar ${unavailableSlots.length} horário${unavailableSlots.length > 1 ? "s" : ""} indisponíve${unavailableSlots.length > 1 ? "is" : "l"}`}
                    </button>

                    {showUnavailable && (
                      <div className="grid grid-cols-3 gap-2 mt-2">
                        {unavailableSlots.map((slot) => (
                          <div
                            key={slot.startAt}
                            title={slot.reason || "Horário indisponível"}
                            className="py-2.5 px-2 rounded-xl text-center font-heading text-sm font-medium opacity-45 bg-slate-100 dark:bg-[#141414] border border-slate-200/60 dark:border-[#262626] text-slate-400 dark:text-[#737373] cursor-not-allowed select-none line-through tabular-nums"
                          >
                            {slot.formattedTime}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
      </div>
    </div>
  );
}

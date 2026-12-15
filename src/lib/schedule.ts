import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";
import { expireStaleOnlinePayments } from "./payments/expiration";
import { provisionVideoMeeting } from "./video-provider";
import { toLocalDateString, zonedTimeToUtc, formatTime } from "./utils";

export interface TimeSlot {
  startAt: string; // ISO string
  endAt: string;   // ISO string
  formattedTime: string; // "14:00"
  available: boolean;
  reason?: string;
}

/**
 * Verifica se dois intervalos no tempo colidem (incluindo buffer)
 * [startA, endA) colide com [startB, endB) se startA < endB e endA > startB
 */
export function intervalsOverlap(
  startA: Date,
  endA: Date,
  startB: Date,
  endB: Date
): boolean {
  return startA.getTime() < endB.getTime() && endA.getTime() > startB.getTime();
}

/**
 * Adiciona minutos a uma data
 */
export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60000);
}

/**
 * Resolve o buffer efetivo do serviço considerando o padrão global
 */
export function resolveBufferMinutes(
  serviceBufferMinutes?: number | null,
  defaultBufferMinutes: number = 10
): number {
  return typeof serviceBufferMinutes === "number" && serviceBufferMinutes > 0
    ? serviceBufferMinutes
    : defaultBufferMinutes;
}

/**
 * Calcula os horários disponíveis em uma determinada data para um determinado serviço
 */
export async function getAvailableSlotsForDate({
  dateStr, // "YYYY-MM-DD"
  serviceId,
  timezone = "America/Sao_Paulo",
  excludeAppointmentId,
  excludeHoldToken,
  respectMinNotice = true,
}: {
  dateStr: string;
  serviceId: string;
  timezone?: string;
  excludeAppointmentId?: string;
  excludeHoldToken?: string;
  respectMinNotice?: boolean;
}): Promise<TimeSlot[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error("DATA_INVALIDA");
  }

  const service = await prisma.service.findUnique({
    where: { id: serviceId },
  });

  if (!service || !service.isActive) {
    throw new Error("SERVICO_INATIVO_OU_INEXISTENTE");
  }

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });

  const now = new Date();
  const safeTz = timezone || settings?.timezone || "America/Sao_Paulo";
  const minNoticeHours =
    typeof settings?.minBookingNoticeHours === "number"
      ? settings.minBookingNoticeHours
      : 24;
  const maxHorizonDays =
    typeof settings?.maxBookingHorizonDays === "number"
      ? settings.maxBookingHorizonDays
      : 30;

  const minBookingTime = new Date(now.getTime() + minNoticeHours * 3600000);
  const maxBookingTime =
    maxHorizonDays > 0
      ? new Date(now.getTime() + maxHorizonDays * 86400000)
      : null;

  // Monta início e fim do dia no timezone informado
  // dateStr é "YYYY-MM-DD"
  const targetDayStart = zonedTimeToUtc(dateStr, "00:00", safeTz);
  const targetDayEnd = new Date(targetDayStart.getTime() + 86400000 - 1);

  // Verifica dia da semana (0 = Domingo ... 6 = Sábado) de forma independente do fuso do servidor
  const [year, month, day] = dateStr.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();

  // 1. Busca disponibilidade semanal configurada e ordena horários em memória após descriptografia
  const weeklyRules = await prisma.weeklyAvailability.findMany({
    where: {
      dayOfWeek,
      isActive: true,
    },
  });
  weeklyRules.sort((a, b) => a.startTime.localeCompare(b.startTime));

  if (weeklyRules.length === 0) {
    return [];
  }

  // 2. Busca exceções ou bloqueios no dia (pontuais, faixas de datas e recorrência anual)
  // Utiliza margem de 24h para contemplar datas salvas em UTC puro (00:00Z) ou no timezone do sistema
  const queryStart = new Date(targetDayStart.getTime() - 86400000);
  const queryEnd = new Date(targetDayEnd.getTime() + 86400000);

  const candidateExceptions = await prisma.availabilityException.findMany({
    where: {
      isBlocked: true,
      OR: [
        {
          endDate: null,
          date: { gte: queryStart, lte: queryEnd },
        },
        {
          date: { lte: queryEnd },
          endDate: { gte: queryStart },
        },
        {
          isYearlyRecurring: true,
        },
      ],
    },
  });

  const exceptions = candidateExceptions.filter((exc) => {
    if (exc.isYearlyRecurring) {
      const excStartMonth = exc.date.getUTCMonth() + 1;
      const excStartDay = exc.date.getUTCDate();
      if (!exc.endDate) {
        return excStartMonth === month && excStartDay === day;
      } else {
        const excEndMonth = exc.endDate.getUTCMonth() + 1;
        const excEndDay = exc.endDate.getUTCDate();
        const targetMMDD = month * 100 + day;
        const startMMDD = excStartMonth * 100 + excStartDay;
        const endMMDD = excEndMonth * 100 + excEndDay;
        if (startMMDD <= endMMDD) {
          return targetMMDD >= startMMDD && targetMMDD <= endMMDD;
        } else {
          return targetMMDD >= startMMDD || targetMMDD <= endMMDD;
        }
      }
    }
    const resolveCalendarDateStr = (d: Date): string => {
      // Se salvo como meia-noite UTC (00:00:00.000Z), preserva a data base UTC
      if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
        return d.toISOString().slice(0, 10);
      }
      return toLocalDateString(d, safeTz);
    };

    const excStartDateStr = resolveCalendarDateStr(exc.date);
    const excEndDateStr = exc.endDate ? resolveCalendarDateStr(exc.endDate) : excStartDateStr;

    return dateStr >= excStartDateStr && dateStr <= excEndDateStr;
  });

  // Se houver bloqueio total do dia sem horário especificado
  const hasFullDayBlock = exceptions.some((e) => !e.startTime && !e.endTime);
  if (hasFullDayBlock) {
    return [];
  }

  // Libera horários de pagamentos online expirados (> 30 min) antes de calcular slots livres
  await expireStaleOnlinePayments().catch(() => {});

  // 3. Busca agendamentos existentes no entorno do dia que não estejam cancelados
  const existingAppointments = await prisma.appointment.findMany({
    where: {
      startAt: { lt: new Date(targetDayEnd.getTime() + 86400000) },
      endAt: { gt: new Date(targetDayStart.getTime() - 86400000) },
      status: {
        notIn: ["CANCELLED", "LATE_CANCELLED"],
      },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
    },
    include: {
      service: {
        select: { bufferMinutes: true },
      },
    },
  });

  // 4. Busca holds (reservas temporárias não expiradas)
  const activeHolds = await prisma.appointmentHold.findMany({
    where: {
      expiresAt: { gt: now },
      startAt: { lt: targetDayEnd },
      endAt: { gt: new Date(targetDayStart.getTime() - 86400000) },
      ...(excludeHoldToken ? { holdToken: { not: excludeHoldToken } } : {}),
    },
    include: { service: { select: { bufferMinutes: true } } },
  });

  const slots: TimeSlot[] = [];
  const duration = service.durationMinutes;
  const defaultBuffer = settings?.defaultBufferMinutes ?? 10;
  const buffer = resolveBufferMinutes(service.bufferMinutes, defaultBuffer);
  const totalSlotDuration = duration + buffer;

  // Itera sobre as faixas de horário de trabalho do dia
  for (const rule of weeklyRules) {
    const [startH, startM] = rule.startTime.split(":").map(Number);
    const [endH, endM] = rule.endTime.split(":").map(Number);

    // Constrói objeto Date em UTC convertendo a hora local no timezone da clínica
    const periodStart = zonedTimeToUtc(dateStr, rule.startTime, safeTz);
    const periodEnd =
      rule.endTime === "24:00" || rule.endTime === "23:59"
        ? new Date(targetDayStart.getTime() + 86400000)
        : zonedTimeToUtc(dateStr, rule.endTime, safeTz);

    let currentCursor = new Date(periodStart);

    while (addMinutes(currentCursor, duration) <= periodEnd) {
      const slotStart = new Date(currentCursor);
      const slotEnd = addMinutes(slotStart, duration);
      // Para fins de colisão com o próximo, considera o buffer do serviço
      const slotEndWithBuffer = addMinutes(slotStart, totalSlotDuration);

      let isAvailable = true;
      let reason: string | undefined;

      // Impede seleção de horários no passado
      if (slotStart <= now) {
        isAvailable = false;
        reason = "Horário já encerrado ou no passado";
      }

      // Valida antecedência mínima quando aplicável (apenas se minNoticeHours > 0)
      if (isAvailable && respectMinNotice && minNoticeHours > 0 && slotStart < minBookingTime) {
        isAvailable = false;
        reason = "Antecedência mínima necessária não atingida";
      }

      // Valida horizonte máximo
      if (isAvailable && maxBookingTime && slotStart > maxBookingTime) {
        isAvailable = false;
        reason = "Data além do horizonte máximo de agendamento";
      }

      // Valida colisão com exceções parciais
      if (isAvailable) {
        for (const exc of exceptions) {
          if (exc.startTime && exc.endTime) {
            const excStart = zonedTimeToUtc(dateStr, exc.startTime, safeTz);
            const excEnd = zonedTimeToUtc(dateStr, exc.endTime, safeTz);

            if (intervalsOverlap(slotStart, slotEndWithBuffer, excStart, excEnd)) {
              isAvailable = false;
              reason = exc.reason || "Horário bloqueado";
              break;
            }
          }
        }
      }

      // Valida colisão com consultas existentes (levando em conta buffers)
      if (isAvailable) {
        for (const appt of existingAppointments) {
          const apptBuffer = resolveBufferMinutes(appt.service?.bufferMinutes, defaultBuffer);
          const apptEndWithBuffer = addMinutes(appt.endAt, apptBuffer);

          if (intervalsOverlap(slotStart, slotEndWithBuffer, appt.startAt, apptEndWithBuffer)) {
            isAvailable = false;
            reason = "Horário já ocupado";
            break;
          }
        }
      }

      // Valida colisão com reservas temporárias ativas (Holds)
      if (isAvailable) {
        for (const hold of activeHolds) {
          if (intervalsOverlap(slotStart, slotEndWithBuffer, hold.startAt, addMinutes(hold.endAt, resolveBufferMinutes(hold.service?.bufferMinutes, defaultBuffer)))) {
            isAvailable = false;
            reason = "Horário em processo de reserva por outro paciente";
            break;
          }
        }
      }

      const formattedTime = formatTime(slotStart, safeTz);

      slots.push({
        startAt: slotStart.toISOString(),
        endAt: slotEnd.toISOString(),
        formattedTime,
        available: isAvailable,
        reason,
      });

      // Avança o cursor para o próximo slot
      currentCursor = addMinutes(currentCursor, totalSlotDuration);
    }
  }

  // Ordena os slots cronologicamente
  slots.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  return slots;
}

function minNoticeHoursDate(d: Date): Date {
  return d;
}

/**
 * Criação atômica de reserva temporária (AppointmentHold)
 * Garante em transação que nenhum outro hold ou consulta ocupe o mesmo intervalo.
 */
export async function createAtomicHold({
  serviceId,
  startAt,
  endAt,
  patientId,
  packageId,
  holdToken,
  holdExpiryMinutes = 15,
  reason = "BOOKING_DRAFT",
}: {
  serviceId: string;
  startAt: Date;
  endAt: Date;
  patientId?: string;
  packageId?: string;
  holdToken: string;
  holdExpiryMinutes?: number;
  reason?: string;
}) {
  await expireStaleOnlinePayments().catch(() => {});
  await prisma.appointmentHold.deleteMany({ where: { expiresAt: { lte: new Date() } } }).catch(() => {});

  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const now = new Date();
        if (startAt <= now || endAt <= startAt) throw new Error("HORARIO_INVALIDO");

        const existing = await tx.appointmentHold.findUnique({ where: { holdToken } });
        if (existing?.patientId && existing.patientId !== patientId) throw new Error("RESERVA_DE_OUTRO_PACIENTE");
        if (existing && existing.expiresAt > now && existing.serviceId === serviceId &&
            existing.startAt.getTime() === startAt.getTime() && existing.endAt.getTime() === endAt.getTime()) {
          return existing;
        }

        const [service, settings] = await Promise.all([
          tx.service.findFirst({ where: { id: serviceId, isActive: true }, select: { bufferMinutes: true } }),
          tx.systemSettings.findUnique({ where: { id: "default" }, select: { defaultBufferMinutes: true } }),
        ]);
        if (!service) throw new Error("SERVICO_INATIVO_OU_INEXISTENTE");

        const defaultBuffer = settings?.defaultBufferMinutes ?? 10;
        const endWithBuffer = addMinutes(endAt, resolveBufferMinutes(service.bufferMinutes, defaultBuffer));
        const overlapWindow = { startAt: { lt: endWithBuffer }, endAt: { gt: addMinutes(startAt, -1440) } };
        const [appointments, holds] = await Promise.all([
          tx.appointment.findMany({
            where: { ...overlapWindow, status: { notIn: ["CANCELLED", "LATE_CANCELLED"] } },
            select: { startAt: true, endAt: true, service: { select: { bufferMinutes: true } } },
          }),
          tx.appointmentHold.findMany({
            where: { ...overlapWindow, expiresAt: { gt: now }, holdToken: { not: holdToken } },
            select: { startAt: true, endAt: true, service: { select: { bufferMinutes: true } } },
          }),
        ]);
        const overlaps = (item: (typeof appointments)[number] | (typeof holds)[number]) =>
          intervalsOverlap(startAt, endWithBuffer, item.startAt, addMinutes(item.endAt, resolveBufferMinutes(item.service?.bufferMinutes, defaultBuffer)));
        if (appointments.some(overlaps)) throw new Error("HORARIO_JA_OCUPADO");
        if (holds.some(overlaps)) throw new Error("HORARIO_EM_RESERVA");

        const data = {
          serviceId, startAt, endAt, patientId, packageId, reason,
          expiresAt: new Date(now.getTime() + holdExpiryMinutes * 60000),
        };
        return tx.appointmentHold.upsert({ where: { holdToken }, update: data, create: { holdToken, ...data } });
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      if (attempt >= 2 || (code !== "P2034" && code !== "P2002")) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

/**
 * Confirmação atômica de agendamento a partir de um hold ou criação direta
 */
export async function createAtomicAppointment({
  patientId: existingPatientId,
  guest,
  serviceId,
  packageId,
  startAt,
  endAt,
  modality,
  status = "CONFIRMED",
  isAdminOverride = false,
  holdToken,
  payment,
}: {
  patientId?: string;
  guest?: Prisma.PatientCreateInput;
  serviceId: string;
  packageId?: string;
  startAt: Date;
  endAt: Date;
  modality: "PRESENTIAL" | "ONLINE" | "BOTH";
  status?: "PENDING_CONFIRMATION" | "CONFIRMED";
  isAdminOverride?: boolean;
  holdToken?: string;
  payment?: Omit<Prisma.PaymentUncheckedCreateWithoutAppointmentInput, "patientId">;
}) {
  // Libera horários de pagamentos online expirados (> 30 min) antes de reservar
  await expireStaleOnlinePayments().catch(() => {});

  return prisma.$transaction(async (tx) => {
    if (guest) {
      const consumed = await tx.appointmentHold.deleteMany({
        where: { holdToken, serviceId, startAt, endAt, reason: "BOOKING_DRAFT", patientId: null, packageId: null, expiresAt: { gt: new Date() } },
      });
      if (!consumed.count) throw new Error("RESERVA_EXPIRADA");
    }

    // Nunca permite agendar em cima de um horário já ocupado (mesmo para solicitações administrativas)
    const conflicting = await tx.appointment.findFirst({
      where: {
        status: { notIn: ["CANCELLED", "LATE_CANCELLED"] },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
    });

    if (conflicting) {
      throw new Error("HORARIO_JA_OCUPADO");
    }

    // Verifica também reservas temporárias ativas (Holds) de outros fluxos/pacotes
    const conflictingHold = await tx.appointmentHold.findFirst({
      where: {
        expiresAt: { gt: new Date() },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(holdToken ? { holdToken: { not: holdToken } } : {}),
      },
    });

    if (conflictingHold) {
      throw new Error("HORARIO_JA_OCUPADO");
    }

    const patientId = guest
      ? (await tx.patient.create({ data: guest, select: { id: true } })).id
      : existingPatientId;
    if (!patientId) throw new Error("PACIENTE_OBRIGATORIO");

    // Cria o agendamento (encaixe com sobrescrita de horário ocupado é desabilitado)
    const appointment = await tx.appointment.create({
      data: {
        patientId,
        publicRequest: Boolean(guest),
        serviceId,
        packageId,
        startAt,
        endAt,
        modality,
        status,
        isAdminOverride: false,
        payment: payment ? { create: { ...payment, patientId } } : undefined,
      },
      include: {
        patient: true,
        service: true,
        payment: true,
      },
    });

    // Se o agendamento for virtual, provisiona sala com o provedor de vídeo ativo exclusivo
    if (modality === "ONLINE" && !guest) {
      await provisionVideoMeeting({
        tx,
        appointmentId: appointment.id,
        patientName: appointment.patient?.fullName || "Paciente",
        serviceName: appointment.service?.name || "Consulta",
        startAt: appointment.startAt,
        endAt: appointment.endAt,
      });
    }

    // Se havia hold associado, remove-o
    if (holdToken && !guest) {
      await tx.appointmentHold.deleteMany({
        where: { holdToken },
      });
    }

    return appointment;
  }, guest ? { isolationLevel: "Serializable" } : undefined);
}

/**
 * Remarcação atômica de agendamento administrativo com validação completa de grade,
 * bloqueios, buffers, conflitos, preservação de entidade/pagamento e invalidação de lembretes antigos.
 */
export async function rescheduleAppointmentAtomic({
  appointmentId,
  newStartAt,
  adminUserId,
  adminRole = "ADMIN",
  ipAddress = "127.0.0.1",
  reason,
  appUrl = process.env.APP_URL || "http://localhost:3000",
}: {
  appointmentId: string;
  newStartAt: Date;
  adminUserId: string;
  adminRole?: string;
  ipAddress?: string;
  reason?: string;
  appUrl?: string;
}) {
  if (Number.isNaN(newStartAt.getTime())) {
    throw new Error("DATA_INVALIDA");
  }

  if (newStartAt.getTime() <= Date.now()) {
    throw new Error("HORARIO_NO_PASSADO");
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      service: true,
      patient: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          isMinor: true,
        },
      },
      payment: true,
      videoMeeting: true,
    },
  });

  if (!appointment) {
    throw new Error("AGENDAMENTO_NAO_ENCONTRADO");
  }

  const reschedulableStatuses = new Set(["CONFIRMED", "PENDING_CONFIRMATION", "NO_SHOW"]);
  if (!reschedulableStatuses.has(appointment.status)) {
    throw new Error("STATUS_NAO_PERMITE_REMARCACAO");
  }

  if (!appointment.service || !appointment.service.isActive) {
    throw new Error("SERVICO_INATIVO_OU_INEXISTENTE");
  }

  if (
    appointment.service.modality !== "BOTH" &&
    appointment.service.modality !== appointment.modality
  ) {
    throw new Error("MODALIDADE_INCOMPATIVEL");
  }

  const computedEndAt = addMinutes(newStartAt, appointment.service.durationMinutes);
  if (
    newStartAt.getTime() === appointment.startAt.getTime() &&
    computedEndAt.getTime() === appointment.endAt.getTime()
  ) {
    throw new Error("HORARIO_IDENTICO_ATUAL");
  }

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });

  const safeTz = settings?.timezone || "America/Sao_Paulo";

  // Validação da grade oficial de disponibilidade antes da transação
  const dateStr = toLocalDateString(newStartAt, safeTz);
  const availableSlots = await getAvailableSlotsForDate({
    dateStr,
    serviceId: appointment.serviceId,
    timezone: safeTz,
    excludeAppointmentId: appointmentId,
    respectMinNotice: false,
  });

  const matchedSlot = availableSlots.find(
    (s) => new Date(s.startAt).getTime() === newStartAt.getTime()
  );

  if (!matchedSlot || !matchedSlot.available) {
    throw new Error(
      `HORARIO_INDISPONIVEL:${matchedSlot?.reason || "Horário fora da grade de atendimento ou indisponível"}`
    );
  }

  const defaultBuffer = settings?.defaultBufferMinutes ?? 10;

  // Libera horários de pagamentos online expirados (> 30 min) antes de reservar
  await expireStaleOnlinePayments().catch(() => {});

  return prisma.$transaction(async (tx) => {
    const current = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        service: true,
        patient: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            email: true,
            isMinor: true,
          },
        },
        payment: true,
        videoMeeting: true,
      },
    });

    if (!current) {
      throw new Error("AGENDAMENTO_NAO_ENCONTRADO");
    }

    if (!reschedulableStatuses.has(current.status)) {
      throw new Error("STATUS_NAO_PERMITE_REMARCACAO");
    }

    const txEndAt = addMinutes(newStartAt, current.service.durationMinutes);
    const requestedBuffer = resolveBufferMinutes(current.service.bufferMinutes, defaultBuffer);
    const newEndWithBuffer = addMinutes(txEndAt, requestedBuffer);

    // Garantia atômica anti-dupla reserva considerando buffers dos atendimentos vizinhos
    const candidateAppts = await tx.appointment.findMany({
      where: {
        id: { not: appointmentId },
        status: { notIn: ["CANCELLED", "LATE_CANCELLED"] },
        startAt: { lt: newEndWithBuffer },
        endAt: { gt: addMinutes(newStartAt, -1440) },
      },
      include: {
        service: {
          select: { bufferMinutes: true },
        },
      },
    });

    const hasApptConflict = candidateAppts.some((other) => {
      const otherBuffer = resolveBufferMinutes(other.service?.bufferMinutes, defaultBuffer);
      const otherEndWithBuffer = addMinutes(other.endAt, otherBuffer);
      return intervalsOverlap(newStartAt, newEndWithBuffer, other.startAt, otherEndWithBuffer);
    });

    if (hasApptConflict) {
      throw new Error("HORARIO_JA_OCUPADO");
    }

    const activeHoldConflict = await tx.appointmentHold.findFirst({
      where: {
        expiresAt: { gt: new Date() },
        startAt: { lt: newEndWithBuffer },
        endAt: { gt: newStartAt },
      },
    });

    if (activeHoldConflict) {
      throw new Error("HORARIO_JA_OCUPADO");
    }

    const nextStatus = current.status === "NO_SHOW" ? "CONFIRMED" : current.status;
    const restoredSnapshot =
      current.modality === "PRESENTIAL"
        ? null
        : current.meetingUrlSnapshot ||
          (current.videoMeeting?.psiEntryToken
            ? `${appUrl}/consulta-virtual/${current.videoMeeting.psiEntryToken}`
            : undefined);

    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        startAt: newStartAt,
        endAt: txEndAt,
        status: nextStatus,
        isAdminOverride: false,
        ...(current.status === "NO_SHOW"
          ? { noShowRecordedAt: null, noShowHandled: false }
          : {}),
        ...(restoredSnapshot !== undefined
          ? { meetingUrlSnapshot: restoredSnapshot }
          : {}),
      },
    });

    // Se for consulta online sem sala provisionada ainda, cria respeitando o provedor configurado
    if (current.modality === "ONLINE" && !current.videoMeeting) {
      await provisionVideoMeeting({
        tx,
        appointmentId,
        patientName: current.patient?.fullName || "Paciente",
        serviceName: current.service?.name || "Consulta",
        startAt: newStartAt,
        endAt: txEndAt,
        appUrl,
      });
    }

    // Invalida lembretes pendentes obsoletos e libera chaves de idempotência para os novos lembretes
    await tx.notificationDelivery.updateMany({
      where: {
        relatedAppointmentId: appointmentId,
        templateType: { in: ["REMINDER_24H", "REMINDER_2H"] },
        status: { in: ["PENDING", "QUEUED", "PROCESSING"] },
      },
      data: {
        status: "CANCELLED",
        errorDetails: "Lembrete invalidado devido à remarcação da consulta.",
      },
    });

    const prevDeliveries = await tx.notificationDelivery.findMany({
      where: {
        relatedAppointmentId: appointmentId,
      },
      select: { id: true, idempotencyKey: true },
    });
    const prevReminders = prevDeliveries.filter(
      (rem) =>
        typeof rem.idempotencyKey === "string" &&
        (rem.idempotencyKey.startsWith(`reminder_24h_${appointmentId}`) ||
          rem.idempotencyKey.startsWith(`reminder_2h_${appointmentId}`))
    );

    for (const rem of prevReminders) {
      await tx.notificationDelivery.update({
        where: { id: rem.id },
        data: {
          idempotencyKey: `superseded_${Date.now()}_${rem.idempotencyKey}`,
        },
      });
    }

    // Registro de auditoria preservando datas anterior e nova (sem expor dados clínicos)
    const auditLog = await tx.auditLog.create({
      data: {
        userId: adminUserId,
        userRole: adminRole,
        action: "APPOINTMENT_RESCHEDULED",
        resource: "Appointment",
        resourceId: appointmentId,
        details: JSON.stringify({
          previousStartAt: current.startAt.toISOString(),
          previousEndAt: current.endAt.toISOString(),
          newStartAt: newStartAt.toISOString(),
          newEndAt: txEndAt.toISOString(),
          previousStatus: current.status,
          newStatus: nextStatus,
          modality: current.modality,
          reason: reason || null,
        }),
        ipAddress,
      },
    });

    const finalAppointment = await tx.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            email: true,
            isMinor: true,
          },
        },
        service: true,
        payment: true,
        videoMeeting: true,
      },
    });

    return {
      appointment: finalAppointment,
      previousStartAt: current.startAt,
      previousEndAt: current.endAt,
      auditLogId: auditLog.id,
    };
  });
}

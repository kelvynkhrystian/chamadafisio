import crypto from "crypto";

export type SupportedVideoProvider = "JITSI" | "PEERJS" | "GOOGLE_MEET";

export interface VideoRoom {
  provider: SupportedVideoProvider;
  roomName: string;
  entryUrl: string;
  rawMeetingUrl: string;
  calendarEventId?: string | null;
  conferenceUrl?: string | null;
  isPreparedOnly?: boolean;
}

export interface VideoProvider {
  providerKey: SupportedVideoProvider;
  isFunctional: boolean;
  createRoom(
    appointmentId: string,
    details?: {
      summary?: string;
      description?: string;
      startAt?: Date;
      endAt?: Date;
    }
  ): Promise<VideoRoom>;
}

/**
 * Provedor 1: PSI Teleconsulta (PeerJS / WebRTC) — Provedor Padrão Oficial do PSI
 * Fluxo: Chamada integrada direta WebRTC com sinalização automática provisionada e suporte transparente a STUN/TURN.
 */
export class PeerJsVideoProvider implements VideoProvider {
  providerKey: SupportedVideoProvider = "PEERJS";
  isFunctional: boolean;
  public serverHost: string | null;
  public serverPort: number | null;
  public path: string;
  public secure: boolean;
  public stunServer?: string | null;
  public turnServer?: string | null;
  public turnUser?: string | null;
  public turnSecret?: string | null;
  public testStatus: string | null;

  constructor(
    serverHost: string | null = null,
    serverPort: number | null = null,
    path: string | null = null,
    secure: boolean | null = null,
    testStatus: string | null = null,
    options?: {
      stunServer?: string | null;
      turnServer?: string | null;
      turnUser?: string | null;
      turnSecret?: string | null;
    }
  ) {
    this.serverHost = serverHost || process.env.PEERJS_SERVER_HOST || process.env.PEERJS_HOST || "0.peerjs.com";
    this.serverPort = serverPort ?? (process.env.PEERJS_SERVER_PORT ? Number(process.env.PEERJS_SERVER_PORT) : (this.serverHost === "0.peerjs.com" ? 443 : 9000));
    this.path = path || process.env.PEERJS_PATH || (this.serverHost === "0.peerjs.com" ? "/" : "/peerjs");
    this.secure = secure ?? (process.env.PEERJS_SECURE !== undefined ? process.env.PEERJS_SECURE === "true" : true);
    this.testStatus = testStatus;
    this.stunServer = options?.stunServer || process.env.PEERJS_STUN_SERVER || "stun:stun.l.google.com:19302";
    this.turnServer = options?.turnServer || process.env.PEERJS_TURN_SERVER || null;
    this.turnUser = options?.turnUser || process.env.PEERJS_TURN_USER || null;
    this.turnSecret = options?.turnSecret || process.env.PEERJS_TURN_SECRET || null;
    // O PeerJS é o provedor nativo oficial padrão do PSI. É funcional nativamente, a menos que o teste tenha falhado explicitamente.
    this.isFunctional = testStatus !== "FAILED";
  }

  async createRoom(appointmentId: string): Promise<VideoRoom> {
    const highEntropySuffix = crypto.randomBytes(6).toString("hex");
    const peerRoomId = `peer-psi-${appointmentId}-${highEntropySuffix}`;
    const token = crypto.randomBytes(16).toString("hex");
    const appUrl = (
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");

    return {
      provider: "PEERJS",
      roomName: peerRoomId,
      entryUrl: `${appUrl}/consulta-virtual/${token}`,
      rawMeetingUrl: `${appUrl}/consulta-virtual/${token}`,
      isPreparedOnly: false,
    };
  }
}

/**
 * Provedor 2: Jitsi Meet (Alternativa com sala integrada)
 */
export class JitsiVideoProvider implements VideoProvider {
  providerKey: SupportedVideoProvider = "JITSI";
  isFunctional = true;
  private domain: string;

  constructor(domain: string = process.env.JITSI_DOMAIN || "meet.jit.si") {
    this.domain = domain;
  }

  async createRoom(appointmentId: string): Promise<VideoRoom> {
    const highEntropySuffix = crypto.randomBytes(6).toString("hex");
    const roomName = `psi-session-${appointmentId}-${highEntropySuffix}`;
    const token = crypto.randomBytes(16).toString("hex");

    const appUrl = (
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");
    const entryUrl = `${appUrl}/consulta-virtual/${token}`;
    const rawMeetingUrl = `https://${this.domain}/${roomName}`;

    return {
      provider: "JITSI",
      roomName,
      entryUrl,
      rawMeetingUrl,
    };
  }
}

/**
 * Provedor 3: Google Meet (Integração oficial OAuth 2.0 com Google Calendar API)
 */
export class GoogleMeetVideoProvider implements VideoProvider {
  providerKey: SupportedVideoProvider = "GOOGLE_MEET";
  isFunctional: boolean;
  public clientId: string | null;
  public status: string | null;
  public accountEmail: string | null;

  constructor(
    clientId: string | null = null,
    status: string | null = null,
    accountEmail: string | null = null,
    hasRefreshToken: boolean = false
  ) {
    this.clientId = clientId;
    this.status = status;
    this.accountEmail = accountEmail;
    // Funcional exclusivamente quando configurado com Client ID e conta Google conectada via OAuth com refresh_token
    this.isFunctional = Boolean(clientId && status === "CONNECTED" && hasRefreshToken);
  }

  async createRoom(
    appointmentId: string,
    details?: {
      summary?: string;
      description?: string;
      startAt?: Date;
      endAt?: Date;
    }
  ): Promise<VideoRoom> {
    const token = crypto.randomBytes(16).toString("hex");
    const appUrl = (
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");
    const entryUrl = `${appUrl}/consulta-virtual/${token}`;

    // Se o provedor estiver funcional e datas forem passadas, cria o evento real no Google Calendar
    if (this.isFunctional && details?.startAt && details?.endAt) {
      const { createGoogleMeetConference } = await import("@/lib/google-calendar");
      const conference = await createGoogleMeetConference({
        appointmentId,
        summary: details.summary || `Consulta PSI - ${appointmentId}`,
        description: details.description,
        startAt: details.startAt,
        endAt: details.endAt,
        timeZone: "America/Sao_Paulo",
      });

      return {
        provider: "GOOGLE_MEET",
        roomName: conference.meetUrl,
        entryUrl,
        rawMeetingUrl: conference.meetUrl,
        conferenceUrl: conference.meetUrl,
        calendarEventId: conference.calendarEventId,
        isPreparedOnly: false,
      };
    }

    return {
      provider: "GOOGLE_MEET",
      roomName: `gmeet-${appointmentId}`,
      entryUrl: `${appUrl}/consulta-virtual/${token}`,
      rawMeetingUrl: `https://meet.google.com/new`,
      isPreparedOnly: true,
    };
  }
}

/**
 * Factory para instanciar o provedor configurado
 */
export function getVideoProvider(
  activeKey: string = "PEERJS",
  options?: {
    jitsiDomain?: string;
    peerJsHost?: string | null;
    peerJsPort?: number | null;
    peerJsPath?: string;
    peerJsSecure?: boolean;
    peerJsTestStatus?: string | null;
    peerJsStunServer?: string | null;
    peerJsTurnServer?: string | null;
    peerJsTurnUser?: string | null;
    peerJsTurnSecret?: string | null;
    googleMeetClientId?: string | null;
    googleMeetStatus?: string | null;
    googleMeetAccountEmail?: string | null;
    googleMeetHasRefreshToken?: boolean;
  }
): VideoProvider {
  switch (activeKey) {
    case "JITSI":
      return new JitsiVideoProvider(options?.jitsiDomain);
    case "GOOGLE_MEET":
      return new GoogleMeetVideoProvider(
        options?.googleMeetClientId,
        options?.googleMeetStatus,
        options?.googleMeetAccountEmail,
        options?.googleMeetHasRefreshToken
      );
    case "PEERJS":
    default:
      return new PeerJsVideoProvider(
        options?.peerJsHost,
        options?.peerJsPort,
        options?.peerJsPath,
        options?.peerJsSecure,
        options?.peerJsTestStatus,
        {
          stunServer: options?.peerJsStunServer,
          turnServer: options?.peerJsTurnServer,
          turnUser: options?.peerJsTurnUser,
          turnSecret: options?.peerJsTurnSecret,
        }
      );
  }
}

/**
 * Validação de permissão e janela de tempo para entrada na sala de teleconsulta
 * Paciente: liberado 15 minutos antes do início
 * Admin: acesso irrestrito
 */
export function checkMeetingAccess({
  userRole,
  startAt,
  endAt,
  now = new Date(),
}: {
  userRole: "ADMIN" | "PATIENT";
  startAt: Date;
  endAt: Date;
  now?: Date;
}): {
  canEnter: boolean;
  isEarly: boolean;
  minutesUntilOpen: number;
  message: string;
} {
  if (userRole === "ADMIN") {
    return {
      canEnter: true,
      isEarly: false,
      minutesUntilOpen: 0,
      message: "Acesso administrativo concedido.",
    };
  }

  // Janela de liberação para paciente: 15 minutos antes
  const openTime = new Date(startAt.getTime() - 15 * 60000);

  if (now < openTime) {
    const diffMs = openTime.getTime() - now.getTime();
    const minutesRemaining = Math.ceil(diffMs / 60000);
    return {
      canEnter: false,
      isEarly: true,
      minutesUntilOpen: minutesRemaining,
      message: `A sala de espera abrirá 15 minutos antes da sessão (em ${minutesRemaining} minuto(s)).`,
    };
  }

  // Se a consulta já terminou há mais de 2 horas
  const closeTime = new Date(endAt.getTime() + 120 * 60000);
  if (now > closeTime) {
    return {
      canEnter: false,
      isEarly: false,
      minutesUntilOpen: 0,
      message: "Esta sessão foi encerrada.",
    };
  }

  return {
    canEnter: true,
    isEarly: false,
    minutesUntilOpen: 0,
    message: "Acesso liberado à sala de teleconsulta.",
  };
}

/**
 * Provedor Unificado de Teleconsulta (Phase 3)
 * Cria a sala com base exclusiva no provedor ativo configurado em SystemSettings.
 * Atualiza o agendamento de forma atômica dentro da transação Prisma.
 */
export async function provisionVideoMeeting({
  tx,
  appointmentId,
  patientName = "Paciente",
  serviceName = "Consulta",
  startAt,
  endAt,
  appUrl = process.env.APP_URL || "http://localhost:3000",
}: {
  tx: any;
  appointmentId: string;
  patientName?: string;
  serviceName?: string;
  startAt: Date;
  endAt: Date;
  appUrl?: string;
}): Promise<{
  provider: SupportedVideoProvider;
  roomName: string;
  psiEntryToken: string;
  entryUrl: string;
  conferenceUrl?: string | null;
  calendarEventId?: string | null;
}> {
  const settings = await tx.systemSettings.findFirst();
  const activeProvider: SupportedVideoProvider =
    (settings?.activeVideoProvider as SupportedVideoProvider) || "PEERJS";

  const psiEntryToken = crypto.randomBytes(16).toString("hex");
  const entryUrl = `${appUrl.replace(/\/+$/, "")}/consulta-virtual/${psiEntryToken}`;

  let roomName = "";
  let conferenceUrl: string | null = null;
  let calendarEventId: string | null = null;

  if (activeProvider === "GOOGLE_MEET") {
    // 1. Google Meet: Cria conferência oficial no Google Calendar no fuso do consultório
    const { createGoogleMeetConference } = await import("@/lib/google-calendar");
    const summary = `Consulta PSI: ${serviceName} - ${patientName}`;
    const description = `Teleconsulta de saúde mental via PSI Consultório.\nPaciente: ${patientName}\nServiço: ${serviceName}`;

    const conference = await createGoogleMeetConference({
      appointmentId,
      summary,
      description,
      startAt,
      endAt,
      timeZone: settings?.timezone || "America/Sao_Paulo",
    });

    roomName = conference.meetUrl;
    conferenceUrl = conference.meetUrl;
    calendarEventId = conference.calendarEventId;
  } else if (activeProvider === "PEERJS") {
    // 2. PeerJS: WebRTC Direto ponto a ponto
    const roomSuffix = crypto.randomBytes(6).toString("hex");
    roomName = `peer-psi-${appointmentId}-${roomSuffix}`;
  } else {
    // 3. Jitsi Meet: Salas seguras padrão V1
    const roomSuffix = crypto.randomBytes(6).toString("hex");
    roomName = `psi-session-${appointmentId}-${roomSuffix}`;
  }

  await tx.videoMeeting.create({
    data: {
      appointmentId,
      provider: activeProvider,
      roomName,
      psiEntryToken,
      conferenceUrl,
      calendarEventId,
    },
  });

  await tx.appointment.update({
    where: { id: appointmentId },
    data: { meetingUrlSnapshot: entryUrl },
  });

  return {
    provider: activeProvider,
    roomName,
    psiEntryToken,
    entryUrl,
    conferenceUrl,
    calendarEventId,
  };
}

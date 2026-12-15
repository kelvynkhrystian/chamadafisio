import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { verifyMeetingInvite } from "@/lib/meeting-invite";
import { checkMeetingAccess } from "@/lib/video-provider";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const session = await getSession();

    const isAdmin = session?.role === "ADMIN";
    const guestToken = await verifyMeetingInvite(token);
    const entryToken = guestToken || (isAdmin ? token : null);
    if (!entryToken) {
      return NextResponse.json(
        { error: "Solicite o link de teleconsulta ao consultório." },
        { status: 404 }
      );
    }

    const videoMeeting = await prisma.videoMeeting.findUnique({
      where: { psiEntryToken: entryToken },
      include: {
        appointment: {
          include: {
            patient: true,
            service: true,
          },
        },
      },
    });

    if (!videoMeeting) {
      return NextResponse.json(
        { error: "Link de teleconsulta inválido ou não encontrado." },
        { status: 404 }
      );
    }

    const { appointment } = videoMeeting;

    if (!isAdmin && (appointment.status !== "CONFIRMED" || appointment.modality !== "ONLINE" || !appointment.patient.isActive)) {
      return NextResponse.json({ error: "Esta teleconsulta está indisponível." }, { status: 404 });
    }

    // Validação de acesso com janela de tempo (Admin irrestrito, paciente 15 minutos antes)
    const access = checkMeetingAccess({
      userRole: isAdmin ? "ADMIN" : "PATIENT",
      startAt: appointment.startAt,
      endAt: appointment.endAt,
    });

    const settings = await prisma.systemSettings.findUnique({ where: { id: "default" } });
    const profile = await prisma.professionalProfile.findUnique({ where: { id: "default" } });
    const site = await prisma.siteSettings.findUnique({ where: { id: "default" } });

    // Correção: identifica se o agendamento é estritamente presencial
    const isPresential =
      appointment.modality === "PRESENTIAL" ||
      appointment.service.name.toLowerCase().includes("(presencial)") ||
      appointment.service.modality === "PRESENTIAL";

    const role = isAdmin ? "doctor" : "patient";
    const peerId = `${videoMeeting.roomName}-${role}`;
    const targetPeerId = isAdmin ? `${videoMeeting.roomName}-patient` : `${videoMeeting.roomName}-doctor`;

    const peerHost = settings?.peerJsServerHost || process.env.PEERJS_SERVER_HOST || process.env.PEERJS_HOST || "0.peerjs.com";
    const isDefaultCloud = !settings?.peerJsServerHost || peerHost === "0.peerjs.com";
    const peerPort = isDefaultCloud
      ? 443
      : (settings?.peerJsServerPort || (process.env.PEERJS_SERVER_PORT ? Number(process.env.PEERJS_SERVER_PORT) : 9000));
    const peerPath = isDefaultCloud
      ? "/"
      : (settings?.peerJsPath || process.env.PEERJS_PATH || "/peerjs");
    const peerSecure = isDefaultCloud
      ? true
      : (settings?.peerJsSecure ?? (process.env.PEERJS_SECURE !== undefined ? process.env.PEERJS_SECURE === "true" : true));

    const rawTurnSecret = settings?.peerJsTurnSecret || process.env.PEERJS_TURN_SECRET || null;
    let turnUser = settings?.peerJsTurnUser || process.env.PEERJS_TURN_USER || null;
    let turnCredential = rawTurnSecret;

    // Se houver turnSecret configurado para COTURN / TURN REST API efêmero, gera credencial efêmera HMAC-SHA1
    if (rawTurnSecret && !turnUser) {
      const ephemeralExpiry = Math.floor(Date.now() / 1000) + 24 * 3600; // 24 horas
      turnUser = `${ephemeralExpiry}:${session?.userId || appointment.id}`;
      turnCredential = crypto
        .createHmac("sha1", rawTurnSecret)
        .update(turnUser)
        .digest("base64");
    }

    const peerJsConfig =
      videoMeeting.provider === "PEERJS"
        ? {
            host: peerHost,
            port: peerPort,
            path: peerPath,
            secure: peerSecure,
            stunServer: settings?.peerJsStunServer || process.env.PEERJS_STUN_SERVER || "stun:stun.l.google.com:19302",
            turnServer: settings?.peerJsTurnServer || process.env.PEERJS_TURN_SERVER || null,
            turnUser,
            turnSecret: turnCredential,
            role,
            peerId,
            targetPeerId,
          }
        : null;

    const rawMeetingUrl =
      videoMeeting.provider === "GOOGLE_MEET"
        ? videoMeeting.conferenceUrl || videoMeeting.roomName
        : videoMeeting.provider === "JITSI"
        ? `https://${settings?.jitsiDomain || "meet.jit.si"}/${videoMeeting.roomName}`
        : null;

    // Proteção da sala de espera: só libera URL real do Google Meet / credenciais WebRTC quando canEnter === true
    return NextResponse.json({
      provider: videoMeeting.provider,
      roomName: access.canEnter ? videoMeeting.roomName : "waiting-room",
      domain: settings?.jitsiDomain || "meet.jit.si",
      rawMeetingUrl: access.canEnter ? rawMeetingUrl : null,
      peerJsConfig: access.canEnter ? peerJsConfig : null,
      canEnter: access.canEnter,
      isEarly: access.isEarly,
      minutesUntilOpen: access.minutesUntilOpen,
      message: access.message,
      currentUserRole: isAdmin ? "ADMIN" : "GUEST",
      isPresential,
      branding: {
        clinicName: site?.clinicName || profile?.displayName || "Chamada PSI",
        logoUrl: site?.logoUrl || site?.logoHorizontalUrl || null,
      },
      appointment: {
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        modality: appointment.modality,
        serviceName: appointment.service.name,
        professionalName: profile?.fullName || "Profissional de Saúde",
        patientName: isAdmin ? appointment.patient.fullName : "Paciente",
        address: site?.address || "Consultório do Profissional (endereço cadastrado no sistema)",
      },
    }, { headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Erro ao validar teleconsulta:", error);
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}

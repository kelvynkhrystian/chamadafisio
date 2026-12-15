import { timingSafeEqual } from "node:crypto";
import { hashScopedValue } from "@/lib/auth";

const purpose = "video-meeting-invite";

export async function meetingInvitePath(entryToken: string) {
  return `/consulta-virtual/${entryToken}.${await hashScopedValue(purpose, entryToken)}`;
}

export async function verifyMeetingInvite(invitation: string) {
  if (!/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(invitation)) return null;
  const [entryToken, signature] = invitation.split(".");
  const expected = await hashScopedValue(purpose, entryToken);
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex")) ? entryToken : null;
}

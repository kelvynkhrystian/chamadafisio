import { prisma } from "./prisma";

export async function getClinicEmailIdentity() {
  const [profile, site] = await Promise.all([
    prisma.professionalProfile.findUnique({ where: { id: "default" }, select: { displayName: true, fullName: true } }),
    prisma.siteSettings.findUnique({ where: { id: "default" }, select: { clinicName: true } }),
  ]);
  const clinicName = site?.clinicName?.trim() || "Consultório";
  const name = profile?.displayName?.trim() || profile?.fullName?.trim();
  const professionalName = name && name !== "Dr(a). Profissional PSI" ? name : clinicName;
  const senderName = clinicName.replace(/[\r\n"]/g, "").trim() || "Consultório";
  return { senderName, clinicName, professionalName };
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { publicFormSnapshot, validatePublicAnswers, verifyFormResponseToken } from "@/lib/form-response";

const submitSchema = z.object({
  answers: z.record(z.union([z.string().max(10000), z.array(z.string().max(1000)).max(100)])),
});
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
type Context = { params: Promise<{ token: string }> };

async function loadAssignment({ params }: Context) {
  const id = await verifyFormResponseToken((await params).token);
  if (!id) return null;
  return prisma.patientFormAssignment.findUnique({
    where: { id },
    select: { id: true, status: true, expiresAt: true, snapshot: true, patient: { select: { isActive: true } } },
  });
}

function unavailable(assignment: Awaited<ReturnType<typeof loadAssignment>>) {
  if (assignment?.status === "COMPLETED") {
    return NextResponse.json({ status: "COMPLETED" }, { headers });
  }
  if (!assignment || !assignment.patient.isActive) {
    return NextResponse.json({ error: "Este link está indisponível." }, { status: 404, headers });
  }
  if (!["PENDING", "IN_PROGRESS"].includes(assignment.status) || (assignment.expiresAt && assignment.expiresAt <= new Date())) {
    return NextResponse.json({ error: "O prazo deste formulário terminou ou o envio foi cancelado." }, { status: 410, headers });
  }
  return null;
}

export async function GET(_req: NextRequest, context: Context) {
  const assignment = await loadAssignment(context);
  const response = unavailable(assignment);
  if (response) return response;

  const snapshot = publicFormSnapshot.safeParse(assignment?.snapshot);
  if (!snapshot.success) {
    return NextResponse.json({ error: "Este formulário está indisponível." }, { status: 404, headers });
  }
  return NextResponse.json({ status: "PENDING", form: snapshot.data }, { headers });
}

export async function POST(req: NextRequest, context: Context) {
  const assignment = await loadAssignment(context);
  const response = unavailable(assignment);
  if (response) return response;
  if (!assignment) return NextResponse.json({ error: "Este link está indisponível." }, { status: 404, headers });

  const raw = await req.text();
  if (raw.length > 256000) {
    return NextResponse.json({ error: "O formulário ultrapassou o limite de tamanho." }, { status: 413, headers });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { body = null; }
  const parsed = submitSchema.safeParse(body);
  const snapshot = publicFormSnapshot.safeParse(assignment.snapshot);
  if (!parsed.success || !snapshot.success) {
    return NextResponse.json({ error: "Respostas inválidas." }, { status: 400, headers });
  }
  const result = validatePublicAnswers(snapshot.data, parsed.data.answers);
  if (!result.answers) return NextResponse.json({ error: result.error }, { status: 422, headers });

  const now = new Date();
  const submitted = await prisma.$transaction(async (tx) => {
    const updated = await tx.patientFormAssignment.updateMany({
      where: {
        id: assignment.id,
        status: { in: ["PENDING", "IN_PROGRESS"] },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        patient: { isActive: true },
      },
      data: { answers: result.answers, status: "COMPLETED", submittedAt: now, updatedAt: now },
    });
    if (!updated.count) return false;
    await tx.auditLog.create({
      data: {
        userRole: "PATIENT",
        action: "FORM_SUBMITTED_VIA_LINK",
        resource: "PatientFormAssignment",
        resourceId: assignment.id,
      },
    });
    return true;
  });
  if (!submitted) {
    const latest = unavailable(await loadAssignment(context));
    return latest ?? NextResponse.json({ error: "Não foi possível enviar as respostas." }, { status: 409, headers });
  }
  return NextResponse.json({ status: "COMPLETED" }, { headers });
}

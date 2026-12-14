import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { dispatchNotification } from "@/lib/notifications";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { validatePrivateDocumentMagicBytes } from "@/lib/file-validation";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export async function POST(req: NextRequest) {
  try {
    const adminSession = await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const title = (formData.get("title") as string | null)?.trim() || null;
    const description = (formData.get("description") as string | null)?.trim() || null;
    const category = (formData.get("category") as string) || "PATIENT_DOCUMENT";
    const patientId = formData.get("patientId") as string | null;
    const shareDays = formData.get("shareDays") as string | null;

    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado." }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "O arquivo enviado está vazio." }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "O tamanho do arquivo excede o limite máximo permitido de 25 MB." },
        { status: 400 }
      );
    }

    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "Formato de arquivo não permitido. Apenas PDFs, imagens (JPG, PNG, WEBP) e documentos Word são aceitos." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let validatedFile;
    try {
      validatedFile = validatePrivateDocumentMagicBytes(buffer, file.type, file.name);
    } catch (validationErr: unknown) {
      const msg =
        validationErr instanceof Error
          ? validationErr.message
          : "Assinatura binária de arquivo inválida.";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    // Valida se o paciente existe quando patientId é informado
    if (patientId) {
      const patientExists = await prisma.patient.findUnique({
        where: { id: patientId },
        select: { id: true, fullName: true },
      });
      if (!patientExists) {
        return NextResponse.json({ error: "Paciente informado não foi localizado." }, { status: 404 });
      }
    }

    // Sanitiza nome original e força a extensão validada pelos magic bytes para evitar spoofing/path traversal
    const originalName = path.basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
    const ext = validatedFile.extension;
    const storedFileName = `${Date.now()}_${Math.random().toString(36).substring(2, 12)}${ext}`;

    const storageDir = path.resolve(process.cwd(), process.env.STORAGE_DIR || "storage/uploads");
    await fs.mkdir(storageDir, { recursive: true });

    const targetPath = path.join(storageDir, storedFileName);
    await fs.writeFile(targetPath, buffer);

    // Registra no banco com o MIME type verificado pela assinatura binária real
    const storedFile = await prisma.storedFile.create({
      data: {
        title: title || originalName,
        description,
        originalName,
        storedFileName,
        mimeType: validatedFile.mimeType,
        sizeBytes: buffer.length,
        category,
        uploadedBy: adminSession.userId,
      },
    });

    let shareRecord = null;

    // Compartilhamento com o paciente
    if (patientId) {
      const days = shareDays !== null ? parseInt(shareDays, 10) : 30;
      const expiresAt = days > 0 ? new Date(Date.now() + days * 86400000) : null;

      shareRecord = await prisma.storedFileShare.create({
        data: {
          fileId: storedFile.id,
          patientId,
          canDownload: true,
          expiresAt,
        },
      });

      // Dispara Notificação para o Paciente
      const patient = await prisma.patient.findUnique({
        where: { id: patientId },
        select: { id: true, fullName: true },
      });

      if (patient) {
        await dispatchNotification({
          recipientId: patient.id,
          recipientRole: "PATIENT",
          eventType: "DOCUMENT_AVAILABLE",
          targetUrl: "/paciente/documentos",
          relatedEntityType: "StoredFileShare",
          relatedEntityId: shareRecord.id,
          vars: {
            patientName: patient.fullName,
            documentName: title || originalName,
          },
          idempotencyKey: `doc-share-${shareRecord.id}`,
        });
      }
    }

    // Auditoria
    await prisma.auditLog.create({
      data: {
        userId: adminSession.userId,
        userRole: "ADMIN",
        action: "FILE_UPLOADED",
        resource: "StoredFile",
        resourceId: storedFile.id,
        details: JSON.stringify({
          originalName,
          title: title || originalName,
          sizeBytes: file.size,
          category,
          patientId,
          shareId: shareRecord?.id,
        }),
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Documento enviado e liberado para o paciente com sucesso.",
      file: storedFile,
      share: shareRecord,
    }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro no upload de arquivo:", error);
    return NextResponse.json({ error: "Erro interno ao salvar arquivo." }, { status: 500 });
  }
}

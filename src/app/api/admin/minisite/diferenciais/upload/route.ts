import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession as getCurrentUser } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { validatePrivateDocumentMagicBytes } from "@/lib/file-validation";
import { DIFERENCIAL_PORTRAIT_DIRECTORY } from "@/lib/site-sections";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const photoSchema = z.instanceof(File).refine((file) => file.size > 0 && file.size <= MAX_PHOTO_BYTES);
const cardSchema = z.object({
  section: z.enum(["sec-2", "sec-4"]),
  id: z.string().regex(/^[a-z0-9-]{1,80}$/i),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (user?.role !== "ADMIN") {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: user ? 403 : 401 });
    }
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const form = await req.formData().catch(() => null);
    const photo = photoSchema.safeParse(form?.get("file"));
    const card = cardSchema.safeParse({ section: form?.get("section"), id: form?.get("id") });
    if (!card.success) {
      return NextResponse.json({ error: "Selecione um card válido." }, { status: 400 });
    }
    if (!photo.success) {
      return NextResponse.json({ error: "Selecione uma foto de até 5 MB." }, { status: 400 });
    }

    const bytes = Buffer.from(await photo.data.arrayBuffer());
    let extension: string;
    try {
      const file = validatePrivateDocumentMagicBytes(bytes, photo.data.type, photo.data.name);
      if (!acceptedTypes.has(file.mimeType)) throw new Error("Formato inválido.");
      extension = file.extension;
    } catch {
      return NextResponse.json({ error: "Envie uma imagem válida em JPG, PNG ou WebP." }, { status: 400 });
    }

    const version = randomUUID();
    const directory = path.join(process.cwd(), "storage", "minisite", DIFERENCIAL_PORTRAIT_DIRECTORY, version);
    const id = card.data.id.toLowerCase();
    const name = card.data.section === "sec-2" ? `servico-${id}` : `diferencial${id.replace(/^dif-(\d+)$/, "$1")}`;
    const filename = `${name}${extension}`;
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, filename), bytes, { flag: "wx" });
    return NextResponse.json({ url: `/api/minisite/media/${DIFERENCIAL_PORTRAIT_DIRECTORY}/${version}/${filename}` });
  } catch (error) {
    console.error("Erro ao enviar foto de diferencial:", error);
    return NextResponse.json({ error: "Não foi possível enviar a foto." }, { status: 500 });
  }
}

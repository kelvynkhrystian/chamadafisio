import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import { randomUUID } from "node:crypto";
import path from "path";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { isRestoreInProgress, RESTORE_MAINTENANCE_MESSAGE } from "@/lib/backup";
import { getPublicUploadsRoot } from "@/lib/site-media-cleanup";

const assetTypeSchema = z.enum(["logo", "logoHorizontal", "favicon"]);
const brandingFileName: Record<z.infer<typeof assetTypeSchema>, string> = {
  logo: "logo",
  logoHorizontal: "logo-horizontal",
  favicon: "fav1",
};

const EXT_BY_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico"]);

function resolveAssetExtension(fileName: string, mimeType: string): string {
  const rawExt = path.extname(fileName || "").toLowerCase();
  if (ALLOWED_EXTENSIONS.has(rawExt)) {
    return rawExt === ".jpeg" ? ".jpg" : rawExt;
  }
  return EXT_BY_MIME[mimeType] || ".png";
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    if (await isRestoreInProgress()) {
      return NextResponse.json({ error: RESTORE_MAINTENANCE_MESSAGE }, { status: 503 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const parsedAssetType = assetTypeSchema.safeParse(formData.get("assetType"));

    if (!(file instanceof File) || !parsedAssetType.success) {
      return NextResponse.json(
        { error: "Arquivo ou tipo de asset inválido. Use logo, logoHorizontal ou favicon." },
        { status: 400 }
      );
    }
    const assetType = parsedAssetType.data;

    // Validação de tamanho (máximo 5MB)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "O arquivo excede o limite máximo permitido de 5 MB." },
        { status: 400 }
      );
    }

    // Validação de tipo MIME
    if (!(file.type in EXT_BY_MIME)) {
      return NextResponse.json(
        { error: "Formato inválido. Envie imagem PNG, JPG, WebP, SVG ou ICO." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const version = randomUUID();
    const uploadDir = path.join(getPublicUploadsRoot(), "branding", version);
    await fs.mkdir(uploadDir, { recursive: true });
    const ext = resolveAssetExtension(file.name, file.type);
    const filename = `${brandingFileName[assetType]}${ext}`;
    const filePath = path.join(uploadDir, filename);

    // Mantém a versão publicada até a confirmação em Aparência.
    await fs.writeFile(filePath, buffer, { flag: "wx" });
    const publicUrl = `/uploads/branding/${version}/${filename}`;

    return NextResponse.json({
      success: true,
      url: publicUrl,
      filename,
      assetType,
    });
  } catch (error: unknown) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN")) {
      return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
    }
    console.error("Erro no upload de asset de identidade visual:", error);
    return NextResponse.json({ error: "Erro interno no upload do arquivo." }, { status: 500 });
  }
}

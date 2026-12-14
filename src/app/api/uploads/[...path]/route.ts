import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getLegacyBrandingFilename, getPublicUploadsRoot } from "@/lib/site-media-cleanup";

const MIME_BY_EXT: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".avif": "image/avif",
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const uploadsRoot = getPublicUploadsRoot();
    const { path: segments } = await context.params;
    if (!Array.isArray(segments) || segments.length === 0) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Impede traversal (.., caracteres nulos, caminhos absolutos)
    const safeSegments = segments.map((seg) => seg.replace(/\0/g, ""));
    if (safeSegments.some((seg) => !seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\"))) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    let resolved = path.resolve(uploadsRoot, ...safeSegments);
    if (!resolved.startsWith(uploadsRoot + path.sep)) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    let stat = await fs.stat(resolved).catch(() => null);
    // Compatibilidade reversa: se o banco ainda apontar para um nome legado com timestamp (ex: logo-1796...png),
    // tenta servir o arquivo de nome fixo equivalente (ex: logo.png) caso exista.
    if ((!stat || !stat.isFile()) && safeSegments[0] === "branding" && safeSegments.length === 2) {
      const filename = getLegacyBrandingFilename(safeSegments[1]);
      if (filename) {
        const fixedCandidate = path.join(uploadsRoot, "branding", filename);
        const fixedStat = await fs.stat(fixedCandidate).catch(() => null);
        if (fixedStat?.isFile()) {
          resolved = fixedCandidate;
          stat = fixedStat;
        }
      }
    }

    if (!stat || !stat.isFile()) {
      return new NextResponse("Not Found", { status: 404 });
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
    const isFixedBrandingAsset = safeSegments[0] === "branding";
    const etag = `"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;

    if (isFixedBrandingAsset && req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "public, max-age=0, must-revalidate",
        },
      });
    }

    const buffer = await fs.readFile(resolved);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(buffer.byteLength),
        ETag: etag,
        "Cache-Control": isFixedBrandingAsset
          ? "public, max-age=0, must-revalidate"
          : "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[PSI] Erro ao servir asset de /uploads:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

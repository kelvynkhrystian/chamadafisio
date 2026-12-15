import { NextResponse } from "next/server";

export function POST() {
  return NextResponse.json({ error: "Os documentos são de uso interno." }, { status: 410 });
}

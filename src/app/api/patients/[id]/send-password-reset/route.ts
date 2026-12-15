import { NextResponse } from "next/server";

export function POST() {
  return NextResponse.json({ error: "Este recurso foi desativado." }, { status: 410 });
}

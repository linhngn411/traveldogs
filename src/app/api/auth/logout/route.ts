import { NextResponse } from "next/server";
import { destroyCurrentSession } from "@/lib/auth";

export async function POST(request: Request) {
  await destroyCurrentSession();
  const accept = request.headers.get("accept") || "";
  if (accept.includes("application/json")) {
    return NextResponse.json({ ok: true });
  }
  const { origin } = new URL(request.url);
  return NextResponse.redirect(`${origin}/login`, { status: 302 });
}

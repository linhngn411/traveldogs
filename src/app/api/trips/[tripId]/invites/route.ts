import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateInviteToken, hashInviteToken } from "@/lib/crypto";
import { createInviteSchema } from "@/lib/validators";

export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const invites = await db.queryAll(
    `SELECT id, trip_id, role, expires_at, max_uses, uses_count, revoked_at, created_at
     FROM trip_invites
     WHERE trip_id = ? AND revoked_at IS NULL
     ORDER BY created_at DESC`,
    [tripId]
  );

  return NextResponse.json({ invites });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const rawToken = generateInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = new Date(
    Date.now() + parsed.data.expires_in_days * 24 * 60 * 60 * 1000
  ).toISOString();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const db = await getDb();
  await db.execute(
    `INSERT INTO trip_invites (id, trip_id, token_hash, role, expires_at, max_uses, uses_count, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      id,
      tripId,
      tokenHash,
      parsed.data.role,
      expiresAt,
      parsed.data.max_uses ?? null,
      auth.user.id,
      now,
    ]
  );

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const invite = await db.queryOne(
    "SELECT id, trip_id, role, expires_at, max_uses, uses_count, created_at FROM trip_invites WHERE id = ?",
    [id]
  );

  return NextResponse.json(
    {
      invite,
      inviteUrl: `${origin.replace(/\/$/, "")}/invite/${rawToken}`,
    },
    { status: 201 }
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const inviteId = new URL(request.url).searchParams.get("inviteId");
  if (!inviteId) {
    return NextResponse.json({ error: "Thiếu inviteId" }, { status: 400 });
  }

  const db = await getDb();
  await db.execute(
    "UPDATE trip_invites SET revoked_at = ? WHERE id = ? AND trip_id = ?",
    [new Date().toISOString(), inviteId, tripId]
  );

  return NextResponse.json({ ok: true });
}

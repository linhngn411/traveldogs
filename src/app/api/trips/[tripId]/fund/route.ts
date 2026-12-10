import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb, toPlain, type SqlValue } from "@/lib/db";
import { createFundContributionsSchema } from "@/lib/validators";
import { emitTripUpdate } from "@/lib/realtime";

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createFundContributionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu góp quỹ không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date().toISOString();

  // Kiểm tra nhanh danh sách user tồn tại
  const uniqueUserIds = Array.from(
    new Set(parsed.data.contributions.map((c) => c.user_id))
  );
  const placeholders = uniqueUserIds.map(() => "?").join(", ");
  const existingUsers = await db.queryAll<{ id: string }>(
    `SELECT id FROM users WHERE id IN (${placeholders})`,
    uniqueUserIds
  );
  const existingSet = new Set(existingUsers.map((u) => u.id));

  for (const uid of uniqueUserIds) {
    if (!existingSet.has(uid)) {
      return NextResponse.json(
        { error: "Có thành viên không tồn tại" },
        { status: 400 }
      );
    }
  }

  const created: Array<Record<string, unknown>> = [];
  const statements: Array<{ sql: string; args: SqlValue[] }> = [];

  for (const item of parsed.data.contributions) {
    const id = crypto.randomUUID();
    const contributedAt = item.contributed_at || now.slice(0, 10);
    statements.push({
      sql: `INSERT INTO fund_contributions (
              id, trip_id, user_id, amount_vnd, note, contributed_at, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        tripId,
        item.user_id,
        item.amount_vnd,
        item.note || null,
        contributedAt,
        auth.user.id,
        now,
      ],
    });

    created.push({
      id,
      trip_id: tripId,
      user_id: item.user_id,
      amount_vnd: item.amount_vnd,
      note: item.note || null,
      contributed_at: contributedAt,
      created_by: auth.user.id,
      created_at: now,
    });
  }

  await db.batch(statements);
  await emitTripUpdate(tripId, "fund_updated");
  return NextResponse.json({ contributions: toPlain(created) }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const contributionId = new URL(request.url).searchParams.get("contributionId");
  if (!contributionId) {
    return NextResponse.json({ error: "Thiếu contributionId" }, { status: 400 });
  }

  const db = await getDb();
  await db.execute(
    "DELETE FROM fund_contributions WHERE id = ? AND trip_id = ?",
    [contributionId, tripId]
  );

  await emitTripUpdate(tripId, "fund_updated");
  return NextResponse.json({ ok: true });
}

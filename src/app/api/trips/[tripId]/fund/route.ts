import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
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

  const db = getDb();
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO fund_contributions (
       id, trip_id, user_id, amount_vnd, note, contributed_at, created_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const created: Array<Record<string, unknown>> = [];
  for (const item of parsed.data.contributions) {
    const userExists = db
      .prepare("SELECT id FROM users WHERE id = ?")
      .get(item.user_id);
    if (!userExists) {
      return NextResponse.json(
        { error: "Có thành viên không tồn tại" },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const contributedAt = item.contributed_at || now.slice(0, 10);
    insert.run(
      id,
      tripId,
      item.user_id,
      item.amount_vnd,
      item.note || null,
      contributedAt,
      auth.user.id,
      now
    );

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

  emitTripUpdate(tripId, "fund_updated");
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

  const db = getDb();
  db.prepare(
    "DELETE FROM fund_contributions WHERE id = ? AND trip_id = ?"
  ).run(contributionId, tripId);

  emitTripUpdate(tripId, "fund_updated");
  return NextResponse.json({ ok: true });
}

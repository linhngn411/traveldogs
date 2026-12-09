import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const addDaySchema = z.object({
  label: z.string().trim().min(1).max(80),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = addDaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Tên ngày không hợp lệ" }, { status: 400 });
  }

  const db = getDb();
  const lastDay = db
    .prepare(
      "SELECT MAX(day_index) as max_idx FROM trip_days WHERE trip_id = ?"
    )
    .get(tripId) as { max_idx: number | null };

  const nextIndex = (lastDay?.max_idx ?? -1) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, tripId, nextIndex, parsed.data.label, parsed.data.date || null, now);

  emitTripUpdate(tripId, "day_added");

  const day = db.prepare("SELECT * FROM trip_days WHERE id = ?").get(id);
  return NextResponse.json({ day }, { status: 201 });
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

  const dayId = new URL(request.url).searchParams.get("dayId");
  if (!dayId) {
    return NextResponse.json({ error: "Thiếu dayId" }, { status: 400 });
  }

  const db = getDb();
  db.prepare("DELETE FROM trip_days WHERE id = ? AND trip_id = ?").run(
    dayId,
    tripId
  );

  emitTripUpdate(tripId, "day_deleted");
  return NextResponse.json({ ok: true });
}

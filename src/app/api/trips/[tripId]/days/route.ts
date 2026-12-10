import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không đúng định dạng YYYY-MM-DD")
  .optional()
  .nullable()
  .or(z.literal(""));

const addDaySchema = z.object({
  label: z.string().trim().min(1, "Vui lòng nhập tên ngày").max(80),
  date: dateSchema,
  position: z.enum(["start", "end"]).optional().default("end"),
});

const patchDaySchema = z.union([
  z.object({
    reorder: z
      .array(
        z.object({
          id: z.string().uuid(),
          day_index: z.number().int().min(0),
        })
      )
      .min(1),
  }),
  z.object({
    id: z.string().uuid(),
    label: z.string().trim().min(1, "Vui lòng nhập tên ngày").max(80).optional(),
    date: dateSchema,
  }),
]);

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
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Tên ngày không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  if (parsed.data.position === "start") {
    const existing = await db.queryAll<{ id: string }>(
      "SELECT id FROM trip_days WHERE trip_id = ? ORDER BY day_index ASC, created_at ASC",
      [tripId]
    );

    await db.batch([
      ...existing.map((row, idx) => ({
        sql: "UPDATE trip_days SET day_index = ? WHERE id = ? AND trip_id = ?",
        args: [idx + 1, row.id, tripId],
      })),
      {
        sql: `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
              VALUES (?, ?, 0, ?, ?, ?)`,
        args: [id, tripId, parsed.data.label, parsed.data.date || null, now],
      },
    ]);
  } else {
    const lastDay = await db.queryOne<{ max_idx: number | null }>(
      "SELECT MAX(day_index) as max_idx FROM trip_days WHERE trip_id = ?",
      [tripId]
    );

    const nextIndex = (lastDay?.max_idx ?? -1) + 1;

    await db.execute(
      `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, tripId, nextIndex, parsed.data.label, parsed.data.date || null, now]
    );
  }

  await emitTripUpdate(tripId, "day_added");

  const day = await db.queryOne("SELECT * FROM trip_days WHERE id = ?", [id]);
  return NextResponse.json({ day: toPlain(day) }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchDaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật ngày không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();

  if ("reorder" in parsed.data) {
    await db.batch(
      parsed.data.reorder.map((entry) => ({
        sql: "UPDATE trip_days SET day_index = ? WHERE id = ? AND trip_id = ?",
        args: [entry.day_index, entry.id, tripId],
      }))
    );

    await emitTripUpdate(tripId, "days_reordered");
    return NextResponse.json({ ok: true });
  }

  const current = await db.queryOne<{
    id: string;
    label: string;
    date: string | null;
  }>("SELECT * FROM trip_days WHERE id = ? AND trip_id = ?", [
    parsed.data.id,
    tripId,
  ]);

  if (!current) {
    return NextResponse.json(
      { error: "Không tìm thấy ngày trong chuyến đi" },
      { status: 404 }
    );
  }

  const nextLabel = parsed.data.label ?? current.label;
  const nextDate =
    parsed.data.date !== undefined
      ? parsed.data.date || null
      : current.date;

  await db.execute(
    "UPDATE trip_days SET label = ?, date = ? WHERE id = ? AND trip_id = ?",
    [nextLabel, nextDate, parsed.data.id, tripId]
  );

  await emitTripUpdate(tripId, "day_updated");

  const updated = await db.queryOne("SELECT * FROM trip_days WHERE id = ?", [
    parsed.data.id,
  ]);
  return NextResponse.json({ day: toPlain(updated) });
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

  const db = await getDb();
  await db.execute("DELETE FROM trip_days WHERE id = ? AND trip_id = ?", [
    dayId,
    tripId,
  ]);

  const remaining = await db.queryAll<{ id: string }>(
    "SELECT id FROM trip_days WHERE trip_id = ? ORDER BY day_index ASC, created_at ASC",
    [tripId]
  );

  if (remaining.length > 0) {
    await db.batch(
      remaining.map((row, idx) => ({
        sql: "UPDATE trip_days SET day_index = ? WHERE id = ? AND trip_id = ?",
        args: [idx, row.id, tripId],
      }))
    );
  }

  await emitTripUpdate(tripId, "day_deleted");
  return NextResponse.json({ ok: true });
}

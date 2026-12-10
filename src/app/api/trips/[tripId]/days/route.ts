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

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  if (parsed.data.position === "start") {
    db.exec("BEGIN");
    try {
      const existing = db
        .prepare(
          "SELECT id FROM trip_days WHERE trip_id = ? ORDER BY day_index ASC, created_at ASC"
        )
        .all(tripId) as Array<{ id: string }>;

      const updateIdx = db.prepare(
        "UPDATE trip_days SET day_index = ? WHERE id = ? AND trip_id = ?"
      );
      existing.forEach((row, idx) => {
        updateIdx.run(idx + 1, row.id, tripId);
      });

      db.prepare(
        `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
         VALUES (?, ?, 0, ?, ?, ?)`
      ).run(id, tripId, parsed.data.label, parsed.data.date || null, now);

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  } else {
    const lastDay = db
      .prepare(
        "SELECT MAX(day_index) as max_idx FROM trip_days WHERE trip_id = ?"
      )
      .get(tripId) as { max_idx: number | null };

    const nextIndex = (lastDay?.max_idx ?? -1) + 1;

    db.prepare(
      `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, tripId, nextIndex, parsed.data.label, parsed.data.date || null, now);
  }

  emitTripUpdate(tripId, "day_added");

  const day = db.prepare("SELECT * FROM trip_days WHERE id = ?").get(id);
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

  const db = getDb();

  if ("reorder" in parsed.data) {
    const stmt = db.prepare(
      "UPDATE trip_days SET day_index = ? WHERE id = ? AND trip_id = ?"
    );
    db.exec("BEGIN");
    try {
      for (const entry of parsed.data.reorder) {
        stmt.run(entry.day_index, entry.id, tripId);
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    emitTripUpdate(tripId, "days_reordered");
    return NextResponse.json({ ok: true });
  }

  const current = db
    .prepare("SELECT * FROM trip_days WHERE id = ? AND trip_id = ?")
    .get(parsed.data.id, tripId) as
    | { id: string; label: string; date: string | null }
    | undefined;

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

  db.prepare(
    "UPDATE trip_days SET label = ?, date = ? WHERE id = ? AND trip_id = ?"
  ).run(nextLabel, nextDate, parsed.data.id, tripId);

  emitTripUpdate(tripId, "day_updated");

  const updated = db
    .prepare("SELECT * FROM trip_days WHERE id = ?")
    .get(parsed.data.id);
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

  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM trip_days WHERE id = ? AND trip_id = ?").run(
      dayId,
      tripId
    );

    const remaining = db
      .prepare(
        "SELECT id FROM trip_days WHERE trip_id = ? ORDER BY day_index ASC, created_at ASC"
      )
      .all(tripId) as Array<{ id: string }>;

    const reindex = db.prepare(
      "UPDATE trip_days SET day_index = ? WHERE id = ? AND trip_id = ?"
    );
    remaining.forEach((row, idx) => {
      reindex.run(idx, row.id, tripId);
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  emitTripUpdate(tripId, "day_deleted");
  return NextResponse.json({ ok: true });
}

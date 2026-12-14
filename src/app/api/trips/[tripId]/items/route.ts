import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createItineraryItemSchema } from "@/lib/validators";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const reorderSchema = z.object({
  reorder: z.array(
    z.object({
      id: z.string().uuid(),
      sort_order: z.number().int().min(0),
      day_id: z.string().uuid().optional(),
    })
  ),
});

const patchItemSchema = createItineraryItemSchema.partial().extend({
  id: z.string().uuid(),
  thumbnail_attachment_id: z.string().uuid().nullable().optional(),
});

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
  const parsed = createItineraryItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const d = parsed.data;
  const lastOrder = await db.queryOne<{ max_ord: number | null }>(
    "SELECT MAX(sort_order) as max_ord FROM itinerary_items WHERE trip_id = ? AND day_id = ?",
    [tripId, d.day_id]
  );

  const nextOrder = (lastOrder?.max_ord ?? -1) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO itinerary_items (
       id, trip_id, day_id, place_id, title, type, start_time, sort_order,
       transport, estimated_cost_vnd, pre_book, status, note, updated_by, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      tripId,
      d.day_id,
      d.place_id || null,
      d.title,
      d.type,
      d.start_time || null,
      nextOrder,
      d.transport || null,
      d.estimated_cost_vnd,
      d.pre_book ? 1 : 0,
      d.status,
      d.note || null,
      auth.user.id,
      now,
      now,
    ]
  );

  await emitTripUpdate(tripId, "item_added");

  const item = await db.queryOne<Record<string, unknown>>(
    "SELECT * FROM itinerary_items WHERE id = ?",
    [id]
  );
  return NextResponse.json(
    { item: item ? { ...item, pre_book: Boolean(item.pre_book) } : null },
    { status: 201 }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const db = await getDb();
  const now = new Date().toISOString();

  if (body && Array.isArray(body.reorder)) {
    const parsedReorder = reorderSchema.safeParse(body);
    if (!parsedReorder.success) {
      return NextResponse.json(
        { error: "Dữ liệu sắp xếp không hợp lệ" },
        { status: 400 }
      );
    }

    const userId = auth.user.id;
    const reorder = parsedReorder.data.reorder;
    await db.batch([
      ...reorder.map((entry) =>
        entry.day_id
          ? {
              sql: "UPDATE itinerary_items SET sort_order = ?, day_id = ?, updated_by = ?, updated_at = ? WHERE id = ? AND trip_id = ?",
              args: [entry.sort_order, entry.day_id, userId, now, entry.id, tripId],
            }
          : {
              sql: "UPDATE itinerary_items SET sort_order = ?, updated_by = ?, updated_at = ? WHERE id = ? AND trip_id = ?",
              args: [entry.sort_order, userId, now, entry.id, tripId],
            }
      ),
      {
        sql: `UPDATE trip_days SET custom_item_order = 1
              WHERE trip_id = ? AND id IN (
                SELECT day_id FROM itinerary_items
                WHERE trip_id = ? AND id IN (SELECT value FROM json_each(?))
              )`,
        args: [tripId, tripId, JSON.stringify(reorder.map((entry) => entry.id))],
      },
    ]);

    await emitTripUpdate(tripId, "items_reordered");
    return NextResponse.json({ ok: true });
  }

  const parsed = patchItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const { id, ...fields } = parsed.data;
  const existing = await db.queryOne<Record<string, unknown>>(
    "SELECT * FROM itinerary_items WHERE id = ? AND trip_id = ?",
    [id, tripId]
  );

  if (!existing) {
    return NextResponse.json(
      { error: "Không tìm thấy hoạt động" },
      { status: 404 }
    );
  }

  await db.execute(
    `UPDATE itinerary_items
     SET day_id = ?, place_id = ?, title = ?, type = ?, start_time = ?,
         transport = ?, estimated_cost_vnd = ?, pre_book = ?, status = ?, note = ?,
         thumbnail_attachment_id = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND trip_id = ?`,
    [
      fields.day_id ?? (existing.day_id as string),
      fields.place_id !== undefined
        ? fields.place_id
        : (existing.place_id as string | null),
      fields.title ?? (existing.title as string),
      fields.type ?? (existing.type as string),
      fields.start_time !== undefined
        ? fields.start_time || null
        : (existing.start_time as string | null),
      fields.transport !== undefined
        ? fields.transport
        : (existing.transport as string | null),
      fields.estimated_cost_vnd ?? Number(existing.estimated_cost_vnd ?? 0),
      fields.pre_book !== undefined
        ? fields.pre_book
          ? 1
          : 0
        : Number(existing.pre_book ?? 0),
      fields.status ?? (existing.status as string),
      fields.note !== undefined ? fields.note : (existing.note as string | null),
      fields.thumbnail_attachment_id !== undefined
        ? fields.thumbnail_attachment_id
        : ((existing.thumbnail_attachment_id as string | null) ?? null),
      auth.user.id,
      now,
      id,
      tripId,
    ]
  );

  await emitTripUpdate(tripId, "item_updated");

  const updated = await db.queryOne<Record<string, unknown>>(
    "SELECT * FROM itinerary_items WHERE id = ?",
    [id]
  );
  return NextResponse.json({
    item: updated ? { ...updated, pre_book: Boolean(updated.pre_book) } : null,
  });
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

  const itemId = new URL(request.url).searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: "Thiếu itemId" }, { status: 400 });
  }

  const db = await getDb();
  await db.execute(
    "DELETE FROM itinerary_items WHERE id = ? AND trip_id = ?",
    [itemId, tripId]
  );

  await emitTripUpdate(tripId, "item_deleted");
  return NextResponse.json({ ok: true });
}

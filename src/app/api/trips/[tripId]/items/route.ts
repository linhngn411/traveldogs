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

  const db = getDb();
  const d = parsed.data;
  const lastOrder = db
    .prepare(
      "SELECT MAX(sort_order) as max_ord FROM itinerary_items WHERE trip_id = ? AND day_id = ?"
    )
    .get(tripId, d.day_id) as { max_ord: number | null };

  const nextOrder = (lastOrder?.max_ord ?? -1) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO itinerary_items (
       id, trip_id, day_id, place_id, title, type, start_time, sort_order,
       transport, estimated_cost_vnd, pre_book, status, note, updated_by, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
    now
  );

  emitTripUpdate(tripId, "item_added");

  const item = db
    .prepare("SELECT * FROM itinerary_items WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return NextResponse.json(
    { item: { ...item, pre_book: Boolean(item.pre_book) } },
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
  const db = getDb();
  const now = new Date().toISOString();

  if (body && Array.isArray(body.reorder)) {
    const parsedReorder = reorderSchema.safeParse(body);
    if (!parsedReorder.success) {
      return NextResponse.json(
        { error: "Dữ liệu sắp xếp không hợp lệ" },
        { status: 400 }
      );
    }

    const stmtWithDay = db.prepare(
      "UPDATE itinerary_items SET sort_order = ?, day_id = ?, updated_by = ?, updated_at = ? WHERE id = ? AND trip_id = ?"
    );
    const stmtOrderOnly = db.prepare(
      "UPDATE itinerary_items SET sort_order = ?, updated_by = ?, updated_at = ? WHERE id = ? AND trip_id = ?"
    );

    for (const entry of parsedReorder.data.reorder) {
      if (entry.day_id) {
        stmtWithDay.run(
          entry.sort_order,
          entry.day_id,
          auth.user.id,
          now,
          entry.id,
          tripId
        );
      } else {
        stmtOrderOnly.run(entry.sort_order, auth.user.id, now, entry.id, tripId);
      }
    }

    emitTripUpdate(tripId, "items_reordered");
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
  const existing = db
    .prepare("SELECT * FROM itinerary_items WHERE id = ? AND trip_id = ?")
    .get(id, tripId) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json(
      { error: "Không tìm thấy hoạt động" },
      { status: 404 }
    );
  }

  db.prepare(
    `UPDATE itinerary_items
     SET day_id = ?, place_id = ?, title = ?, type = ?, start_time = ?,
         transport = ?, estimated_cost_vnd = ?, pre_book = ?, status = ?, note = ?,
         updated_by = ?, updated_at = ?
     WHERE id = ? AND trip_id = ?`
  ).run(
    fields.day_id ?? (existing.day_id as string),
    fields.place_id !== undefined ? fields.place_id : (existing.place_id as string | null),
    fields.title ?? (existing.title as string),
    fields.type ?? (existing.type as string),
    fields.start_time !== undefined
      ? fields.start_time || null
      : (existing.start_time as string | null),
    fields.transport !== undefined
      ? fields.transport
      : (existing.transport as string | null),
    fields.estimated_cost_vnd ?? Number(existing.estimated_cost_vnd ?? 0),
    fields.pre_book !== undefined ? (fields.pre_book ? 1 : 0) : Number(existing.pre_book ?? 0),
    fields.status ?? (existing.status as string),
    fields.note !== undefined ? fields.note : (existing.note as string | null),
    auth.user.id,
    now,
    id,
    tripId
  );

  emitTripUpdate(tripId, "item_updated");

  const updated = db
    .prepare("SELECT * FROM itinerary_items WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return NextResponse.json({
    item: { ...updated, pre_book: Boolean(updated.pre_book) },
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

  const db = getDb();
  db.prepare("DELETE FROM itinerary_items WHERE id = ? AND trip_id = ?").run(
    itemId,
    tripId
  );

  emitTripUpdate(tripId, "item_deleted");
  return NextResponse.json({ ok: true });
}

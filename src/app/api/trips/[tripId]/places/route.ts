import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTripRole } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { placeCategories, savePlaceSchema } from "@/lib/validators";
import { emitTripUpdate } from "@/lib/realtime";

const updatePlaceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1, "Vui lòng nhập tên địa điểm").max(200),
  address: z.string().trim().max(400).optional().nullable(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  google_maps_uri: z.string().url().optional().nullable().or(z.literal("")),
  category: z.enum(placeCategories).optional(),
  note: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const places = db
    .prepare(
      "SELECT * FROM saved_places WHERE trip_id = ? ORDER BY created_at DESC"
    )
    .all(tripId);

  return NextResponse.json({ places });
}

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
  const parsed = savePlaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu địa điểm không hợp lệ" },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;

  if (d.google_place_id) {
    const existing = db
      .prepare(
        "SELECT * FROM saved_places WHERE trip_id = ? AND google_place_id = ? LIMIT 1"
      )
      .get(tripId, d.google_place_id);

    if (existing) {
      return NextResponse.json({ place: existing, alreadySaved: true });
    }
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO saved_places (
       id, trip_id, google_place_id, name, address, lat, lng, google_maps_uri, category, note, saved_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    tripId,
    d.google_place_id || null,
    d.name,
    d.address || null,
    d.lat,
    d.lng,
    d.google_maps_uri || null,
    d.category,
    d.note || null,
    auth.user.id,
    now
  );

  emitTripUpdate(tripId, "place_saved");

  const place = db.prepare("SELECT * FROM saved_places WHERE id = ?").get(id);
  return NextResponse.json({ place: toPlain(place), alreadySaved: false }, { status: 201 });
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
  const parsed = updatePlaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ" },
      { status: 400 }
    );
  }

  const db = getDb();
  const current = db
    .prepare("SELECT * FROM saved_places WHERE id = ? AND trip_id = ?")
    .get(parsed.data.id, tripId) as
    | {
        id: string;
        address: string | null;
        lat: number;
        lng: number;
        google_maps_uri: string | null;
        category: string;
        note: string | null;
      }
    | undefined;

  if (!current) {
    return NextResponse.json(
      { error: "Không tìm thấy địa điểm" },
      { status: 404 }
    );
  }

  db.prepare(
    `UPDATE saved_places
     SET name = ?, address = ?, lat = ?, lng = ?, google_maps_uri = ?, category = ?, note = ?
     WHERE id = ? AND trip_id = ?`
  ).run(
    parsed.data.name,
    parsed.data.address !== undefined ? parsed.data.address || null : current.address,
    parsed.data.lat !== undefined ? parsed.data.lat : Number(current.lat),
    parsed.data.lng !== undefined ? parsed.data.lng : Number(current.lng),
    parsed.data.google_maps_uri !== undefined
      ? parsed.data.google_maps_uri || null
      : current.google_maps_uri,
    parsed.data.category ?? current.category,
    parsed.data.note !== undefined ? parsed.data.note || null : current.note,
    parsed.data.id,
    tripId
  );

  emitTripUpdate(tripId, "place_updated");

  const updated = db
    .prepare("SELECT * FROM saved_places WHERE id = ?")
    .get(parsed.data.id);
  return NextResponse.json({ place: toPlain(updated) });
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

  const placeId = new URL(request.url).searchParams.get("placeId");
  if (!placeId) {
    return NextResponse.json({ error: "Thiếu placeId" }, { status: 400 });
  }

  const db = getDb();
  db.prepare("DELETE FROM saved_places WHERE id = ? AND trip_id = ?").run(
    placeId,
    tripId
  );

  emitTripUpdate(tripId, "place_deleted");
  return NextResponse.json({ ok: true });
}

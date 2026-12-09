import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { savePlaceSchema } from "@/lib/validators";
import { emitTripUpdate } from "@/lib/realtime";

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
  return NextResponse.json({ place, alreadySaved: false }, { status: 201 });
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

import { NextResponse } from "next/server";
import { loadTripWorkspaceData, requireTripRole } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { deleteLocalAttachment } from "@/lib/storage";
import { createTripSchema } from "@/lib/validators";
import { emitTripUpdate } from "@/lib/realtime";

export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error || !auth.user || !auth.role) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const workspace = loadTripWorkspaceData(tripId, auth.user, auth.role);
  if (!workspace) {
    return NextResponse.json(
      { error: "Không tìm thấy Project du lịch" },
      { status: 404 }
    );
  }

  return NextResponse.json(workspace);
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
  const parsed = createTripSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;
  const now = new Date().toISOString();

  const current = db
    .prepare("SELECT * FROM trips WHERE id = ?")
    .get(tripId) as Record<string, unknown> | undefined;

  if (!current) {
    return NextResponse.json({ error: "Không tìm thấy Project" }, { status: 404 });
  }

  db.prepare(
    `UPDATE trips
     SET name = ?, emoji = ?, thumbnail = ?, description = ?, start_date = ?, end_date = ?, budget_vnd = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    d.name ?? (current.name as string),
    d.emoji ?? (current.emoji as string),
    d.thumbnail !== undefined
      ? d.thumbnail || null
      : (current.thumbnail as string | null) ?? null,
    d.description !== undefined ? d.description : (current.description as string | null),
    d.start_date !== undefined
      ? d.start_date || null
      : (current.start_date as string | null),
    d.end_date !== undefined
      ? d.end_date || null
      : (current.end_date as string | null),
    d.budget_vnd ?? Number(current.budget_vnd ?? 0),
    now,
    tripId
  );

  emitTripUpdate(tripId, "trip_updated");

  const updated = db.prepare("SELECT * FROM trips WHERE id = ?").get(tripId);
  return NextResponse.json({ trip: toPlain(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const files = db
    .prepare("SELECT storage_path FROM attachments WHERE trip_id = ?")
    .all(tripId) as Array<{ storage_path: string | null }>;

  for (const f of files) {
    if (f.storage_path) deleteLocalAttachment(f.storage_path);
  }

  db.prepare("DELETE FROM trips WHERE id = ?").run(tripId);
  return NextResponse.json({ ok: true });
}

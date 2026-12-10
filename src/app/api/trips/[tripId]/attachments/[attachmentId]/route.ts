import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { readAttachment } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string; attachmentId: string }> }
) {
  const { tripId, attachmentId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const row = await db.queryOne<{
    storage_path: string | null;
    mime_type: string | null;
  }>(
    "SELECT storage_path, mime_type FROM attachments WHERE id = ? AND trip_id = ? LIMIT 1",
    [attachmentId, tripId]
  );

  if (!row?.storage_path) {
    return NextResponse.json({ error: "Không tìm thấy tệp" }, { status: 404 });
  }

  const buffer = await readAttachment(row.storage_path);
  if (!buffer) {
    return NextResponse.json({ error: "Tệp không tồn tại" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": row.mime_type || "application/octet-stream",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

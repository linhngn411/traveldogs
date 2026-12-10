import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Endpoint siêu nhẹ phục vụ đồng bộ Smart Polling trên Vercel Serverless.
 * Chỉ đọc đúng 1 dòng (PK lookup) `sync_version` & `updated_at` của Project.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const row = await db.queryOne<{ sync_version: number | null; updated_at: string }>(
    "SELECT sync_version, updated_at FROM trips WHERE id = ? LIMIT 1",
    [tripId]
  );

  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy Project" }, { status: 404 });
  }

  return NextResponse.json(
    {
      version: Number(row.sync_version ?? 1),
      updated_at: row.updated_at,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

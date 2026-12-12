import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { requireTripRole } from "@/lib/auth";

const togglePinSchema = z
  .object({
    pinned: z.boolean().optional(),
  })
  .optional();

/**
 * Ghim hoặc bỏ ghim một Dự án cho chính tài khoản đang đăng nhập
 * để đưa Dự án lên đầu Trang chủ.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown = undefined;
  try {
    const raw = await request.text();
    if (raw.trim()) {
      body = JSON.parse(raw);
    }
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu JSON không hợp lệ" },
      { status: 400 }
    );
  }

  const parsed = togglePinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const existing = await db.queryOne<{ pinned_at: string }>(
    "SELECT pinned_at FROM user_pinned_trips WHERE user_id = ? AND trip_id = ?",
    [auth.user.id, tripId]
  );

  const nextPinned =
    parsed.data?.pinned !== undefined ? parsed.data.pinned : !existing;

  if (nextPinned) {
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO user_pinned_trips (user_id, trip_id, pinned_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, trip_id) DO UPDATE SET pinned_at = excluded.pinned_at`,
      [auth.user.id, tripId, now]
    );
    return NextResponse.json({ pinned: true, pinned_at: now });
  }

  await db.execute(
    "DELETE FROM user_pinned_trips WHERE user_id = ? AND trip_id = ?",
    [auth.user.id, tripId]
  );
  return NextResponse.json({ pinned: false, pinned_at: null });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { isValidDogAvatarUrl } from "@/lib/dog-avatars";
import { emitTripUpdate } from "@/lib/realtime";

const updateAvatarSchema = z.object({
  avatar_url: z.string().trim().max(255).nullable(),
});

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateAvatarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const normalizedUrl = parsed.data.avatar_url || null;
  if (!isValidDogAvatarUrl(normalizedUrl)) {
    return NextResponse.json(
      { error: "Avatar không nằm trong bộ sưu tập hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date().toISOString();

  await db.execute(
    "UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?",
    [normalizedUrl, now, user.id]
  );

  // Phát tín hiệu đồng bộ tới các Project mà user tham gia để mọi người thấy avatar mới ngay
  const memberTrips = await db.queryAll<{ trip_id: string }>(
    "SELECT trip_id FROM trip_members WHERE user_id = ?",
    [user.id]
  );

  await Promise.all(
    memberTrips.map((row) => emitTripUpdate(row.trip_id, "member_updated"))
  );

  const updated = await db.queryOne<Record<string, unknown>>(
    `SELECT id, username, display_name, avatar_url, system_role, is_active, created_at
     FROM users WHERE id = ?`,
    [user.id]
  );

  return NextResponse.json({
    ok: true,
    avatar_url: normalizedUrl,
    user: updated ? toPlain(updated) : null,
  });
}

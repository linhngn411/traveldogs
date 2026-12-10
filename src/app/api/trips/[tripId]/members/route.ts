import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const addMemberSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["editor", "viewer"]).default("editor"),
});

const updateRoleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["owner", "editor", "viewer"]),
});

/**
 * Trả danh sách tài khoản đang hoạt động trong hệ thống (bao gồm cả Admin khác)
 * chưa có trong danh sách thành viên của Project này để Owner/Admin thêm nhanh.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const users = await db.queryAll<{
    id: string;
    username: string;
    display_name: string;
    system_role: "admin" | "user";
    is_active: number;
    avatar_url: string | null;
  }>(
    `SELECT u.id, u.username, u.display_name, u.system_role, u.is_active, u.avatar_url
     FROM users u
     WHERE u.is_active = 1
       AND NOT EXISTS (
         SELECT 1 FROM trip_members tm
         WHERE tm.trip_id = ? AND tm.user_id = u.id
       )
     ORDER BY CASE WHEN u.system_role = 'admin' THEN 0 ELSE 1 END, u.display_name ASC`,
    [tripId]
  );

  return NextResponse.json({
    availableUsers: users.map((u) => ({
      ...u,
      is_active: Boolean(u.is_active),
    })),
  });
}

/**
 * Admin hoặc Owner gắn trực tiếp 1 tài khoản đã tạo vào Project này.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = addMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const db = await getDb();
  const userExists = await db.queryOne("SELECT id FROM users WHERE id = ?", [
    parsed.data.user_id,
  ]);
  if (!userExists) {
    return NextResponse.json({ error: "Tài khoản không tồn tại" }, { status: 404 });
  }

  await db.execute(
    `INSERT OR REPLACE INTO trip_members (trip_id, user_id, role, joined_at)
     VALUES (?, ?, ?, ?)`,
    [tripId, parsed.data.user_id, parsed.data.role, new Date().toISOString()]
  );

  await emitTripUpdate(tripId, "member_added");
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  if (parsed.data.user_id === auth.user.id) {
    return NextResponse.json(
      { error: "Không thể tự đổi quyền của chính mình" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const targetMember = await db.queryOne<{ role: string }>(
    "SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ? LIMIT 1",
    [tripId, parsed.data.user_id]
  );
  if (!targetMember) {
    return NextResponse.json(
      { error: "Thành viên không thuộc Project này" },
      { status: 404 }
    );
  }

  // Mỗi Project chỉ có DUY NHẤT 1 Chủ Project:
  // Khi chuyển quyền Chủ Project cho người khác, Chủ cũ tự động chuyển thành Cộng tác (editor).
  if (parsed.data.role === "owner") {
    await db.batch([
      {
        sql: "UPDATE trip_members SET role = 'editor' WHERE trip_id = ? AND role = 'owner'",
        args: [tripId],
      },
      {
        sql: "UPDATE trip_members SET role = 'owner' WHERE trip_id = ? AND user_id = ?",
        args: [tripId, parsed.data.user_id],
      },
    ]);
  } else {
    await db.execute(
      "UPDATE trip_members SET role = ? WHERE trip_id = ? AND user_id = ?",
      [parsed.data.role, tripId, parsed.data.user_id]
    );
  }

  await emitTripUpdate(tripId, "member_role_updated");
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const targetUserId = new URL(request.url).searchParams.get("userId");
  if (!targetUserId) {
    return NextResponse.json({ error: "Thiếu userId" }, { status: 400 });
  }

  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const isSelf = targetUserId === auth.user.id;
  if (!isSelf && auth.role !== "owner") {
    return NextResponse.json(
      { error: "Chỉ chủ Project hoặc Admin mới có quyền xóa thành viên khác" },
      { status: 403 }
    );
  }

  if (isSelf && auth.role === "owner") {
    return NextResponse.json(
      { error: "Chủ Project không thể tự rời khỏi nhóm" },
      { status: 400 }
    );
  }

  const db = await getDb();
  await db.execute(
    "DELETE FROM trip_members WHERE trip_id = ? AND user_id = ?",
    [tripId, targetUserId]
  );

  await emitTripUpdate(tripId, "member_removed");
  return NextResponse.json({ ok: true });
}

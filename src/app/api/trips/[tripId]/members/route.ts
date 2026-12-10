import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const addMemberSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["owner", "editor", "viewer"]).default("editor"),
});

const updateRoleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["owner", "editor", "viewer"]),
});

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
  await db.execute(
    "UPDATE trip_members SET role = ? WHERE trip_id = ? AND user_id = ?",
    [parsed.data.role, tripId, parsed.data.user_id]
  );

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

import crypto from "crypto";
import { NextResponse } from "next/server";
import { createSessionForUser, getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashInviteToken, hashPassword } from "@/lib/crypto";
import { registerViaInviteSchema } from "@/lib/validators";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const joinExistingSchema = z.object({
  token: z.string().trim().min(10).max(200),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const currentUser = await getCurrentUser();
  const db = await getDb();
  const nowIso = new Date().toISOString();

  // Tìm và xác thực token mời
  const rawToken = typeof body?.token === "string" ? body.token.trim() : "";
  if (rawToken.length < 10) {
    return NextResponse.json({ error: "Mã mời không hợp lệ" }, { status: 400 });
  }

  const tokenHash = hashInviteToken(rawToken);
  const invite = await db.queryOne<{
    id: string;
    trip_id: string;
    trip_name: string;
    role: "editor" | "viewer";
  }>(
    `SELECT ti.*, t.name as trip_name
     FROM trip_invites ti
     JOIN trips t ON t.id = ti.trip_id
     WHERE ti.token_hash = ?
       AND ti.revoked_at IS NULL
       AND ti.expires_at > ?
       AND (ti.max_uses IS NULL OR ti.uses_count < ti.max_uses)
     LIMIT 1`,
    [tokenHash, nowIso]
  );

  if (!invite) {
    return NextResponse.json(
      { error: "Link mời không hợp lệ, đã hết hạn hoặc bị thu hồi" },
      { status: 400 }
    );
  }

  // Trường hợp 1: Đã đăng nhập -> gán quyền vào đúng Project này
  if (currentUser) {
    const parsed = joinExistingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Mã mời không hợp lệ" }, { status: 400 });
    }

    const existingMember = await db.queryOne(
      "SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?",
      [invite.trip_id, currentUser.id]
    );

    if (!existingMember) {
      await db.batch([
        {
          sql: `INSERT INTO trip_members (trip_id, user_id, role, joined_at)
                VALUES (?, ?, ?, ?)`,
          args: [invite.trip_id, currentUser.id, invite.role, nowIso],
        },
        {
          sql: "UPDATE trip_invites SET uses_count = uses_count + 1 WHERE id = ?",
          args: [invite.id],
        },
      ]);

      await emitTripUpdate(invite.trip_id, "member_joined");
    }

    return NextResponse.json({
      trip_id: invite.trip_id,
      trip_name: invite.trip_name,
      already_member: Boolean(existingMember),
    });
  }

  // Trường hợp 2: Chưa có tài khoản -> đăng ký tài khoản nội bộ gắn CHỈ vào Project này
  const parsedReg = registerViaInviteSchema.safeParse(body);
  if (!parsedReg.success) {
    return NextResponse.json(
      {
        error:
          parsedReg.error.issues[0]?.message ??
          "Vui lòng điền đủ thông tin đăng ký",
      },
      { status: 400 }
    );
  }

  const { username, display_name, password } = parsedReg.data;
  const dup = await db.queryOne(
    "SELECT id FROM users WHERE lower(username) = ?",
    [username.toLowerCase()]
  );
  if (dup) {
    return NextResponse.json(
      {
        error: `Tên đăng nhập "${username}" đã được sử dụng, hãy chọn tên khác`,
      },
      { status: 409 }
    );
  }

  const newUserId = crypto.randomUUID();
  await db.batch([
    {
      sql: `INSERT INTO users (id, username, display_name, password_hash, system_role, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'user', 1, ?, ?)`,
      args: [
        newUserId,
        username.toLowerCase(),
        display_name,
        hashPassword(password),
        nowIso,
        nowIso,
      ],
    },
    {
      sql: `INSERT INTO trip_members (trip_id, user_id, role, joined_at)
            VALUES (?, ?, ?, ?)`,
      args: [invite.trip_id, newUserId, invite.role, nowIso],
    },
    {
      sql: "UPDATE trip_invites SET uses_count = uses_count + 1 WHERE id = ?",
      args: [invite.id],
    },
  ]);

  await createSessionForUser(newUserId);
  await emitTripUpdate(invite.trip_id, "member_registered");

  return NextResponse.json(
    {
      trip_id: invite.trip_id,
      trip_name: invite.trip_name,
      already_member: false,
    },
    { status: 201 }
  );
}

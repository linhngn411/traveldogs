import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb, type SqlValue } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { adminUpdateUserSchema } from "@/lib/validators";
import { isValidDogAvatarUrl } from "@/lib/dog-avatars";
import { emitTripUpdate } from "@/lib/realtime";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { userId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = adminUpdateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const target = await db.queryOne<{ id: string; system_role: string }>(
    "SELECT id, system_role FROM users WHERE id = ?",
    [userId]
  );

  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
  }

  const d = parsed.data;
  const now = new Date().toISOString();

  if (target.system_role === "admin" && d.is_active === false) {
    return NextResponse.json(
      { error: "Không thể khóa tài khoản Admin duy nhất" },
      { status: 400 }
    );
  }

  if (d.display_name !== undefined) {
    await db.execute(
      "UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?",
      [d.display_name, now, userId]
    );
  }

  if (d.avatar_url !== undefined) {
    const normalizedAvatarUrl = d.avatar_url || null;
    if (!isValidDogAvatarUrl(normalizedAvatarUrl)) {
      return NextResponse.json(
        { error: "Avatar không nằm trong bộ sưu tập hợp lệ" },
        { status: 400 }
      );
    }
    await db.execute(
      "UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?",
      [normalizedAvatarUrl, now, userId]
    );
    const memberTrips = await db.queryAll<{ trip_id: string }>(
      "SELECT trip_id FROM trip_members WHERE user_id = ?",
      [userId]
    );
    await Promise.all(
      memberTrips.map((row) => emitTripUpdate(row.trip_id, "member_updated"))
    );
  }

  if (d.password !== undefined) {
    await db.execute(
      "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
      [hashPassword(d.password), now, userId]
    );
  }

  if (d.is_active !== undefined) {
    const statements: Array<{ sql: string; args: SqlValue[] }> = [
      {
        sql: "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?",
        args: [d.is_active ? 1 : 0, now, userId],
      },
    ];
    if (!d.is_active) {
      statements.push({
        sql: "DELETE FROM sessions WHERE user_id = ?",
        args: [userId],
      });
    }
    await db.batch(statements);
  }

  // Cập nhật danh sách Project được phép truy cập của tài khoản này
  if (d.projects !== undefined && target.system_role !== "admin") {
    const previousTrips = await db.queryAll<{ trip_id: string }>(
      "SELECT trip_id FROM trip_members WHERE user_id = ?",
      [userId]
    );

    const affected = new Set<string>(previousTrips.map((r) => r.trip_id));
    const statements: Array<{ sql: string; args: SqlValue[] }> = [
      {
        sql: "DELETE FROM trip_members WHERE user_id = ?",
        args: [userId],
      },
    ];

    if (d.projects.length > 0) {
      const tripIds = d.projects.map((p) => p.trip_id);
      const placeholders = tripIds.map(() => "?").join(", ");
      const existingTrips = await db.queryAll<{ id: string }>(
        `SELECT id FROM trips WHERE id IN (${placeholders})`,
        tripIds
      );
      const tripSet = new Set(existingTrips.map((t) => t.id));

      for (const p of d.projects) {
        if (tripSet.has(p.trip_id)) {
          statements.push({
            sql: `INSERT INTO trip_members (trip_id, user_id, role, joined_at)
                  VALUES (?, ?, ?, ?)`,
            args: [p.trip_id, userId, p.role, now],
          });
          affected.add(p.trip_id);
        }
      }
    }

    await db.batch(statements);
    await Promise.all(
      Array.from(affected).map((tripId) =>
        emitTripUpdate(tripId, "permissions_updated")
      )
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { userId } = await context.params;
  const db = await getDb();
  const target = await db.queryOne<{ id: string; system_role: string }>(
    "SELECT id, system_role FROM users WHERE id = ?",
    [userId]
  );

  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
  }

  if (target.system_role === "admin") {
    return NextResponse.json(
      { error: "Không thể xóa tài khoản Admin" },
      { status: 400 }
    );
  }

  const memberTrips = await db.queryAll<{ trip_id: string }>(
    "SELECT trip_id FROM trip_members WHERE user_id = ?",
    [userId]
  );

  // Chuyển ownership các khoản chi / trip cũ (nếu có) về Admin trước khi xóa để không lỗi FK
  await db.batch([
    {
      sql: "UPDATE expenses SET paid_by = ? WHERE paid_by = ?",
      args: [auth.user.id, userId],
    },
    {
      sql: "UPDATE expenses SET created_by = ? WHERE created_by = ?",
      args: [auth.user.id, userId],
    },
    {
      sql: "UPDATE fund_contributions SET created_by = ? WHERE created_by = ?",
      args: [auth.user.id, userId],
    },
    {
      sql: "UPDATE trips SET created_by = ? WHERE created_by = ?",
      args: [auth.user.id, userId],
    },
    {
      sql: "DELETE FROM users WHERE id = ?",
      args: [userId],
    },
  ]);

  await Promise.all(
    memberTrips.map((row) => emitTripUpdate(row.trip_id, "member_removed"))
  );

  return NextResponse.json({ ok: true });
}

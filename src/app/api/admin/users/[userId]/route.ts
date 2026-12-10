import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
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

  const db = getDb();
  const target = db
    .prepare("SELECT id, system_role FROM users WHERE id = ?")
    .get(userId) as { id: string; system_role: string } | undefined;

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
    db.prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?").run(
      d.display_name,
      now,
      userId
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
    db.prepare("UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?").run(
      normalizedAvatarUrl,
      now,
      userId
    );
    const memberTrips = db
      .prepare("SELECT trip_id FROM trip_members WHERE user_id = ?")
      .all(userId) as Array<{ trip_id: string }>;
    for (const row of memberTrips) {
      emitTripUpdate(row.trip_id, "member_updated");
    }
  }

  if (d.password !== undefined) {
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      hashPassword(d.password),
      now,
      userId
    );
  }

  if (d.is_active !== undefined) {
    db.prepare("UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?").run(
      d.is_active ? 1 : 0,
      now,
      userId
    );
    if (!d.is_active) {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    }
  }

  // Cập nhật danh sách Project được phép truy cập của tài khoản này
  if (d.projects !== undefined && target.system_role !== "admin") {
    const previousTrips = db
      .prepare("SELECT trip_id FROM trip_members WHERE user_id = ?")
      .all(userId) as Array<{ trip_id: string }>;

    const affected = new Set<string>(previousTrips.map((r) => r.trip_id));

    db.prepare("DELETE FROM trip_members WHERE user_id = ?").run(userId);

    const insertMember = db.prepare(
      `INSERT INTO trip_members (trip_id, user_id, role, joined_at)
       VALUES (?, ?, ?, ?)`
    );

    for (const p of d.projects) {
      const tripExists = db
        .prepare("SELECT id FROM trips WHERE id = ?")
        .get(p.trip_id);
      if (tripExists) {
        insertMember.run(p.trip_id, userId, p.role, now);
        affected.add(p.trip_id);
      }
    }

    for (const tripId of affected) {
      emitTripUpdate(tripId, "permissions_updated");
    }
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
  const db = getDb();
  const target = db
    .prepare("SELECT id, system_role FROM users WHERE id = ?")
    .get(userId) as { id: string; system_role: string } | undefined;

  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
  }

  if (target.system_role === "admin") {
    return NextResponse.json(
      { error: "Không thể xóa tài khoản Admin" },
      { status: 400 }
    );
  }

  const memberTrips = db
    .prepare("SELECT trip_id FROM trip_members WHERE user_id = ?")
    .all(userId) as Array<{ trip_id: string }>;

  // Chuyển ownership các khoản chi / trip cũ (nếu có) về Admin trước khi xóa để không lỗi FK
  db.prepare("UPDATE expenses SET paid_by = ? WHERE paid_by = ?").run(
    auth.user.id,
    userId
  );
  db.prepare("UPDATE expenses SET created_by = ? WHERE created_by = ?").run(
    auth.user.id,
    userId
  );
  db.prepare("UPDATE fund_contributions SET created_by = ? WHERE created_by = ?").run(
    auth.user.id,
    userId
  );
  db.prepare("UPDATE trips SET created_by = ? WHERE created_by = ?").run(
    auth.user.id,
    userId
  );

  db.prepare("DELETE FROM users WHERE id = ?").run(userId);

  for (const row of memberTrips) {
    emitTripUpdate(row.trip_id, "member_removed");
  }

  return NextResponse.json({ ok: true });
}

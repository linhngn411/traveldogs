import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb, type SqlValue } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { adminCreateUserSchema } from "@/lib/validators";
import { isValidDogAvatarUrl } from "@/lib/dog-avatars";
import { emitTripUpdate } from "@/lib/realtime";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const [users, memberships, trips] = await Promise.all([
    db.queryAll<{
      id: string;
      username: string;
      display_name: string;
      system_role: string;
      is_active: number;
      avatar_url: string | null;
      created_at: string;
    }>(
      `SELECT id, username, display_name, system_role, is_active, avatar_url, created_at
       FROM users
       ORDER BY CASE WHEN system_role = 'admin' THEN 0 ELSE 1 END, created_at DESC`
    ),
    db.queryAll<{
      user_id: string;
      trip_id: string;
      role: string;
      trip_name: string;
      trip_emoji: string;
    }>(
      `SELECT tm.user_id, tm.trip_id, tm.role, t.name as trip_name, t.emoji as trip_emoji
       FROM trip_members tm
       JOIN trips t ON t.id = tm.trip_id
       ORDER BY t.created_at DESC`
    ),
    db.queryAll(
      `SELECT id, name, emoji, start_date, end_date, budget_vnd
       FROM trips
       ORDER BY created_at DESC`
    ),
  ]);

  const memByUser = new Map<
    string,
    Array<{ trip_id: string; role: string; trip_name: string; trip_emoji: string }>
  >();
  for (const m of memberships) {
    const arr = memByUser.get(m.user_id) ?? [];
    arr.push({
      trip_id: m.trip_id,
      role: m.role,
      trip_name: m.trip_name,
      trip_emoji: m.trip_emoji,
    });
    memByUser.set(m.user_id, arr);
  }

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      is_active: Boolean(u.is_active),
      projects: memByUser.get(u.id) ?? [],
    })),
    trips,
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = adminCreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const { username, display_name, password, system_role, avatar_url, projects } =
    parsed.data;
  const normalizedAvatarUrl = avatar_url || null;
  if (!isValidDogAvatarUrl(normalizedAvatarUrl)) {
    return NextResponse.json(
      { error: "Avatar không nằm trong bộ sưu tập hợp lệ" },
      { status: 400 }
    );
  }

  const existing = await db.queryOne(
    "SELECT id FROM users WHERE lower(username) = ?",
    [username.toLowerCase()]
  );
  if (existing) {
    return NextResponse.json(
      { error: `Tên đăng nhập "${username}" đã tồn tại` },
      { status: 409 }
    );
  }

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();

  const statements: Array<{ sql: string; args: SqlValue[] }> = [
    {
      sql: `INSERT INTO users (id, username, display_name, avatar_url, password_hash, system_role, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      args: [
        userId,
        username.toLowerCase(),
        display_name,
        normalizedAvatarUrl,
        hashPassword(password),
        system_role,
        now,
        now,
      ],
    },
  ];

  const validTripIds: string[] = [];
  if (projects.length > 0) {
    const tripIds = projects.map((p) => p.trip_id);
    const placeholders = tripIds.map(() => "?").join(", ");
    const existingTrips = await db.queryAll<{ id: string }>(
      `SELECT id FROM trips WHERE id IN (${placeholders})`,
      tripIds
    );
    const tripSet = new Set(existingTrips.map((t) => t.id));

    for (const p of projects) {
      if (tripSet.has(p.trip_id)) {
        if (p.role === "owner") {
          statements.push({
            sql: "UPDATE trip_members SET role = 'editor' WHERE trip_id = ? AND role = 'owner'",
            args: [p.trip_id],
          });
        }
        statements.push({
          sql: `INSERT OR REPLACE INTO trip_members (trip_id, user_id, role, joined_at)
                VALUES (?, ?, ?, ?)`,
          args: [p.trip_id, userId, p.role, now],
        });
        validTripIds.push(p.trip_id);
      }
    }
  }

  await db.batch(statements);
  await Promise.all(
    validTripIds.map((tripId) => emitTripUpdate(tripId, "member_added"))
  );

  return NextResponse.json(
    {
      user: {
        id: userId,
        username: username.toLowerCase(),
        display_name,
        avatar_url: normalizedAvatarUrl,
        system_role,
        is_active: true,
      },
    },
    { status: 201 }
  );
}

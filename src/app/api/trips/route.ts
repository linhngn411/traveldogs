import crypto from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, type SqlValue } from "@/lib/db";
import { createTripSchema } from "@/lib/validators";
import type { Trip, TripRole } from "@/types/database";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const db = await getDb();

  if (user.system_role === "admin") {
    const rows = await db.queryAll<
      Trip & { member_role: TripRole | null; joined_at: string | null }
    >(
      `SELECT t.*, tm.role as member_role, tm.joined_at
       FROM trips t
       LEFT JOIN trip_members tm ON tm.trip_id = t.id AND tm.user_id = ?
       ORDER BY t.created_at DESC`,
      [user.id]
    );

    return NextResponse.json({
      trips: rows.map((r) => ({
        role: (r.member_role ?? "viewer") as TripRole,
        joined_at: r.joined_at ?? r.created_at,
        trip: {
          id: r.id,
          name: r.name,
          emoji: r.emoji,
          thumbnail: r.thumbnail ?? null,
          description: r.description,
          start_date: r.start_date,
          end_date: r.end_date,
          budget_vnd: Number(r.budget_vnd ?? 0),
          created_by: r.created_by,
          created_at: r.created_at,
          updated_at: r.updated_at,
        },
      })),
    });
  }

  const rows = await db.queryAll<Trip & { role: TripRole; joined_at: string }>(
    `SELECT tm.role, tm.joined_at,
            t.id, t.name, t.emoji, t.thumbnail, t.description, t.start_date, t.end_date,
            t.budget_vnd, t.created_by, t.created_at, t.updated_at
     FROM trip_members tm
     JOIN trips t ON t.id = tm.trip_id
     WHERE tm.user_id = ?
     ORDER BY tm.joined_at DESC`,
    [user.id]
  );

  return NextResponse.json({
    trips: rows.map((r) => ({
      role: r.role,
      joined_at: r.joined_at,
      trip: {
        id: r.id,
        name: r.name,
        emoji: r.emoji,
        thumbnail: r.thumbnail ?? null,
        description: r.description,
        start_date: r.start_date,
        end_date: r.end_date,
        budget_vnd: Number(r.budget_vnd ?? 0),
        created_by: r.created_by,
        created_at: r.created_at,
        updated_at: r.updated_at,
      },
    })),
  });
}

export async function POST(request: Request) {
  // Mọi tài khoản đã đăng nhập (cả user thường & admin) đều có thể tạo Project mới và làm Chủ Project
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createTripSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const { name, emoji, thumbnail, description, start_date, end_date, budget_vnd } =
    parsed.data;

  const tripId = crypto.randomUUID();
  const now = new Date().toISOString();

  const statements: Array<{ sql: string; args: SqlValue[] }> = [
    {
      sql: `INSERT INTO trips (id, name, emoji, thumbnail, description, start_date, end_date, budget_vnd, sync_version, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      args: [
        tripId,
        name,
        emoji || "trees",
        thumbnail || null,
        description || null,
        start_date || null,
        end_date || null,
        budget_vnd,
        user.id,
        now,
        now,
      ],
    },
    {
      sql: `INSERT INTO trip_members (trip_id, user_id, role, joined_at)
            VALUES (?, ?, 'owner', ?)`,
      args: [tripId, user.id, now],
    },
  ];

  const insertDaySql = `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
                        VALUES (?, ?, ?, ?, ?, ?)`;

  if (start_date && end_date && end_date >= start_date) {
    const startMs = new Date(`${start_date}T00:00:00Z`).getTime();
    const endMs = new Date(`${end_date}T00:00:00Z`).getTime();
    const diffDays = Math.min(
      Math.floor((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1,
      30
    );
    for (let i = 0; i < diffDays; i++) {
      const d = new Date(startMs + i * 24 * 60 * 60 * 1000);
      const iso = d.toISOString().slice(0, 10);
      statements.push({
        sql: insertDaySql,
        args: [crypto.randomUUID(), tripId, i, `Ngày ${i + 1}`, iso, now],
      });
    }
  } else {
    statements.push({
      sql: insertDaySql,
      args: [crypto.randomUUID(), tripId, 0, "Ngày 1", start_date || null, now],
    });
  }

  await db.batch(statements);

  return NextResponse.json({ id: tripId }, { status: 201 });
}

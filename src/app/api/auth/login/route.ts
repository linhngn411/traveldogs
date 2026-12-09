import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyPassword } from "@/lib/crypto";
import { createSessionForUser, mapUserRow } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = checkRateLimit(`login:${ip}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Quá nhiều lần đăng nhập. Thử lại sau ${limit.retryAfterSec}s.`,
      },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Thông tin không hợp lệ" },
      { status: 400 }
    );
  }

  const username = parsed.data.username.trim().toLowerCase();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, username, display_name, password_hash, system_role, is_active, avatar_url, created_at
       FROM users
       WHERE lower(username) = ?
       LIMIT 1`
    )
    .get(username) as
    | {
        id: string;
        username: string;
        display_name: string;
        password_hash: string;
        system_role: string;
        is_active: number;
        avatar_url: string | null;
        created_at: string;
      }
    | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return NextResponse.json(
      { error: "Tên đăng nhập hoặc mật khẩu không đúng" },
      { status: 401 }
    );
  }

  if (!row.is_active) {
    return NextResponse.json(
      { error: "Tài khoản này đã bị Admin tạm khóa" },
      { status: 403 }
    );
  }

  await createSessionForUser(row.id);

  return NextResponse.json({
    user: mapUserRow(row),
  });
}

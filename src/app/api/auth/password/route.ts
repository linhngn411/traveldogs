import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { changePasswordSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const row = await db.queryOne<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = ?",
    [user.id]
  );

  if (!row || !verifyPassword(parsed.data.current_password, row.password_hash)) {
    return NextResponse.json(
      { error: "Mật khẩu hiện tại không đúng" },
      { status: 400 }
    );
  }

  await db.execute(
    "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
    [hashPassword(parsed.data.new_password), new Date().toISOString(), user.id]
  );

  return NextResponse.json({ ok: true });
}

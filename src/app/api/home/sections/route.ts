import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  HOME_SECTION_KEYS,
  normalizeCollapsedSections,
} from "@/lib/trip-status";

const sectionKeySchema = z.enum(["pinned", "ongoing", "upcoming", "completed"]);

const updateHomeSectionsSchema = z.union([
  z.object({
    section: sectionKeySchema,
    collapsed: z.boolean(),
  }),
  z.object({
    collapsedSections: z.record(z.string(), z.boolean()),
  }),
]);

/**
 * Lưu trạng thái đóng/mở các nhóm Dự án trên Trang chủ cho tài khoản hiện tại.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateHomeSectionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu trạng thái nhóm không hợp lệ" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date().toISOString();

  if ("section" in parsed.data) {
    const { section, collapsed } = parsed.data;
    if (collapsed) {
      await db.execute(
        `INSERT INTO user_home_section_states (user_id, section_key, is_collapsed, updated_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(user_id, section_key) DO UPDATE SET
           is_collapsed = 1,
           updated_at = excluded.updated_at`,
        [user.id, section, now]
      );
    } else {
      await db.execute(
        "DELETE FROM user_home_section_states WHERE user_id = ? AND section_key = ?",
        [user.id, section]
      );
    }
  } else {
    const normalized = normalizeCollapsedSections(parsed.data.collapsedSections);
    await db.batch([
      {
        sql: "DELETE FROM user_home_section_states WHERE user_id = ?",
        args: [user.id],
      },
      ...HOME_SECTION_KEYS.filter((key) => normalized[key]).map((key) => ({
        sql: `INSERT INTO user_home_section_states (user_id, section_key, is_collapsed, updated_at)
              VALUES (?, ?, 1, ?)`,
        args: [user.id, key, now],
      })),
    ]);
  }

  const rows = await db.queryAll<{ section_key: string }>(
    "SELECT section_key FROM user_home_section_states WHERE user_id = ? AND is_collapsed = 1",
    [user.id]
  );
  const collapsedSections = normalizeCollapsedSections(
    Object.fromEntries(rows.map((r) => [r.section_key, true]))
  );

  return NextResponse.json({ ok: true, collapsedSections });
}

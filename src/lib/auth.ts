import crypto from "crypto";
import { cookies } from "next/headers";
import { getDb, toPlain } from "@/lib/db";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import type {
  Attachment,
  Expense,
  ExpenseSplit,
  FundContribution,
  ItineraryItem,
  Profile,
  SavedPlace,
  SystemRole,
  Trip,
  TripDay,
  TripMember,
  TripRole,
  TripWorkspaceData,
} from "@/types/database";

export const SESSION_COOKIE_NAME = "td_session";
const SESSION_TTL_DAYS = 14;

interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  system_role: string;
  is_active: number;
  avatar_url: string | null;
  created_at: string;
}

export function mapUserRow(row: DbUserRow): Profile {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    system_role: row.system_role as SystemRole,
    is_active: Boolean(row.is_active),
    avatar_url: row.avatar_url,
    created_at: row.created_at,
  };
}

function shouldUseSecureCookie(): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.VERCEL === "1") return true;
  return Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://"));
}

export async function createSessionForUser(userId: string): Promise<void> {
  const db = await getDb();
  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );
  const nowIso = new Date().toISOString();

  // Dọn các session đã hết hạn và tạo session mới trong 1 batch
  await db.batch([
    {
      sql: "DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?",
      args: [userId, nowIso],
    },
    {
      sql: `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: [
        crypto.randomUUID(),
        userId,
        tokenHash,
        expiresAt.toISOString(),
        nowIso,
      ],
    },
  ]);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const db = await getDb();
    await db.execute("DELETE FROM sessions WHERE token_hash = ?", [
      hashToken(rawToken),
    ]);
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentUser(): Promise<Profile | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const db = await getDb();
  const nowIso = new Date().toISOString();
  const row = await db.queryOne<DbUserRow>(
    `SELECT u.id, u.username, u.display_name, u.system_role, u.is_active, u.avatar_url, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.expires_at > ?
       AND u.is_active = 1
     LIMIT 1`,
    [hashToken(rawToken), nowIso]
  );

  if (!row) return null;
  return mapUserRow(row);
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Chưa đăng nhập", status: 401 as const, user: null };
  }
  if (user.system_role !== "admin") {
    return {
      error: "Chỉ tài khoản Normal Dog mới có quyền thực hiện thao tác này",
      status: 403 as const,
      user,
    };
  }
  return { error: null, status: 200 as const, user };
}

/**
 * Kiểm tra quyền truy cập theo từng Project du lịch:
 * - Nếu tài khoản (kể cả Admin hay User thường) có trong `trip_members`: áp dụng ĐÚNG vai trò `owner` / `editor` / `viewer` trong Project đó.
 * - Nếu chưa nằm trong `trip_members`:
 *   + Admin hệ thống vẫn có quyền XEM (`viewer`) tất cả Project.
 *   + User thường không được truy cập Project chưa tham gia.
 */
export async function requireTripRole(
  tripId: string,
  allowedRoles: TripRole[] = ["owner", "editor", "viewer"]
) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: "Chưa đăng nhập",
      status: 401 as const,
      user: null,
      role: null,
    };
  }

  const db = await getDb();
  const tripExists = await db.queryOne<{ id: string }>(
    "SELECT id FROM trips WHERE id = ?",
    [tripId]
  );

  if (!tripExists) {
    return {
      error: "Không tìm thấy Dự án du lịch",
      status: 404 as const,
      user,
      role: null,
    };
  }

  const membership = await db.queryOne<{ role: string }>(
    "SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ? LIMIT 1",
    [tripId, user.id]
  );

  if (membership) {
    const role = membership.role as TripRole;
    if (!allowedRoles.includes(role)) {
      return {
        error:
          role === "viewer"
            ? "Bạn chỉ có quyền xem trong Dự án này"
            : "Chỉ Chủ dự án mới có quyền thực hiện thao tác này",
        status: 403 as const,
        user,
        role,
      };
    }
    return { error: null, status: 200 as const, user, role };
  }

  if (user.system_role === "admin") {
    const viewOnlyRole: TripRole = "viewer";
    if (!allowedRoles.includes(viewOnlyRole)) {
      return {
        error:
          "Bạn chưa tham gia Dự án này nên chỉ có quyền xem (Chủ dự án cần thêm bạn vào nhóm để chỉnh sửa)",
        status: 403 as const,
        user,
        role: viewOnlyRole,
      };
    }
    return { error: null, status: 200 as const, user, role: viewOnlyRole };
  }

  return {
    error: "Tài khoản của bạn chưa được cấp quyền truy cập Dự án này",
    status: 403 as const,
    user,
    role: null,
  };
}

export async function loadTripWorkspaceData(
  tripId: string,
  user: Profile,
  myRole: TripRole
): Promise<TripWorkspaceData | null> {
  const db = await getDb();

  const trip = await db.queryOne<Trip>("SELECT * FROM trips WHERE id = ?", [
    tripId,
  ]);
  if (!trip) return null;

  // Tải song song toàn bộ bảng con của Project để tối ưu độ trễ khi nối Turso từ xa
  const [
    memberRows,
    days,
    rawItems,
    places,
    rawExpenses,
    rawSplits,
    rawContributions,
    attachments,
  ] = await Promise.all([
    db.queryAll<{
      trip_id: string;
      user_id: string;
      role: string;
      joined_at: string;
      username: string;
      display_name: string;
      system_role: string;
      is_active: number;
      avatar_url: string | null;
    }>(
      `SELECT tm.trip_id, tm.user_id, tm.role, tm.joined_at,
              u.username, u.display_name, u.system_role, u.is_active, u.avatar_url
       FROM trip_members tm
       JOIN users u ON u.id = tm.user_id
       WHERE tm.trip_id = ?
       ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.joined_at ASC`,
      [tripId]
    ),
    db.queryAll<TripDay>(
      "SELECT * FROM trip_days WHERE trip_id = ? ORDER BY day_index ASC",
      [tripId]
    ),
    db.queryAll<Record<string, unknown>>(
      `SELECT item.* FROM itinerary_items item
       JOIN trip_days day ON day.id = item.day_id
       WHERE item.trip_id = ?
       ORDER BY day.day_index,
                CASE WHEN day.custom_item_order = 0 THEN NULLIF(item.start_time, '') IS NULL END,
                CASE WHEN day.custom_item_order = 0 THEN item.start_time END,
                item.sort_order, item.rowid`,
      [tripId]
    ),
    db.queryAll<SavedPlace>(
      "SELECT * FROM saved_places WHERE trip_id = ? ORDER BY created_at DESC",
      [tripId]
    ),
    db.queryAll<Expense>(
      "SELECT * FROM expenses WHERE trip_id = ? ORDER BY spent_at DESC",
      [tripId]
    ),
    db.queryAll<{
      expense_id: string;
      user_id: string;
      share_vnd: number;
      is_settled: number;
    }>(
      `SELECT es.expense_id, es.user_id, es.share_vnd, es.is_settled
       FROM expense_splits es
       JOIN expenses e ON e.id = es.expense_id
       WHERE e.trip_id = ?`,
      [tripId]
    ),
    db.queryAll<FundContribution>(
      "SELECT * FROM fund_contributions WHERE trip_id = ? ORDER BY contributed_at DESC, created_at DESC",
      [tripId]
    ),
    db.queryAll<Attachment>(
      "SELECT * FROM attachments WHERE trip_id = ? ORDER BY created_at DESC",
      [tripId]
    ),
  ]);

  const members: TripMember[] = memberRows.map((r) => ({
    trip_id: r.trip_id,
    user_id: r.user_id,
    role: r.role as TripRole,
    joined_at: r.joined_at,
    profile: {
      id: r.user_id,
      username: r.username,
      display_name: r.display_name,
      system_role: r.system_role as SystemRole,
      is_active: Boolean(r.is_active),
      avatar_url: r.avatar_url,
    },
  }));

  const items: ItineraryItem[] = rawItems.map((row) => ({
    ...(row as unknown as ItineraryItem),
    pre_book: Boolean(row.pre_book),
    estimated_cost_vnd: Number(row.estimated_cost_vnd ?? 0),
    sort_order: Number(row.sort_order ?? 0),
  }));

  const splitsByExp = new Map<string, ExpenseSplit[]>();
  for (const s of rawSplits) {
    const arr = splitsByExp.get(s.expense_id) ?? [];
    arr.push({
      expense_id: s.expense_id,
      user_id: s.user_id,
      share_vnd: Number(s.share_vnd),
      is_settled: Boolean(s.is_settled),
    });
    splitsByExp.set(s.expense_id, arr);
  }

  const expenses: Expense[] = rawExpenses.map((e) => ({
    ...e,
    payment_source: e.payment_source === "personal" ? "personal" : "fund",
    amount_vnd: Number(e.amount_vnd),
    splits: splitsByExp.get(e.id) ?? [],
  }));

  const fundContributions: FundContribution[] = rawContributions.map((c) => ({
    ...c,
    amount_vnd: Number(c.amount_vnd),
  }));

  return toPlain({
    trip: {
      ...trip,
      budget_vnd: Number(trip.budget_vnd ?? 0),
      sync_version: Number(trip.sync_version ?? 1),
    },
    myRole,
    mySystemRole: user.system_role,
    currentUserId: user.id,
    members,
    days,
    items,
    places,
    expenses,
    fundContributions,
    attachments,
  });
}

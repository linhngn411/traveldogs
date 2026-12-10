import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import {
  AdminUsersClient,
  type AdminTripSummary,
  type AdminUserRow,
} from "@/components/admin/admin-users-client";
import type { TripRole } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/admin");
  }
  if (user.system_role !== "admin") {
    redirect("/");
  }

  const db = await getDb();
  const [users, memberships, trips] = await Promise.all([
    db.queryAll<{
      id: string;
      username: string;
      display_name: string;
      avatar_url: string | null;
      system_role: "admin" | "user";
      is_active: number;
      created_at: string;
    }>(
      `SELECT id, username, display_name, avatar_url, system_role, is_active, created_at
       FROM users
       ORDER BY CASE WHEN system_role = 'admin' THEN 0 ELSE 1 END, created_at DESC`
    ),
    db.queryAll<{
      user_id: string;
      trip_id: string;
      role: TripRole;
      trip_name: string;
      trip_emoji: string;
    }>(
      `SELECT tm.user_id, tm.trip_id, tm.role, t.name as trip_name, t.emoji as trip_emoji
       FROM trip_members tm
       JOIN trips t ON t.id = tm.trip_id
       ORDER BY t.created_at DESC`
    ),
    db.queryAll<AdminTripSummary>(
      `SELECT id, name, emoji, start_date, end_date
       FROM trips
       ORDER BY created_at DESC`
    ),
  ]);

  const memByUser = new Map<string, AdminUserRow["projects"]>();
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

  const initialUsers: AdminUserRow[] = users.map((u) => ({
    ...u,
    is_active: Boolean(u.is_active),
    projects: memByUser.get(u.id) ?? [],
  }));

  return (
    <AdminUsersClient
      currentUserId={user.id}
      initialUsers={toPlain(initialUsers)}
      initialTrips={toPlain(trips)}
    />
  );
}

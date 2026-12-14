import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { TripsHomeClient } from "@/components/trip/trips-home-client";
import {
  getVietnamIsoDate,
  normalizeCollapsedSections,
} from "@/lib/trip-status";
import type { ActivityType, Trip, TripDay, TripRole } from "@/types/database";

interface HomeScheduleItem {
  id: string;
  trip_id: string;
  day_id: string;
  title: string;
  type: ActivityType;
  start_time: string | null;
  sort_order: number;
  place_name: string | null;
}

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const db = await getDb();
  let trips: Array<{
    role: TripRole;
    joined_at: string;
    pinned_at: string | null;
    trip: Trip;
    members: Array<{
      id: string;
      display_name: string;
      username: string;
      avatar_url: string | null;
    }>;
    schedule_days: TripDay[];
    schedule_items: HomeScheduleItem[];
  }> = [];

  const pinnedRows = await db.queryAll<{ trip_id: string; pinned_at: string }>(
    "SELECT trip_id, pinned_at FROM user_pinned_trips WHERE user_id = ?",
    [user.id]
  );
  const pinnedByTripId = new Map<string, string>(
    pinnedRows.map((r) => [r.trip_id, r.pinned_at])
  );

  const collapsedRows = await db.queryAll<{ section_key: string }>(
    "SELECT section_key FROM user_home_section_states WHERE user_id = ? AND is_collapsed = 1",
    [user.id]
  );
  const initialCollapsedSections = normalizeCollapsedSections(
    Object.fromEntries(collapsedRows.map((r) => [r.section_key, true]))
  );

  const memberRows = await db.queryAll<{
    trip_id: string;
    id: string;
    display_name: string;
    username: string;
    avatar_url: string | null;
  }>(
    `SELECT tm.trip_id, u.id, u.display_name, u.username, u.avatar_url
     FROM trip_members tm
     JOIN users u ON u.id = tm.user_id
     ORDER BY tm.joined_at ASC`
  );

  const membersByTripId = new Map<
    string,
    Array<{
      id: string;
      display_name: string;
      username: string;
      avatar_url: string | null;
    }>
  >();
  for (const row of memberRows) {
    const list = membersByTripId.get(row.trip_id) ?? [];
    list.push({
      id: row.id,
      display_name: row.display_name,
      username: row.username,
      avatar_url: row.avatar_url ?? null,
    });
    membersByTripId.set(row.trip_id, list);
  }

  const dayRows = await db.queryAll<TripDay>(
    `SELECT id, trip_id, day_index, label, date
     FROM trip_days
     WHERE date IS NOT NULL
     ORDER BY day_index ASC`
  );
  const daysByTripId = new Map<string, TripDay[]>();
  for (const d of dayRows) {
    const list = daysByTripId.get(d.trip_id) ?? [];
    list.push({
      id: d.id,
      trip_id: d.trip_id,
      day_index: Number(d.day_index ?? 0),
      label: d.label,
      date: d.date,
    });
    daysByTripId.set(d.trip_id, list);
  }

  const itemRows = await db.queryAll<HomeScheduleItem>(
    `SELECT i.id, i.trip_id, i.day_id, i.title, i.type, i.start_time, i.sort_order,
            p.name as place_name
     FROM itinerary_items i
     LEFT JOIN saved_places p ON p.id = i.place_id
     ORDER BY i.sort_order ASC`
  );
  const itemsByTripId = new Map<string, HomeScheduleItem[]>();
  for (const it of itemRows) {
    const list = itemsByTripId.get(it.trip_id) ?? [];
    list.push({
      id: it.id,
      trip_id: it.trip_id,
      day_id: it.day_id,
      title: it.title,
      type: it.type,
      start_time: it.start_time ?? null,
      sort_order: Number(it.sort_order ?? 0),
      place_name: it.place_name ?? null,
    });
    itemsByTripId.set(it.trip_id, list);
  }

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

    trips = rows.map((r) => ({
      role: (r.member_role ?? "viewer") as TripRole,
      joined_at: r.joined_at ?? r.created_at,
      pinned_at: pinnedByTripId.get(r.id) ?? null,
      members: membersByTripId.get(r.id) ?? [],
      schedule_days: daysByTripId.get(r.id) ?? [],
      schedule_items: itemsByTripId.get(r.id) ?? [],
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
    }));
  } else {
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

    trips = rows.map((r) => ({
      role: r.role,
      joined_at: r.joined_at,
      pinned_at: pinnedByTripId.get(r.id) ?? null,
      members: membersByTripId.get(r.id) ?? [],
      schedule_days: daysByTripId.get(r.id) ?? [],
      schedule_items: itemsByTripId.get(r.id) ?? [],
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
    }));
  }

  return (
    <TripsHomeClient
      profile={toPlain(user)}
      initialTrips={toPlain(trips)}
      initialCollapsedSections={initialCollapsedSections}
      serverTodayIso={getVietnamIsoDate()}
    />
  );
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { TripsHomeClient } from "@/components/trip/trips-home-client";
import type { Trip, TripRole } from "@/types/database";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const db = getDb();
  let trips: Array<{
    role: TripRole;
    joined_at: string;
    trip: Trip;
    members: Array<{
      id: string;
      display_name: string;
      username: string;
      avatar_url: string | null;
    }>;
  }> = [];

  const memberRows = db
    .prepare(
      `SELECT tm.trip_id, u.id, u.display_name, u.username, u.avatar_url
       FROM trip_members tm
       JOIN users u ON u.id = tm.user_id
       ORDER BY tm.joined_at ASC`
    )
    .all() as Array<{
    trip_id: string;
    id: string;
    display_name: string;
    username: string;
    avatar_url: string | null;
  }>;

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

  if (user.system_role === "admin") {
    const rows = db
      .prepare("SELECT * FROM trips ORDER BY created_at DESC")
      .all() as unknown as Trip[];

    trips = rows.map((trip) => ({
      role: "owner" as TripRole,
      joined_at: trip.created_at,
      members: membersByTripId.get(trip.id) ?? [],
      trip: {
        ...trip,
        thumbnail: trip.thumbnail ?? null,
        budget_vnd: Number(trip.budget_vnd ?? 0),
      },
    }));
  } else {
    const rows = db
      .prepare(
        `SELECT tm.role, tm.joined_at,
                t.id, t.name, t.emoji, t.thumbnail, t.description, t.start_date, t.end_date,
                t.budget_vnd, t.created_by, t.created_at, t.updated_at
         FROM trip_members tm
         JOIN trips t ON t.id = tm.trip_id
         WHERE tm.user_id = ?
         ORDER BY tm.joined_at DESC`
      )
      .all(user.id) as unknown as Array<Trip & { role: TripRole; joined_at: string }>;

    trips = rows.map((r) => ({
      role: r.role,
      joined_at: r.joined_at,
      members: membersByTripId.get(r.id) ?? [],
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

  return <TripsHomeClient profile={toPlain(user)} initialTrips={toPlain(trips)} />;
}

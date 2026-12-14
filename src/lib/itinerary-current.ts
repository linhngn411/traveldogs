import type { ItineraryItem, TripDay } from "@/types/database";

export interface OngoingActivityMatch {
  day: TripDay | null;
  item: ItineraryItem | null;
}

function getLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalTime24(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function parseTimeToMinutes(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

/**
 * Tìm ngày hôm nay và hoạt động đang diễn ra tại thời điểm `now`:
 * - Khớp `day.date === YYYY-MM-DD` (theo giờ thiết bị).
 * - Trong các hoạt động của ngày hôm nay, chọn hoạt động muộn nhất có `start_time <= giờ hiện tại`.
 *   VD: 08:00 (A), 09:00 (B), lúc 08:49 -> trả về A (08:00).
 * - Nếu chưa đến giờ hoạt động đầu tiên trong ngày -> trả `{ day, item: null }`.
 * - Nếu hôm nay không nằm trong lịch trình -> trả `{ day: null, item: null }`.
 */
export function findOngoingItineraryItem(
  days: TripDay[],
  items: ItineraryItem[],
  now: Date = new Date()
): OngoingActivityMatch {
  const todayIso = getLocalIsoDate(now);
  const todayDay = days.find((d) => d.date?.slice(0, 10) === todayIso) ?? null;
  if (!todayDay) {
    return { day: null, item: null };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const dayItems = items
    .filter((it) => it.day_id === todayDay.id)
    .map((it) => ({
      item: it,
      minutes: parseTimeToMinutes(it.start_time),
    }))
    .filter(
      (entry): entry is { item: ItineraryItem; minutes: number } =>
        entry.minutes !== null
    )
    .sort((a, b) => {
      if (a.minutes !== b.minutes) return a.minutes - b.minutes;
      return a.item.sort_order - b.item.sort_order;
    });

  let ongoing: ItineraryItem | null = null;
  for (const entry of dayItems) {
    if (entry.minutes <= nowMinutes) {
      ongoing = entry.item;
    } else {
      break;
    }
  }

  return { day: todayDay, item: ongoing };
}

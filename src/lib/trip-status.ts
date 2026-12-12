import type { Trip } from "@/types/database";

export type TripLifecycleStatus = "ongoing" | "upcoming" | "completed";

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

/**
 * Lấy ngày hiện tại theo múi giờ local dạng "YYYY-MM-DD".
 */
export function getLocalIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Lấy ngày hiện tại theo múi giờ Việt Nam dạng "YYYY-MM-DD" (dùng cho SSR nhất quán).
 */
export function getVietnamIsoDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Phân loại Dự án theo ngày đi / ngày về so với ngày hiện tại ("YYYY-MM-DD"):
 * - `ongoing`: đang trong khoảng start_date .. end_date
 * - `upcoming`: start_date ở tương lai, hoặc chưa chọn ngày đi/về
 * - `completed`: đã qua end_date (hoặc qua start_date nếu chỉ có 1 ngày)
 */
export function classifyTripStatus(
  trip: Pick<Trip, "start_date" | "end_date">,
  todayIso: string = getLocalIsoDate()
): TripLifecycleStatus {
  const start = trip.start_date?.trim() || null;
  const end = trip.end_date?.trim() || null;

  if (start && end) {
    const minDate = start <= end ? start : end;
    const maxDate = start <= end ? end : start;
    if (todayIso < minDate) return "upcoming";
    if (todayIso > maxDate) return "completed";
    return "ongoing";
  }

  if (start) {
    if (todayIso < start) return "upcoming";
    if (todayIso === start) return "ongoing";
    return "completed";
  }

  if (end) {
    if (todayIso <= end) return "ongoing";
    return "completed";
  }

  return "upcoming";
}

/**
 * Tính số ngày / giờ / phút / giây còn lại tới 00:00:00 của ngày khởi hành `startDate`.
 * Trả về `null` nếu thiếu ngày hoặc đã tới/qua thời điểm khởi hành.
 */
export function getTripCountdownParts(
  startDate: string | null | undefined,
  nowMs: number
): CountdownParts | null {
  const trimmed = startDate?.trim();
  if (!trimmed) return null;

  const target = new Date(`${trimmed}T00:00:00`).getTime();
  if (!Number.isFinite(target) || target <= nowMs) {
    return null;
  }

  const totalSeconds = Math.floor((target - nowMs) / 1000);
  if (totalSeconds <= 0) return null;

  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds, totalSeconds };
}

export type TripHomeSectionKey = "pinned" | TripLifecycleStatus;

export const HOME_SECTION_KEYS: readonly TripHomeSectionKey[] = [
  "pinned",
  "ongoing",
  "upcoming",
  "completed",
];

/**
 * Chuẩn hóa map trạng thái thu gọn các nhóm Dự án trên Trang chủ,
 * chỉ giữ các key hợp lệ có giá trị `true`.
 */
export function normalizeCollapsedSections(
  input: unknown
): Partial<Record<TripHomeSectionKey, boolean>> {
  if (!input || typeof input !== "object") return {};
  const record = input as Record<string, unknown>;
  const result: Partial<Record<TripHomeSectionKey, boolean>> = {};
  for (const key of HOME_SECTION_KEYS) {
    if (record[key] === true) {
      result[key] = true;
    }
  }
  return result;
}

/**
 * Chia danh sách Dự án vào các nhóm:
 * - `pinned`: Dự án được người dùng ghim lên đầu trang (sắp theo thời điểm ghim mới nhất)
 * - `ongoing` / `upcoming` / `completed`: các Dự án còn lại theo ngày đi/về
 */
export function groupAndSortTrips<
  T extends {
    trip: Pick<Trip, "start_date" | "end_date" | "created_at">;
    pinned_at?: string | null;
  },
>(
  items: T[],
  todayIso: string = getLocalIsoDate()
): Record<TripHomeSectionKey, T[]> {
  const grouped: Record<TripHomeSectionKey, T[]> = {
    pinned: [],
    ongoing: [],
    upcoming: [],
    completed: [],
  };

  for (const item of items) {
    if (item.pinned_at) {
      grouped.pinned.push(item);
      continue;
    }
    const status = classifyTripStatus(item.trip, todayIso);
    grouped[status].push(item);
  }

  grouped.pinned.sort((a, b) => {
    const aPin = a.pinned_at || "";
    const bPin = b.pinned_at || "";
    if (aPin !== bPin) return bPin.localeCompare(aPin);
    return b.trip.created_at.localeCompare(a.trip.created_at);
  });

  grouped.ongoing.sort((a, b) => {
    const aKey = a.trip.end_date || a.trip.start_date || "9999-12-31";
    const bKey = b.trip.end_date || b.trip.start_date || "9999-12-31";
    if (aKey !== bKey) return aKey.localeCompare(bKey);
    return b.trip.created_at.localeCompare(a.trip.created_at);
  });

  grouped.upcoming.sort((a, b) => {
    const aStart = a.trip.start_date?.trim() || "";
    const bStart = b.trip.start_date?.trim() || "";
    if (aStart && bStart) {
      if (aStart !== bStart) return aStart.localeCompare(bStart);
      return b.trip.created_at.localeCompare(a.trip.created_at);
    }
    if (aStart && !bStart) return -1;
    if (!aStart && bStart) return 1;
    return b.trip.created_at.localeCompare(a.trip.created_at);
  });

  grouped.completed.sort((a, b) => {
    const aKey = a.trip.end_date || a.trip.start_date || "";
    const bKey = b.trip.end_date || b.trip.start_date || "";
    if (aKey !== bKey) return bKey.localeCompare(aKey);
    return b.trip.created_at.localeCompare(a.trip.created_at);
  });

  return grouped;
}

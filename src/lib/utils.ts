import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ActivityType, ExpenseCategory, PlaceCategory } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumberWithCommas(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat("en-US").format(safe);
}

export function parseVndInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? Math.min(parsed, 10_000_000_000) : 0;
}

export function formatVnd(amount: number): string {
  return `${formatNumberWithCommas(amount)}đ`;
}

export function formatShortVnd(amount: number): string {
  return formatVnd(amount);
}

export function formatDateRange(start: string | null, end: string | null): string {
  if (!start && !end) return "Chưa chọn ngày";
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };
  if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`;
  return fmt(start ?? end ?? "");
}

/**
 * Chuẩn hóa chuỗi giờ về định dạng 24h "HH:mm" (00:00 – 23:59).
 * Hỗ trợ cả "HH:mm", "H:m", "HHmm" và cả chuỗi AM/PM nếu lỡ dán từ nguồn ngoài.
 */
export function normalizeTime24(raw: string | null | undefined): string {
  if (!raw) return "";
  const text = raw.trim();
  if (!text) return "";

  const amPmMatch = text.match(/^(\d{1,2}):(\d{1,2})\s*(am|pm|sa|ch)$/i);
  if (amPmMatch) {
    let h = Number.parseInt(amPmMatch[1], 10);
    const m = Number.parseInt(amPmMatch[2], 10);
    const period = amPmMatch[3].toLowerCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return "";
    const isPm = period === "pm" || period === "ch";
    if (isPm && h < 12) h += 12;
    if (!isPm && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  const colonMatch = text.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
  if (colonMatch) {
    const h = Number.parseInt(colonMatch[1], 10);
    const m = Number.parseInt(colonMatch[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return "";
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  const compactMatch = text.match(/^(\d{2})(\d{2})$/);
  if (compactMatch) {
    const h = Number.parseInt(compactMatch[1], 10);
    const m = Number.parseInt(compactMatch[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return "";
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  return "";
}

/**
 * Hiển thị giờ theo định dạng 24h ("HH:mm"), không bao giờ dùng AM/PM.
 */
export function formatTime24(
  raw: string | null | undefined,
  fallback = "--:--"
): string {
  const normalized = normalizeTime24(raw);
  return normalized || fallback;
}

/**
 * Hiển thị giờ phút 24h + ngày/tháng ("HH:mm DD/MM"), không phụ thuộc locale AM/PM của trình duyệt.
 */
export function formatDateTime24(dateInput: Date | string | number): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${hh}:${mm} ${dd}/${mo}`;
}

export function buildGoogleMapsDirectionUrl(
  lat: number,
  lng: number,
  googlePlaceId?: string | null
): string {
  const params = new URLSearchParams({
    api: "1",
    destination: `${lat},${lng}`,
  });
  if (googlePlaceId) {
    params.set("destination_place_id", googlePlaceId);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Bảng màu danh mục Cắm Trại Bên Hồ Pixel Art (đồng bộ Gỗ Ấm, Rừng Thông, Mặt Hồ & Cát Sổ Tay).
 */
export const CATEGORY_META: Record<
  ActivityType | ExpenseCategory | PlaceCategory,
  { label: string; badgeClass: string }
> = {
  food: {
    label: "Ăn uống",
    badgeClass: "bg-[#f5ebe0] text-[#6b442a] border-[#d9c4ad]",
  },
  coffee: {
    label: "Cà phê",
    badgeClass: "bg-[#f5ebe0] text-[#6b442a] border-[#d9c4ad]",
  },
  photo: {
    label: "Check-in",
    badgeClass: "bg-[#e7f1ea] text-[#233d32] border-[#bfd6c6]",
  },
  travel: {
    label: "Di chuyển",
    badgeClass: "bg-[#e5f0f4] text-[#2f5d73] border-[#bdd5df]",
  },
  hotel: {
    label: "Lưu trú",
    badgeClass: "bg-[#e7f1ea] text-[#233d32] border-[#bfd6c6]",
  },
  shop: {
    label: "Mua sắm",
    badgeClass: "bg-[#efe7d6] text-[#554b41] border-[#d7cab2]",
  },
  night: {
    label: "Buổi tối",
    badgeClass: "bg-[#e5f0f4] text-[#2f5d73] border-[#bdd5df]",
  },
  sleep: {
    label: "Nghỉ ngơi",
    badgeClass: "bg-[#efe7d6] text-[#554b41] border-[#d7cab2]",
  },
  ticket: {
    label: "Vé tham quan",
    badgeClass: "bg-[#fbf0ea] text-[#9e3f20] border-[#e7c4b4]",
  },
  other: {
    label: "Khác",
    badgeClass: "bg-[#efe7d6] text-[#554b41] border-[#d7cab2]",
  },
};

export function inferPlaceCategory(googleTypes: string[] = []): PlaceCategory {
  const joined = googleTypes.join(" ").toLowerCase();
  if (joined.includes("cafe") || joined.includes("coffee")) return "coffee";
  if (
    joined.includes("restaurant") ||
    joined.includes("food") ||
    joined.includes("bakery") ||
    joined.includes("meal")
  ) {
    return "food";
  }
  if (joined.includes("lodging") || joined.includes("hotel") || joined.includes("resort")) {
    return "hotel";
  }
  if (joined.includes("bar") || joined.includes("night_club")) return "night";
  if (joined.includes("store") || joined.includes("shopping") || joined.includes("market")) {
    return "shop";
  }
  if (
    joined.includes("bus_station") ||
    joined.includes("airport") ||
    joined.includes("train_station") ||
    joined.includes("transit")
  ) {
    return "travel";
  }
  if (
    joined.includes("tourist_attraction") ||
    joined.includes("park") ||
    joined.includes("museum") ||
    joined.includes("viewpoint")
  ) {
    return "photo";
  }
  return "other";
}

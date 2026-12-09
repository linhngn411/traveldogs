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

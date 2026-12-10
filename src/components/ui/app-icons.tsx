"use client";

import type * as React from "react";
import {
  Anchor,
  Bed,
  Cake,
  Camera,
  Car,
  Card,
  Coffee,
  Compass,
  Fire,
  Fish,
  HotelBed,
  MapPin,
  Moon,
  Ship,
  ShoppingBag,
  Suitcase,
  Sun,
  Tent,
  TreePine,
} from "pixelarticons/react";
import type { ActivityType, ExpenseCategory, PlaceCategory } from "@/types/database";

export type CategoryKey = ActivityType | ExpenseCategory | PlaceCategory;

export type PixelIconComponent = (
  props: React.SVGProps<SVGSVGElement>
) => React.JSX.Element;

export type TripIconKey =
  | "tent"
  | "trees"
  | "fire"
  | "waves"
  | "anchor"
  | "utensils"
  | "plane"
  | "compass"
  | "camera"
  | "luggage";

export const TRIP_ICON_CHOICES: Array<{
  key: TripIconKey;
  label: string;
  Icon: PixelIconComponent;
}> = [
  { key: "tent", label: "Cắm trại bên hồ", Icon: Tent },
  { key: "trees", label: "Rừng thông", Icon: TreePine },
  { key: "fire", label: "Lửa trại", Icon: Fire },
  { key: "waves", label: "Câu cá / Hồ", Icon: Fish },
  { key: "anchor", label: "Bến thuyền", Icon: Anchor },
  { key: "plane", label: "Du ngoạn thuyền", Icon: Ship },
  { key: "utensils", label: "BBQ & Ẩm thực", Icon: Cake },
  { key: "compass", label: "Thám hiểm", Icon: Compass },
  { key: "camera", label: "Săn ảnh", Icon: Camera },
  { key: "luggage", label: "Hành trang", Icon: Suitcase },
];

const TRIP_ICON_MAP: Record<string, PixelIconComponent> = {
  tent: Tent,
  trees: TreePine,
  fire: Fire,
  mountain: Sun,
  waves: Fish,
  anchor: Anchor,
  utensils: Cake,
  plane: Ship,
  bike: Car,
  compass: Compass,
  camera: Camera,
  luggage: Suitcase,
  // Tương thích ngược với dữ liệu cũ trong SQLite
  "🌿": TreePine,
  "⛰️": Sun,
  "🏖️": Anchor,
  "🍜": Cake,
  "✈️": Ship,
  "🏕️": Tent,
  "🛵": Car,
  "🇯🇵": Compass,
  "🇰🇷": Camera,
  "🇹🇭": Suitcase,
};

const CATEGORY_ICON_MAP: Record<CategoryKey, PixelIconComponent> = {
  food: Cake,
  coffee: Coffee,
  photo: Camera,
  travel: Car,
  hotel: HotelBed,
  shop: ShoppingBag,
  night: Moon,
  sleep: Bed,
  ticket: Card,
  other: MapPin,
};

/**
 * Icon Pixel Art (24×24 pixelarticons) kế thừa màu qua `currentColor` — đổi màu mượt theo hệ màu cắm trại ven hồ.
 */
export function TripIcon({
  icon,
  className = "h-5 w-5",
}: {
  icon?: string | null;
  className?: string;
}) {
  const Icon = (icon && TRIP_ICON_MAP[icon]) || Tent;
  return <Icon className={className} aria-hidden="true" />;
}

export function CategoryIcon({
  category,
  className = "h-3.5 w-3.5",
}: {
  category: CategoryKey;
  className?: string;
}) {
  const Icon = CATEGORY_ICON_MAP[category] || MapPin;
  return <Icon className={className} aria-hidden="true" />;
}

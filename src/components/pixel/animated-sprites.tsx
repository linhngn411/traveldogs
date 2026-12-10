"use client";

import { cn } from "@/lib/utils";

/** Đồng xu vàng pixel xoay 8 khung hình */
export function PixelCoin({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("pixel-coin-8f inline-block shrink-0", className)}
    />
  );
}

/** Hiệu ứng lấp lánh vàng pixel 4 khung hình */
export function PixelSparkle({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("pixel-sparkle-4f inline-block shrink-0", className)}
    />
  );
}

/** Rương kho báu pixel đóng mở 6 khung hình */
export function PixelChest({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("pixel-chest-6f inline-block shrink-0", className)}
    />
  );
}

/** Bướm pixel vỗ cánh 3 khung hình */
export function PixelButterfly({
  className = "h-5 w-5",
  side = false,
}: {
  className?: string;
  side?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        side ? "pixel-butterfly-right-3f" : "pixel-butterfly-3f",
        "inline-block shrink-0",
        className
      )}
    />
  );
}

/** Chim pixel vỗ cánh bay (GIF 7 frame thật) */
export function PixelBird({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <img
      src="/assets/pixel/curated/anim/bird-fly.gif"
      alt=""
      aria-hidden="true"
      className={cn("pixelated inline-block shrink-0 select-none", className)}
    />
  );
}

/** Nhân vật cắm trại RPG 6 khung hình */
export function PixelCamper({
  variant = "idle1",
  className = "h-7 w-7",
}: {
  variant?: "idle1" | "idle2" | "walk";
  className?: string;
}) {
  const cls =
    variant === "walk"
      ? "pixel-camper-walk-6f"
      : variant === "idle2"
        ? "pixel-camper2-idle-6f"
        : "pixel-camper-idle-6f";
  return <span aria-hidden="true" className={cn(cls, "inline-block shrink-0", className)} />;
}

/** Chú chó / sói pixel chạy 5 khung hình */
export function PixelDogRunner({
  variant = "dog",
  className = "h-7 w-14",
}: {
  variant?: "dog" | "wolf" | "cat";
  className?: string;
}) {
  const cls =
    variant === "wolf"
      ? "pixel-wolf-run-5f"
      : variant === "cat"
        ? "pixel-cat-run-5f"
        : "pixel-dog-walk-5f";
  return <span aria-hidden="true" className={cn(cls, "inline-block shrink-0", className)} />;
}

const THUMB_SCENES = [
  {
    bg: "/assets/pixel/curated/scene-mountain-lake.png",
    pos: "center 64%",
    mood: "day",
  },
  {
    bg: "/assets/pixel/curated/scene-golden-forest.png",
    pos: "center bottom",
    mood: "forest",
  },
  {
    bg: "/assets/pixel/curated/scene-mountain-dusk.png",
    pos: "center 55%",
    mood: "dusk",
  },
  {
    bg: "/assets/pixel/curated/scene-sunny-lake.png",
    pos: "center 55%",
    mood: "water",
  },
  {
    bg: "/assets/pixel/curated/scene-night-lake.png",
    pos: "center 48%",
    mood: "night",
  },
  {
    bg: "/assets/pixel/curated/scene-winter-camp.png",
    pos: "center 65%",
    mood: "winter",
  },
] as const;

function pickThumbScene(icon?: string | null, index = 0) {
  switch (icon) {
    case "tent":
    case "🏕️":
      return THUMB_SCENES[0];
    case "trees":
    case "🌿":
      return THUMB_SCENES[1];
    case "fire":
      return THUMB_SCENES[2];
    case "waves":
    case "anchor":
    case "plane":
    case "🏖️":
    case "✈️":
      return THUMB_SCENES[3];
    case "camera":
    case "compass":
      return THUMB_SCENES[4];
    case "mountain":
    case "⛰️":
      return THUMB_SCENES[5];
    default:
      return THUMB_SCENES[index % THUMB_SCENES.length];
  }
}

/**
 * Thumbnail Pixel Art động thu nhỏ cho mỗi thẻ Project du lịch trên Trang chủ:
 * Ghép nền pixel theo chủ đề chuyến đi + lửa trại cháy 5 frame, lều, bướm bay, chim bay, thuyền dập dềnh & thú pixel.
 */
export function TripPixelThumbnail({
  icon,
  index = 0,
  className,
}: {
  icon?: string | null;
  index?: number;
  className?: string;
}) {
  const scene = pickThumbScene(icon, index);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative h-28 w-full overflow-hidden border-b-2 border-[#241d18] bg-[#1c3240] select-none",
        className
      )}
    >
      <img
        src={scene.bg}
        alt=""
        style={{ objectPosition: scene.pos }}
        className="h-full w-full object-cover pixelated transition-transform duration-500 group-hover:scale-105"
      />

      {/* Vật thể động pixel thu nhỏ theo bối cảnh */}
      <div className="pointer-events-none absolute inset-0">
        {/* Chim pixel bay ngang bầu trời */}
        {(scene.mood === "day" || scene.mood === "water" || scene.mood === "dusk") && (
          <div className="pixel-banner-bird absolute">
            <PixelBird className="h-5 w-5" />
          </div>
        )}

        {/* Bướm vỗ cánh rập rờn trên bãi cỏ / rừng */}
        {(scene.mood === "day" || scene.mood === "forest") && (
          <div className="pixel-butterfly-drift absolute top-6 left-10">
            <PixelButterfly side className="h-4 w-4" />
          </div>
        )}

        {/* Đom đóm lấp lánh cho cảnh hoàng hôn / đêm / rừng */}
        {(scene.mood === "dusk" || scene.mood === "night" || scene.mood === "forest") && (
          <>
            <span className="pixel-firefly-ambient absolute top-6 left-[28%] h-1.5 w-1.5 bg-[#fae285]" />
            <span
              style={{ animationDelay: "1.5s" }}
              className="pixel-firefly-ambient absolute top-10 right-[24%] h-1.5 w-1.5 bg-[#fae285]"
            />
          </>
        )}

        {/* Tuyết rơi nhẹ cho cảnh núi tuyết */}
        {scene.mood === "winter" && (
          <>
            <span className="pixel-snow-fall absolute left-[20%] top-0 h-1.5 w-1.5 bg-white/90" />
            <span
              style={{ animationDelay: "2.2s" }}
              className="pixel-snow-fall absolute left-[55%] top-0 h-1.5 w-1.5 bg-white/85"
            />
            <span
              style={{ animationDelay: "4.5s" }}
              className="pixel-snow-fall absolute left-[80%] top-0 h-1.5 w-1.5 bg-white/90"
            />
          </>
        )}

        {/* Lều & Lửa trại cháy bập bùng 5 frame */}
        {scene.mood !== "water" ? (
          <>
            <img
              src="/assets/pixel/curated/tent.png"
              alt=""
              className="absolute bottom-1.5 left-3 h-8 w-auto pixelated drop-shadow-[1px_1px_0_rgba(22,41,32,0.85)]"
            />
            <span className="pixel-campfire-5f absolute bottom-1 left-[58px] h-10 w-10" />
            <img
              src="/assets/pixel/curated/puppy.png"
              alt=""
              className="absolute bottom-1.5 left-[96px] h-6 w-6 pixelated"
            />
          </>
        ) : (
          <img
            src="/assets/pixel/curated/rowboat.png"
            alt=""
            className="pixel-boat absolute bottom-2 left-6 h-8 w-auto pixelated"
          />
        )}

        {/* Nhân vật cắm trại thở nhẹ hoặc thuyền gỗ bên phải */}
        {scene.mood === "day" || scene.mood === "night" ? (
          <img
            src="/assets/pixel/curated/rowboat.png"
            alt=""
            className="pixel-boat absolute bottom-1.5 right-3 h-7 w-auto pixelated opacity-95"
          />
        ) : (
          <PixelCamper
            variant={index % 2 === 0 ? "idle1" : "idle2"}
            className="absolute bottom-1.5 right-4 h-6 w-6"
          />
        )}
      </div>
    </div>
  );
}

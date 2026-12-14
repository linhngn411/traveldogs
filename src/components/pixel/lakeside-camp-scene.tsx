"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Volume2, VolumeX } from "lucide-react";
import { PixelSelect } from "@/components/ui/pixel-select";
import { cn } from "@/lib/utils";

export type CampSceneGroup = "minimal" | "detailed" | "classic";

export type CampSceneId =
  // 9 cảnh tối giản động
  | "lakeside-camp"
  | "twilight-clouds"
  | "dusk-mountains"
  | "sunny-lake"
  | "golden-woods"
  | "starry-hills"
  | "night-stars"
  | "campfire-night"
  | "ghibli-clouds"
  // 7 cảnh chi tiết động (bộ GIF cũ)
  | "lake-pine"
  | "moonlit-shore"
  | "waterfall-day"
  | "waterfall-night"
  | "forest-deer"
  | "autumn-sunbeams"
  | "sunset-water"
  // 3 cảnh pixel cổ điển (OpenGameArt cũ)
  | "mountain-river"
  | "night-cabin"
  | "winter-peaks"
  | "feelings-are-fatal";

export type CampSceneOption = {
  id: CampSceneId;
  label: string;
  objectPosition: string;
  group: CampSceneGroup;
  animated: boolean;
} & ({ image: string; video?: never } | { video: string; image?: never });

export const CAMP_SCENES: CampSceneOption[] = [
  // === NHÓM 1: TỐI GIẢN ĐỘNG (9 cảnh) ===
  {
    id: "lakeside-camp",
    label: "Ven hồ rừng thông",
    image: "/assets/pixel/animated_bg/minimal-lakeside-camp.gif",
    objectPosition: "center bottom",
    group: "minimal",
    animated: true,
  },
  {
    id: "twilight-clouds",
    label: "Mây chiều",
    image: "/assets/pixel/animated_bg/twilight-pine-clouds.gif",
    objectPosition: "center center",
    group: "minimal",
    animated: true,
  },
  {
    id: "dusk-mountains",
    label: "Hoàng hôn núi",
    image: "/assets/pixel/animated_bg/minimal-dusk-mountains.gif",
    objectPosition: "center 55%",
    group: "minimal",
    animated: true,
  },
  {
    id: "sunny-lake",
    label: "Mặt hồ xanh",
    image: "/assets/pixel/animated_bg/minimal-sunny-lake.gif",
    objectPosition: "center 52%",
    group: "minimal",
    animated: true,
  },
  {
    id: "golden-woods",
    label: "Rừng nắng",
    image: "/assets/pixel/animated_bg/minimal-golden-woods.gif",
    objectPosition: "center bottom",
    group: "minimal",
    animated: true,
  },
  {
    id: "starry-hills",
    label: "Đồi thông sao",
    image: "/assets/pixel/animated_bg/starry-pine-hills.gif",
    objectPosition: "center center",
    group: "minimal",
    animated: true,
  },
  {
    id: "night-stars",
    label: "Trời đêm sao",
    image: "/assets/pixel/animated_bg/night-sky-stars.gif",
    objectPosition: "center 35%",
    group: "minimal",
    animated: true,
  },
  {
    id: "campfire-night",
    label: "Ánh lửa đêm",
    image: "/assets/pixel/animated_bg/campfire-night.gif",
    objectPosition: "center 72%",
    group: "minimal",
    animated: true,
  },
  {
    id: "ghibli-clouds",
    label: "Mây đêm Ghibli",
    image: "/assets/pixel/animated_bg/ghibli-clouds.gif",
    objectPosition: "center 45%",
    group: "minimal",
    animated: true,
  },

  // === NHÓM 2: CHI TIẾT ĐỘNG (7 cảnh GIF cũ) ===
  {
    id: "lake-pine",
    label: "Hồ thông núi",
    image: "/assets/pixel/animated_bg/detailed/lake-pine-mountain.gif",
    objectPosition: "center 48%",
    group: "detailed",
    animated: true,
  },
  {
    id: "moonlit-shore",
    label: "Bờ hồ trăng",
    image: "/assets/pixel/animated_bg/detailed/moonlit-pine-shore.gif",
    objectPosition: "center 62%",
    group: "detailed",
    animated: true,
  },
  {
    id: "waterfall-day",
    label: "Thác ban ngày",
    image: "/assets/pixel/animated_bg/detailed/waterfall-day.gif",
    objectPosition: "center 40%",
    group: "detailed",
    animated: true,
  },
  {
    id: "waterfall-night",
    label: "Thác ban đêm",
    image: "/assets/pixel/animated_bg/detailed/waterfall-night.gif",
    objectPosition: "center 42%",
    group: "detailed",
    animated: true,
  },
  {
    id: "forest-deer",
    label: "Rừng nai trăng",
    image: "/assets/pixel/animated_bg/detailed/forest-moon-deer.gif",
    objectPosition: "center 65%",
    group: "detailed",
    animated: true,
  },
  {
    id: "autumn-sunbeams",
    label: "Rừng thu lá rơi",
    image: "/assets/pixel/animated_bg/detailed/autumn-sunbeams.gif",
    objectPosition: "center 55%",
    group: "detailed",
    animated: true,
  },
  {
    id: "sunset-water",
    label: "Hoàng hôn hồ",
    image: "/assets/pixel/animated_bg/detailed/sunset-water-glow.gif",
    objectPosition: "center 45%",
    group: "detailed",
    animated: true,
  },

  // === NHÓM 3: PIXEL CỔ ĐIỂN (3 cảnh từ kho OpenGameArt) ===
  {
    id: "mountain-river",
    label: "Suối thác núi",
    image: "/assets/pixel/curated/scene-mountain-lake.png",
    objectPosition: "center 62%",
    group: "classic",
    animated: false,
  },
  {
    id: "night-cabin",
    label: "Nhà gỗ đêm trăng",
    image: "/assets/pixel/curated/scene-night-lake.png",
    objectPosition: "center 45%",
    group: "classic",
    animated: false,
  },
  {
    id: "winter-peaks",
    label: "Núi thông tuyết",
    image: "/assets/pixel/curated/scene-winter-camp.png",
    objectPosition: "center 65%",
    group: "classic",
    animated: false,
  },
  {
    id: "feelings-are-fatal",
    label: "Feelings Are Fatal",
    video: "/assets/videos/feelings-are-fatal.mp4",
    objectPosition: "center center",
    group: "detailed",
    animated: true,
  },
];

const DEFAULT_BANNER_SCENES = CAMP_SCENES.filter((s) => s.group === "minimal").slice(0, 8);
const BANNER_SCENES = [...DEFAULT_BANNER_SCENES, ...CAMP_SCENES.filter((s) => s.video)];

const STORAGE_KEY = "traveldogs:minimal-pixel-scene-v2";
const SCENE_CHANGE_EVENT = "traveldogs:camp-scene-change";
const BACKDROP_OVERRIDE_EVENT = "traveldogs:backdrop-override";

let activeBackdropOverride: string | null = null;

/**
 * Đặt tạm thời nền toàn trang theo Thumbnail của Dự án đang mở (cảnh Pixel hoặc ảnh upload riêng).
 * Truyền `null` khi rời Dự án để quay về cảnh nền mặc định ở Trang chủ.
 */
export function setProjectBackdropScene(value: string | null) {
  activeBackdropOverride = value;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<string | null>(BACKDROP_OVERRIDE_EVENT, {
        detail: value,
      })
    );
  }
}

export function resolveTripScene(
  thumbnail?: string | null,
  icon?: string | null,
  index = 0
): CampSceneOption {
  if (thumbnail) {
    const exact = CAMP_SCENES.find((s) => s.id === thumbnail);
    if (exact) return exact;
  }
  if (icon === "tent" || icon === "🏕️") return CAMP_SCENES[0];
  if (icon === "waves" || icon === "anchor" || icon === "🏖️") return CAMP_SCENES[3];
  if (icon === "trees" || icon === "🌿") return CAMP_SCENES[4];
  if (icon === "fire") return CAMP_SCENES[7];
  if (icon === "mountain" || icon === "⛰️") return CAMP_SCENES[2];
  if (icon === "compass" || icon === "camera") return CAMP_SCENES[5];
  if (icon === "plane" || icon === "✈️") return CAMP_SCENES[1];
  return DEFAULT_BANNER_SCENES[index % DEFAULT_BANNER_SCENES.length];
}

function readSavedScene(fallback: CampSceneId): CampSceneId {
  if (typeof window === "undefined") return fallback;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as CampSceneId | null;
    if (saved && CAMP_SCENES.some((s) => s.id === saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function CampSceneVideo({
  scene,
  backdrop = false,
  showMusicControl = true,
}: {
  scene: Extract<CampSceneOption, { video: string }>;
  backdrop?: boolean;
  showMusicControl?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [musicEnabled, setMusicEnabled] = useState(false);
  const MusicIcon = musicEnabled ? Volume2 : VolumeX;

  function toggleMusic() {
    const video = videoRef.current;
    if (!video) return;
    const enableMusic = video.muted;
    video.muted = !enableMusic;
    setMusicEnabled(enableMusic);
    if (enableMusic) {
      void video.play().catch(() => {
        video.muted = true;
        setMusicEnabled(false);
      });
    }
  }

  return (
    <>
      <video
        ref={videoRef}
        src={scene.video}
        style={{ objectPosition: scene.objectPosition }}
        aria-hidden="true"
        className={cn(
          "pointer-events-none block h-full w-full object-cover",
          backdrop && "fixed inset-0 z-0 scale-[1.04] blur-[3px]"
        )}
        autoPlay
        loop
        muted={!musicEnabled}
        playsInline
        preload="metadata"
      />
      {backdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-[#f3ede0]/45" />
      )}
      {showMusicControl && (
        <button
          type="button"
          onClick={toggleMusic}
          aria-label="Nhạc nền"
          aria-pressed={musicEnabled}
          className={cn(
            "flex min-h-9 items-center gap-1.5 border-2 border-[#162920] bg-[#233d32] px-2.5 text-xs font-bold text-[#f6f1e3] shadow-[2px_2px_0_#162920] transition hover:bg-[#182d24] cursor-pointer",
            backdrop
              ? "fixed bottom-[calc(var(--safe-bottom)+4.5rem)] left-3 z-40 lg:bottom-4"
              : "absolute bottom-2.5 right-2.5"
          )}
        >
          <MusicIcon aria-hidden="true" className="h-4 w-4" />
          {musicEnabled ? "Tắt nhạc" : "Bật nhạc"}
        </button>
      )}
    </>
  );
}

/**
 * Banner hình nền động Pixel Art tối giản trên Trang chủ & Đăng nhập.
 */
export function LakesideCampBanner({
  className,
  compact = false,
  interactive = true,
  defaultScene = "lakeside-camp",
}: {
  className?: string;
  compact?: boolean;
  interactive?: boolean;
  defaultScene?: CampSceneId;
}) {
  const [sceneId, setSceneId] = useState<CampSceneId>(defaultScene);

  useEffect(() => {
    if (!interactive) return;
    setSceneId(readSavedScene(defaultScene));
    const onSync = (e: Event) => {
      const next = (e as CustomEvent<CampSceneId>).detail;
      if (next && CAMP_SCENES.some((s) => s.id === next)) {
        setSceneId(next);
      }
    };
    window.addEventListener(SCENE_CHANGE_EVENT, onSync);
    return () => window.removeEventListener(SCENE_CHANGE_EVENT, onSync);
  }, [interactive, defaultScene]);

  function handleSelectScene(id: CampSceneId) {
    setSceneId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(SCENE_CHANGE_EVENT, { detail: id }));
  }

  const current =
    CAMP_SCENES.find((s) => s.id === sceneId) ?? CAMP_SCENES[0];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden border-2 border-[#162920] bg-[#233d32] select-none",
        compact ? "h-40 sm:h-44" : "h-48 sm:h-60",
        className
      )}
    >
      {current.video ? (
        <CampSceneVideo key={current.id} scene={current} />
      ) : (
        <img
          src={current.image}
          alt={`Hình nền động pixel art tối giản — ${current.label}`}
          style={{ objectPosition: current.objectPosition }}
          className="h-full w-full object-cover pixelated block"
        />
      )}

      {interactive && (
        <>
          {/* Mobile (< md): Dropdown pixel RPG gọn gàng không che banner */}
          <div className="absolute top-2.5 right-2.5 md:hidden">
            <PixelSelect
              ariaLabel="Chọn hình nền động"
              variant="pine"
              size="sm"
              align="right"
              className="w-auto min-w-[126px]"
              value={
                BANNER_SCENES.some((s) => s.id === sceneId)
                  ? sceneId
                  : BANNER_SCENES[0].id
              }
              onValueChange={(val) => handleSelectScene(val as CampSceneId)}
              options={BANNER_SCENES.map((s) => ({
                value: s.id,
                label: s.label,
              }))}
            />
          </div>

          {/* Desktop (>= md): Thanh chọn nhanh 1 hàng */}
          <div className="hidden md:flex absolute top-2.5 right-2.5 max-w-[92%] flex-wrap justify-end items-center gap-1 rounded-none border-2 border-[#162920] bg-[#233d32]/95 p-1 shadow-[3px_3px_0_#162920]">
            {BANNER_SCENES.map((s) => {
              const active = s.id === sceneId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectScene(s.id)}
                  className={cn(
                    "rounded-none px-2 py-0.5 text-[10px] font-bold transition cursor-pointer",
                    active
                      ? "bg-[#f2c068] text-[#241d18] shadow-[inset_1px_1px_0_#fff1cc]"
                      : "text-[#f6f1e3] hover:bg-[#182d24]"
                  )}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Hình nền động Pixel Art toàn trang mờ nhẹ (blur-[3px]):
 * - Khi mở một Project (/trips/[id]), tự động hiển thị đúng Thumbnail của Project đó.
 * - Ở Trang chủ / Đăng nhập / Admin, tự đồng bộ theo bối cảnh người dùng chọn trên banner.
 */
export function PixelCampBackdrop() {
  const pathname = usePathname();
  const [globalSceneId, setGlobalSceneId] = useState<CampSceneId>("lakeside-camp");
  const [overrideBackdrop, setOverrideBackdrop] = useState<string | null>(
    () => activeBackdropOverride
  );

  useEffect(() => {
    setGlobalSceneId(readSavedScene("lakeside-camp"));
    setOverrideBackdrop(activeBackdropOverride);

    const onSync = (e: Event) => {
      const next = (e as CustomEvent<CampSceneId>).detail;
      if (next && CAMP_SCENES.some((s) => s.id === next)) {
        setGlobalSceneId(next);
      }
    };
    const onOverride = (e: Event) => {
      const next = (e as CustomEvent<string | null>).detail;
      if (
        next &&
        (isCustomThumbnailUrl(next) || CAMP_SCENES.some((s) => s.id === next))
      ) {
        setOverrideBackdrop(next);
      } else {
        setOverrideBackdrop(null);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setGlobalSceneId(readSavedScene("lakeside-camp"));
      }
    };

    window.addEventListener(SCENE_CHANGE_EVENT, onSync);
    window.addEventListener(BACKDROP_OVERRIDE_EVENT, onOverride);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SCENE_CHANGE_EVENT, onSync);
      window.removeEventListener(BACKDROP_OVERRIDE_EVENT, onOverride);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  if (overrideBackdrop && isCustomThumbnailUrl(overrideBackdrop)) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        <img
          src={overrideBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover scale-[1.04] blur-[4px]"
        />
        <div className="absolute inset-0 bg-[#f3ede0]/50" />
      </div>
    );
  }

  const effectiveId = (overrideBackdrop as CampSceneId | null) ?? globalSceneId;
  const current =
    CAMP_SCENES.find((s) => s.id === effectiveId) ?? CAMP_SCENES[0];

  if (current.video) {
    const hasBanner = pathname === "/" || pathname === "/login";
    return (
      <CampSceneVideo
        key={`${current.id}:${hasBanner ? "banner" : "page"}`}
        scene={current}
        backdrop
        showMusicControl={!hasBanner}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <img
        src={current.image}
        alt=""
        style={{ objectPosition: current.objectPosition }}
        className="h-full w-full object-cover pixelated scale-[1.04] blur-[3px]"
      />
      <div className="absolute inset-0 bg-[#f3ede0]/45" />
    </div>
  );
}

function CampScenePreview({
  scene,
  className,
}: {
  scene: CampSceneOption;
  className: string;
}) {
  const style = { objectPosition: scene.objectPosition };
  if (scene.video) {
    return (
      <video
        src={`${scene.video}#t=0.1`}
        className={cn("pointer-events-none", className)}
        style={style}
        aria-hidden="true"
        muted
        playsInline
        preload="metadata"
      />
    );
  }
  return <img src={scene.image} alt="" style={style} className={className} />;
}

export function isCustomThumbnailUrl(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith("/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://")
  );
}

/** Thumbnail Pixel Art (hoặc ảnh upload riêng) cho từng thẻ dự án trên Trang chủ. */
export function TripPixelThumbnail({
  thumbnail,
  icon,
  index = 0,
  className,
}: {
  thumbnail?: string | null;
  icon?: string | null;
  index?: number;
  className?: string;
}) {
  const customUrl = isCustomThumbnailUrl(thumbnail) ? thumbnail!.trim() : null;
  const picked = resolveTripScene(thumbnail, icon, index);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative h-28 w-full overflow-hidden border-b-2 border-[#241d18] bg-[#233d32] select-none",
        className
      )}
    >
      {customUrl ? (
        <img
          src={customUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <CampScenePreview
          scene={picked}
          className="h-full w-full object-cover pixelated transition-transform duration-500 group-hover:scale-105"
        />
      )}
    </div>
  );
}

/**
 * Bộ chọn Thumbnail Pixel Art đầy đủ dùng cho hình nền dự án.
 * dùng trong Cài đặt Project (Nhóm & Mời) và form Tạo Project mới.
 */
export function TripThumbnailPicker({
  value,
  onChange,
}: {
  value: string | null | undefined;
  onChange: (sceneId: CampSceneId) => void;
}) {
  const [groupFilter, setGroupFilter] = useState<"all" | CampSceneGroup>("all");

  const filtered =
    groupFilter === "all"
      ? CAMP_SCENES
      : CAMP_SCENES.filter((s) => s.group === groupFilter);

  const counts = {
    all: CAMP_SCENES.length,
    minimal: CAMP_SCENES.filter((s) => s.group === "minimal").length,
    detailed: CAMP_SCENES.filter((s) => s.group === "detailed").length,
    classic: CAMP_SCENES.filter((s) => s.group === "classic").length,
  };

  return (
    <div className="space-y-2.5">
      {/* Bộ lọc nhóm ảnh Pixel Art */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "all", label: `Tất cả (${counts.all})` },
            { id: "minimal", label: `Tối giản động (${counts.minimal})` },
            { id: "detailed", label: `Chi tiết động (${counts.detailed})` },
            { id: "classic", label: `Pixel cổ điển (${counts.classic})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setGroupFilter(tab.id)}
            className={cn(
              "rounded-none border-2 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
              groupFilter === tab.id
                ? "border-[#162920] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700 hover:border-[#241d18] hover:text-bamboo-950"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lưới preview trực quan */}
      <div className="grid max-h-[300px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
        {filtered.map((scene) => {
          const selected = value === scene.id;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => onChange(scene.id)}
              className={cn(
                "group relative overflow-hidden rounded-none border-2 text-left transition cursor-pointer",
                selected
                  ? "border-[#b94e2a] shadow-[3px_3px_0_#241d18]"
                  : "border-[#241d18]/60 hover:border-[#241d18]"
              )}
            >
              <div className="relative h-16 w-full overflow-hidden bg-[#233d32]">
                <CampScenePreview
                  scene={scene}
                  className="h-full w-full object-cover pixelated"
                />
                {selected ? (
                  <span className="absolute top-1 right-1 rounded border border-[#162920] bg-[#f2c068] px-1.5 py-0.5 text-[9px] font-bold text-[#241d18]">
                    Đang chọn
                  </span>
                ) : (
                  scene.animated && (
                    <span className="absolute top-1 left-1 rounded bg-[#162920]/75 px-1 py-0.5 text-[8px] font-bold text-[#f6f1e3]">
                      {scene.video ? "Video" : "GIF"}
                    </span>
                  )
                )}
              </div>
              <div
                className={cn(
                  "px-2 py-1.5 text-[11px] font-bold truncate",
                  selected
                    ? "bg-[#233d32] text-[#f6f1e3]"
                    : "bg-[#fffdf7] text-bamboo-950"
                )}
              >
                {scene.label}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

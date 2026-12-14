"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUpRight, Loader2, Pin } from "lucide-react";
import {
  Calendar,
  CheckDouble,
  ChevronDown,
  ChevronRight,
  Clock,
  Key,
  Logout,
  MapPin,
  Play,
  Plus,
  Shield,
  Users,
  Wallet,
} from "pixelarticons/react";
import type {
  ActivityType,
  ItineraryItem,
  Profile,
  Trip,
  TripDay,
  TripRole,
} from "@/types/database";
import { cn, formatDateRange, formatTime24, formatVnd } from "@/lib/utils";
import { findOngoingItineraryItem } from "@/lib/itinerary-current";
import {
  classifyTripStatus,
  getLocalIsoDate,
  getVietnamIsoDate,
  groupAndSortTrips,
  normalizeCollapsedSections,
  type TripHomeSectionKey,
  type TripLifecycleStatus,
} from "@/lib/trip-status";
import { TripCountdownCard } from "@/components/trip/trip-countdown";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { VndInput } from "@/components/ui/vnd-input";
import { PixelDateInput } from "@/components/ui/pixel-date-input";
import { TRIP_ICON_CHOICES, TripIcon } from "@/components/ui/app-icons";
import {
  LakesideCampBanner,
  TripPixelThumbnail,
  TripThumbnailPicker,
  resolveTripScene,
  type CampSceneId,
} from "@/components/pixel/lakeside-camp-scene";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";
import { startNavigationLoading } from "@/components/ui/pixel-navigation-loader";
import {
  DogAvatarPickerSheet,
  UserDogAvatar,
} from "@/components/pixel/dog-avatars";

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

interface TripMembershipRow {
  role: TripRole;
  joined_at: string;
  pinned_at?: string | null;
  trip: Trip;
  members: Array<{
    id: string;
    display_name: string;
    username: string;
    avatar_url?: string | null;
  }>;
  schedule_days?: TripDay[];
  schedule_items?: HomeScheduleItem[];
}

function parseMinutes(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

/**
 * Thẻ hiển thị hoạt động đang diễn ra (hoặc sắp tới trong ngày) cho Dự án ĐANG ĐI trên Trang chủ.
 */
function HomeOngoingActivityCard({
  days,
  items,
}: {
  days: TripDay[];
  items: HomeScheduleItem[];
}) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!now || days.length === 0) return null;

  const ongoing = findOngoingItineraryItem(
    days,
    items as unknown as ItineraryItem[],
    now
  );
  if (!ongoing.day) return null;

  const itemById = new Map(items.map((it) => [it.id, it]));
  const currentItem = ongoing.item
    ? itemById.get(ongoing.item.id) ?? null
    : null;

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayTimedItems = items
    .filter((it) => it.day_id === ongoing.day?.id)
    .map((it) => ({ item: it, minutes: parseMinutes(it.start_time) }))
    .filter(
      (x): x is { item: HomeScheduleItem; minutes: number } =>
        x.minutes !== null
    )
    .sort(
      (a, b) => a.minutes - b.minutes || a.item.sort_order - b.item.sort_order
    );

  const nextUpcoming =
    todayTimedItems.find((x) => x.minutes > nowMinutes)?.item ?? null;
  const displayItem = currentItem ?? nextUpcoming;

  if (!displayItem) {
    return null;
  }

  const isLiveNow = Boolean(currentItem);
  const timeText = displayItem.start_time
    ? formatTime24(displayItem.start_time)
    : "";

  return (
    <div
      aria-label={
        isLiveNow ? "Hoạt động đang diễn ra" : "Hoạt động sắp tới hôm nay"
      }
      className="pixel-slot px-2.5 py-2 space-y-1"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#b94e2a]">
          <span
            className={cn(
              "h-2 w-2 shrink-0",
              isLiveNow ? "bg-[#b94e2a] pixel-twinkle" : "bg-[#6b442a]"
            )}
          />
          <span>{isLiveNow ? "Đang diễn ra" : "Sắp tới"}</span>
        </span>
        {timeText && (
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-bamboo-700 tabular-nums">
            <Clock className="h-3 w-3 text-[#6b442a]" />
            <span>{timeText}</span>
          </span>
        )}
      </div>

      <p className="truncate text-xs font-extrabold leading-snug text-bamboo-950">
        {displayItem.title}
      </p>

      {displayItem.place_name && (
        <p className="flex items-center gap-1 truncate text-[11px] font-semibold text-[#2f5d73]">
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">{displayItem.place_name}</span>
        </p>
      )}
    </div>
  );
}

const STATUS_BADGE_META: Record<
  TripLifecycleStatus,
  { text: string; badgeClass: string }
> = {
  ongoing: {
    text: "ĐANG ĐI",
    badgeClass: "bg-[#e7f1ea] text-[#2e5b45]",
  },
  upcoming: {
    text: "LÊN LỊCH",
    badgeClass: "bg-[#e5f0f4] text-[#2f5d73]",
  },
  completed: {
    text: "HOÀN THÀNH",
    badgeClass: "bg-[#efe7d6] text-[#554b41]",
  },
};

const BUDGET_PRESETS = [3_000_000, 5_000_000, 10_000_000, 15_000_000];

function getCollapseStorageKey(profileId: string): string {
  return `traveldogs:home-collapsed-sections:${profileId}`;
}

function writeCollapsedLocalStorage(
  profileId: string,
  next: Partial<Record<TripHomeSectionKey, boolean>>
) {
  try {
    window.localStorage.setItem(
      getCollapseStorageKey(profileId),
      JSON.stringify(next)
    );
  } catch {
    // Bỏ qua nếu localStorage không khả dụng
  }
}

export function TripsHomeClient({
  profile,
  initialTrips,
  initialCollapsedSections,
  serverTodayIso,
}: {
  profile: Profile;
  initialTrips: TripMembershipRow[];
  initialCollapsedSections?: Partial<Record<TripHomeSectionKey, boolean>>;
  serverTodayIso?: string;
}) {
  const router = useRouter();
  const isAdmin = profile.system_role === "admin";
  const [todayIso, setTodayIso] = useState(
    () => serverTodayIso ?? getVietnamIsoDate()
  );
  const [pinnedMap, setPinnedMap] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(initialTrips.map((t) => [t.trip.id, t.pinned_at ?? null]))
  );
  const [togglingPinId, setTogglingPinId] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<
    Partial<Record<TripHomeSectionKey, boolean>>
  >(() => normalizeCollapsedSections(initialCollapsedSections));

  useEffect(() => {
    const normalized = normalizeCollapsedSections(initialCollapsedSections);
    setCollapsedSections(normalized);
    writeCollapsedLocalStorage(profile.id, normalized);
  }, [initialCollapsedSections, profile.id]);

  function persistSectionState(
    key: TripHomeSectionKey,
    collapsed: boolean,
    nextMap: Partial<Record<TripHomeSectionKey, boolean>>
  ) {
    writeCollapsedLocalStorage(profile.id, nextMap);
    void fetch("/api/home/sections", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: key, collapsed }),
    }).catch(() => {
      // Giữ trạng thái cục bộ nếu tạm thời mất mạng
    });
  }

  function toggleSectionCollapse(key: TripHomeSectionKey) {
    const nextCollapsed = !collapsedSections[key];
    const nextMap: Partial<Record<TripHomeSectionKey, boolean>> = {
      ...collapsedSections,
    };
    if (nextCollapsed) {
      nextMap[key] = true;
    } else {
      delete nextMap[key];
    }
    setCollapsedSections(nextMap);
    persistSectionState(key, nextCollapsed, nextMap);
  }

  function expandSection(key: TripHomeSectionKey) {
    if (!collapsedSections[key]) return;
    const nextMap: Partial<Record<TripHomeSectionKey, boolean>> = {
      ...collapsedSections,
    };
    delete nextMap[key];
    setCollapsedSections(nextMap);
    persistSectionState(key, false, nextMap);
  }

  useEffect(() => {
    setPinnedMap(
      Object.fromEntries(
        initialTrips.map((t) => [t.trip.id, t.pinned_at ?? null])
      )
    );
  }, [initialTrips]);

  useEffect(() => {
    const syncToday = () => setTodayIso(getLocalIsoDate());
    syncToday();
    const timer = window.setInterval(syncToday, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const tripsWithPin = useMemo(
    () =>
      initialTrips.map((item) => ({
        ...item,
        pinned_at:
          item.trip.id in pinnedMap
            ? pinnedMap[item.trip.id]
            : (item.pinned_at ?? null),
      })),
    [initialTrips, pinnedMap]
  );

  const groupedTrips = useMemo(
    () => groupAndSortTrips(tripsWithPin, todayIso),
    [tripsWithPin, todayIso]
  );

  async function handleTogglePin(tripId: string) {
    const prevPinnedAt = pinnedMap[tripId] ?? null;
    const nextPinned = !prevPinnedAt;
    const optimisticAt = nextPinned ? new Date().toISOString() : null;

    setPinnedMap((prev) => ({ ...prev, [tripId]: optimisticAt }));
    setTogglingPinId(tripId);

    try {
      const res = await fetch(`/api/trips/${tripId}/pin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: nextPinned }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setPinnedMap((prev) => ({ ...prev, [tripId]: prevPinnedAt }));
        toast.error(data?.error ?? "Không thể cập nhật ghim Dự án");
        return;
      }

      setPinnedMap((prev) => ({
        ...prev,
        [tripId]: data?.pinned ? (data.pinned_at ?? optimisticAt) : null,
      }));
      toast.success(
        nextPinned ? "Đã ghim Dự án lên đầu trang!" : "Đã bỏ ghim Dự án"
      );
    } catch {
      setPinnedMap((prev) => ({ ...prev, [tripId]: prevPinnedAt }));
      toast.error("Lỗi kết nối khi ghim Dự án");
    } finally {
      setTogglingPinId((curr) => (curr === tripId ? null : curr));
    }
  }

  const [openCreate, setOpenCreate] = useState(false);
  const [fabExpanded, setFabExpanded] = useState(false);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!fabExpanded) return;

    const collapseIfOutside = (target: EventTarget | null) => {
      if (
        fabRef.current &&
        target instanceof Node &&
        fabRef.current.contains(target)
      ) {
        return;
      }
      setFabExpanded(false);
    };

    const onPointerDown = (e: PointerEvent) => collapseIfOutside(e.target);
    const onScroll = () => setFabExpanded(false);
    const onKeyDown = () => setFabExpanded(false);

    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [fabExpanded]);

  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("tent");
  const [thumbnail, setThumbnail] = useState<CampSceneId>("lakeside-camp");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [budget, setBudget] = useState(5_000_000);

  const [openPassword, setOpenPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  const [openAvatar, setOpenAvatar] = useState(false);
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(
    profile.avatar_url ?? null
  );

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nhập tên Dự án du lịch nhé!");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          emoji,
          thumbnail,
          description: description.trim() || null,
          start_date: startDate || null,
          end_date: endDate || null,
          budget_vnd: budget,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể tạo Dự án");
        setSubmitting(false);
        return;
      }

      const chosenScene = resolveTripScene(thumbnail, emoji);
      showAchievementToast({
        heading: "Chuyến đi mới mở khóa!",
        title: name.trim(),
        subtitle: `Nền ${chosenScene.label}`,
        thumbnailSrc: chosenScene.image,
        variant: "goal",
      });
      setOpenCreate(false);
      startNavigationLoading("Đang mở chuyến đi mới...");
      router.push(`/trips/${data.id}`);
      router.refresh();
    } catch {
      toast.error("Lỗi kết nối khi tạo Dự án");
      setSubmitting(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      setChangingPass(true);
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Đổi mật khẩu thất bại");
        return;
      }
      toast.success("Đã cập nhật mật khẩu mới!");
      setOpenPassword(false);
      setCurrentPassword("");
      setNewPassword("");
    } finally {
      setChangingPass(false);
    }
  }

  const totalDaysTraveled = useMemo(() => {
    const parseIsoUtcDay = (raw: string | null | undefined): number | null => {
      if (!raw) return null;
      const m = raw.trim().slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return null;
      return Math.floor(
        Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000
      );
    };

    const todayDay = parseIsoUtcDay(todayIso);
    if (todayDay === null) return 0;

    let total = 0;
    for (const { trip } of initialTrips) {
      const startDay = parseIsoUtcDay(trip.start_date);
      if (startDay === null || startDay > todayDay) continue;
      const endDay = parseIsoUtcDay(trip.end_date) ?? startDay;
      const effectiveEnd = Math.min(endDay, todayDay);
      if (effectiveEnd >= startDay) {
        total += effectiveEnd - startDay + 1;
      }
    }
    return total;
  }, [initialTrips, todayIso]);

  return (
    <div className="min-h-[100dvh] w-full bg-transparent pb-28 md:pb-14">
      {/* Top Nav Bar — Rừng Thông Ven Hồ (#233D32) phong cách Pixel Art với Logo 4 chú chó gốc */}
      <header className="sticky top-0 z-30 border-b-[3px] border-[#162920] bg-[#233d32] text-[#f6f1e3] pt-safe">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon-mark.png"
              alt="TravelDogs"
              className="h-10 w-10 rounded-none border-2 border-[#162920] bg-[#f4eddb] object-cover shadow-[2px_2px_0_#162920] pixelated"
            />
            <div className="leading-none">
              <span className="font-pixel text-3xl tracking-wide text-[#f6f1e3] [text-shadow:2px_2px_0_#162920]">
                TravelDogs
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex h-9 items-center gap-1.5 rounded-none border-2 border-[#162920] bg-[#182d24] px-3 text-xs font-bold text-[#f2c068] shadow-[inset_2px_2px_0_#2b4a3d,2px_2px_0_#162920] hover:bg-[#2c4d3f] active:translate-y-[1px] transition"
              >
                <Shield className="h-4 w-4" />
                <span className="hidden sm:inline">Tài khoản</span>
              </Link>
            )}

            <Button
              size="sm"
              variant="campfire"
              onClick={() => setOpenCreate(true)}
              className="hidden md:inline-flex"
            >
              <Plus className="h-4 w-4" />
              Dự án mới
            </Button>

            <button
              type="button"
              onClick={() => setOpenAvatar(true)}
              title="Đổi Avatar Chó của bạn"
              aria-label="Đổi Avatar Chó của bạn"
              className="flex h-9 items-center gap-2 rounded-none border-2 border-[#162920] bg-[#182d24] px-1.5 sm:px-2.5 shadow-[inset_2px_2px_0_#11211a,2px_2px_0_#162920] hover:border-[#f2c068] hover:bg-[#2c4d3f] active:translate-y-[1px] transition cursor-pointer"
            >
              <UserDogAvatar
                avatarUrl={myAvatarUrl}
                displayName={profile.display_name}
                size="sm"
                className="h-6 w-6 border border-[#162920]"
                fallbackClassName="bg-[#b94e2a] text-[#fffdf7]"
              />
              <span className="hidden sm:inline text-xs font-bold text-[#f6f1e3]">
                @{profile.username}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOpenPassword(true)}
              title="Đổi mật khẩu"
              aria-label="Đổi mật khẩu"
              className="flex h-9 w-9 items-center justify-center rounded-none border-2 border-transparent text-[#b7cfc2] hover:border-[#162920] hover:bg-[#182d24] hover:text-[#f2c068] active:translate-y-[1px] transition cursor-pointer"
            >
              <Key className="h-4 w-4" />
            </button>

            <form
              action="/api/auth/logout"
              method="post"
              onSubmit={() => startNavigationLoading("Đang đăng xuất...")}
            >
              <button
                type="submit"
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="flex h-9 w-9 items-center justify-center rounded-none border-2 border-transparent text-[#b7cfc2] hover:border-[#162920] hover:bg-[#182d24] hover:text-[#f2c068] active:translate-y-[1px] transition cursor-pointer"
              >
                <Logout className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-3 sm:px-6 lg:px-8">
        {/* Banner Pixel Art + Thống kê nhật ký */}
        <section className="pt-3 pb-4 sm:pt-5 sm:pb-6 space-y-3 sm:space-y-4">
          <div className="pixel-panel relative overflow-hidden">
            <LakesideCampBanner className="border-0 h-32 sm:h-48" />
            <div className="flex flex-col justify-between gap-2.5 border-t-[3px] border-[#241d18] bg-[#fffdf7] px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4 md:flex-row md:items-center">
              <div>
                <p className="font-pixel text-sm sm:text-base uppercase tracking-wider text-[#2f5d73]">
                  {isAdmin ? "★ Normal Dog · Xem tất cả chuyến đi" : "★ Nhật ký chuyến đi của chó"}
                </p>
                <h1 className="font-pixel text-2xl sm:text-4xl leading-none text-bamboo-950 mt-0.5">
                  {isAdmin ? "Tất cả chuyến đi của chó" : "Dự án của bạn & đã tham gia"}
                </h1>
              </div>

              {initialTrips.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="pixel-slot px-2.5 py-1.5 sm:px-3.5 sm:py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-bamboo-600">
                      Số Dự án
                    </p>
                    <p className="font-pixel text-xl sm:text-2xl leading-none tabular-nums text-bamboo-950 mt-0.5">
                      {initialTrips.length} chuyến
                    </p>
                  </div>
                  <div className="pixel-slot px-2.5 py-1.5 sm:px-3.5 sm:py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-bamboo-600">
                      Đã đi cùng nhau
                    </p>
                    <p className="font-pixel text-xl sm:text-2xl leading-none tabular-nums text-[#2e5b45] mt-0.5">
                      {totalDaysTraveled} ngày
                    </p>
                  </div>
                </div>
              )}
            </div>

            {initialTrips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t-2 border-dashed border-bamboo-200 bg-[#f9f4e8] px-3 py-2.5 sm:gap-2 sm:px-5">
                {groupedTrips.pinned.length > 0 && (
                  <a
                    href="#section-pinned"
                    onClick={() => expandSection("pinned")}
                    className="inline-flex shrink-0 items-center gap-1 border-2 border-[#241d18] bg-[#fbf1d6] px-2 py-1 text-[11px] font-extrabold text-[#6b442a] shadow-[2px_2px_0_#241d18] hover:-translate-y-[1px] transition sm:gap-1.5 sm:px-2.5 sm:text-xs"
                  >
                    <Pin className="h-3 w-3 fill-current sm:h-3.5 sm:w-3.5" />
                    <span>Đã ghim ({groupedTrips.pinned.length})</span>
                  </a>
                )}
                <a
                  href="#section-ongoing"
                  onClick={() => expandSection("ongoing")}
                  className="inline-flex shrink-0 items-center gap-1 border-2 border-[#241d18] bg-[#e7f1ea] px-2 py-1 text-[11px] font-extrabold text-[#2e5b45] shadow-[2px_2px_0_#241d18] hover:-translate-y-[1px] transition sm:gap-1.5 sm:px-2.5 sm:text-xs"
                >
                  <Play className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span>Đang diễn ra ({groupedTrips.ongoing.length})</span>
                </a>
                <a
                  href="#section-upcoming"
                  onClick={() => expandSection("upcoming")}
                  className="inline-flex shrink-0 items-center gap-1 border-2 border-[#241d18] bg-[#e5f0f4] px-2 py-1 text-[11px] font-extrabold text-[#2f5d73] shadow-[2px_2px_0_#241d18] hover:-translate-y-[1px] transition sm:gap-1.5 sm:px-2.5 sm:text-xs"
                >
                  <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span>Lên lịch ({groupedTrips.upcoming.length})</span>
                </a>
                <a
                  href="#section-completed"
                  onClick={() => expandSection("completed")}
                  className="inline-flex shrink-0 items-center gap-1 border-2 border-[#241d18] bg-[#efe7d6] px-2 py-1 text-[11px] font-extrabold text-[#554b41] shadow-[2px_2px_0_#241d18] hover:-translate-y-[1px] transition sm:gap-1.5 sm:px-2.5 sm:text-xs"
                >
                  <CheckDouble className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  <span>Đã hoàn thành ({groupedTrips.completed.length})</span>
                </a>
              </div>
            )}
          </div>
        </section>

        {/* Các Section Dự án: Đã ghim (nếu có) / Đang diễn ra / Lên lịch / Đã hoàn thành */}
        <section className="space-y-5 sm:space-y-8">
          {initialTrips.length === 0 ? (
            <div className="pixel-panel p-12 text-center space-y-4">
              <img
                src="/icons/icon-192.png?v=2"
                alt="TravelDogs"
                className="mx-auto h-16 w-16 rounded-none border-2 border-[#241d18] bg-[#f4eddb] object-cover shadow-[3px_3px_0_#241d18] pixelated"
              />
              <div className="space-y-1.5">
                <p className="font-pixel text-3xl text-bamboo-950">
                  Chưa có Dự án du lịch nào
                </p>
                <p className="text-xs text-bamboo-600 max-w-sm mx-auto leading-relaxed">
                  Tạo Dự án du lịch đầu tiên để làm Chủ dự án, lên lịch trình và mời bạn bè cùng tham gia nhé.
                </p>
              </div>
              <Button
                variant="campfire"
                onClick={() => setOpenCreate(true)}
                className="mx-auto"
              >
                <Plus className="h-4 w-4" />
                Tạo Dự án đầu tiên
              </Button>
            </div>
          ) : (
            (
              [
                ...(groupedTrips.pinned.length > 0
                  ? [
                      {
                        id: "section-pinned",
                        key: "pinned" as TripHomeSectionKey,
                        title: "Đã ghim",
                        subtitle: "Các Dự án được ưu tiên ghim lên đầu trang",
                        emptyText: "",
                        Icon: Pin,
                        headerBoxClass: "bg-[#fbf1d6] text-[#6b442a]",
                        countBadgeClass: "bg-[#fbf1d6] text-[#6b442a]",
                        items: groupedTrips.pinned,
                      },
                    ]
                  : []),
                {
                  id: "section-ongoing",
                  key: "ongoing" as TripHomeSectionKey,
                  title: "Đang diễn ra",
                  subtitle: "Các chuyến đi đang trong lịch trình",
                  emptyText: "Hiện chưa có Dự án nào đang diễn ra.",
                  Icon: Play,
                  headerBoxClass: "bg-[#e7f1ea] text-[#2e5b45]",
                  countBadgeClass: "bg-[#e7f1ea] text-[#2e5b45]",
                  items: groupedTrips.ongoing,
                },
                {
                  id: "section-upcoming",
                  key: "upcoming" as TripHomeSectionKey,
                  title: "Lên lịch",
                  subtitle: "Dự án sắp khởi hành kèm đồng hồ đếm ngược",
                  emptyText: "Chưa có Dự án nào đang lên lịch.",
                  Icon: Clock,
                  headerBoxClass: "bg-[#e5f0f4] text-[#2f5d73]",
                  countBadgeClass: "bg-[#e5f0f4] text-[#2f5d73]",
                  items: groupedTrips.upcoming,
                },
                {
                  id: "section-completed",
                  key: "completed" as TripHomeSectionKey,
                  title: "Đã hoàn thành",
                  subtitle: "Kỷ niệm các chuyến đi đã khép lại",
                  emptyText: "Chưa có Dự án nào đã hoàn thành.",
                  Icon: CheckDouble,
                  headerBoxClass: "bg-[#efe7d6] text-[#554b41]",
                  countBadgeClass: "bg-[#efe7d6] text-[#554b41]",
                  items: groupedTrips.completed,
                },
              ] as const
            ).map((sec) => {
              const SectionIcon = sec.Icon;
              const isCollapsed = Boolean(collapsedSections[sec.key]);
              const contentId = `${sec.id}-content`;
              return (
                <div key={sec.id} id={sec.id} className="scroll-mt-20 space-y-2.5 sm:space-y-3.5">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    aria-controls={contentId}
                    title={isCollapsed ? `Mở nhóm ${sec.title}` : `Thu gọn nhóm ${sec.title}`}
                    onClick={() => toggleSectionCollapse(sec.key)}
                    className="pixel-panel-sm flex w-full min-h-[44px] items-center justify-between gap-2 px-2.5 py-1.5 text-left transition hover:bg-[#faf5ea] active:translate-y-[1px] cursor-pointer select-none sm:gap-3 sm:px-4 sm:py-3"
                  >
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <span
                        className={`flex h-6 w-6 sm:h-9 sm:w-9 shrink-0 items-center justify-center border-2 border-[#241d18] shadow-[1px_1px_0_#241d18] sm:shadow-[2px_2px_0_#241d18] ${sec.headerBoxClass}`}
                      >
                        <SectionIcon className="h-3.5 w-3.5 sm:h-4.5 sm:w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-pixel text-xl leading-none text-bamboo-950 sm:text-[26px]">
                          {sec.title}
                        </h2>
                        <p className="hidden sm:block text-[11px] font-medium text-bamboo-600 mt-0.5">
                          {sec.subtitle}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                      <span
                        className={`border-2 border-[#241d18] px-2 py-0.5 font-pixel text-base leading-none tabular-nums shadow-[1px_1px_0_#241d18] sm:px-2.5 sm:py-1 sm:text-lg sm:shadow-[2px_2px_0_#241d18] ${sec.countBadgeClass}`}
                      >
                        {sec.items.length}
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center border-2 border-[#241d18] bg-[#f3ede0] text-bamboo-900 shadow-[1px_1px_0_#241d18] sm:shadow-[2px_2px_0_#241d18]"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div id={contentId}>
                      {sec.items.length === 0 ? (
                        <div className="hidden sm:block pixel-slot px-4 py-3 text-xs font-medium text-bamboo-600">
                          {sec.emptyText}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
                      {sec.items.map(
                        (
                          { trip, members, pinned_at, schedule_days, schedule_items },
                          idx
                        ) => {
                        const lifecycle = classifyTripStatus(trip, todayIso);
                        const statusMeta = STATUS_BADGE_META[lifecycle];
                        const isPinned = Boolean(pinned_at);
                        const isPinBusy = togglingPinId === trip.id;
                        const tileStyle =
                          idx % 3 === 0
                            ? "bg-sand-soft border-[#233d32] text-[#233d32]"
                            : idx % 3 === 1
                              ? "bg-[#e5f0f4] border-[#2f5d73] text-[#2f5d73]"
                              : "bg-brand-soft border-[#6b442a] text-bamboo-800";
                        const visibleMembers = members.slice(0, 4);
                        const extraCount = Math.max(
                          0,
                          members.length - visibleMembers.length
                        );
                        return (
                          <div
                            key={trip.id}
                            className={`pixel-panel group relative flex flex-col justify-between overflow-hidden transition hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#dfd4be,6px_6px_0_#241d18] ${
                              lifecycle === "completed" && !isPinned ? "opacity-95" : ""
                            }`}
                          >
                            {/* Nút Ghim Dự án lên đầu trang */}
                            <button
                              type="button"
                              disabled={isPinBusy}
                              onClick={() => void handleTogglePin(trip.id)}
                              title={isPinned ? "Bỏ ghim Dự án" : "Ghim Dự án lên đầu trang"}
                              aria-label={isPinned ? `Bỏ ghim ${trip.name}` : `Ghim ${trip.name} lên đầu trang`}
                              aria-pressed={isPinned}
                              className={`absolute top-2.5 right-2.5 z-10 flex h-7 w-7 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] text-[10px] font-extrabold shadow-[1px_1px_0_#241d18] transition before:absolute before:-inset-2 before:content-[''] active:translate-y-[1px] cursor-pointer disabled:opacity-60 sm:w-auto sm:px-1.5 ${
                                isPinned
                                  ? "bg-[#f2c068] text-[#241d18] hover:bg-[#e5b254]"
                                  : "bg-[#fffdf7]/95 text-bamboo-800 hover:bg-[#f2c068] hover:text-[#241d18]"
                              }`}
                            >
                              <Pin
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isPinned ? "fill-current" : ""
                                }`}
                              />
                              <span className="hidden sm:inline">
                                {isPinned ? "Đã ghim" : "Ghim"}
                              </span>
                            </button>

                            <Link
                              href={`/trips/${trip.id}`}
                              className="flex flex-1 flex-col justify-between"
                            >
                              {/* Thumbnail Pixel Art theo cài đặt của từng chuyến đi */}
                              <div className="relative">
                                <TripPixelThumbnail
                                  thumbnail={trip.thumbnail}
                                  icon={trip.emoji}
                                  index={idx}
                                />
                                <span
                                  className={`absolute -bottom-5 left-4 flex h-11 w-11 items-center justify-center rounded-none border-2 shadow-[3px_3px_0_#241d18] ${tileStyle}`}
                                >
                                  <TripIcon icon={trip.emoji} className="h-5 w-5" />
                                </span>
                                <span
                                  className={`absolute -bottom-3 right-3 border-2 border-[#241d18] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shadow-[2px_2px_0_#241d18] ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.text}
                                </span>
                              </div>

                              <div className="flex flex-1 flex-col justify-between p-4 pt-7">
                                <div className="space-y-3">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="break-words font-pixel text-[26px] leading-[1.05] text-bamboo-950 group-hover:text-[#b94e2a] transition">
                                      {trip.name}
                                    </h3>
                                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#f3ede0] text-bamboo-800 group-hover:bg-[#b94e2a] group-hover:text-white transition">
                                      <ArrowUpRight className="h-4 w-4" />
                                    </span>
                                  </div>

                                  {lifecycle === "upcoming" && (
                                    <TripCountdownCard
                                      startDate={trip.start_date}
                                      onReached={() => setTodayIso(getLocalIsoDate())}
                                    />
                                  )}

                                  {lifecycle === "ongoing" && (
                                    <HomeOngoingActivityCard
                                      days={schedule_days ?? []}
                                      items={schedule_items ?? []}
                                    />
                                  )}

                                  {/* Danh sách thành viên tham gia Dự án */}
                                  <div className="space-y-1.5 min-h-[2.5rem]">
                                    <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-bamboo-600">
                                      <Users className="h-3.5 w-3.5 text-[#2e5b45]" />
                                      <span>Thành viên ({members.length})</span>
                                    </p>
                                    {visibleMembers.length > 0 ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {visibleMembers.map((m) => (
                                          <span
                                            key={m.id}
                                            className="inline-flex items-center gap-1.5 border border-[#241d18] bg-[#f3ede0] px-1.5 py-0.5 text-[11px] font-bold text-bamboo-950 shadow-[1px_1px_0_#241d18]"
                                          >
                                            <UserDogAvatar
                                              avatarUrl={
                                                m.id === profile.id
                                                  ? myAvatarUrl
                                                  : m.avatar_url
                                              }
                                              displayName={m.display_name}
                                              size="xs"
                                              className="h-5 w-5"
                                              fallbackClassName="bg-[#233d32] text-[#f2c068]"
                                            />
                                            <span className="max-w-[110px] truncate">
                                              {m.display_name}
                                            </span>
                                          </span>
                                        ))}
                                        {extraCount > 0 && (
                                          <span className="border border-[#241d18] bg-[#e7decb] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-bamboo-800">
                                            +{extraCount}
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-bamboo-500">
                                        Chưa có thành viên
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t-2 border-dashed border-bamboo-200 text-xs tabular-nums">
                                  <span className="inline-flex items-center gap-1.5 text-bamboo-600 font-medium">
                                    <Calendar className="h-3.5 w-3.5 text-[#2f5d73]" />
                                    {formatDateRange(trip.start_date, trip.end_date)}
                                  </span>
                                  {trip.budget_vnd > 0 && (
                                    <span className="inline-flex items-center gap-1 font-bold text-bamboo-800">
                                      <Wallet className="h-3.5 w-3.5" />
                                      {formatVnd(trip.budget_vnd)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </Link>
                          </div>
                        );
                      })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>

      {/* Nút tạo Dự án dính viền phải trên mobile: chạm lần 1 mở rộng hiện chữ, chạm lần 2 mở form, thao tác khác tự thu gọn */}
      <div className="fixed right-0 bottom-5 z-30 pb-safe pointer-events-none md:hidden">
        <button
          ref={fabRef}
          type="button"
          aria-expanded={fabExpanded}
          aria-label={fabExpanded ? "Tạo Dự án mới" : "Mở nút Dự án mới"}
          onClick={() => {
            if (!fabExpanded) {
              setFabExpanded(true);
              return;
            }
            setFabExpanded(false);
            setOpenCreate(true);
          }}
          className={`pointer-events-auto flex min-h-[48px] items-center rounded-none border-2 border-r-0 border-[#241d18] bg-[#b94e2a] text-[#fffdf7] font-bold text-sm tracking-[-0.01em] shadow-[inset_2px_2px_0_#dd724d,inset_0_-2px_0_#7d3117,-3px_3px_0_#241d18,0_3px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#7d3117] transition-all duration-200 ease-out select-none cursor-pointer ${
            fabExpanded ? "pl-3.5 pr-4" : "px-3.5"
          }`}
        >
          <Plus className="h-5 w-5 shrink-0" />
          <span
            className={`grid overflow-hidden transition-[grid-template-columns,opacity,margin] duration-200 ease-out ${
              fabExpanded
                ? "ml-2 grid-cols-[1fr] opacity-100"
                : "ml-0 grid-cols-[0fr] opacity-0"
            }`}
          >
            <span className="min-w-0 overflow-hidden whitespace-nowrap">
              Dự án mới
            </span>
          </span>
        </button>
      </div>

      {/* Bottom Sheet / Modal tạo Dự án du lịch */}
      <BottomSheet
        open={openCreate}
        onOpenChange={setOpenCreate}
        title="Tạo Dự án du lịch mới"
        description="Bạn sẽ trở thành Chủ dự án và có thể mời, phân quyền hoặc gỡ bất kỳ thành viên nào trong nhóm."
      >
        <form onSubmit={handleCreateTrip} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Biểu tượng
            </label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
              {TRIP_ICON_CHOICES.map((choice) => (
                <button
                  key={choice.key}
                  type="button"
                  title={choice.label}
                  onClick={() => setEmoji(choice.key)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-none border-2 transition cursor-pointer ${
                    emoji === choice.key
                      ? "border-[#241d18] bg-bamboo-800 text-white shadow-[2px_2px_0_#241d18]"
                      : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-600 hover:border-[#241d18] hover:text-bamboo-950"
                  }`}
                >
                  <choice.Icon className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-bamboo-600">
              Chọn Thumbnail động cho Dự án
            </label>
            <TripThumbnailPicker value={thumbnail} onChange={setThumbnail} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Tên Dự án du lịch *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Chó đi Đà Lạt 2026"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-bamboo-200 bg-white px-4 py-3 text-bamboo-950 outline-none focus:border-bamboo-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-1.5">
              <label className="text-xs font-bold text-bamboo-950">
                Ngày đi
              </label>
              <PixelDateInput
                ariaLabel="Ngày đi"
                value={startDate}
                onChange={(val) => {
                  setStartDate(val);
                  if (val && endDate && endDate < val) {
                    setEndDate(val);
                  }
                }}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label className="text-xs font-bold text-bamboo-950">
                Ngày về
              </label>
              <PixelDateInput
                ariaLabel="Ngày về"
                value={endDate}
                min={startDate || undefined}
                onChange={setEndDate}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Ngân sách dự kiến cả nhóm (VNĐ)
            </label>
            <VndInput
              value={budget}
              onValueChange={setBudget}
              placeholder="VD: 5,000,000"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {BUDGET_PRESETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setBudget(val)}
                  className="rounded-none border-2 border-[#241d18] bg-[#fffdf7] px-3 py-1.5 text-xs font-bold tabular-nums text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
                >
                  {formatVnd(val)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Ghi chú ngắn
            </label>
            <textarea
              rows={2}
              placeholder="VD: Team 4 đứa, đi xe khách từ Cần Thơ..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-bamboo-200 bg-white px-4 py-2.5 text-bamboo-950 outline-none focus:border-bamboo-800"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Tạo Dự án"
            )}
          </Button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet / Modal đổi mật khẩu cá nhân */}
      <BottomSheet
        open={openPassword}
        onOpenChange={setOpenPassword}
        title="Đổi mật khẩu tài khoản"
        description={`Tài khoản: @${profile.username}`}
      >
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Mật khẩu hiện tại *
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Mật khẩu mới (ít nhất 6 ký tự) *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={changingPass}
          >
            {changingPass ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Lưu mật khẩu mới"
            )}
          </Button>
        </form>
      </BottomSheet>
      {/* Bottom Sheet / Modal chọn Avatar Chó cá nhân */}
      <DogAvatarPickerSheet
        open={openAvatar}
        onOpenChange={setOpenAvatar}
        currentAvatarUrl={myAvatarUrl}
        displayName={profile.display_name}
        username={profile.username}
        onSaved={(nextUrl) => {
          setMyAvatarUrl(nextUrl);
          router.refresh();
        }}
      />
    </div>
  );
}

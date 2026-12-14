"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Calendar as CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  Home,
  Images,
  Map as MapIcon,
  MapPin,
  Plus,
  Receipt,
  Refresh as RefreshCw,
  Users,
  Wallet,
  WarningDiamond as AlertTriangle,
} from "pixelarticons/react";
import type {
  ActivityType,
  ExpenseCategory,
  ExpensePaymentSource,
  GooglePlaceCandidate,
  ItineraryItem,
  SavedPlace,
  TripWorkspaceData,
} from "@/types/database";
import {
  findOngoingItineraryItem,
  getLocalTime24,
} from "@/lib/itinerary-current";
import {
  CATEGORY_META,
  cn,
  formatDateRange,
  formatNumberWithCommas,
  formatTime24,
} from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { PixelSelect } from "@/components/ui/pixel-select";
import { Time24Input } from "@/components/ui/time-24-input";
import { Button } from "@/components/ui/button";
import { VndInput } from "@/components/ui/vnd-input";
import { TripIcon } from "@/components/ui/app-icons";
import {
  isCustomThumbnailUrl,
  resolveTripScene,
  setProjectBackdropScene,
} from "@/components/pixel/lakeside-camp-scene";
import { ItineraryTab } from "@/components/trip/itinerary-tab";
import {
  MapPlacesTab,
  type PlaceFocusRequest,
} from "@/components/trip/map-places-tab";
import { ExpensesTab } from "@/components/trip/expenses-tab";
import { GalleryTab } from "@/components/trip/gallery-tab";
import { MediaUploadSheet } from "@/components/trip/media-upload-sheet";
import { useBackgroundUploader } from "@/components/trip/upload-queue";
import { ReceiptFilePicker } from "@/components/trip/receipt-file-picker";
import { MembersTab } from "@/components/trip/members-tab";
import { TripCountdownInlineBadge } from "@/components/trip/trip-countdown";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";
import type { RouteStop } from "@/lib/route-optimizer";

type MainTab = "itinerary" | "map" | "gallery" | "expenses" | "members";

const QUICK_AMOUNT_CHIPS = [50_000, 100_000, 200_000, 500_000];
const CURRENT_LOCATION_VALUE = "__current_location__";

export function TripWorkspace({
  initialData,
}: {
  initialData: TripWorkspaceData;
}) {
  const [data, setData] = useState<TripWorkspaceData>(initialData);
  const [navState, setNavState] = useState<{
    tab: MainTab;
    history: MainTab[];
  }>({ tab: "itinerary", history: [] });
  const activeTab = navState.tab;

  const setActiveTab = useCallback(
    (next: MainTab | ((prev: MainTab) => MainTab)) => {
      setNavState((curr) => {
        const resolved = typeof next === "function" ? next(curr.tab) : next;
        if (resolved === curr.tab) return curr;
        return {
          tab: resolved,
          history: [...curr.history.slice(-19), curr.tab],
        };
      });
    },
    []
  );

  const handleBackToPreviousTab = useCallback(() => {
    setNavState((curr) => {
      const nextHistory = [...curr.history];
      let prevTab = nextHistory.pop();
      while (prevTab && prevTab === curr.tab) {
        prevTab = nextHistory.pop();
      }
      return {
        tab: prevTab ?? "itinerary",
        history: nextHistory,
      };
    });
  }, []);
  const [isDesktop, setIsDesktop] = useState(false);
  const [mapMounted, setMapMounted] = useState(false);
  const [selectedDayId, setSelectedDayId] = useState<string>(
    initialData.days[0]?.id ?? ""
  );
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const initialFocusAppliedRef = useRef<string | null>(null);

  // Khi mở Dự án, tự động chọn đúng Ngày hôm nay & focus vào hoạt động đang diễn ra
  useEffect(() => {
    if (initialFocusAppliedRef.current === initialData.trip.id) return;
    initialFocusAppliedRef.current = initialData.trip.id;

    const ongoing = findOngoingItineraryItem(
      initialData.days,
      initialData.items
    );
    if (ongoing.day) {
      setSelectedDayId(ongoing.day.id);
    }
    if (ongoing.item) {
      setFocusedItemId(ongoing.item.id);
    }
  }, [initialData.trip.id, initialData.days, initialData.items]);
  const [focusPlaceRequest, setFocusPlaceRequest] =
    useState<PlaceFocusRequest | null>(null);
  const handlePlaceFocus = useCallback((request: PlaceFocusRequest) => {
    setFocusPlaceRequest((current) => (current === request ? null : current));
  }, []);
  const [directionRequest, setDirectionRequest] = useState<{
    destinationPlaceId: string;
    originPlaceId?: string | null;
  } | null>(null);
  const [multiStopRequest, setMultiStopRequest] = useState<{
    dayId?: string;
    dayLabel?: string;
    stops: RouteStop[];
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [realtimeLive, setRealtimeLive] = useState(true);
  const syncVersionRef = useRef<number>(initialData.trip.sync_version ?? 1);

  // Quick Action FAB sheet
  const [openQuickMenu, setOpenQuickMenu] = useState(false);
  const [galleryFilterItemId, setGalleryFilterItemId] = useState<string | null>(null);

  // Quick Upload Photo/Video sheet (từ nút Photo trong dấu + mobile)
  const [openQuickPhoto, setOpenQuickPhoto] = useState(false);
  const [quickPhotoDayId, setQuickPhotoDayId] = useState(
    initialData.days[0]?.id ?? ""
  );
  const [quickPhotoItemId, setQuickPhotoItemId] = useState("");

  // Theo dõi màn hình Desktop (>= 1024px) & giữ Bản đồ luôn được mount sau lần mở đầu tiên
  // để chuyển tab trên Mobile (Bản đồ -> Lịch trình -> Bản đồ) KHÔNG bao giờ bị load lại bản đồ
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) setMapMounted(true);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (activeTab === "map") {
      setMapMounted(true);
    }
  }, [activeTab]);

  // Khi mở một Dự án, đồng bộ hình nền mờ toàn trang theo đúng Thumbnail của Dự án đó (cảnh Pixel hoặc ảnh upload riêng)
  useEffect(() => {
    if (isCustomThumbnailUrl(data.trip.thumbnail)) {
      setProjectBackdropScene(data.trip.thumbnail!.trim());
    } else {
      const scene = resolveTripScene(data.trip.thumbnail, data.trip.emoji);
      setProjectBackdropScene(scene.id);
    }
  }, [data.trip.thumbnail, data.trip.emoji, activeTab]);

  // Khi rời Dự án quay về Trang chủ, trả lại hình nền mặc định toàn trang
  useEffect(() => {
    return () => {
      setProjectBackdropScene(null);
    };
  }, []);

  const [openAddItem, setOpenAddItem] = useState(false);
  const [itemTitle, setItemTitle] = useState("");
  const [itemDayId, setItemDayId] = useState(initialData.days[0]?.id ?? "");
  const [itemPlaceId, setItemPlaceId] = useState<string>("");
  const [itemType, setItemType] = useState<ActivityType>("food");
  const [itemTime, setItemTime] = useState("09:00");
  const [itemTransport, setItemTransport] = useState("");
  const [itemEstCost, setItemEstCost] = useState(0);
  const [itemPreBook, setItemPreBook] = useState(false);
  const [itemNote, setItemNote] = useState("");
  const [submittingItem, setSubmittingItem] = useState(false);
  const [itemGpsLoading, setItemGpsLoading] = useState(false);
  const [itemGpsError, setItemGpsError] = useState<string | null>(null);
  const [itemCurrentLocation, setItemCurrentLocation] =
    useState<GooglePlaceCandidate | null>(null);

  // Add Expense + Receipt Sheet state
  const [openAddExpense, setOpenAddExpense] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState(0);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("food");
  const [expPaymentSource, setExpPaymentSource] =
    useState<ExpensePaymentSource>("fund");
  const [expPaidBy, setExpPaidBy] = useState(initialData.currentUserId);
  const [expPlaceId, setExpPlaceId] = useState<string>("");
  const [expDayId, setExpDayId] = useState<string>(
    initialData.days[0]?.id ?? ""
  );
  const [expItemId, setExpItemId] = useState<string>("");
  const [expParticipants, setExpParticipants] = useState<string[]>(
    initialData.members.map((m) => m.user_id)
  );
  const [expNote, setExpNote] = useState("");
  const [expReceiptFiles, setExpReceiptFiles] = useState<File[]>([]);
  const [submittingExpense, setSubmittingExpense] = useState(false);

  const canEdit = data.myRole === "owner" || data.myRole === "editor";

  // Nhóm các điểm dừng theo từng ngày (đúng thứ tự ngày & hoạt động) cho Chuỗi chỉ đường phân theo ngày
  const dayRouteGroups = useMemo(() => {
    const placeById = new Map(data.places.map((p) => [p.id, p]));
    const itemsByDay = new Map<string, ItineraryItem[]>();
    for (const it of data.items) {
      const arr = itemsByDay.get(it.day_id) ?? [];
      arr.push(it);
      itemsByDay.set(it.day_id, arr);
    }
    const sortedDays = [...data.days].sort((a, b) => a.day_index - b.day_index);
    return sortedDays.map((day) => {
      const list = itemsByDay.get(day.id) ?? [];
      const stops: RouteStop[] = list
        .map((it) => {
          if (!it.place_id) return null;
          const place = placeById.get(it.place_id);
          if (!place) return null;
          return {
            id: place.id,
            name: place.name,
            lat: place.lat,
            lng: place.lng,
            itemId: it.id,
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

      return {
        dayId: day.id,
        dayLabel: day.label,
        dayDate: day.date,
        stops,
      };
    });
  }, [data.days, data.items, data.places]);

  // Danh sách ngày sắp theo day_index để chọn khi gắn chi phí
  const expenseDayOptions = useMemo(() => {
    const sortedDays = [...data.days].sort((a, b) => a.day_index - b.day_index);
    return [
      { value: "", label: "Tất cả ngày" },
      ...sortedDays.map((d) => ({
        value: d.id,
        label: d.label,
      })),
    ];
  }, [data.days]);

  // Danh sách hoạt động sắp theo ngày & thứ tự để chọn khi gắn ảnh/video hoặc khi chọn "Tất cả ngày"
  const expenseActivityOptions = useMemo(() => {
    const dayById = new Map(data.days.map((d) => [d.id, d]));
    return [
      { value: "", label: "-- Không gắn hoạt động --" },
      ...data.items.map((it) => {
        const dayLabel = dayById.get(it.day_id)?.label ?? "Lịch trình";
        const timePart = it.start_time
          ? ` · ${formatTime24(it.start_time, it.start_time)}`
          : "";
        return {
          value: it.id,
          label: `${dayLabel}${timePart} — ${it.title}`,
        };
      }),
    ];
  }, [data.days, data.items]);

  // Danh sách hoạt động lọc theo ngày đã chọn ở form Ghi chi phí
  const expenseActivityOptionsForSelectedDay = useMemo(() => {
    if (!expDayId) return expenseActivityOptions;
    const filtered = data.items.filter((it) => it.day_id === expDayId);
    return [
      {
        value: "",
        label:
          filtered.length > 0
            ? "-- Chọn hoạt động --"
            : "-- Ngày này chưa có hoạt động --",
      },
      ...filtered.map((it) => {
        const timePart = it.start_time
          ? `${formatTime24(it.start_time, it.start_time)} — `
          : "";
        return {
          value: it.id,
          label: `${timePart}${it.title}`,
        };
      }),
    ];
  }, [data.items, expDayId, expenseActivityOptions]);

  // Thứ tự các place_id theo đúng lịch trình (ngày tăng dần -> thứ tự hoạt động tăng dần)
  // Dùng để tự chọn "điểm liền trước -> điểm đang bấm chỉ đường"
  const tripRouteStops = useMemo(
    () => dayRouteGroups.flatMap((group) => group.stops),
    [dayRouteGroups]
  );
  const orderedItineraryPlaceIds = useMemo(
    () => tripRouteStops.map((stop) => stop.id),
    [tripRouteStops]
  );

  const refreshWorkspace = useCallback(async () => {
    try {
      setSyncing(true);
      const res = await fetch(`/api/trips/${data.trip.id}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const fresh = (await res.json()) as TripWorkspaceData;
      if (typeof fresh.trip.sync_version === "number") {
        syncVersionRef.current = fresh.trip.sync_version;
      }
      setData(fresh);
      if (fresh.days.length > 0) {
        setSelectedDayId((prev) =>
          fresh.days.some((d) => d.id === prev) ? prev : fresh.days[0].id
        );
      } else {
        setSelectedDayId("");
      }
    } finally {
      setSyncing(false);
    }
  }, [data.trip.id]);

  // Hàng đợi upload tác vụ nền (mỗi tệp hiển thị trực tiếp như 1 media object có trạng thái riêng)
  const uploader = useBackgroundUploader(
    data.trip.id,
    data.currentUserId,
    refreshWorkspace
  );

  const mergedAttachments = useMemo(
    () => [...uploader.pendingAttachments, ...data.attachments],
    [uploader.pendingAttachments, data.attachments]
  );

  const pendingReceipts = useMemo(
    () => uploader.pendingAttachments.filter((a) => a.kind === "receipt"),
    [uploader.pendingAttachments]
  );

  const galleryCount = useMemo(
    () =>
      mergedAttachments.filter(
        (a) => a.kind === "photo" || (Boolean(a.itinerary_item_id) && a.kind !== "receipt")
      ).length,
    [mergedAttachments]
  );

  // Áp dụng thứ tự tối ưu từ Chuỗi chỉ đường vào lịch trình của 1 ngày
  async function handleApplyOptimizedDayOrder(
    dayId: string,
    orderedItemIds: string[]
  ) {
    const dayItemsSorted = data.items.filter((it) => it.day_id === dayId);

    const orderedSet = new Set(orderedItemIds);
    const byId = new Map(dayItemsSorted.map((it) => [it.id, it]));
    const queue = orderedItemIds
      .map((id) => byId.get(id))
      .filter((it): it is ItineraryItem => Boolean(it));

    // Giữ nguyên vị trí các hoạt động không gắn địa điểm, sắp lại đúng các slot có địa điểm
    let qIdx = 0;
    const merged = dayItemsSorted.map((item) => {
      if (orderedSet.has(item.id) && qIdx < queue.length) {
        return queue[qIdx++];
      }
      return item;
    });

    const res = await fetch(`/api/trips/${data.trip.id}/items`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reorder: merged.map((it, idx) => ({
          id: it.id,
          sort_order: idx,
        })),
      }),
    });

    if (!res.ok) {
      toast.error("Không thể cập nhật thứ tự lịch trình");
      return;
    }

    showAchievementToast({
      heading: "Đã áp dụng lộ trình!",
      title: "Đã sắp xếp lại lịch trình theo đường ngắn nhất",
      variant: "advancement",
    });
    await refreshWorkspace();
  }

  // Lưu bản snapshot nhẹ ở thiết bị để xem lại lịch trình khi mất sóng & tự đồng bộ khi có mạng lại
  useEffect(() => {
    try {
      localStorage.setItem(
        `traveldogs:trip-cache:${data.trip.id}`,
        JSON.stringify({
          cachedAt: Date.now(),
          trip: data.trip,
          days: data.days,
          items: data.items,
          places: data.places,
          expenses: data.expenses,
        })
      );
    } catch {
      // Bỏ qua nếu đầy bộ nhớ localStorage
    }
  }, [data.trip, data.days, data.items, data.places, data.expenses]);

  useEffect(() => {
    const handleBackOnline = () => {
      void refreshWorkspace();
    };
    window.addEventListener("online", handleBackOnline);
    return () => window.removeEventListener("online", handleBackOnline);
  }, [refreshWorkspace]);

  // Đồng bộ tự động tối ưu cho Vercel Serverless (Smart Polling theo sync_version)
  // Chỉ gọi endpoint siêu nhẹ khi tab đang hiển thị & chỉ tải lại toàn bộ workspace khi có thay đổi
  useEffect(() => {
    const tripId = data.trip.id;
    let cancelled = false;
    let inFlight = false;

    const checkVersion = async () => {
      if (cancelled || inFlight) return;
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setRealtimeLive(false);
        return;
      }

      inFlight = true;
      try {
        const res = await fetch(`/api/trips/${tripId}/version`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) setRealtimeLive(false);
          return;
        }
        const payload = (await res.json()) as { version?: number };
        if (cancelled) return;
        setRealtimeLive(true);

        if (
          typeof payload.version === "number" &&
          payload.version !== syncVersionRef.current
        ) {
          syncVersionRef.current = payload.version;
          await refreshWorkspace();
        }
      } catch {
        if (!cancelled) setRealtimeLive(false);
      } finally {
        inFlight = false;
      }
    };

    void checkVersion();
    const interval = setInterval(() => {
      void checkVersion();
    }, 5_000);

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, [data.trip.id, refreshWorkspace]);

  const fetchCurrentLocationForActivity = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setItemGpsError("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }

    setItemGpsLoading(true);
    setItemGpsError(null);

    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12_000,
          maximumAge: 30_000,
        });
      });

      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));

      let resolved: GooglePlaceCandidate = {
        googlePlaceId: `gps:${lat},${lng}`,
        name: `Vị trí hiện tại (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        lat,
        lng,
        googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        category: "other",
      };

      try {
        const revRes = await fetch("/api/places/reverse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat, lng }),
        });
        if (revRes.ok) {
          const revJson = (await revRes.json()) as {
            place?: GooglePlaceCandidate;
          };
          if (revJson.place) {
            resolved = {
              ...revJson.place,
              googleMapsUri:
                revJson.place.googleMapsUri ||
                `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
            };
          }
        }
      } catch {
        // Giữ fallback theo tọa độ GPS
      }

      setItemCurrentLocation(resolved);
      setItemTitle((prev) => (prev.trim() ? prev : resolved.name));
    } catch (err) {
      const geoErr = err as { code?: number } | null;
      if (geoErr?.code === 1) {
        setItemGpsError("Bạn đã từ chối quyền định vị. Hãy bật GPS để dùng vị trí hiện tại.");
      } else {
        setItemGpsError("Không thể lấy vị trí hiện tại. Hãy thử lại ngoài trời hoặc kiểm tra GPS.");
      }
    } finally {
      setItemGpsLoading(false);
    }
  }, []);

  function triggerAddActivity(opts?: { dayId?: string; place?: SavedPlace }) {
    const ongoing = findOngoingItineraryItem(data.days, data.items);
    setItemDayId(
      opts?.dayId || ongoing.day?.id || selectedDayId || data.days[0]?.id || ""
    );
    setItemPlaceId(opts?.place?.id ?? "");
    setItemCurrentLocation(null);
    setItemGpsError(null);
    setItemGpsLoading(false);
    setItemTitle(opts?.place?.name ?? "");
    setItemType(opts?.place?.category ?? "food");
    setItemTime(ongoing.day ? getLocalTime24() : "09:00");
    setItemTransport("");
    setItemEstCost(0);
    setItemPreBook(false);
    setItemNote("");
    setOpenAddItem(true);
  }

  function triggerQuickPhoto() {
    const ongoing = findOngoingItineraryItem(data.days, data.items);
    setQuickPhotoDayId(
      ongoing.day?.id ?? selectedDayId ?? data.days[0]?.id ?? ""
    );
    setQuickPhotoItemId(ongoing.item?.id ?? "");
    setOpenQuickPhoto(true);
  }

  function triggerAddExpense(opts?: {
    place?: SavedPlace;
    item?: ItineraryItem;
  }) {
    const ongoing = opts?.item
      ? { day: null, item: null }
      : findOngoingItineraryItem(data.days, data.items);
    const defaultItem = opts?.item ?? ongoing.item;

    setExpTitle(opts?.item?.title ?? opts?.place?.name ?? "");
    setExpAmount(opts?.item?.estimated_cost_vnd ?? 0);
    setExpCategory(
      opts?.place?.category ??
        (opts?.item?.type && opts.item.type !== "sleep"
          ? opts.item.type
          : "food")
    );
    setExpPaymentSource("fund");
    setExpPaidBy(data.currentUserId);
    setExpPlaceId(
      opts?.place?.id ?? defaultItem?.place_id ?? ""
    );
    setExpDayId(
      opts?.item?.day_id ??
        ongoing.day?.id ??
        selectedDayId ??
        data.days[0]?.id ??
        ""
    );
    setExpItemId(defaultItem?.id ?? "");
    setExpParticipants(data.members.map((m) => m.user_id));
    setExpNote("");
    setExpReceiptFiles([]);
    setOpenAddExpense(true);
  }

  async function handleSubmitAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemTitle.trim() || !itemDayId) {
      toast.error("Nhập tên hoạt động và chọn ngày nhé");
      return;
    }

    try {
      setSubmittingItem(true);

      let resolvedPlaceId: string | null = itemPlaceId || null;
      if (itemPlaceId === CURRENT_LOCATION_VALUE) {
        if (!itemCurrentLocation) {
          toast.error("Chưa lấy được vị trí hiện tại, hãy thử lại hoặc chọn địa điểm khác");
          return;
        }
        const placeRes = await fetch(`/api/trips/${data.trip.id}/places`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            google_place_id: itemCurrentLocation.googlePlaceId,
            name: itemTitle.trim() || itemCurrentLocation.name,
            address: itemCurrentLocation.address,
            lat: itemCurrentLocation.lat,
            lng: itemCurrentLocation.lng,
            google_maps_uri:
              itemCurrentLocation.googleMapsUri ||
              `https://www.google.com/maps/search/?api=1&query=${itemCurrentLocation.lat},${itemCurrentLocation.lng}`,
            category: itemType === "sleep" ? "hotel" : itemType,
          }),
        });
        const placeJson = (await placeRes.json().catch(() => ({}))) as {
          place?: { id: string };
          error?: string;
        };
        if (!placeRes.ok || !placeJson.place?.id) {
          toast.error(placeJson.error ?? "Không thể lưu vị trí hiện tại");
          return;
        }
        resolvedPlaceId = placeJson.place.id;
      }

      const res = await fetch(`/api/trips/${data.trip.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day_id: itemDayId,
          place_id: resolvedPlaceId,
          title: itemTitle.trim(),
          type: itemType,
          start_time: itemTime || "",
          transport: itemTransport.trim() || null,
          estimated_cost_vnd: itemEstCost,
          pre_book: itemPreBook,
          note: itemNote.trim() || null,
        }),
      });
      const resData = (await res.json()) as { item?: ItineraryItem | null; error?: string };
      if (!res.ok || !resData.item) {
        toast.error(resData.error ?? "Không thể thêm hoạt động");
        return;
      }

      const { item } = resData;
      toast.success("Đã thêm vào lịch trình!");
      setOpenAddItem(false);
      setSelectedDayId(item.day_id);
      setFocusedItemId(item.id);
      setFocusPlaceRequest(item.place_id ? { placeId: item.place_id } : null);
      setActiveTab("itinerary");
      await refreshWorkspace();
    } finally {
      setSubmittingItem(false);
    }
  }

  async function handleSubmitAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const amountNum = expAmount;
    if (!expTitle.trim() || !amountNum || amountNum <= 0) {
      toast.error("Nhập tên khoản chi và số tiền hợp lệ");
      return;
    }
    if (expParticipants.length === 0) {
      toast.error("Chọn ít nhất 1 người tham gia chia tiền");
      return;
    }

    try {
      setSubmittingExpense(true);
      const res = await fetch(`/api/trips/${data.trip.id}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: expTitle.trim(),
          amount_vnd: amountNum,
          category: expCategory,
          payment_source: expPaymentSource,
          paid_by: expPaidBy,
          place_id: expPlaceId || null,
          itinerary_item_id: expItemId || null,
          split_type: "equal",
          participant_ids: expParticipants,
          note: expNote.trim() || null,
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        toast.error(resData.error ?? "Không thể lưu chi phí");
        return;
      }

      // Đẩy toàn bộ ảnh hóa đơn gốc vào hàng đợi tải ngầm lên Google Drive 2TB (không cần chờ nén)
      if (expReceiptFiles.length > 0 && resData.expense?.id) {
        uploader.enqueueFiles(
          expReceiptFiles.map((file) => ({
            file,
            kind: "receipt",
            expenseId: resData.expense.id,
            caption: expTitle.trim() || null,
            targetLabel: `Hóa đơn: ${expTitle.trim()}`,
          }))
        );
      }

      toast.success(
        expReceiptFiles.length > 0
          ? `Đã ghi nhận chi phí! Đang tải ${expReceiptFiles.length} ảnh hóa đơn...`
          : "Đã ghi nhận chi phí!"
      );
      setOpenAddExpense(false);
      setActiveTab("expenses");
      await refreshWorkspace();
    } finally {
      setSubmittingExpense(false);
    }
  }

  function toggleParticipant(userId: string) {
    setExpParticipants((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-transparent">
      {/* Top Nav Bar — Rừng Thông Ven Hồ (#233D32) phong cách Pixel Art */}
      <header className="sticky top-0 z-30 border-b-[3px] border-[#162920] bg-[#233d32] text-[#f6f1e3] pt-safe">
        <div className="mx-auto flex h-[58px] lg:h-[64px] w-full items-center justify-between gap-2 px-2.5 lg:gap-3 lg:px-6">
          {/* Trái: Ở Lịch trình là nút Home về trang chủ; ở mọi tab khác là ChevronLeft quay lại trang trước */}
          <div className="flex items-center gap-2 lg:gap-2.5 min-w-0 flex-1 lg:flex-initial">
            {activeTab === "itinerary" ? (
              <Link
                href="/"
                aria-label="Về trang chủ danh sách Dự án"
                title="Về trang chủ (Danh sách Dự án)"
                className="flex h-9 w-9 lg:h-10 lg:w-10 shrink-0 items-center justify-center rounded-none border-2 border-[#162920] bg-[#182d24] text-[#f6f1e3] shadow-[inset_2px_2px_0_#2c4d3f,2px_2px_0_#162920] hover:bg-[#2c4d3f] active:translate-y-[1px] transition"
              >
                <Home className="h-4.5 w-4.5 lg:h-5 lg:w-5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleBackToPreviousTab}
                aria-label="Quay lại trang trước"
                title="Quay lại trang trước"
                className="flex h-9 w-9 lg:h-10 lg:w-10 shrink-0 items-center justify-center rounded-none border-2 border-[#162920] bg-[#182d24] text-[#f6f1e3] shadow-[inset_2px_2px_0_#2c4d3f,2px_2px_0_#162920] hover:bg-[#2c4d3f] active:translate-y-[1px] transition cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <div className="min-w-0 flex-1 lg:flex-initial">
              <div className="flex items-center gap-1.5">
                <TripIcon icon={data.trip.emoji} className="h-4 w-4 lg:h-5 lg:w-5 shrink-0 text-[#f2c068]" />
                <h1 className="truncate font-pixel text-xl leading-none text-[#f6f1e3] lg:text-[28px] [text-shadow:2px_2px_0_#162920]">
                  {data.trip.name}
                </h1>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] leading-tight text-[#b7cfc2]">
                <span className="truncate">
                  {formatDateRange(data.trip.start_date, data.trip.end_date)} ·{" "}
                  {data.members.length} thành viên
                </span>
                <TripCountdownInlineBadge
                  startDate={data.trip.start_date}
                  className="hidden lg:inline-flex"
                />
              </div>
            </div>
          </div>

          {/* Giữa (chỉ Desktop >= 1024px): Thanh Tab điều hướng Pixel trong khung gỗ thông */}
          <nav
            aria-label="Điều hướng desktop"
            className="hidden lg:flex items-center gap-1 rounded-none border-2 border-[#162920] bg-[#182d24] p-1 shadow-[inset_2px_2px_0_#11211a]"
          >
            {(
              [
                { id: "itinerary", label: "Lịch trình & Bản đồ", icon: CalendarDays },
                { id: "map", label: "Kho địa điểm", icon: MapIcon },
                {
                  id: "gallery",
                  label: galleryCount > 0 ? `Gallery (${galleryCount})` : "Gallery",
                  icon: Images,
                },
                { id: "expenses", label: "Chi phí & Hóa đơn", icon: Wallet },
                { id: "members", label: "Nhóm & Mời", icon: Users },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex h-9 items-center gap-2 rounded-none px-3.5 text-xs font-bold transition cursor-pointer",
                    active
                      ? "border-2 border-[#241d18] bg-[#f3ede0] text-[#241d18] shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#101f18]"
                      : "border-2 border-transparent text-[#b7cfc2] hover:bg-[#233d32] hover:text-[#f6f1e3]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Phải: Đếm ngược + Nút Gallery góc phải trên Mobile / Hành động nhanh + Trạng thái Realtime trên Desktop */}
          <div className="flex items-center gap-1.5 shrink-0">
            <TripCountdownInlineBadge
              startDate={data.trip.start_date}
              className="lg:hidden py-1"
            />

            <button
              type="button"
              onClick={() => {
                setOpenQuickMenu(false);
                setActiveTab((prev) => (prev === "gallery" ? "itinerary" : "gallery"));
              }}
              aria-label="Mở Gallery"
              title="Gallery ảnh & video"
              className={cn(
                "lg:hidden relative flex h-9 items-center gap-1 rounded-none border-2 px-2 text-xs font-extrabold transition active:translate-y-[1px] cursor-pointer",
                activeTab === "gallery"
                  ? "border-[#241d18] bg-[#f2c068] text-[#241d18] shadow-[2px_2px_0_#162920]"
                  : "border-[#162920] bg-[#182d24] text-[#f6f1e3] shadow-[inset_2px_2px_0_#2c4d3f,2px_2px_0_#162920] hover:bg-[#2c4d3f]"
              )}
            >
              {uploader.activeCount > 0 ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#f2c068]" />
              ) : (
                <Images className="h-4 w-4 shrink-0" />
              )}
              {galleryCount > 0 && (
                <span className="text-[10px] leading-none tabular-nums">
                  {galleryCount}
                </span>
              )}
            </button>

            <div className="hidden lg:flex items-center gap-2 mr-1">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => triggerAddExpense()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-none border-2 border-[#162920] bg-[#182d24] px-3 text-xs font-bold text-[#f6f1e3] shadow-[inset_2px_2px_0_#2b4a3d,2px_2px_0_#162920] hover:bg-[#2c4d3f] active:translate-y-[1px] transition cursor-pointer"
                >
                  <Receipt className="h-4 w-4 text-[#f2c068]" />
                  Ghi chi phí
                </button>
              )}
              <Button
                type="button"
                size="sm"
                variant="campfire"
                disabled={!canEdit}
                className="disabled:grayscale"
                onClick={() => triggerAddActivity()}
              >
                <Plus className="h-4 w-4" />
                Hoạt động
              </Button>
            </div>

            <span
              title={realtimeLive ? "Đang đồng bộ realtime" : "Đang kết nối"}
              className={cn(
                "hidden lg:inline-flex items-center gap-1.5 rounded-none border-2 px-2 py-1 font-pixel text-base leading-none",
                realtimeLive
                  ? "border-[#162920] bg-[#182d24] text-[#9be0b5]"
                  : "border-[#162920] bg-[#182d24] text-[#b7cfc2]"
              )}
            >
              <span
                className={cn(
                  "h-2 w-2",
                  realtimeLive ? "bg-[#f2c068] animate-pulse" : "bg-[#b7cfc2]"
                )}
              />
              {realtimeLive ? "LIVE" : "SYNC"}
            </span>

            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              aria-label="Làm mới dữ liệu"
              className="hidden lg:flex h-10 w-10 items-center justify-center rounded-none border-2 border-transparent text-[#b7cfc2] hover:border-[#162920] hover:bg-[#182d24] hover:text-[#f2c068] active:translate-y-[1px] transition cursor-pointer"
            >
              <RefreshCw
                className={cn("h-4 w-4", syncing && "animate-spin")}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Nội dung Tab đang chọn — giữ Lịch trình & Bản đồ persistent để chuyển tab trên mobile KHÔNG bị reload bản đồ */}
      <main className="flex-1 w-full">
        <div
          className={cn(
            activeTab === "itinerary"
              ? "lg:grid lg:grid-cols-12 lg:h-[calc(100dvh-64px)] lg:overflow-hidden"
              : activeTab === "map"
                ? "block"
                : "hidden"
          )}
        >
          {/* Cột trái trên Desktop (toàn chiều rộng trên Mobile khi ở tab Lịch trình) */}
          <div
            className={cn(
              activeTab === "itinerary"
                ? "block lg:col-span-6 xl:col-span-5 lg:h-full lg:overflow-y-auto lg:border-r lg:border-bamboo-200/80"
                : "hidden"
            )}
          >
            <ItineraryTab
              tripId={data.trip.id}
              canEdit={canEdit}
              days={data.days}
              items={data.items}
              places={data.places}
              expenses={data.expenses}
              attachments={mergedAttachments}
              members={data.members}
              selectedDayId={selectedDayId}
              focusedItemId={focusedItemId}
              tripRouteStops={tripRouteStops}
              onSelectDay={setSelectedDayId}
              onRefresh={refreshWorkspace}
              onOpenPlaceOnMap={(itemId, placeId) => {
                setFocusedItemId(itemId);
                setFocusPlaceRequest({ placeId });
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setActiveTab("map");
                }
              }}
              onDirectToPlaceOnMap={(destinationPlaceId, originPlaceId) => {
                setDirectionRequest({ destinationPlaceId, originPlaceId });
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setActiveTab("map");
                }
              }}
              onOpenRoute={(stops, day) => {
                setMultiStopRequest({
                  dayId: day?.id,
                  dayLabel: day?.label ?? "toàn chuyến",
                  stops,
                });
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setActiveTab("map");
                }
              }}
              onOpenAddItem={(dayId) => triggerAddActivity({ dayId })}
              onAddExpenseForItem={(item) => triggerAddExpense({ item })}
              onOpenGalleryForItem={(itemId) => {
                setGalleryFilterItemId(itemId);
                setActiveTab("gallery");
              }}
              onQuickUploadForItem={(item, files) => {
                uploader.enqueueFiles(
                  files.map((file) => ({
                    file,
                    kind: "photo",
                    itineraryItemId: item.id,
                    targetLabel: item.title,
                  }))
                );
              }}
              onEnqueueUpload={uploader.enqueueFiles}
              onRetryUpload={uploader.retryJob}
              onCancelUpload={uploader.removeJob}
            />
          </div>

          {/* 1 instance Bản đồ duy nhất: ẩn bằng CSS thay vì unmount khi đổi tab */}
          {mapMounted && (
            <div
              className={cn(
                activeTab === "map"
                  ? "block w-full"
                  : "hidden lg:block lg:col-span-6 xl:col-span-7 lg:h-full lg:p-3 lg:bg-transparent"
              )}
            >
              <div
                className={cn(
                  "h-full w-full",
                  activeTab === "itinerary" &&
                    "overflow-hidden rounded-none border-[3px] border-[#241d18] bg-[#fffdf7] shadow-[5px_5px_0_#241d18]"
                )}
              >
                <MapPlacesTab
                  tripId={data.trip.id}
                  canEdit={canEdit}
                  places={data.places}
                  expenses={data.expenses}
                  orderedItineraryPlaceIds={orderedItineraryPlaceIds}
                  dayRouteGroups={dayRouteGroups}
                  activeDayId={selectedDayId}
                  focusPlaceRequest={focusPlaceRequest}
                  onPlaceFocusHandled={handlePlaceFocus}
                  directionRequest={directionRequest}
                  onDirectionHandled={() => setDirectionRequest(null)}
                  multiStopRequest={multiStopRequest}
                  onMultiStopHandled={() => setMultiStopRequest(null)}
                  onApplyOptimizedDayOrder={handleApplyOptimizedDayOrder}
                  variant={
                    activeTab === "map" || !isDesktop ? "full" : "split-pane"
                  }
                  onPlacesChange={refreshWorkspace}
                  onAddPlaceToItinerary={(place) =>
                    triggerAddActivity({ place })
                  }
                  onAddExpenseForPlace={(place) => triggerAddExpense({ place })}
                />
              </div>
            </div>
          )}
        </div>

        {activeTab === "gallery" && (
          <GalleryTab
            tripId={data.trip.id}
            canEdit={canEdit}
            days={data.days}
            items={data.items}
            places={data.places}
            members={data.members}
            attachments={mergedAttachments}
            initialFilterItemId={galleryFilterItemId}
            onClearInitialFilter={() => setGalleryFilterItemId(null)}
            onEnqueueUpload={uploader.enqueueFiles}
            onRetryUpload={uploader.retryJob}
            onCancelUpload={uploader.removeJob}
            onRefresh={refreshWorkspace}
          />
        )}

        {activeTab === "expenses" && (
          <ExpensesTab
            tripId={data.trip.id}
            budgetVnd={data.trip.budget_vnd}
            canEdit={canEdit}
            members={data.members}
            days={data.days}
            items={data.items}
            places={data.places}
            expenses={data.expenses}
            fundContributions={data.fundContributions ?? []}
            attachmentsCount={data.attachments.length}
            pendingReceipts={pendingReceipts}
            onRefresh={refreshWorkspace}
            onOpenAddExpense={() => triggerAddExpense()}
            onEnqueueUpload={uploader.enqueueFiles}
            onRetryUpload={uploader.retryJob}
            onCancelUpload={uploader.removeJob}
          />
        )}

        {activeTab === "members" && (
          <MembersTab
            trip={data.trip}
            myRole={data.myRole}
            mySystemRole={data.mySystemRole}
            currentUserId={data.currentUserId}
            members={data.members}
            onRefresh={refreshWorkspace}
          />
        )}
      </main>

      {/* Nền phủ nhẹ khi mở menu vòng cung từ nút + trên mobile */}
      {canEdit && openQuickMenu && (
        <div
          aria-hidden="true"
          onClick={() => setOpenQuickMenu(false)}
          className="fixed inset-0 z-30 bg-[#1a1410]/50 transition-opacity duration-200 lg:hidden"
        />
      )}

      {/* Floating Lakeside Pine Pixel Bottom Dock — chỉ hiện trên Mobile/Tablet (< 1024px) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-safe lg:hidden">
        <nav
          aria-label="Điều hướng chuyến đi"
          className="pixel-panel-pine pointer-events-auto relative mx-auto mb-1 grid max-w-md grid-cols-5 items-center px-2 py-1.5"
        >
          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              setActiveTab("itinerary");
            }}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-none transition cursor-pointer",
              activeTab === "itinerary"
                ? "text-[#f2c068] font-bold bg-[#182d24] border border-[#3a6150]"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <CalendarDays className="h-5 w-5" />
            <span className="text-[10px]">Lịch trình</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              setActiveTab("map");
            }}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-none transition cursor-pointer",
              activeTab === "map"
                ? "text-[#f2c068] font-bold bg-[#182d24] border border-[#3a6150]"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <MapIcon className="h-5 w-5" />
            <span className="text-[10px]">Bản đồ</span>
          </button>

          {/* Nút FAB Lửa Trại Pixel trung tâm + Menu vòng cung bung các icon quanh dấu + */}
          <div className="relative flex justify-center">
            {canEdit && (
              [
                {
                  key: "activity",
                  label: "Hoạt động",
                  icon: CalendarDays,
                  iconColor: "text-[#6b442a]",
                  offset: "translate(calc(-50% - 76px), calc(-50% - 62px))",
                  delay: "0ms",
                  onClick: () => {
                    setOpenQuickMenu(false);
                    triggerAddActivity();
                  },
                },
                {
                  key: "expense",
                  label: "Chi phí",
                  icon: Receipt,
                  iconColor: "text-[#b94e2a]",
                  offset: "translate(-50%, calc(-50% - 96px))",
                  delay: "40ms",
                  onClick: () => {
                    setOpenQuickMenu(false);
                    triggerAddExpense();
                  },
                },
                {
                  key: "photo",
                  label: "Photo",
                  icon: Camera,
                  iconColor: "text-[#2f5d73]",
                  offset: "translate(calc(-50% + 76px), calc(-50% - 62px))",
                  delay: "80ms",
                  onClick: () => {
                    setOpenQuickMenu(false);
                    triggerQuickPhoto();
                  },
                },
              ] as const
            ).map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.key}
                  type="button"
                  tabIndex={openQuickMenu ? 0 : -1}
                  aria-label={action.label}
                  onClick={action.onClick}
                  style={{
                    transform: openQuickMenu
                      ? `${action.offset} scale(1)`
                      : "translate(-50%, -50%) scale(0.35)",
                    transitionDelay: openQuickMenu ? action.delay : "0ms",
                  }}
                  className={cn(
                    "absolute left-1/2 top-1/2 flex flex-col items-center gap-1 transition-all duration-200 ease-out cursor-pointer",
                    openQuickMenu
                      ? "opacity-100 pointer-events-auto"
                      : "opacity-0 pointer-events-none"
                  )}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#fffdf7] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#dfd4be,3px_3px_0_#241d18] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">
                    <Icon className={cn("h-5 w-5", action.iconColor)} />
                  </span>
                  <span className="whitespace-nowrap border border-[#162920] bg-[#233d32] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#f6f1e3] shadow-[2px_2px_0_#162920]">
                    {action.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setOpenQuickMenu((prev) => !prev)}
              aria-label={canEdit && openQuickMenu ? "Đóng menu thêm nhanh" : "Thêm nhanh"}
              aria-expanded={canEdit && openQuickMenu}
              className={cn(
                "relative z-10 flex h-11 w-11 items-center justify-center rounded-none border-2 border-[#162920] transition-all duration-200 enabled:cursor-pointer enabled:active:translate-x-[2px] enabled:active:translate-y-[2px] enabled:active:shadow-none",
                !canEdit
                  ? "cursor-not-allowed bg-neutral-700 text-neutral-300"
                  : openQuickMenu
                    ? "bg-[#182d24] text-[#f2c068] shadow-[inset_2px_2px_0_#2c4d3f,2px_2px_0_#162920]"
                    : "bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117,2px_2px_0_#162920] hover:bg-[#9e3f20]"
              )}
            >
              <Plus
                className={cn(
                  "h-5 w-5 transition-transform duration-200 ease-out",
                  canEdit && openQuickMenu && "rotate-45"
                )}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              setActiveTab("expenses");
            }}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-none transition cursor-pointer",
              activeTab === "expenses"
                ? "text-[#f2c068] font-bold bg-[#182d24] border border-[#3a6150]"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <Wallet className="h-5 w-5" />
            <span className="text-[10px]">Chi phí</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              setActiveTab("members");
            }}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-none transition cursor-pointer",
              activeTab === "members"
                ? "text-[#f2c068] font-bold bg-[#182d24] border border-[#3a6150]"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <Users className="h-5 w-5" />
            <span className="text-[10px]">Nhóm</span>
          </button>
        </nav>
      </div>

      {/* Bottom Sheet: Thêm hoạt động */}
      <BottomSheet
        open={openAddItem}
        onOpenChange={setOpenAddItem}
        title="Thêm hoạt động mới"
      >
        <form onSubmit={handleSubmitAddItem} className="space-y-3.5">
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Tên hoạt động *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Ăn sáng Mì Quảng Dì Út"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">Ngày</label>
              <div className="mt-1">
                <PixelSelect
                  ariaLabel="Chọn ngày"
                  value={itemDayId}
                  onValueChange={setItemDayId}
                  options={data.days.map((d) => ({
                    value: d.id,
                    label: d.label,
                  }))}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Giờ (24h)
              </label>
              <div className="mt-1">
                <Time24Input
                  value={itemTime}
                  onValueChange={setItemTime}
                  ariaLabel="Giờ bắt đầu (24h)"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">Loại</label>
              <div className="mt-1">
                <PixelSelect
                  ariaLabel="Loại hoạt động"
                  value={itemType}
                  onValueChange={(val) => setItemType(val as ActivityType)}
                  options={(
                    [
                      "food",
                      "coffee",
                      "photo",
                      "travel",
                      "hotel",
                      "shop",
                      "night",
                      "sleep",
                      "other",
                    ] as ActivityType[]
                  ).map((t) => ({
                    value: t,
                    label: CATEGORY_META[t].label,
                  }))}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Dự kiến (VNĐ)
              </label>
              <div className="mt-1">
                <VndInput
                  value={itemEstCost}
                  onValueChange={setItemEstCost}
                  placeholder="0"
                  className="py-3 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Địa điểm (tùy chọn)
            </label>
            <div className="mt-1">
              <PixelSelect
                ariaLabel="Chọn địa điểm hoặc vị trí hiện tại"
                value={itemPlaceId}
                onValueChange={(pid) => {
                  setItemPlaceId(pid);
                  if (pid === CURRENT_LOCATION_VALUE) {
                    void fetchCurrentLocationForActivity();
                    return;
                  }
                  setItemCurrentLocation(null);
                  setItemGpsError(null);
                  const found = data.places.find((p) => p.id === pid);
                  if (found && !itemTitle.trim()) {
                    setItemTitle(found.name);
                    setItemType(found.category);
                  }
                }}
                options={[
                  { value: "", label: "-- Không gắn địa điểm --" },
                  { value: CURRENT_LOCATION_VALUE, label: "Vị trí hiện tại (GPS)" },
                  ...data.places.map((p) => ({
                    value: p.id,
                    label: `${p.name} (${CATEGORY_META[p.category].label})`,
                  })),
                ]}
              />
            </div>

            {itemPlaceId === CURRENT_LOCATION_VALUE && (
              <div className="mt-2 border-2 border-[#241d18] bg-[#e5f0f4] p-2.5 text-xs text-[#1e4354]">
                {itemGpsLoading ? (
                  <div className="flex items-center gap-2 font-bold">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Đang lấy tọa độ GPS hiện tại...</span>
                  </div>
                ) : itemGpsError ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#b44c43]">{itemGpsError}</span>
                    <button
                      type="button"
                      onClick={() => void fetchCurrentLocationForActivity()}
                      className="shrink-0 border border-[#241d18] bg-[#fffdf7] px-2 py-1 text-[11px] font-extrabold text-[#241d18] cursor-pointer"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : itemCurrentLocation ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 font-extrabold text-[#241d18]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2f5d73]" />
                        <span className="truncate">{itemCurrentLocation.name}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-[#554b41]">
                        {itemCurrentLocation.address}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchCurrentLocationForActivity()}
                      title="Cập nhật lại GPS"
                      className="shrink-0 border border-[#241d18] bg-[#fffdf7] px-2 py-1 text-[11px] font-extrabold text-[#241d18] hover:bg-[#efe7d6] cursor-pointer"
                    >
                      Lấy lại
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Phương tiện
            </label>
            <input
              type="text"
              placeholder="VD: Xe máy, Grab, Xe khách..."
              value={itemTransport}
              onChange={(e) => setItemTransport(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Ghi chú
            </label>
            <textarea
              rows={2}
              placeholder="Tip đi sớm, link TikTok review..."
              value={itemNote}
              onChange={(e) => setItemNote(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-2.5 text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-2xl bg-bamboo-100/70 px-3.5 py-3 text-sm font-semibold text-bamboo-950 cursor-pointer">
            <input
              type="checkbox"
              checked={itemPreBook}
              onChange={(e) => setItemPreBook(e.target.checked)}
              className="h-5 w-5 accent-bamboo-800"
            />
            <AlertTriangle className="h-4 w-4 shrink-0 text-bamboo-800" />
            <span>Cần đặt trước</span>
          </label>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submittingItem}
          >
            {submittingItem ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Thêm vào lịch trình"
            )}
          </Button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet: Ghi chi phí + Chụp hóa đơn */}
      <BottomSheet
        open={openAddExpense}
        onOpenChange={setOpenAddExpense}
        title="Ghi chi phí & Hóa đơn"
        description="Mặc định trừ thẳng vào Quỹ chung nhóm, hoặc chọn Tiền túi nếu có bạn ứng riêng."
      >
        <form onSubmit={handleSubmitAddExpense} className="space-y-3.5">
          {/* Nguồn tiền: Quỹ chung (mặc định) vs Tiền túi cá nhân ứng */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Nguồn tiền chi trả
            </label>
            <div className="grid grid-cols-2 gap-1.5 border-2 border-[#241d18] bg-[#e7decb] p-1">
              <button
                type="button"
                onClick={() => setExpPaymentSource("fund")}
                className={cn(
                  "min-h-[38px] text-xs font-extrabold border-2 transition cursor-pointer",
                  expPaymentSource === "fund"
                    ? "border-[#241d18] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                    : "border-transparent text-bamboo-700"
                )}
              >
                Trừ Quỹ chung
              </button>
              <button
                type="button"
                onClick={() => setExpPaymentSource("personal")}
                className={cn(
                  "min-h-[38px] text-xs font-extrabold border-2 transition cursor-pointer",
                  expPaymentSource === "personal"
                    ? "border-[#241d18] bg-[#b94e2a] text-white shadow-[2px_2px_0_#241d18]"
                    : "border-transparent text-bamboo-700"
                )}
              >
                Tiền túi cá nhân ứng
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Khoản chi *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Bữa tối lẩu gà lá é"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              className="mt-1 w-full px-4 py-3 text-sm outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Số tiền (VNĐ) *
            </label>
            <div className="mt-1">
              <VndInput
                required
                placeholder="VD: 450,000"
                value={expAmount}
                onValueChange={setExpAmount}
                className="text-base font-extrabold"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              {QUICK_AMOUNT_CHIPS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setExpAmount((prev) => prev + val)}
                  className="border-2 border-[#241d18] bg-[#fffdf7] px-2.5 py-1 text-xs font-bold tabular-nums text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] cursor-pointer"
                >
                  +{formatNumberWithCommas(val)}
                </button>
              ))}
            </div>
          </div>

          <div className={cn("grid gap-2.5", expPaymentSource === "personal" ? "grid-cols-2" : "grid-cols-1")}>
            {expPaymentSource === "personal" && (
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Ai ứng tiền túi?
                </label>
                <div className="mt-1">
                  <PixelSelect
                    ariaLabel="Người ứng tiền túi"
                    value={expPaidBy}
                    onValueChange={setExpPaidBy}
                    options={data.members.map((m) => ({
                      value: m.user_id,
                      label: m.profile?.display_name ?? "Thành viên",
                    }))}
                  />
                </div>
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Danh mục
              </label>
              <div className="mt-1">
                <PixelSelect
                  ariaLabel="Danh mục chi phí"
                  value={expCategory}
                  onValueChange={(val) => setExpCategory(val as ExpenseCategory)}
                  options={(
                    [
                      "food",
                      "coffee",
                      "travel",
                      "hotel",
                      "ticket",
                      "shop",
                      "photo",
                      "night",
                      "other",
                    ] as ExpenseCategory[]
                  ).map((c) => ({
                    value: c,
                    label: CATEGORY_META[c].label,
                  }))}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Gắn vào hoạt động (tùy chọn)
            </label>
            <div className="mt-1 grid grid-cols-12 gap-2">
              <div className="col-span-5">
                <PixelSelect
                  ariaLabel="Chọn ngày của hoạt động"
                  value={expDayId}
                  onValueChange={(nextDayId) => {
                    setExpDayId(nextDayId);
                    if (expItemId && nextDayId) {
                      const currentItem = data.items.find(
                        (it) => it.id === expItemId
                      );
                      if (currentItem && currentItem.day_id !== nextDayId) {
                        setExpItemId("");
                        setExpPlaceId("");
                      }
                    }
                  }}
                  options={expenseDayOptions}
                />
              </div>
              <div className="col-span-7">
                <PixelSelect
                  ariaLabel="Gắn vào hoạt động trong lịch trình"
                  value={expItemId}
                  onValueChange={(iid) => {
                    setExpItemId(iid);
                    const found = data.items.find((it) => it.id === iid);
                    setExpPlaceId(found?.place_id ?? "");
                    if (found) {
                      setExpDayId(found.day_id);
                      if (!expTitle.trim()) {
                        setExpTitle(found.title);
                      }
                      if (found.type !== "sleep") {
                        setExpCategory(found.type);
                      }
                    }
                  }}
                  options={expenseActivityOptionsForSelectedDay}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Tính chi phí cho ({expParticipants.length}/{data.members.length} người)
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {data.members.map((m) => {
                const selected = expParticipants.includes(m.user_id);
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => toggleParticipant(m.user_id)}
                    className={cn(
                      "inline-flex items-center gap-1 border-2 px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                      selected
                        ? "border-[#241d18] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                        : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-600 hover:border-[#241d18] hover:text-bamboo-950"
                    )}
                  >
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    <span>{m.profile?.display_name ?? "Thành viên"}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chụp / chọn ảnh hóa đơn ngay trong form */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-bamboo-600">
              Ảnh hóa đơn / Bill chuyển khoản (tùy chọn)
            </p>
            <ReceiptFilePicker
              multiple
              disabled={submittingExpense}
              selectedFiles={expReceiptFiles}
              onRemoveFile={(idx) =>
                setExpReceiptFiles((prev) => prev.filter((_, i) => i !== idx))
              }
              onSelectFiles={(files) =>
                setExpReceiptFiles((prev) => [...prev, ...files])
              }
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Ghi chú
            </label>
            <input
              type="text"
              placeholder="VD: Đã chuyển khoản qua MB Bank..."
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submittingExpense}
          >
            {submittingExpense ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Lưu chi phí"
            )}
          </Button>
        </form>
      </BottomSheet>

      {/* Form tải nhanh Photo / Video từ nút + mobile (dùng chung MediaUploadSheet) */}
      <MediaUploadSheet
        open={openQuickPhoto}
        onOpenChange={setOpenQuickPhoto}
        days={data.days}
        items={data.items}
        defaultDayId={quickPhotoDayId}
        defaultItemId={quickPhotoItemId}
        onEnqueueUpload={uploader.enqueueFiles}
      />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import imageCompression from "browser-image-compression";
import { Loader2 } from "lucide-react";
import {
  Calendar as CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  Map as MapIcon,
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
  ItineraryItem,
  SavedPlace,
  TripWorkspaceData,
} from "@/types/database";
import { CATEGORY_META, cn, formatDateRange, formatNumberWithCommas } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { VndInput } from "@/components/ui/vnd-input";
import { TripIcon } from "@/components/ui/app-icons";
import {
  resolveTripScene,
  setProjectBackdropScene,
} from "@/components/pixel/lakeside-camp-scene";
import { ItineraryTab } from "@/components/trip/itinerary-tab";
import { MapPlacesTab } from "@/components/trip/map-places-tab";
import { ExpensesTab } from "@/components/trip/expenses-tab";
import { MembersTab } from "@/components/trip/members-tab";

type MainTab = "itinerary" | "map" | "expenses" | "members";

const QUICK_AMOUNT_CHIPS = [50_000, 100_000, 200_000, 500_000];

export function TripWorkspace({
  initialData,
}: {
  initialData: TripWorkspaceData;
}) {
  const [data, setData] = useState<TripWorkspaceData>(initialData);
  const [activeTab, setActiveTab] = useState<MainTab>("itinerary");
  const [selectedDayId, setSelectedDayId] = useState<string>(
    initialData.days[0]?.id ?? ""
  );
  const [focusPlaceId, setFocusPlaceId] = useState<string | null>(null);
  const [directionTargetPlaceId, setDirectionTargetPlaceId] = useState<
    string | null
  >(null);
  const [syncing, setSyncing] = useState(false);
  const [realtimeLive, setRealtimeLive] = useState(false);

  // Quick Action FAB sheet
  const [openQuickMenu, setOpenQuickMenu] = useState(false);

  // Khi mở một Project (hoặc đổi tab mà chưa lưu xem trước), đồng bộ hình nền toàn trang theo đúng Thumbnail của Project đó
  useEffect(() => {
    const scene = resolveTripScene(data.trip.thumbnail, data.trip.emoji);
    setProjectBackdropScene(scene.id);
  }, [data.trip.thumbnail, data.trip.emoji, activeTab]);

  // Khi rời Project quay về Trang chủ, trả lại hình nền mặc định toàn trang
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

  // Add Expense + Receipt Sheet state
  const [openAddExpense, setOpenAddExpense] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState(0);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("food");
  const [expPaidBy, setExpPaidBy] = useState(initialData.currentUserId);
  const [expPlaceId, setExpPlaceId] = useState<string>("");
  const [expItemId, setExpItemId] = useState<string>("");
  const [expParticipants, setExpParticipants] = useState<string[]>(
    initialData.members.map((m) => m.user_id)
  );
  const [expNote, setExpNote] = useState("");
  const [expReceiptFile, setExpReceiptFile] = useState<File | null>(null);
  const [submittingExpense, setSubmittingExpense] = useState(false);

  const canEdit = data.myRole === "owner" || data.myRole === "editor";

  const refreshWorkspace = useCallback(async () => {
    try {
      setSyncing(true);
      const res = await fetch(`/api/trips/${data.trip.id}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const fresh = (await res.json()) as TripWorkspaceData;
      setData(fresh);
      if (fresh.days.length > 0) {
        setSelectedDayId((prev) =>
          fresh.days.some((d) => d.id === prev) ? prev : fresh.days[0].id
        );
      }
    } finally {
      setSyncing(false);
    }
  }, [data.trip.id]);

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

  // Đồng bộ Realtime nội bộ qua Server-Sent Events (SSE — không phụ thuộc service ngoài)
  useEffect(() => {
    const tripId = data.trip.id;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const es = new EventSource(`/api/trips/${tripId}/events`);

    es.addEventListener("connected", () => {
      setRealtimeLive(true);
    });

    es.addEventListener("update", () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshWorkspace();
      }, 250);
    });

    es.onerror = () => {
      setRealtimeLive(false);
    };

    return () => {
      if (timer) clearTimeout(timer);
      es.close();
    };
  }, [data.trip.id, refreshWorkspace]);

  function triggerAddActivity(opts?: { dayId?: string; place?: SavedPlace }) {
    setItemDayId(opts?.dayId || selectedDayId || data.days[0]?.id || "");
    setItemPlaceId(opts?.place?.id ?? "");
    setItemTitle(opts?.place?.name ?? "");
    setItemType(opts?.place?.category ?? "food");
    setItemTime("09:00");
    setItemTransport("");
    setItemEstCost(0);
    setItemPreBook(false);
    setItemNote("");
    setOpenAddItem(true);
  }

  function triggerAddExpense(opts?: {
    place?: SavedPlace;
    item?: ItineraryItem;
  }) {
    setExpTitle(opts?.item?.title ?? opts?.place?.name ?? "");
    setExpAmount(opts?.item?.estimated_cost_vnd ?? 0);
    setExpCategory(
      opts?.place?.category ??
        (opts?.item?.type && opts.item.type !== "sleep"
          ? opts.item.type
          : "food")
    );
    setExpPaidBy(data.currentUserId);
    setExpPlaceId(opts?.place?.id ?? opts?.item?.place_id ?? "");
    setExpItemId(opts?.item?.id ?? "");
    setExpParticipants(data.members.map((m) => m.user_id));
    setExpNote("");
    setExpReceiptFile(null);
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
      const res = await fetch(`/api/trips/${data.trip.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day_id: itemDayId,
          place_id: itemPlaceId || null,
          title: itemTitle.trim(),
          type: itemType,
          start_time: itemTime || "",
          transport: itemTransport.trim() || null,
          estimated_cost_vnd: itemEstCost,
          pre_book: itemPreBook,
          note: itemNote.trim() || null,
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        toast.error(resData.error ?? "Không thể thêm hoạt động");
        return;
      }

      toast.success("Đã thêm vào lịch trình!");
      setOpenAddItem(false);
      setSelectedDayId(itemDayId);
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

      // Nếu người dùng có chụp/chọn ảnh hóa đơn -> nén WebP & upload ngay vào Private Storage
      if (expReceiptFile && resData.expense?.id) {
        let uploadFile: File = expReceiptFile;
        if (expReceiptFile.type.startsWith("image/")) {
          const compressed = await imageCompression(expReceiptFile, {
            maxSizeMB: 0.35,
            maxWidthOrHeight: 1600,
            useWebWorker: true,
            fileType: "image/webp",
          });
          uploadFile = new File([compressed], "receipt.webp", {
            type: "image/webp",
          });
        }
        const fd = new FormData();
        fd.append("file", uploadFile);
        fd.append("expense_id", resData.expense.id);
        fd.append("kind", "receipt");
        fd.append("caption", expTitle.trim());
        await fetch(`/api/trips/${data.trip.id}/attachments`, {
          method: "POST",
          body: fd,
        });
      }

      toast.success("Đã ghi nhận chi phí!");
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
        <div className="mx-auto flex h-[58px] lg:h-[64px] w-full items-center justify-between gap-3 px-3 lg:px-6">
          {/* Trái: Nút quay lại + Tên chuyến đi */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              aria-label="Về danh sách chuyến đi"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#162920] bg-[#182d24] text-[#f6f1e3] hover:bg-[#2c4d3f] active:scale-95 transition"
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <TripIcon icon={data.trip.emoji} className="h-5 w-5 shrink-0 text-[#f2c068]" />
                <h1 className="truncate font-pixel text-xl leading-none text-[#f6f1e3] lg:text-2xl">
                  {data.trip.name}
                </h1>
              </div>
              <p className="truncate text-[11px] text-[#b7cfc2] mt-0.5">
                {formatDateRange(data.trip.start_date, data.trip.end_date)} ·{" "}
                {data.members.length} thành viên
              </p>
            </div>
          </div>

          {/* Giữa (chỉ Desktop >= 1024px): Thanh Tab điều hướng Pixel trong khung gỗ thông */}
          <nav
            aria-label="Điều hướng desktop"
            className="hidden lg:flex items-center gap-1 rounded-xl border-2 border-[#162920] bg-[#182d24] p-1"
          >
            {(
              [
                { id: "itinerary", label: "Lịch trình & Bản đồ", icon: CalendarDays },
                { id: "map", label: "Kho địa điểm", icon: MapIcon },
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
                    "flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-bold transition cursor-pointer",
                    active
                      ? "border border-[#241d18] bg-[#f3ede0] text-[#241d18] shadow-[2px_2px_0_#101f18]"
                      : "text-[#b7cfc2] hover:bg-[#233d32] hover:text-[#f6f1e3]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Phải: Nút hành động nhanh Desktop + Trạng thái Realtime */}
          <div className="flex items-center gap-1.5 shrink-0">
            {canEdit && (
              <div className="hidden lg:flex items-center gap-2 mr-1">
                <button
                  type="button"
                  onClick={() => triggerAddExpense()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border-2 border-[#162920] bg-[#182d24] px-3 text-xs font-semibold text-[#f6f1e3] hover:bg-[#2c4d3f] active:translate-y-[1px] transition cursor-pointer"
                >
                  <Receipt className="h-4 w-4 text-[#f2c068]" />
                  Ghi chi phí
                </button>
                <Button
                  size="sm"
                  variant="campfire"
                  onClick={() => triggerAddActivity()}
                >
                  <Plus className="h-4 w-4" />
                  Hoạt động
                </Button>
              </div>
            )}

            <span
              title={realtimeLive ? "Đang đồng bộ realtime" : "Đang kết nối"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-bold",
                realtimeLive
                  ? "border-[#4b7d63] bg-[#182d24] text-[#9be0b5]"
                  : "border-[#3a6150] bg-[#182d24] text-[#b7cfc2]"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5",
                  realtimeLive ? "bg-[#f2c068] animate-pulse" : "bg-[#b7cfc2]"
                )}
              />
              {realtimeLive ? "Live" : "Sync"}
            </span>

            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              aria-label="Làm mới dữ liệu"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-[#b7cfc2] hover:bg-[#182d24] hover:text-[#f6f1e3] active:scale-95 transition cursor-pointer"
            >
              <RefreshCw
                className={cn("h-4 w-4", syncing && "animate-spin")}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Nội dung Tab đang chọn */}
      <main className="flex-1 w-full">
        {activeTab === "itinerary" && (
          <div className="lg:grid lg:grid-cols-12 lg:h-[calc(100dvh-64px)] lg:overflow-hidden">
            {/* Cột trái trên Desktop (toàn chiều rộng trên Mobile): Lịch trình */}
            <div className="lg:col-span-6 xl:col-span-5 lg:h-full lg:overflow-y-auto lg:border-r lg:border-bamboo-200/80">
              <ItineraryTab
                tripId={data.trip.id}
                canEdit={canEdit}
                days={data.days}
                items={data.items}
                places={data.places}
                expenses={data.expenses}
                attachments={data.attachments}
                selectedDayId={selectedDayId}
                onSelectDay={setSelectedDayId}
                onRefresh={refreshWorkspace}
                onOpenPlaceOnMap={(placeId) => {
                  setFocusPlaceId(placeId);
                  if (typeof window !== "undefined" && window.innerWidth < 1024) {
                    setActiveTab("map");
                  }
                }}
                onDirectToPlaceOnMap={(placeId) => {
                  setDirectionTargetPlaceId(placeId);
                  if (typeof window !== "undefined" && window.innerWidth < 1024) {
                    setActiveTab("map");
                  }
                }}
                onOpenAddItem={(dayId) => triggerAddActivity({ dayId })}
                onAddExpenseForItem={(item) => triggerAddExpense({ item })}
              />
            </div>

            {/* Cột phải trên Desktop: Bản đồ Google Maps bo góc nổi hiện đại */}
            <div className="hidden lg:block lg:col-span-6 xl:col-span-7 lg:h-full lg:p-3 lg:bg-transparent">
              <div className="h-full w-full overflow-hidden rounded-2xl border border-bamboo-200/80 bg-white shadow-[var(--shadow-soft)]">
                <MapPlacesTab
                  tripId={data.trip.id}
                  canEdit={canEdit}
                  places={data.places}
                  expenses={data.expenses}
                  focusPlaceId={focusPlaceId}
                  directionTargetPlaceId={directionTargetPlaceId}
                  onDirectionHandled={() => setDirectionTargetPlaceId(null)}
                  variant="split-pane"
                  onPlacesChange={refreshWorkspace}
                  onAddPlaceToItinerary={(place) => triggerAddActivity({ place })}
                  onAddExpenseForPlace={(place) => triggerAddExpense({ place })}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "map" && (
          <MapPlacesTab
            tripId={data.trip.id}
            canEdit={canEdit}
            places={data.places}
            expenses={data.expenses}
            focusPlaceId={focusPlaceId}
            directionTargetPlaceId={directionTargetPlaceId}
            onDirectionHandled={() => setDirectionTargetPlaceId(null)}
            variant="full"
            onPlacesChange={refreshWorkspace}
            onAddPlaceToItinerary={(place) => triggerAddActivity({ place })}
            onAddExpenseForPlace={(place) => triggerAddExpense({ place })}
          />
        )}

        {activeTab === "expenses" && (
          <ExpensesTab
            tripId={data.trip.id}
            budgetVnd={data.trip.budget_vnd}
            canEdit={canEdit}
            members={data.members}
            places={data.places}
            expenses={data.expenses}
            onRefresh={refreshWorkspace}
            onOpenAddExpense={() => triggerAddExpense()}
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

      {/* Floating Lakeside Pine Pixel Bottom Dock — chỉ hiện trên Mobile/Tablet (< 1024px) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-safe lg:hidden">
        <nav
          aria-label="Điều hướng chuyến đi"
          className="pointer-events-auto mx-auto mb-1 grid max-w-md grid-cols-5 items-center rounded-2xl border-2 border-[#162920] bg-[#233d32] px-2 py-1.5 shadow-[4px_4px_0_#162920]"
        >
          <button
            type="button"
            onClick={() => setActiveTab("itinerary")}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl transition cursor-pointer",
              activeTab === "itinerary"
                ? "text-[#f2c068] font-bold"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <CalendarDays className="h-5 w-5" />
            <span className="text-[10px]">Lịch trình</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl transition cursor-pointer",
              activeTab === "map"
                ? "text-[#f2c068] font-bold"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <MapIcon className="h-5 w-5" />
            <span className="text-[10px]">Bản đồ</span>
          </button>

          {/* Nút FAB Lửa Trại Pixel trung tâm */}
          <div className="flex justify-center">
            {canEdit ? (
              <button
                type="button"
                onClick={() => setOpenQuickMenu(true)}
                aria-label="Thêm nhanh"
                className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#162920] bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#162920] hover:bg-[#9e3f20] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer"
              >
                <Plus className="h-5 w-5" />
              </button>
            ) : (
              <div className="h-11 w-11" />
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("expenses")}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl transition cursor-pointer",
              activeTab === "expenses"
                ? "text-[#f2c068] font-bold"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <Wallet className="h-5 w-5" />
            <span className="text-[10px]">Chi phí</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("members")}
            className={cn(
              "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl transition cursor-pointer",
              activeTab === "members"
                ? "text-[#f2c068] font-bold"
                : "text-[#b7cfc2] font-medium"
            )}
          >
            <Users className="h-5 w-5" />
            <span className="text-[10px]">Nhóm</span>
          </button>
        </nav>
      </div>

      {/* Action Sheet cho nút + trung tâm */}
      <BottomSheet
        open={openQuickMenu}
        onOpenChange={setOpenQuickMenu}
        title="Thêm nhanh vào chuyến đi"
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              triggerAddActivity();
            }}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-bamboo-200 bg-white p-4 text-left active:scale-[0.99] transition cursor-pointer"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-bamboo-100 text-bamboo-950">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-bamboo-950">
                Thêm hoạt động vào lịch trình
              </p>
              <p className="text-xs text-bamboo-600">
                Chọn ngày, giờ và địa điểm đã lưu
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              triggerAddExpense();
            }}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-bamboo-200 bg-white p-4 text-left active:scale-[0.99] transition cursor-pointer"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-900">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-bamboo-950">
                Ghi chi phí & chụp hóa đơn
              </p>
              <p className="text-xs text-bamboo-600">
                Gắn địa điểm, chia tiền và lưu bill bằng camera
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenQuickMenu(false);
              setActiveTab("map");
            }}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-bamboo-200 bg-white p-4 text-left active:scale-[0.99] transition cursor-pointer"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-900">
              <MapIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-bamboo-950">
                Tìm & lưu địa điểm trên Google Maps
              </p>
              <p className="text-xs text-bamboo-600">
                Ghim quán ăn, điểm check-in dùng chung cho cả nhóm
              </p>
            </div>
          </button>
        </div>
      </BottomSheet>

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
              <select
                value={itemDayId}
                onChange={(e) => setItemDayId(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
              >
                {data.days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-bamboo-600">Giờ</label>
              <input
                type="time"
                value={itemTime}
                onChange={(e) => setItemTime(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">Loại</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value as ActivityType)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
              >
                {(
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
                ).map((t) => (
                  <option key={t} value={t}>
                    {CATEGORY_META[t].label}
                  </option>
                ))}
              </select>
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
              Chọn từ địa điểm Google Maps đã lưu
            </label>
            <select
              value={itemPlaceId}
              onChange={(e) => {
                const pid = e.target.value;
                setItemPlaceId(pid);
                const found = data.places.find((p) => p.id === pid);
                if (found && !itemTitle.trim()) {
                  setItemTitle(found.name);
                  setItemType(found.category);
                }
              }}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
            >
              <option value="">-- Không gắn địa điểm --</option>
              {data.places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({CATEGORY_META[p.category].label})
                </option>
              ))}
            </select>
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
        description="Tự động chia tiền cho các thành viên đã chọn."
      >
        <form onSubmit={handleSubmitAddExpense} className="space-y-3.5">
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
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600"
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
                  className="rounded-full bg-bamboo-100 px-3 py-1.5 text-xs font-semibold text-bamboo-950 hover:bg-brand-soft hover:text-bamboo-800 active:scale-95 cursor-pointer"
                >
                  +{formatNumberWithCommas(val)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Người đã trả
              </label>
              <select
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
              >
                {data.members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profile?.display_name ?? "Thành viên"}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Danh mục
              </label>
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as ExpenseCategory)
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
              >
                {(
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
                ).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Gắn địa điểm (để nhớ chi phí mỗi quán)
            </label>
            <select
              value={expPlaceId}
              onChange={(e) => setExpPlaceId(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
            >
              <option value="">-- Không gắn địa điểm --</option>
              {data.places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({CATEGORY_META[p.category].label})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Chia đều cho ({expParticipants.length}/{data.members.length} người)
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
                      "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                      selected
                        ? "bg-bamboo-800 text-white"
                        : "bg-bamboo-100 text-bamboo-600 hover:text-bamboo-950"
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
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Ảnh hóa đơn / Bill chuyển khoản (tùy chọn)
            </label>
            <label className="mt-1.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-bamboo-300 bg-bamboo-100/60 px-3 text-xs font-semibold text-bamboo-950 hover:bg-bamboo-100 cursor-pointer">
              <Camera className="h-4 w-4" />
              <span className="truncate">
                {expReceiptFile
                  ? `Đã chọn: ${expReceiptFile.name}`
                  : "Chụp ảnh bill hoặc chọn từ thư viện"}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setExpReceiptFile(f);
                }}
              />
            </label>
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
    </div>
  );
}

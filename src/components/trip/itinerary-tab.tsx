"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Circle,
  GripVertical,
  Loader2,
  MapPin,
  Navigation,
  Paperclip,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import type {
  ActivityType,
  Attachment,
  Expense,
  ItineraryItem,
  SavedPlace,
  TripDay,
} from "@/types/database";
import {
  CATEGORY_META,
  cn,
  formatShortVnd,
  formatVnd,
} from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/ui/app-icons";
import { VndInput } from "@/components/ui/vnd-input";

interface ItineraryTabProps {
  tripId: string;
  canEdit: boolean;
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
  expenses: Expense[];
  attachments: Attachment[];
  selectedDayId: string;
  onSelectDay: (dayId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenPlaceOnMap: (placeId: string) => void;
  onDirectToPlaceOnMap: (placeId: string) => void;
  onOpenAddItem: (dayId: string) => void;
  onAddExpenseForItem: (item: ItineraryItem) => void;
}

function SortableItineraryCard({
  item,
  place,
  actualSpentVnd,
  attachmentCount,
  canEdit,
  isLast,
  onToggleDone,
  onOpenDetail,
  onOpenMap,
}: {
  item: ItineraryItem;
  place?: SavedPlace;
  actualSpentVnd: number;
  attachmentCount: number;
  canEdit: boolean;
  isLast: boolean;
  onToggleDone: () => void;
  onOpenDetail: () => void;
  onOpenMap: (placeId: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: !canEdit });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const meta = CATEGORY_META[item.type] ?? CATEGORY_META.other;
  const isDone = item.status === "done";

  return (
    <div ref={setNodeRef} style={style} className="flex items-stretch gap-3">
      {/* Trục thời gian dọc hiện đại (Time + Node + Connecting Line) */}
      <div className="flex w-12 shrink-0 flex-col items-center pt-3">
        <span className="text-[11px] font-bold tabular-nums tracking-tight text-bamboo-600">
          {item.start_time || "--:--"}
        </span>
        <div
          className={cn(
            "mt-2 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border-2 transition",
            isDone
              ? "border-bamboo-800 bg-bamboo-800"
              : "border-bamboo-800 bg-white ring-4 ring-brand-soft"
          )}
        />
        {!isLast && (
          <div className="mt-1.5 w-[1.5px] flex-1 rounded-full bg-bamboo-200" />
        )}
      </div>

      {/* Thẻ hoạt động sắc nét kiểu Linear / Apple */}
      <div
        className={cn(
          "mb-3 flex min-w-0 flex-1 items-stretch gap-1.5 rounded-2xl border border-bamboo-200/80 bg-white p-3.5 shadow-[var(--shadow-soft)] hover:border-bamboo-300 transition",
          isDragging &&
            "z-30 shadow-[var(--shadow-float)] ring-2 ring-bamboo-800/25 opacity-95",
          isDone && "opacity-65 bg-bamboo-50/60"
        )}
      >
        {canEdit && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label="Kéo để đổi thứ tự"
            className="flex w-6 shrink-0 touch-none items-center justify-center rounded-lg text-bamboo-400 hover:text-bamboo-700 active:bg-bamboo-100 cursor-grab"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}

        <div
          className="min-w-0 flex-1 space-y-2 cursor-pointer"
          onClick={onOpenDetail}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <Badge className={meta.badgeClass}>
                  <CategoryIcon category={item.type} className="h-3 w-3 shrink-0" />
                  {meta.label}
                </Badge>
                {item.pre_book && (
                  <Badge className="bg-brand-soft text-[#5c4033] border-[#e2d4c8]">
                    <AlertTriangle className="h-3 w-3" />
                    Đặt trước
                  </Badge>
                )}
              </div>

              <h3
                className={cn(
                  "text-[15px] font-bold tracking-[-0.015em] text-bamboo-950 leading-snug",
                  isDone && "line-through text-bamboo-500"
                )}
              >
                {item.title}
              </h3>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleDone();
                }}
                aria-label="Đánh dấu hoàn thành"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-bamboo-500 hover:bg-bamboo-100 active:scale-90 transition cursor-pointer"
              >
                {isDone ? (
                  <CheckCircle2 className="h-5 w-5 text-bamboo-800" />
                ) : (
                  <Circle className="h-5 w-5 text-bamboo-300" />
                )}
              </button>
            )}
          </div>

          {place && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenMap(place.id);
              }}
              className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-bamboo-50 border border-bamboo-200 px-2.5 py-1 text-xs font-medium text-bamboo-950 hover:bg-brand-soft hover:border-bamboo-300 active:scale-[0.98] transition cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-bamboo-800" />
              <span className="truncate">{place.name}</span>
            </button>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-bamboo-600 tabular-nums">
            {item.transport && <span>{item.transport}</span>}
            {actualSpentVnd > 0 ? (
              <span className="inline-flex items-center gap-1 font-bold text-bamboo-800">
                <Wallet className="h-3.5 w-3.5" />
                {formatShortVnd(actualSpentVnd)}
              </span>
            ) : item.estimated_cost_vnd > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Wallet className="h-3.5 w-3.5 text-bamboo-400" />
                ~{formatShortVnd(item.estimated_cost_vnd)}
              </span>
            ) : null}
            {attachmentCount > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-bamboo-700">
                <Paperclip className="h-3.5 w-3.5" />
                {attachmentCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ItineraryTab({
  tripId,
  canEdit,
  days,
  items,
  places,
  expenses,
  attachments,
  selectedDayId,
  onSelectDay,
  onRefresh,
  onOpenPlaceOnMap,
  onDirectToPlaceOnMap,
  onOpenAddItem,
  onAddExpenseForItem,
}: ItineraryTabProps) {
  const [localOrderIds, setLocalOrderIds] = useState<string[] | null>(null);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Add Day sheet
  const [openAddDay, setOpenAddDay] = useState(false);
  const [newDayLabel, setNewDayLabel] = useState("");
  const [newDayDate, setNewDayDate] = useState("");
  const [addingDay, setAddingDay] = useState(false);

  const activeDayId = selectedDayId || days[0]?.id || "";

  const placeById = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );

  const spentByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      if (!e.itinerary_item_id) continue;
      map.set(e.itinerary_item_id, (map.get(e.itinerary_item_id) ?? 0) + e.amount_vnd);
    }
    return map;
  }, [expenses]);

  const attachCountByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attachments) {
      if (!a.itinerary_item_id) continue;
      map.set(a.itinerary_item_id, (map.get(a.itinerary_item_id) ?? 0) + 1);
    }
    return map;
  }, [attachments]);

  const dayItems = useMemo(() => {
    const filtered = items
      .filter((i) => i.day_id === activeDayId)
      .sort((a, b) => a.sort_order - b.sort_order);

    if (!localOrderIds) return filtered;
    const rank = new Map(localOrderIds.map((id, idx) => [id, idx]));
    return [...filtered].sort(
      (a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999)
    );
  }, [items, activeDayId, localOrderIds]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 6 },
    })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = dayItems.findIndex((i) => i.id === active.id);
    const newIndex = dayItems.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(dayItems, oldIndex, newIndex);
    setLocalOrderIds(reordered.map((i) => i.id));

    const res = await fetch(`/api/trips/${tripId}/items`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reorder: reordered.map((item, idx) => ({
          id: item.id,
          sort_order: idx,
        })),
      }),
    });

    if (!res.ok) {
      toast.error("Không thể lưu thứ tự mới");
      setLocalOrderIds(null);
      return;
    }

    await onRefresh();
    setLocalOrderIds(null);
  }

  async function handleToggleDone(item: ItineraryItem) {
    const nextStatus = item.status === "done" ? "planned" : "done";
    const res = await fetch(`/api/trips/${tripId}/items`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, status: nextStatus }),
    });
    if (!res.ok) {
      toast.error("Cập nhật trạng thái thất bại");
      return;
    }
    await onRefresh();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;

    try {
      setSavingEdit(true);
      const res = await fetch(`/api/trips/${tripId}/items`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingItem.id,
          day_id: editingItem.day_id,
          place_id: editingItem.place_id || null,
          title: editingItem.title,
          type: editingItem.type,
          start_time: editingItem.start_time || "",
          transport: editingItem.transport || null,
          estimated_cost_vnd: Number(editingItem.estimated_cost_vnd) || 0,
          pre_book: editingItem.pre_book,
          note: editingItem.note || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Lưu thay đổi thất bại");
        return;
      }
      toast.success("Đã cập nhật hoạt động");
      setEditingItem(null);
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    const res = await fetch(
      `/api/trips/${tripId}/items?itemId=${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Không thể xóa hoạt động");
      return;
    }
    toast.success("Đã xóa hoạt động");
    setEditingItem(null);
    await onRefresh();
  }

  async function handleAddDay(e: React.FormEvent) {
    e.preventDefault();
    if (!newDayLabel.trim()) return;
    try {
      setAddingDay(true);
      const res = await fetch(`/api/trips/${tripId}/days`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newDayLabel.trim(),
          date: newDayDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể thêm ngày");
        return;
      }
      toast.success("Đã thêm ngày mới");
      setOpenAddDay(false);
      setNewDayLabel("");
      setNewDayDate("");
      await onRefresh();
      if (data.day?.id) onSelectDay(data.day.id);
    } finally {
      setAddingDay(false);
    }
  }

  const editingPlace = editingItem?.place_id
    ? placeById.get(editingItem.place_id)
    : undefined;

  return (
    <div className="pb-28 lg:pb-10">
      {/* Thanh Day Pills cuộn ngang dính trên cùng */}
      <div className="sticky top-[57px] lg:top-0 z-20 border-b border-bamboo-200/70 bg-bamboo-50/95 backdrop-blur-md">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3 py-2.5 lg:px-5">
          {days.map((day) => {
            const active = day.id === activeDayId;
            const count = items.filter((i) => i.day_id === day.id).length;
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => {
                  setLocalOrderIds(null);
                  onSelectDay(day.id);
                }}
                className={cn(
                  "flex shrink-0 flex-col items-start rounded-xl px-3.5 py-2 text-left transition cursor-pointer min-h-[44px]",
                  active
                    ? "bg-bamboo-800 text-white shadow-[var(--shadow-soft)]"
                    : "bg-white text-bamboo-600 border border-bamboo-200 hover:border-bamboo-300 hover:text-bamboo-950"
                )}
              >
                <span className="text-xs font-bold whitespace-nowrap">
                  {day.label}
                </span>
                <span
                  className={cn(
                    "text-[10px] tabular-nums",
                    active ? "text-white/80" : "text-bamboo-600"
                  )}
                >
                  {day.date
                    ? new Date(`${day.date}T00:00:00`).toLocaleDateString("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                      })
                    : `${count} điểm`}
                </span>
              </button>
            );
          })}

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setNewDayLabel(`Ngày ${days.length + 1}`);
                setOpenAddDay(true);
              }}
              className="flex h-[46px] shrink-0 items-center gap-1 rounded-2xl border border-dashed border-bamboo-300 bg-bamboo-100/60 px-3 text-xs font-semibold text-bamboo-950 hover:bg-bamboo-100 active:scale-95 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Thêm ngày
            </button>
          )}
        </div>
      </div>

      {/* Danh sách hoạt động trong ngày */}
      <div className="px-3 pt-3 space-y-2.5 lg:px-5 lg:pt-4">
        {canEdit && activeDayId && dayItems.length > 0 && (
          <div className="hidden lg:flex items-center justify-between pb-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-bamboo-600">
              {days.find((d) => d.id === activeDayId)?.label} · {dayItems.length} hoạt động
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onOpenAddItem(activeDayId)}
            >
              <Plus className="h-4 w-4" />
              Thêm hoạt động
            </Button>
          </div>
        )}
        {dayItems.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-bamboo-300 bg-[#fffdf7] p-8 text-center space-y-3 shadow-[3px_3px_0_#cfc2a8]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border-2 border-bamboo-200 bg-bamboo-100 text-bamboo-600">
              <CalendarDays className="h-6 w-6" />
            </div>
            <p className="font-pixel text-2xl text-bamboo-950">
              Ngày này chưa có hoạt động nào
            </p>
            <p className="text-xs text-bamboo-600">
              Thêm điểm ăn uống, check-in hoặc chọn từ Kho địa điểm Google Maps!
            </p>
            {canEdit && activeDayId && (
              <Button onClick={() => onOpenAddItem(activeDayId)} className="mx-auto">
                <Plus className="h-4 w-4" />
                Thêm hoạt động
              </Button>
            )}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={dayItems.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="pt-1">
                {dayItems.map((item, idx) => (
                  <SortableItineraryCard
                    key={item.id}
                    item={item}
                    place={item.place_id ? placeById.get(item.place_id) : undefined}
                    actualSpentVnd={spentByItemId.get(item.id) ?? 0}
                    attachmentCount={attachCountByItemId.get(item.id) ?? 0}
                    canEdit={canEdit}
                    isLast={idx === dayItems.length - 1}
                    onToggleDone={() => handleToggleDone(item)}
                    onOpenDetail={() => setEditingItem({ ...item })}
                    onOpenMap={onOpenPlaceOnMap}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {canEdit && dayItems.length > 0 && (
          <p className="pt-1 text-center text-[11px] text-bamboo-600">
            Mẹo: Nhấn giữ biểu tượng ⋮⋮ bên trái để kéo thả đổi thứ tự lịch trình.
          </p>
        )}
      </div>

      {/* Bottom Sheet chi tiết / sửa hoạt động */}
      <BottomSheet
        open={Boolean(editingItem)}
        onOpenChange={(open) => !open && setEditingItem(null)}
        title={canEdit ? "Chi tiết & Sửa hoạt động" : editingItem?.title}
      >
        {editingItem && (
          <form onSubmit={handleSaveEdit} className="space-y-3.5">
            {/* Nút hành động nhanh cho hoạt động */}
            <div className="grid grid-cols-2 gap-2">
              {canEdit && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const target = editingItem;
                    setEditingItem(null);
                    onAddExpenseForItem(target);
                  }}
                >
                  <Wallet className="h-4 w-4" />
                  Ghi chi phí & Bill
                </Button>
              )}
              {editingPlace && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const pid = editingPlace.id;
                    setEditingItem(null);
                    onDirectToPlaceOnMap(pid);
                  }}
                >
                  <Navigation className="h-4 w-4 text-sky-600" />
                  Chỉ đường
                </Button>
              )}
            </div>

            {spentByItemId.get(editingItem.id) ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
                Tổng chi phí thực tế đã ghi:{" "}
                {formatVnd(spentByItemId.get(editingItem.id) ?? 0)}
              </div>
            ) : null}

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Tên hoạt động *
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={editingItem.title}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, title: e.target.value })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600 disabled:bg-bamboo-100/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Ngày
                </label>
                <select
                  disabled={!canEdit}
                  value={editingItem.day_id}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, day_id: e.target.value })
                  }
                  className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
                >
                  {days.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  disabled={!canEdit}
                  value={editingItem.start_time ?? ""}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, start_time: e.target.value })
                  }
                  className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Loại
                </label>
                <select
                  disabled={!canEdit}
                  value={editingItem.type}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      type: e.target.value as ActivityType,
                    })
                  }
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
                  Chi phí dự kiến (VNĐ)
                </label>
                <div className="mt-1">
                  <VndInput
                    disabled={!canEdit}
                    value={editingItem.estimated_cost_vnd}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        estimated_cost_vnd: val,
                      })
                    }
                    className="py-3 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Gắn địa điểm đã lưu
              </label>
              <select
                disabled={!canEdit}
                value={editingItem.place_id ?? ""}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    place_id: e.target.value || null,
                  })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
              >
                <option value="">-- Không gắn địa điểm --</option>
                {places.map((p) => (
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
                disabled={!canEdit}
                placeholder="VD: Xe máy, Grab, Đi bộ..."
                value={editingItem.transport ?? ""}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, transport: e.target.value })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Ghi chú / Link review
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={editingItem.note ?? ""}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, note: e.target.value })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-2.5 text-sm"
              />
            </div>

            {canEdit && (
              <>
                <label className="flex items-center gap-2.5 rounded-2xl bg-bamboo-100/70 px-3.5 py-3 text-sm font-semibold text-bamboo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.pre_book}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        pre_book: e.target.checked,
                      })
                    }
                    className="h-5 w-5 accent-bamboo-800"
                  />
                  <AlertTriangle className="h-4 w-4 shrink-0 text-bamboo-800" />
                  <span>Cần đặt vé / đặt bàn trước</span>
                </label>

                <div className="flex gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => handleDeleteItem(editingItem.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Xóa
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    className="flex-1"
                    disabled={savingEdit}
                  >
                    {savingEdit ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      "Lưu thay đổi"
                    )}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </BottomSheet>

      {/* Bottom Sheet thêm ngày mới */}
      <BottomSheet
        open={openAddDay}
        onOpenChange={setOpenAddDay}
        title="Thêm ngày lịch trình"
      >
        <form onSubmit={handleAddDay} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Tên ngày *
            </label>
            <input
              type="text"
              required
              value={newDayLabel}
              onChange={(e) => setNewDayLabel(e.target.value)}
              placeholder="VD: Ngày 4 – Về lại thành phố"
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Ngày dương lịch (tùy chọn)
            </label>
            <input
              type="date"
              value={newDayDate}
              onChange={(e) => setNewDayDate(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={addingDay}>
            {addingDay ? <Loader2 className="h-5 w-5 animate-spin" /> : "Thêm ngày"}
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}

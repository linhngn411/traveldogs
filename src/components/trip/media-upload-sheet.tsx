"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Images } from "pixelarticons/react";
import type { ItineraryItem, TripDay } from "@/types/database";
import { formatTime24 } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { PixelSelect } from "@/components/ui/pixel-select";
import type { UploadJobInput } from "@/components/trip/upload-queue";

export interface MediaUploadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  days: TripDay[];
  items: ItineraryItem[];
  defaultDayId?: string;
  defaultItemId?: string;
  onEnqueueUpload: (jobs: UploadJobInput[]) => void;
}

/**
 * Hộp thoại tải ảnh & video gốc dùng chung cho:
 * - Nút "Photo" trong menu dấu + (Mobile)
 * - Nút "Tải ảnh / video" & "+ Thêm ảnh/video" trong tab Gallery
 * Gồm: chọn Ngày | Hoạt động (2 cột), Ghi chú, và 2 nút riêng biệt: Chụp ảnh / Chọn từ thư viện.
 */
export function MediaUploadSheet({
  open,
  onOpenChange,
  days,
  items,
  defaultDayId = "",
  defaultItemId = "",
  onEnqueueUpload,
}: MediaUploadSheetProps) {
  const [selectedDayId, setSelectedDayId] = useState(defaultDayId);
  const [selectedItemId, setSelectedItemId] = useState(defaultItemId);
  const [caption, setCaption] = useState("");
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedDayId(defaultDayId);
    setSelectedItemId(defaultItemId);
    setCaption("");
  }, [open, defaultDayId, defaultItemId]);

  const dayById = useMemo(() => new Map(days.map((d) => [d.id, d])), [days]);

  const dayOptions = useMemo(() => {
    const sorted = [...days].sort((a, b) => a.day_index - b.day_index);
    return [
      { value: "", label: "Tất cả ngày" },
      ...sorted.map((d) => ({ value: d.id, label: d.label })),
    ];
  }, [days]);

  const activityOptions = useMemo(() => {
    const sortedDays = [...days].sort((a, b) => a.day_index - b.day_index);
    const dayRank = new Map(sortedDays.map((d, idx) => [d.id, idx]));

    if (!selectedDayId) {
      const sortedItems = [...items].sort((a, b) => {
        const dDiff =
          (dayRank.get(a.day_id) ?? 999) - (dayRank.get(b.day_id) ?? 999);
        if (dDiff !== 0) return dDiff;
        return a.sort_order - b.sort_order;
      });
      return [
        { value: "", label: "-- Không gắn hoạt động --" },
        ...sortedItems.map((it) => {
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
    }

    const filtered = items
      .filter((it) => it.day_id === selectedDayId)
      .sort((a, b) => a.sort_order - b.sort_order);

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
  }, [days, items, selectedDayId, dayById]);

  function handleFilesPicked(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    const targetItem = selectedItemId
      ? items.find((i) => i.id === selectedItemId)
      : null;

    onEnqueueUpload(
      list.map((file) => ({
        file,
        kind: "photo",
        itineraryItemId: selectedItemId || null,
        caption: caption.trim() || null,
        targetLabel: targetItem?.title ?? "Gallery Dự án",
      }))
    );

    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (libraryInputRef.current) libraryInputRef.current.value = "";
    setCaption("");
    onOpenChange(false);
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Tải ảnh & video lên Gallery"
    >
      <div className="space-y-3.5">
        <div>
          <label className="text-xs font-bold text-[#554b41]">
            Gắn vào hoạt động (tùy chọn)
          </label>
          <div className="mt-1 grid grid-cols-12 gap-2">
            <div className="col-span-5">
              <PixelSelect
                ariaLabel="Chọn ngày của hoạt động"
                value={selectedDayId}
                onValueChange={(nextDayId) => {
                  setSelectedDayId(nextDayId);
                  if (selectedItemId && nextDayId) {
                    const currentItem = items.find(
                      (it) => it.id === selectedItemId
                    );
                    if (currentItem && currentItem.day_id !== nextDayId) {
                      setSelectedItemId("");
                    }
                  }
                }}
                options={dayOptions}
              />
            </div>
            <div className="col-span-7">
              <PixelSelect
                ariaLabel="Chọn hoạt động gắn ảnh/video"
                value={selectedItemId}
                onValueChange={(iid) => {
                  setSelectedItemId(iid);
                  const found = items.find((it) => it.id === iid);
                  if (found) setSelectedDayId(found.day_id);
                }}
                options={activityOptions}
              />
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-[#554b41]">
            Ghi chú (tùy chọn)
          </label>
          <input
            type="text"
            placeholder="VD: Check-in bình minh ven hồ..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="mt-1 w-full px-3 py-2.5 text-base sm:text-sm"
          />
        </div>

        {/* Input ẩn: 1 cho Camera trực tiếp, 1 cho chọn nhiều ảnh/video từ thư viện */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*,video/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFilesPicked(e.target.files)}
        />
        <input
          ref={libraryInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => handleFilesPicked(e.target.files)}
        />

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 border-2 border-[#241d18] bg-[#b94e2a] px-3 py-3 text-center text-xs font-extrabold text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117,3px_3px_0_#241d18] hover:bg-[#9e3f20] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer"
          >
            <Camera className="h-6 w-6 shrink-0" />
            <span>Chụp ảnh</span>
          </button>

          <button
            type="button"
            onClick={() => libraryInputRef.current?.click()}
            className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 border-2 border-[#241d18] bg-[#efe7d6] px-3 py-3 text-center text-xs font-extrabold text-[#241d18] shadow-[inset_2px_2px_0_#fffdf7,inset_-2px_-2px_0_#d4c7ac,3px_3px_0_#241d18] hover:bg-[#e7decb] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer"
          >
            <Images className="h-6 w-6 shrink-0 text-[#2f5d73]" />
            <span>Chọn ảnh / video</span>
          </button>
        </div>

        <p className="text-center text-[11px] font-semibold text-[#554b41]">
          Giữ nguyên 100% chất lượng gốc · Tự động tải ngầm lên Google Drive
        </p>
      </div>
    </BottomSheet>
  );
}

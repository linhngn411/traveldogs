"use client";

import { useEffect, useMemo, useState } from "react";
import { Camera, Close as X, Plus, Upload } from "pixelarticons/react";
import type {
  Attachment,
  ItineraryItem,
  SavedPlace,
  TripDay,
  TripMember,
} from "@/types/database";
import { cn, formatTime24 } from "@/lib/utils";
import { isVideoMimeType } from "@/lib/media-url";
import { findOngoingItineraryItem } from "@/lib/itinerary-current";
import { Button } from "@/components/ui/button";
import { PixelSelect } from "@/components/ui/pixel-select";
import { MediaLightbox } from "@/components/trip/media-lightbox";
import { MediaMosaicGrid } from "@/components/trip/media-mosaic-grid";
import { MediaUploadSheet } from "@/components/trip/media-upload-sheet";
import type { UploadJobInput } from "@/components/trip/upload-queue";

type MediaTypeFilter = "all" | "image" | "video";

export function GalleryTab({
  tripId,
  canEdit,
  days,
  items,
  places,
  members,
  attachments,
  initialFilterItemId,
  onClearInitialFilter,
  onEnqueueUpload,
  onRetryUpload,
  onCancelUpload,
  onRefresh,
}: {
  tripId: string;
  canEdit: boolean;
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
  members: TripMember[];
  attachments: Attachment[];
  initialFilterItemId?: string | null;
  onClearInitialFilter?: () => void;
  onEnqueueUpload: (jobs: UploadJobInput[]) => void;
  onRetryUpload?: (id: string) => void;
  onCancelUpload?: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [mediaFilter, setMediaFilter] = useState<MediaTypeFilter>("all");
  const [selectedItemId, setSelectedItemId] = useState<string>(
    initialFilterItemId || "all"
  );

  useEffect(() => {
    if (initialFilterItemId) {
      setSelectedItemId(initialFilterItemId);
    }
  }, [initialFilterItemId]);

  const [openUploadSheet, setOpenUploadSheet] = useState(false);
  const [uploadDefaultDayId, setUploadDefaultDayId] = useState("");
  const [uploadDefaultItemId, setUploadDefaultItemId] = useState("");
  const [activeLightboxId, setActiveLightboxId] = useState<string | null>(null);

  const dayById = useMemo(() => new Map(days.map((d) => [d.id, d])), [days]);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  // Chỉ lấy ảnh/video Gallery (không trộn hóa đơn chi tiêu)
  const galleryAttachments = useMemo(() => {
    return attachments.filter(
      (a) =>
        a.kind === "photo" || (Boolean(a.itinerary_item_id) && a.kind !== "receipt")
    );
  }, [attachments]);

  const counts = useMemo(() => {
    let images = 0;
    let videos = 0;
    for (const a of galleryAttachments) {
      if (isVideoMimeType(a.mime_type)) videos += 1;
      else images += 1;
    }
    return { total: galleryAttachments.length, images, videos };
  }, [galleryAttachments]);

  const filteredList = useMemo(() => {
    const filtered = galleryAttachments.filter((a) => {
      if (mediaFilter === "video" && !isVideoMimeType(a.mime_type)) return false;
      if (mediaFilter === "image" && isVideoMimeType(a.mime_type)) return false;
      if (selectedItemId === "unassigned") return !a.itinerary_item_id;
      if (selectedItemId !== "all") return a.itinerary_item_id === selectedItemId;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const ta = new Date(a.created_at).getTime();
      const tb = new Date(b.created_at).getTime();
      if (Number.isNaN(ta) || Number.isNaN(tb)) {
        return b.created_at.localeCompare(a.created_at);
      }
      return tb - ta;
    });
  }, [galleryAttachments, mediaFilter, selectedItemId]);

  const activityOptions = useMemo(() => {
    const sortedDays = [...days].sort((a, b) => a.day_index - b.day_index);
    const dayRank = new Map(sortedDays.map((d, idx) => [d.id, idx]));
    const sortedItems = [...items].sort((a, b) => {
      const dDiff =
        (dayRank.get(a.day_id) ?? 999) - (dayRank.get(b.day_id) ?? 999);
      if (dDiff !== 0) return dDiff;
      return a.sort_order - b.sort_order;
    });

    return sortedItems.map((it) => {
      const dayLabel = dayById.get(it.day_id)?.label ?? "Lịch trình";
      const timePart = it.start_time ? ` · ${formatTime24(it.start_time)}` : "";
      return {
        value: it.id,
        label: `${dayLabel}${timePart} — ${it.title}`,
      };
    });
  }, [days, items, dayById]);

  const filterSelectOptions = useMemo(
    () => [
      { value: "all", label: `Tất cả hoạt động (${galleryAttachments.length})` },
      { value: "unassigned", label: "Ảnh & Video chung Dự án" },
      ...activityOptions,
    ],
    [activityOptions, galleryAttachments.length]
  );

  function openUploadModal(defaultItemId?: string | null) {
    const ongoing = findOngoingItineraryItem(days, items);
    const resolvedItemId =
      defaultItemId !== undefined
        ? defaultItemId || ""
        : selectedItemId !== "all" && selectedItemId !== "unassigned"
          ? selectedItemId
          : ongoing.item?.id ?? "";
    const resolvedItem = resolvedItemId ? itemById.get(resolvedItemId) : null;
    const resolvedDayId =
      resolvedItem?.day_id ?? ongoing.day?.id ?? days[0]?.id ?? "";

    setUploadDefaultDayId(resolvedDayId);
    setUploadDefaultItemId(resolvedItemId);
    setOpenUploadSheet(true);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-3 px-2.5 pb-28 pt-3 sm:px-4 lg:px-6 lg:pb-10">
      {/* Thanh lọc & nút tải gọn (không còn banner "Gallery kỷ niệm") */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `Tất cả (${counts.total})` },
              { id: "image", label: `Ảnh (${counts.images})` },
              { id: "video", label: `Video (${counts.videos})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMediaFilter(tab.id)}
              className={cn(
                "h-9 border-2 px-3 text-xs font-extrabold transition cursor-pointer tabular-nums",
                mediaFilter === tab.id
                  ? "border-[#241d18] bg-[#6b442a] text-[#fffdf7] shadow-[2px_2px_0_#241d18]"
                  : "border-[#241d18]/40 bg-[#fffdf7] text-[#241d18] hover:border-[#241d18] hover:bg-[#efe7d6]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 sm:w-64">
            <PixelSelect
              ariaLabel="Lọc theo hoạt động"
              value={selectedItemId}
              onValueChange={(val) => {
                setSelectedItemId(val);
                if (val === "all") onClearInitialFilter?.();
              }}
              options={filterSelectOptions}
            />
          </div>

          {selectedItemId !== "all" && (
            <button
              type="button"
              onClick={() => {
                setSelectedItemId("all");
                onClearInitialFilter?.();
              }}
              title="Bỏ lọc hoạt động"
              className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-[#241d18] hover:bg-[#efe7d6] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {canEdit && (
            <Button
              type="button"
              variant="campfire"
              size="sm"
              onClick={() => openUploadModal()}
              className="shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">Thêm</span>
            </Button>
          )}
        </div>
      </div>

      {/* Trạng thái trống hoặc lưới Mosaic liền mạch */}
      {filteredList.length === 0 ? (
        <div className="pixel-panel flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center border-2 border-[#241d18] bg-[#efe7d6] text-[#6b442a] shadow-[3px_3px_0_#241d18]">
            <Camera className="h-7 w-7" />
          </div>
          <div>
            <p className="font-pixel text-2xl text-[#241d18]">
              {selectedItemId !== "all"
                ? "Hoạt động này chưa có ảnh hoặc video"
                : "Chưa có ảnh hoặc video nào"}
            </p>
            <p className="mt-1 max-w-md text-xs font-medium text-[#554b41]">
              Chụp ảnh hoặc chọn nhiều ảnh và video gốc cùng lúc — hệ thống sẽ tự tải ngầm lên Google Drive.
            </p>
          </div>
          {canEdit && (
            <Button
              type="button"
              variant="campfire"
              size="sm"
              onClick={() => openUploadModal()}
            >
              <Plus className="h-4 w-4" />
              Tải ảnh / video đầu tiên
            </Button>
          )}
        </div>
      ) : (
        <MediaMosaicGrid
          attachments={filteredList}
          onSelect={setActiveLightboxId}
          showItemMeta
        />
      )}

      {/* Form điền trước & chọn Chụp ảnh / Chọn từ thư viện */}
      <MediaUploadSheet
        open={openUploadSheet}
        onOpenChange={setOpenUploadSheet}
        days={days}
        items={items}
        defaultDayId={uploadDefaultDayId}
        defaultItemId={uploadDefaultItemId}
        onEnqueueUpload={onEnqueueUpload}
      />

      {/* Lightbox xem chi tiết Ảnh / Video */}
      <MediaLightbox
        tripId={tripId}
        attachments={filteredList}
        activeId={activeLightboxId}
        onChangeActiveId={setActiveLightboxId}
        canEdit={canEdit}
        days={days}
        items={items}
        places={places}
        members={members}
        onRetryUpload={onRetryUpload}
        onCancelUpload={onCancelUpload}
        onRefresh={onRefresh}
      />
    </div>
  );
}

"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Calendar as CalendarDays,
  Close as X,
  MapPin,
  Play,
  Plus,
  Video,
  WarningDiamond as AlertTriangle,
} from "pixelarticons/react";
import type { Attachment, ItineraryItem, SavedPlace } from "@/types/database";
import { cn } from "@/lib/utils";
import { getAttachmentMediaUrls } from "@/lib/media-url";

/**
 * Tính kích thước ô theo nhịp điệu Mosaic (grid-flow-dense) để danh sách ảnh/video
 * trông sinh động như bức tranh ghép, không bị đều tăm tắp hay để hở khoảng trống.
 */
function getMosaicSpanClass(index: number, total: number): string {
  if (total === 1) {
    return "col-span-3 row-span-2 sm:col-span-4 md:col-span-4";
  }
  if (total === 2) {
    return "col-span-3 row-span-2 sm:col-span-2 md:col-span-3";
  }
  if (total === 3) {
    if (index === 0) return "col-span-2 row-span-2 sm:col-span-2 md:col-span-3";
    return "col-span-1 row-span-1 sm:col-span-2 md:col-span-3";
  }

  switch (index % 8) {
    case 0:
      return "col-span-2 row-span-2";
    case 1:
    case 2:
      return "col-span-1 row-span-1";
    case 3:
      return "col-span-2 row-span-1";
    case 4:
      return "col-span-1 row-span-1";
    case 5:
      return "col-span-1 row-span-2";
    case 6:
      return "col-span-2 row-span-2";
    default:
      return "col-span-1 row-span-1";
  }
}

export interface MediaMosaicGridProps {
  attachments: Attachment[];
  onSelect: (attachmentId: string) => void;
  /** Hiển thị tên Hoạt động / Địa điểm ở mép dưới từng ô (dùng cho trang Gallery chính) */
  showItemMeta?: boolean;
  itemById?: Map<string, ItineraryItem>;
  placeById?: Map<string, SavedPlace>;
  className?: string;
}

export function MediaMosaicGrid({
  attachments,
  onSelect,
  showItemMeta = false,
  itemById,
  placeById,
  className,
}: MediaMosaicGridProps) {
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  return (
    <div
      className={cn(
        "grid grid-flow-dense grid-cols-3 auto-rows-[108px] gap-1.5 sm:grid-cols-4 sm:auto-rows-[132px] sm:gap-2 md:grid-cols-6 md:auto-rows-[136px]",
        className
      )}
    >
      {attachments.map((att, idx) => {
        const media = getAttachmentMediaUrls(att);
        const linkedItem =
          showItemMeta && att.itinerary_item_id && itemById
            ? itemById.get(att.itinerary_item_id)
            : null;
        const linkedPlace =
          showItemMeta && linkedItem?.place_id && placeById
            ? placeById.get(linkedItem.place_id)
            : null;
        const thumbBroken = brokenThumbs[att.id];
        const spanClass = getMosaicSpanClass(idx, attachments.length);

        return (
          <button
            key={att.id}
            type="button"
            onClick={() => onSelect(att.id)}
            className={cn(
              "group relative overflow-hidden border-2 border-[#241d18] bg-[#161918] text-left shadow-[2px_2px_0_#241d18] transition hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#241d18] cursor-pointer",
              spanClass
            )}
          >
            {media.thumbUrl && !thumbBroken ? (
              <img
                src={media.thumbUrl}
                alt={att.caption || "Ảnh kỷ niệm"}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenThumbs((prev) => ({ ...prev, [att.id]: true }))
                }
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-neutral-900 p-2 text-center text-white">
                <Video className="h-6 w-6 text-[#f2c068]" />
                <span className="text-[10px] font-bold leading-tight text-neutral-300">
                  {media.isVideo ? "Video" : "Tệp"}
                </span>
              </div>
            )}

            {/* Huy hiệu Video + nút Play */}
            {media.isVideo && !att.upload_status && (
              <>
                <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 border border-black/60 bg-black/65 px-1.5 py-0.5 font-pixel text-xs leading-none text-[#f2c068]">
                  <Video className="h-3 w-3" />
                  VIDEO
                </span>
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-10 w-10 items-center justify-center border-2 border-white/80 bg-black/55 text-white transition group-hover:bg-[#b94e2a]">
                    <Play className="h-4 w-4" />
                  </span>
                </span>
              </>
            )}

            {/* Trạng thái đang upload nền trực tiếp trên ô */}
            {att.upload_status && att.upload_status !== "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/60 p-1.5 text-center">
                <span className="inline-flex items-center gap-1 border border-white/25 bg-black/70 px-1.5 py-0.5 text-[10px] font-extrabold text-[#f2c068] tabular-nums">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {att.upload_status === "finalizing"
                    ? "Lưu..."
                    : `${att.upload_progress ?? 0}%`}
                </span>
                <div className="h-1 w-4/5 bg-white/20">
                  <div
                    className="h-full bg-[#f2c068] transition-all duration-150"
                    style={{
                      width: `${Math.max(8, att.upload_progress ?? 8)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {att.upload_status === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#7a2822]/80 p-1.5 text-center text-white">
                <AlertTriangle className="h-5 w-5 text-[#f2c068]" />
                <span className="text-[10px] font-extrabold">Lỗi tải</span>
              </div>
            )}

            {/* Thông tin Hoạt động / Địa điểm ở mép dưới ô */}
            {showItemMeta && (linkedItem || linkedPlace || att.caption) && (
              <div className="absolute inset-x-0 bottom-0 bg-black/55 backdrop-blur-xs px-1.5 py-1 text-[10px] leading-tight text-white">
                <p className="flex items-center gap-1 truncate font-bold">
                  {linkedItem && (
                    <CalendarDays className="h-2.5 w-2.5 shrink-0 text-[#f2c068]" />
                  )}
                  <span className="truncate">
                    {linkedItem?.title || att.caption}
                  </span>
                </p>
                {linkedPlace && (
                  <p className="mt-0.5 flex items-center gap-1 truncate font-medium text-[#9fd3e6]">
                    <MapPin className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">{linkedPlace.name}</span>
                  </p>
                )}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Lớp hiển thị danh sách ảnh/video của 1 hoạt động theo dạng Mosaic (trước khi bấm mở Lightbox từng ảnh).
 */
export function ActivityMosaicOverlay({
  open,
  title,
  dayLabel,
  placeName,
  attachments,
  canEdit,
  onSelectAttachment,
  onOpenAddMedia,
  onClose,
}: {
  open: boolean;
  title: string;
  dayLabel?: string | null;
  placeName?: string | null;
  attachments: Attachment[];
  canEdit: boolean;
  onSelectAttachment: (attachmentId: string) => void;
  onOpenAddMedia?: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh và video của ${title}`}
      className="fixed inset-0 z-40 flex flex-col bg-black/40 backdrop-blur-md text-white"
    >
      {/* Thanh trên trong suốt */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 pt-safe sm:px-5">
        <div className="min-w-0 flex-1 [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
          <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-white sm:text-base">
            <CalendarDays className="h-4 w-4 shrink-0 text-[#f2c068]" />
            <span className="truncate">
              {dayLabel ? `${dayLabel} · ` : ""}
              {title}
            </span>
            <span className="shrink-0 text-xs font-bold text-white/80 tabular-nums">
              ({attachments.length})
            </span>
          </p>
          {placeName && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-semibold text-[#d8f1fa]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8ac4db]" />
              <span className="truncate">{placeName}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canEdit && onOpenAddMedia && (
            <button
              type="button"
              onClick={onOpenAddMedia}
              title="Thêm ảnh / video cho hoạt động này"
              aria-label="Thêm ảnh hoặc video"
              className="flex h-9 w-9 items-center justify-center border border-white/30 bg-[#b94e2a]/90 text-white hover:bg-[#9e3f20] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách ảnh"
            title="Đóng"
            className="flex h-9 w-9 items-center justify-center border border-white/35 bg-black/35 backdrop-blur-sm text-white hover:bg-black/60 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lưới Mosaic cuộn mượt */}
      <div className="flex-1 overflow-y-auto px-3 pb-8 pt-1 sm:px-5">
        <div className="mx-auto max-w-5xl">
          <MediaMosaicGrid
            attachments={attachments}
            onSelect={onSelectAttachment}
          />
        </div>
      </div>
    </div>
  );
}

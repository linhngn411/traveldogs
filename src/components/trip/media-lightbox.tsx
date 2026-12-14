"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Calendar as CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleInfo,
  Clock,
  Close as X,
  Download,
  MapPin,
  Pencil,
  Play,
  Plus,
  Refresh as RefreshCw,
  Trash,
  User,
  Video,
  WarningDiamond as AlertTriangle,
  ZoomIn,
  ZoomOut,
} from "pixelarticons/react";
import type {
  Attachment,
  ItineraryItem,
  SavedPlace,
  TripDay,
  TripMember,
} from "@/types/database";
import { cn, formatTime24 } from "@/lib/utils";
import { formatFileSize, getAttachmentMediaUrls } from "@/lib/media-url";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { PixelSelect } from "@/components/ui/pixel-select";

export interface MediaLightboxProps {
  tripId: string;
  attachments: Attachment[];
  activeId: string | null;
  onChangeActiveId: (id: string | null) => void;
  canEdit: boolean;
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
  members: TripMember[];
  contextTitle?: string | null;
  onQuickAddFiles?: (files: File[]) => void;
  onRetryUpload?: (id: string) => void;
  onCancelUpload?: (id: string) => void;
  onRefresh: () => Promise<void>;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function formatUploadDateTime(raw: string | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

export function MediaLightbox({
  tripId,
  attachments,
  activeId,
  onChangeActiveId,
  canEdit,
  days,
  items,
  places,
  members,
  contextTitle,
  onQuickAddFiles,
  onRetryUpload,
  onCancelUpload,
  onRefresh,
}: MediaLightboxProps) {
  const [showInfo, setShowInfo] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);
  const [editCaption, setEditCaption] = useState("");
  const [editItemId, setEditItemId] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const addFileInputRef = useRef<HTMLInputElement | null>(null);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);

  // Trạng thái thu phóng (zoom + pan) cho ảnh
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
  }>({ active: false, startDist: 0, startZoom: 1 });
  const lastTapRef = useRef<number>(0);

  const dayById = useMemo(() => new Map(days.map((d) => [d.id, d])), [days]);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const placeById = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );
  const memberById = useMemo(
    () => new Map(members.map((m) => [m.user_id, m])),
    [members]
  );

  const activityOptions = useMemo(() => {
    const sortedDays = [...days].sort((a, b) => a.day_index - b.day_index);
    const dayRank = new Map(sortedDays.map((d, idx) => [d.id, idx]));
    const sortedItems = [...items].sort((a, b) => {
      const dDiff =
        (dayRank.get(a.day_id) ?? 999) - (dayRank.get(b.day_id) ?? 999);
      if (dDiff !== 0) return dDiff;
      return a.sort_order - b.sort_order;
    });

    return [
      { value: "", label: "-- Chung của Dự án (không gắn hoạt động) --" },
      ...sortedItems.map((it) => {
        const dayLabel = dayById.get(it.day_id)?.label ?? "Lịch trình";
        const timePart = it.start_time
          ? ` · ${formatTime24(it.start_time)}`
          : "";
        return {
          value: it.id,
          label: `${dayLabel}${timePart} — ${it.title}`,
        };
      }),
    ];
  }, [days, items, dayById]);

  const activeIndex = useMemo(() => {
    if (!activeId) return -1;
    return attachments.findIndex((a) => a.id === activeId);
  }, [activeId, attachments]);

  const activeAttachment = activeIndex >= 0 ? attachments[activeIndex] : null;

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const applyZoom = useCallback((nextZoom: number) => {
    const clamped = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2)))
    );
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    }
  }, []);

  useEffect(() => {
    if (!activeAttachment) return;
    setEditingMeta(false);
    setEditCaption(activeAttachment.caption ?? "");
    setEditItemId(activeAttachment.itinerary_item_id ?? "");
    resetZoom();
  }, [activeAttachment, resetZoom]);

  useEffect(() => {
    if (!activeId) setShowInfo(false);
  }, [activeId]);

  useEffect(() => {
    activeThumbRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [activeId]);

  useEffect(() => {
    if (!activeAttachment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingMeta) return;
      if (e.key === "Escape") {
        if (showInfo) setShowInfo(false);
        else onChangeActiveId(null);
      } else if (e.key === "ArrowLeft" && activeIndex > 0) {
        onChangeActiveId(attachments[activeIndex - 1].id);
      } else if (
        e.key === "ArrowRight" &&
        activeIndex >= 0 &&
        activeIndex < attachments.length - 1
      ) {
        onChangeActiveId(attachments[activeIndex + 1].id);
      } else if (e.key === "+" || e.key === "=") {
        applyZoom(zoom + 0.5);
      } else if (e.key === "-") {
        applyZoom(zoom - 0.5);
      } else if (e.key === "0") {
        resetZoom();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeAttachment,
    activeIndex,
    attachments,
    editingMeta,
    showInfo,
    onChangeActiveId,
    applyZoom,
    resetZoom,
    zoom,
  ]);

  if (!activeAttachment) return null;

  const media = getAttachmentMediaUrls(activeAttachment);
  const uploadStatus = activeAttachment.upload_status;
  const isUploading =
    uploadStatus === "queued" ||
    uploadStatus === "uploading" ||
    uploadStatus === "finalizing";
  const isUploadError = uploadStatus === "error";
  const isPending = isUploading || isUploadError;
  const canZoomImage = !isPending && !media.isVideo;

  const linkedItem = activeAttachment.itinerary_item_id
    ? itemById.get(activeAttachment.itinerary_item_id)
    : null;
  const linkedDay = linkedItem ? dayById.get(linkedItem.day_id) : null;
  const linkedPlace = linkedItem?.place_id
    ? placeById.get(linkedItem.place_id)
    : null;
  const uploader = activeAttachment.uploaded_by
    ? memberById.get(activeAttachment.uploaded_by)?.profile?.display_name
    : null;
  const uploadedTimeText = formatUploadDateTime(activeAttachment.created_at);

  async function handleSaveMeta() {
    if (!activeAttachment) return;
    setSavingMeta(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/attachments`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attachmentId: activeAttachment.id,
          caption: editCaption.trim() || null,
          itinerary_item_id: editItemId || null,
        }),
      });
      if (!res.ok) {
        toast.error("Không thể cập nhật thông tin tệp");
        return;
      }
      toast.success("Đã cập nhật thông tin ảnh/video");
      setEditingMeta(false);
      await onRefresh();
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleDelete() {
    if (!activeAttachment) return;
    if (!confirm("Xóa ảnh/video này khỏi Dự án và Google Drive?")) return;
    setDeletingId(activeAttachment.id);
    try {
      const res = await fetch(
        `/api/trips/${tripId}/attachments?attachmentId=${encodeURIComponent(activeAttachment.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        toast.error("Không thể xóa tệp");
        return;
      }
      toast.success("Đã xóa khỏi Gallery");
      setShowInfo(false);
      const nextList = attachments.filter((a) => a.id !== activeAttachment.id);
      if (nextList.length > 0) {
        const nextIdx = Math.min(activeIndex, nextList.length - 1);
        onChangeActiveId(nextList[nextIdx].id);
      } else {
        onChangeActiveId(null);
      }
      await onRefresh();
    } finally {
      setDeletingId(null);
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!canZoomImage || zoom <= 1) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.originX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.originY + (e.clientY - dragRef.current.startY),
    });
  }

  function handlePointerUp() {
    dragRef.current.active = false;
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (!canZoomImage) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        active: true,
        startDist: Math.hypot(dx, dy) || 1,
        startZoom: zoom,
      };
      return;
    }
    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        if (zoom > 1) resetZoom();
        else applyZoom(2.5);
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (!pinchRef.current.active || e.touches.length !== 2) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);
    const ratio = dist / pinchRef.current.startDist;
    applyZoom(pinchRef.current.startZoom * ratio);
  }

  function handleTouchEnd() {
    pinchRef.current.active = false;
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (!canZoomImage) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    applyZoom(zoom + delta);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Trình xem ảnh và video"
      className="fixed inset-0 z-50 flex flex-col bg-black/35 backdrop-blur-md text-white"
    >
      {/* Input ẩn thêm nhanh ảnh/video ngay từ Lightbox */}
      {canEdit && onQuickAddFiles && (
        <input
          ref={addFileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) {
              onQuickAddFiles(files);
            }
            e.target.value = "";
          }}
        />
      )}

      {/* Thanh trên trong suốt hoàn toàn — không nền đen */}
      <div className="flex items-center justify-between gap-2 bg-transparent px-3 py-2.5 pt-safe sm:px-4">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="border border-white/30 bg-black/25 backdrop-blur-sm px-2 py-1 text-[11px] font-extrabold text-white tabular-nums">
            {activeIndex + 1}/{attachments.length}
          </span>
          {canZoomImage && zoom > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              className="border border-white/30 bg-black/25 backdrop-blur-sm px-2 py-1 text-[11px] font-extrabold text-[#f2c068] hover:bg-black/45 cursor-pointer tabular-nums"
              title="Đặt lại tỷ lệ 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canZoomImage && (
            <>
              <button
                type="button"
                onClick={() => applyZoom(zoom - 0.5)}
                disabled={zoom <= MIN_ZOOM}
                title="Thu nhỏ"
                aria-label="Thu nhỏ"
                className="flex h-8 w-8 items-center justify-center border border-white/30 bg-black/25 backdrop-blur-sm text-white hover:bg-black/45 disabled:opacity-35 cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => applyZoom(zoom + 0.5)}
                disabled={zoom >= MAX_ZOOM}
                title="Phóng to"
                aria-label="Phóng to"
                className="flex h-8 w-8 items-center justify-center border border-white/30 bg-black/25 backdrop-blur-sm text-white hover:bg-black/45 disabled:opacity-35 cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </>
          )}

          {canEdit && onQuickAddFiles && (
            <button
              type="button"
              onClick={() => addFileInputRef.current?.click()}
              title="Thêm ảnh / video"
              aria-label="Thêm ảnh hoặc video"
              className="flex h-8 w-8 items-center justify-center border border-white/30 bg-[#b94e2a]/85 text-white hover:bg-[#9e3f20] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}

          {!isPending && media.downloadUrl && (
            <a
              href={media.downloadUrl}
              target="_blank"
              rel="noreferrer"
              title="Tải bản gốc"
              aria-label="Tải bản gốc"
              className="flex h-8 w-8 items-center justify-center border border-white/30 bg-black/25 backdrop-blur-sm text-white hover:bg-black/45"
            >
              <Download className="h-4 w-4" />
            </a>
          )}

          {!isPending && (
            <button
              type="button"
              onClick={() => {
                setShowInfo((v) => !v);
                setEditingMeta(false);
              }}
              title="Thông tin tệp"
              aria-label="Thông tin tệp"
              className={cn(
                "flex h-8 w-8 items-center justify-center border border-white/30 backdrop-blur-sm cursor-pointer",
                showInfo
                  ? "bg-[#f2c068] text-[#241d18]"
                  : "bg-black/25 text-white hover:bg-black/45"
              )}
            >
              <CircleInfo className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onChangeActiveId(null)}
            aria-label="Đóng"
            title="Đóng"
            className="flex h-8 w-8 items-center justify-center border border-white/35 bg-black/35 backdrop-blur-sm text-white hover:bg-black/60 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Vùng hiển thị chính (hỗ trợ pinch-zoom, double-click zoom, wheel zoom & kéo pan) */}
      <div
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={cn(
          "relative flex flex-1 min-h-0 items-center justify-center overflow-hidden p-2 sm:p-4 select-none",
          canZoomImage && zoom > 1
            ? "cursor-grab active:cursor-grabbing touch-none"
            : ""
        )}
      >
        {activeIndex > 0 && zoom <= 1 && (
          <button
            type="button"
            onClick={() => onChangeActiveId(attachments[activeIndex - 1].id)}
            aria-label="Tệp trước"
            className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center border border-white/30 bg-black/35 backdrop-blur-sm text-white hover:bg-black/60 cursor-pointer sm:left-4"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {isUploading ? (
          <div className="relative flex h-full w-full max-w-3xl flex-col items-center justify-center">
            {media.thumbUrl && !media.isVideo && (
              <img
                src={media.thumbUrl}
                alt={activeAttachment.caption || "Đang tải"}
                className="max-h-full max-w-full object-contain opacity-50"
              />
            )}
            <div className="absolute flex w-[min(300px,88vw)] flex-col items-center gap-2 border-2 border-white/35 bg-black/55 backdrop-blur-md p-4 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#f2c068]" />
              <p className="font-pixel text-2xl leading-none text-white">
                {uploadStatus === "finalizing"
                  ? "Đang hoàn tất..."
                  : uploadStatus === "queued"
                    ? "Đang chờ tải lên..."
                    : `Đang tải... ${activeAttachment.upload_progress ?? 0}%`}
              </p>
              <div className="h-2 w-full border border-white/25 bg-black/40">
                <div
                  className="h-full bg-[#f2c068] transition-all duration-150"
                  style={{
                    width: `${Math.max(8, activeAttachment.upload_progress ?? 8)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        ) : isUploadError ? (
          <div className="flex w-[min(320px,88vw)] flex-col items-center gap-3 border-2 border-white/35 bg-black/55 backdrop-blur-md p-5 text-center">
            <AlertTriangle className="h-7 w-7 text-[#f2c068]" />
            <p className="font-pixel text-2xl leading-none text-white">
              Tải tệp thất bại
            </p>
            {activeAttachment.upload_error && (
              <p className="text-xs font-semibold text-[#f3b7b2]">
                {activeAttachment.upload_error}
              </p>
            )}
            <div className="flex items-center gap-2">
              {onRetryUpload && (
                <button
                  type="button"
                  onClick={() => onRetryUpload(activeAttachment.id)}
                  className="inline-flex h-8 items-center gap-1 border border-white/30 bg-[#f2c068] px-3 text-xs font-extrabold text-black hover:bg-[#e5b358] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Thử lại
                </button>
              )}
              {onCancelUpload && (
                <button
                  type="button"
                  onClick={() => {
                    onCancelUpload(activeAttachment.id);
                    onChangeActiveId(null);
                  }}
                  className="inline-flex h-8 items-center gap-1 border border-white/25 bg-[#b44c43] px-3 text-xs font-extrabold text-white hover:bg-[#993d35] cursor-pointer"
                >
                  <Trash className="h-3.5 w-3.5" />
                  Hủy
                </button>
              )}
            </div>
          </div>
        ) : media.isVideo ? (
          media.isDrive && media.embedUrl ? (
            <div className="flex h-full w-full max-w-4xl flex-col items-center justify-center gap-2">
              <iframe
                src={media.embedUrl}
                title={activeAttachment.caption || "Video kỷ niệm"}
                allow="autoplay; fullscreen"
                allowFullScreen
                className="h-[min(64vh,520px)] w-full border border-white/25 bg-black"
              />
              <p className="text-center text-[11px] text-white/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">
                Nếu video mới tải lên chưa phát được ngay, Google Drive đang xử lý — thử lại sau ít phút.
              </p>
            </div>
          ) : (
            <video
              src={media.previewUrl ?? undefined}
              controls
              playsInline
              className="max-h-full max-w-full border border-white/25 bg-black"
            />
          )
        ) : (
          <img
            src={media.previewUrl ?? ""}
            alt={activeAttachment.caption || "Ảnh kỷ niệm"}
            referrerPolicy="no-referrer"
            draggable={false}
            onDoubleClick={() => {
              if (zoom > 1) resetZoom();
              else applyZoom(2.5);
            }}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
            className="max-h-full max-w-full object-contain transition-transform duration-75 will-change-transform"
          />
        )}

        {activeIndex < attachments.length - 1 && zoom <= 1 && (
          <button
            type="button"
            onClick={() => onChangeActiveId(attachments[activeIndex + 1].id)}
            aria-label="Tệp tiếp theo"
            className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center border border-white/30 bg-black/35 backdrop-blur-sm text-white hover:bg-black/60 cursor-pointer sm:right-4"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom Sheet Thông tin tệp (trượt từ dưới lên giống form Chi phí / Hoạt động) */}
      <BottomSheet
        open={showInfo && !isPending}
        onOpenChange={(open) => {
          setShowInfo(open);
          if (!open) setEditingMeta(false);
        }}
        title="Thông tin tệp"
      >
        {editingMeta && canEdit ? (
          <div className="space-y-3.5">
            <div>
              <label className="text-xs font-bold text-[#554b41]">
                Ghi chú
              </label>
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="Nhập ghi chú..."
                className="mt-1 w-full px-3 py-2.5 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#554b41]">
                Hoạt động gắn kèm
              </label>
              <div className="mt-1">
                <PixelSelect
                  ariaLabel="Hoạt động gắn kèm"
                  value={editItemId}
                  onValueChange={setEditItemId}
                  options={activityOptions}
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingMeta(false)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={savingMeta}
                onClick={() => void handleSaveMeta()}
              >
                {savingMeta ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[#241d18]">
            {(linkedItem || contextTitle) && (
              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#6b442a]" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#554b41]">
                    Hoạt động
                  </p>
                  <p className="font-extrabold text-[#241d18]">
                    {linkedDay ? `${linkedDay.label} · ` : ""}
                    {linkedItem?.title || contextTitle}
                  </p>
                </div>
              </div>
            )}

            {linkedPlace && (
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2f5d73]" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#554b41]">
                    Địa điểm
                  </p>
                  <p className="font-extrabold text-[#241d18]">
                    {linkedPlace.name}
                  </p>
                </div>
              </div>
            )}

            {uploadedTimeText && (
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#554b41]" />
                <div>
                  <p className="text-[11px] font-bold text-[#554b41]">
                    Thời gian tải lên
                  </p>
                  <p className="font-bold text-[#241d18] tabular-nums">
                    {uploadedTimeText}
                  </p>
                </div>
              </div>
            )}

            {uploader && (
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-[#554b41]" />
                <div>
                  <p className="text-[11px] font-bold text-[#554b41]">
                    Người tải lên
                  </p>
                  <p className="font-bold text-[#241d18]">{uploader}</p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t-2 border-[#241d18]/15 pt-2.5 text-xs font-semibold text-[#554b41] tabular-nums">
              {activeAttachment.file_size ? (
                <span>
                  Dung lượng: {formatFileSize(activeAttachment.file_size)}
                </span>
              ) : null}
              {activeAttachment.mime_type && (
                <span>Định dạng: {activeAttachment.mime_type}</span>
              )}
            </div>

            {activeAttachment.caption && (
              <div className="border-2 border-[#241d18]/20 bg-[#efe7d6] p-2.5 text-xs font-semibold text-[#241d18]">
                {activeAttachment.caption}
              </div>
            )}

            {canEdit && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingMeta(true)}
                >
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={deletingId === activeAttachment.id}
                  onClick={() => void handleDelete()}
                >
                  <Trash className="h-4 w-4" />
                  Xóa
                </Button>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Dải thông tin ngoài (trong suốt, không nền đen, không dung lượng file): Hoạt động · Địa điểm · Thời gian */}
      <div className="bg-transparent px-3 pb-1.5 pt-1 sm:px-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
          {(linkedItem || contextTitle) && (
            <span className="inline-flex items-center gap-1 font-extrabold text-white">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#f2c068]" />
              <span className="truncate max-w-[220px] sm:max-w-xs">
                {linkedDay ? `${linkedDay.label} · ` : ""}
                {linkedItem?.title || contextTitle}
              </span>
            </span>
          )}

          {linkedPlace && (
            <span className="inline-flex items-center gap-1 font-bold text-[#d8f1fa]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8ac4db]" />
              <span className="truncate max-w-[200px] sm:max-w-xs">
                {linkedPlace.name}
              </span>
            </span>
          )}

          {uploadedTimeText && (
            <span className="inline-flex items-center gap-1 font-semibold text-white/90 tabular-nums">
              <Clock className="h-3.5 w-3.5 shrink-0 text-white/80" />
              <span>{uploadedTimeText}</span>
            </span>
          )}

          {activeAttachment.caption && (
            <span className="truncate max-w-[240px] text-white/85">
              {activeAttachment.caption}
            </span>
          )}
        </div>
      </div>

      {/* Danh sách hình ảnh ở dưới — trong suốt hoàn toàn, hình đang chọn nằm chính giữa & to hơn 2 bên */}
      {attachments.length > 1 && (
        <div className="bg-transparent pb-3 pt-1 pb-safe">
          <div className="flex items-center gap-2 overflow-x-auto px-[calc(50%-32px)] py-1.5 sm:px-[calc(50%-36px)]">
            {attachments.map((att, idx) => {
              const itemMedia = getAttachmentMediaUrls(att);
              const isSelected = att.id === activeAttachment.id;
              const isBroken = brokenThumbs[att.id];

              return (
                <button
                  key={att.id}
                  ref={isSelected ? activeThumbRef : undefined}
                  type="button"
                  onClick={() => onChangeActiveId(att.id)}
                  aria-label={`Xem tệp ${idx + 1}`}
                  className={cn(
                    "relative shrink-0 overflow-hidden bg-black/30 transition-all duration-150 cursor-pointer",
                    isSelected
                      ? "h-16 w-16 sm:h-[72px] sm:w-[72px] border-2 border-[#f2c068] opacity-100 shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
                      : "h-11 w-11 sm:h-12 sm:w-12 border border-white/30 opacity-60 hover:opacity-95"
                  )}
                >
                  {itemMedia.thumbUrl && !isBroken ? (
                    <img
                      src={itemMedia.thumbUrl}
                      alt={att.caption || `Ảnh ${idx + 1}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenThumbs((prev) => ({ ...prev, [att.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-black/40 text-white">
                      <Video className="h-4 w-4" />
                    </div>
                  )}

                  {itemMedia.isVideo && !att.upload_status && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <Play className="h-3.5 w-3.5 text-white" />
                    </span>
                  )}

                  {att.upload_status && att.upload_status !== "error" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/60">
                      <Loader2 className="h-4 w-4 animate-spin text-[#f2c068]" />
                    </span>
                  )}

                  {att.upload_status === "error" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#b44c43]/80">
                      <AlertTriangle className="h-4 w-4 text-white" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

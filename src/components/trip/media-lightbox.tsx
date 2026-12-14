"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  Star,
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
import { showAchievementToast } from "@/components/ui/minecraft-toaster";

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
  const [settingThumbnail, setSettingThumbnail] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const addFileInputRef = useRef<HTMLInputElement | null>(null);
  const thumbStripRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const justSwipedRef = useRef(false);

  // Trạng thái thu phóng (zoom + pan) cho ảnh & vuốt ngang liền mạch kiểu carousel trên Mobile
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isSnapping, setIsSnapping] = useState(false);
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
  const swipeRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: "none" | "x" | "y";
  }>({ active: false, startX: 0, startY: 0, startTime: 0, lockedAxis: "none" });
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
  const prevAttachment = activeIndex > 0 ? attachments[activeIndex - 1] : null;
  const nextAttachment =
    activeIndex >= 0 && activeIndex < attachments.length - 1
      ? attachments[activeIndex + 1]
      : null;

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
    setIsSnapping(false);
    setSwipeOffsetX(0);
    resetZoom();
  }, [activeAttachment, resetZoom]);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current) {
        window.clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeId) setShowInfo(false);
  }, [activeId]);

  const THUMB_STRIDE = 60; // w-12 (48px) + gap-3 (12px)

  useLayoutEffect(() => {
    const strip = thumbStripRef.current;
    if (!strip || activeIndex < 0) return;
    const targetLeft = activeIndex * THUMB_STRIDE;
    if (justSwipedRef.current) {
      justSwipedRef.current = false;
      strip.scrollLeft = targetLeft;
    } else {
      strip.scrollTo({ left: targetLeft, behavior: "smooth" });
    }
  }, [activeIndex]);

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
  const isCurrentThumbnail = Boolean(
    linkedItem && linkedItem.thumbnail_attachment_id === activeAttachment.id
  );
  const canSetAsThumbnail = Boolean(
    canEdit && !isPending && !media.isVideo && linkedItem
  );
  const linkedDay = linkedItem ? dayById.get(linkedItem.day_id) : null;
  const linkedPlace = linkedItem?.place_id
    ? placeById.get(linkedItem.place_id)
    : null;
  const uploader = activeAttachment.uploaded_by
    ? memberById.get(activeAttachment.uploaded_by)?.profile?.display_name
    : null;
  const uploadedTimeText = formatUploadDateTime(activeAttachment.created_at);

  async function handleToggleActivityThumbnail() {
    if (!activeAttachment || !linkedItem) return;
    setSettingThumbnail(true);
    try {
      const nextThumbnailId = isCurrentThumbnail ? null : activeAttachment.id;
      const res = await fetch(`/api/trips/${tripId}/items`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: linkedItem.id,
          thumbnail_attachment_id: nextThumbnailId,
        }),
      });
      if (!res.ok) {
        toast.error("Không thể cập nhật thumbnail hoạt động");
        return;
      }
      if (nextThumbnailId) {
        showAchievementToast({
          heading: "Đã đạt thành tựu!",
          title: "Đã đặt thumbnail hoạt động!",
          subtitle: linkedItem.title,
          thumbnailSrc: media.thumbUrl ?? undefined,
          variant: "goal",
        });
      } else {
        toast.success("Đã gỡ thumbnail hoạt động");
      }
      await onRefresh();
    } finally {
      setSettingThumbnail(false);
    }
  }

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
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
      setIsSnapping(false);
    }
    if (e.touches.length === 2 && canZoomImage) {
      swipeRef.current.active = false;
      setSwipeOffsetX(0);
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
      const touch = e.touches[0];
      if (canZoomImage) {
        const now = Date.now();
        if (now - lastTapRef.current < 280) {
          if (zoom > 1) resetZoom();
          else applyZoom(2.5);
          lastTapRef.current = 0;
          return;
        } else {
          lastTapRef.current = now;
        }
      }
      if (zoom <= 1 && attachments.length > 1) {
        swipeRef.current = {
          active: true,
          startX: touch.clientX,
          startY: touch.clientY,
          startTime: Date.now(),
          lockedAxis: "none",
        };
      }
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (pinchRef.current.active && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchRef.current.startDist;
      applyZoom(pinchRef.current.startZoom * ratio);
      return;
    }

    if (swipeRef.current.active && e.touches.length === 1 && zoom <= 1) {
      const touch = e.touches[0];
      const dx = touch.clientX - swipeRef.current.startX;
      const dy = touch.clientY - swipeRef.current.startY;

      if (swipeRef.current.lockedAxis === "none") {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          swipeRef.current.lockedAxis =
            Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
          if (
            swipeRef.current.lockedAxis === "x" &&
            thumbStripRef.current &&
            activeIndex >= 0
          ) {
            thumbStripRef.current.scrollLeft = activeIndex * THUMB_STRIDE;
          }
        }
      }

      if (swipeRef.current.lockedAxis === "x") {
        const atLeftEdge = !prevAttachment && dx > 0;
        const atRightEdge = !nextAttachment && dx < 0;
        setIsSnapping(false);
        setSwipeOffsetX(atLeftEdge || atRightEdge ? dx * 0.25 : dx);
      }
    }
  }

  function handleTouchEnd() {
    pinchRef.current.active = false;
    if (!swipeRef.current.active) return;

    const wasHorizontal = swipeRef.current.lockedAxis === "x";
    const elapsed = Math.max(1, Date.now() - swipeRef.current.startTime);
    const velocity = swipeOffsetX / elapsed; // px/ms
    swipeRef.current.active = false;
    swipeRef.current.lockedAxis = "none";

    if (!wasHorizontal) {
      setSwipeOffsetX(0);
      return;
    }

    const stageWidth =
      stageRef.current?.clientWidth ||
      (typeof window !== "undefined" ? window.innerWidth : 390);
    const slideStep = stageWidth + 16;

    const shouldGoNext =
      Boolean(nextAttachment) &&
      (swipeOffsetX <= -56 || (swipeOffsetX <= -24 && velocity < -0.3));
    const shouldGoPrev =
      Boolean(prevAttachment) &&
      (swipeOffsetX >= 56 || (swipeOffsetX >= 24 && velocity > 0.3));

    setIsSnapping(true);

    if (shouldGoNext && nextAttachment) {
      const targetId = nextAttachment.id;
      setSwipeOffsetX(-slideStep);
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        justSwipedRef.current = true;
        setIsSnapping(false);
        setSwipeOffsetX(0);
        onChangeActiveId(targetId);
      }, 200);
    } else if (shouldGoPrev && prevAttachment) {
      const targetId = prevAttachment.id;
      setSwipeOffsetX(slideStep);
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        justSwipedRef.current = true;
        setIsSnapping(false);
        setSwipeOffsetX(0);
        onChangeActiveId(targetId);
      }, 200);
    } else {
      setSwipeOffsetX(0);
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        setIsSnapping(false);
      }, 200);
    }
  }

  function renderAdjacentSlide(att: Attachment) {
    const adjMedia = getAttachmentMediaUrls(att);
    const imgSrc = adjMedia.isVideo
      ? adjMedia.thumbUrl
      : adjMedia.previewUrl || adjMedia.thumbUrl;
    return (
      <div className="flex h-full w-full items-center justify-center p-2 sm:p-4">
        {imgSrc ? (
          <div className="relative flex max-h-full max-w-full items-center justify-center">
            <img
              src={imgSrc}
              alt={att.caption || "Ảnh kỷ niệm"}
              referrerPolicy="no-referrer"
              draggable={false}
              className="max-h-full max-w-full object-contain"
            />
            {adjMedia.isVideo && (
              <span className="absolute flex h-12 w-12 items-center justify-center border-2 border-white/80 bg-black/55 text-white">
                <Play className="h-5 w-5" />
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-white/70">
            <Video className="h-8 w-8 text-[#f2c068]" />
            <span className="text-xs font-bold">Video</span>
          </div>
        )}
      </div>
    );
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

      {/* Thanh trên trong suốt hoàn toàn — luôn có khoảng đệm an toàn phía trên */}
      <div
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)",
        }}
        className="flex items-center justify-between gap-2 bg-transparent px-3 pb-2.5 sm:px-4"
      >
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

          {canSetAsThumbnail && (
            <button
              type="button"
              disabled={settingThumbnail}
              onClick={() => void handleToggleActivityThumbnail()}
              title={
                isCurrentThumbnail
                  ? "Đang là thumbnail của hoạt động (bấm để gỡ)"
                  : "Đặt ảnh này làm thumbnail của hoạt động"
              }
              aria-label={
                isCurrentThumbnail
                  ? "Gỡ thumbnail hoạt động"
                  : "Đặt làm thumbnail hoạt động"
              }
              className={cn(
                "inline-flex h-8 items-center gap-1 border px-2 text-[11px] font-extrabold backdrop-blur-sm transition cursor-pointer disabled:opacity-50",
                isCurrentThumbnail
                  ? "border-[#241d18] bg-[#f2c068] text-[#241d18]"
                  : "border-white/30 bg-black/25 text-white hover:bg-black/45"
              )}
            >
              {settingThumbnail ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Star className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {isCurrentThumbnail ? "Đang là thumbnail" : "Đặt thumbnail"}
              </span>
            </button>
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

      {/* Vùng hiển thị chính (carousel 3 khung liền mạch khi vuốt + pinch-zoom, double-click zoom, wheel zoom & kéo pan) */}
      <div
        ref={stageRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={cn(
          "relative flex flex-1 min-h-0 items-center justify-center overflow-hidden select-none",
          canZoomImage && zoom > 1
            ? "cursor-grab active:cursor-grabbing touch-none"
            : "touch-pan-y"
        )}
      >
        {activeIndex > 0 && zoom <= 1 && (
          <button
            type="button"
            onClick={() => onChangeActiveId(attachments[activeIndex - 1].id)}
            aria-label="Tệp trước"
            className="hidden sm:flex absolute left-4 top-1/2 z-10 h-10 w-10 -translate-y-1/2 items-center justify-center border border-white/30 bg-black/35 backdrop-blur-sm text-white hover:bg-black/60 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div
          style={
            zoom <= 1
              ? { transform: `translate3d(${swipeOffsetX}px, 0, 0)` }
              : undefined
          }
          className={cn(
            "relative flex h-full w-full items-center justify-center will-change-transform",
            isSnapping ? "transition-transform duration-200 ease-out" : ""
          )}
        >
          {/* Khung ảnh liền trước — hiện ngay khi vuốt sang phải */}
          {zoom <= 1 && prevAttachment && (
            <div
              aria-hidden="true"
              style={{ transform: "translate3d(calc(-100% - 16px), 0, 0)" }}
              className="pointer-events-none absolute inset-0"
            >
              {renderAdjacentSlide(prevAttachment)}
            </div>
          )}

          {/* Khung ảnh/video hiện tại */}
          <div className="flex h-full w-full items-center justify-center p-2 sm:p-4">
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
                style={
                  zoom > 1
                    ? {
                        transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                      }
                    : undefined
                }
                className="max-h-full max-w-full object-contain transition-transform duration-75 will-change-transform"
              />
            )}
          </div>

          {/* Khung ảnh kế tiếp — hiện ngay khi vuốt sang trái */}
          {zoom <= 1 && nextAttachment && (
            <div
              aria-hidden="true"
              style={{ transform: "translate3d(calc(100% + 16px), 0, 0)" }}
              className="pointer-events-none absolute inset-0"
            >
              {renderAdjacentSlide(nextAttachment)}
            </div>
          )}
        </div>

        {activeIndex < attachments.length - 1 && zoom <= 1 && (
          <button
            type="button"
            onClick={() => onChangeActiveId(attachments[activeIndex + 1].id)}
            aria-label="Tệp tiếp theo"
            className="hidden sm:flex absolute right-4 top-1/2 z-10 h-10 w-10 -translate-y-1/2 items-center justify-center border border-white/30 bg-black/35 backdrop-blur-sm text-white hover:bg-black/60 cursor-pointer"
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

      {/* Danh sách hình ảnh ở dưới — trượt & phóng to/thu nhỏ đồng bộ 1:1 theo lực vuốt */}
      {attachments.length > 1 &&
        (() => {
          const stageWidth =
            stageRef.current?.clientWidth ||
            (typeof window !== "undefined" ? window.innerWidth : 390);
          const slideStep = stageWidth + 16;
          const swipeProgress =
            zoom <= 1
              ? Math.max(-1, Math.min(1, swipeOffsetX / slideStep))
              : 0;
          const virtualIndex = activeIndex - swipeProgress;

          return (
            <div className="bg-transparent pb-3 pt-1 pb-safe">
              <div
                ref={thumbStripRef}
                className="overflow-x-auto no-scrollbar py-2.5"
              >
                <div
                  style={{
                    transform: `translate3d(${swipeProgress * THUMB_STRIDE}px, 0, 0)`,
                  }}
                  className={cn(
                    "flex w-max items-center gap-3 px-[calc(50%-24px)] will-change-transform",
                    isSnapping
                      ? "transition-transform duration-200 ease-out"
                      : ""
                  )}
                >
                  {attachments.map((att, idx) => {
                    const itemMedia = getAttachmentMediaUrls(att);
                    const isBroken = brokenThumbs[att.id];
                    const proximity = Math.max(
                      0,
                      1 - Math.abs(idx - virtualIndex)
                    );
                    const scale = 0.86 + 0.34 * proximity;
                    const opacity = 0.5 + 0.5 * proximity;
                    const isHighlighted = proximity > 0.5;

                    return (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => onChangeActiveId(att.id)}
                        aria-label={`Xem tệp ${idx + 1}`}
                        style={{
                          transform: `scale(${scale.toFixed(3)})`,
                          opacity: Number(opacity.toFixed(3)),
                        }}
                        className={cn(
                          "relative h-12 w-12 shrink-0 overflow-hidden bg-black/30 will-change-transform cursor-pointer",
                          isSnapping
                            ? "transition-[transform,opacity] duration-200 ease-out"
                            : "",
                          isHighlighted
                            ? "z-10 border-2 border-[#f2c068] shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
                            : "border border-white/30 hover:opacity-95"
                        )}
                      >
                        {itemMedia.thumbUrl && !isBroken ? (
                          <img
                            src={itemMedia.thumbUrl}
                            alt={att.caption || `Ảnh ${idx + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenThumbs((prev) => ({
                                ...prev,
                                [att.id]: true,
                              }))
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
            </div>
          );
        })()}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Calendar as CalendarDays,
  Clock,
  Close as X,
  MapPin,
  Play,
  Plus,
  Video,
  WarningDiamond as AlertTriangle,
} from "pixelarticons/react";
import type { Attachment } from "@/types/database";
import { cn } from "@/lib/utils";
import { getAttachmentMediaUrls } from "@/lib/media-url";

function formatUploadedTimeDate(raw: string | null | undefined): string {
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

/**
 * Tính số cột Masonry theo chiều rộng màn hình (2 cột mobile, 3 cột tablet, 4 cột desktop).
 * Dùng flex các cột cố định (idx % colCount) để khi tải thêm ảnh chỉ nối vào đáy từng cột,
 * tuyệt đối không làm xáo trộn vị trí các ảnh đã hiển thị phía trên.
 */
function useMasonryColumnCount(total: number): number {
  const [cols, setCols] = useState(2);

  useEffect(() => {
    const update = () => {
      if (window.innerWidth >= 1024) setCols(4);
      else if (window.innerWidth >= 640) setCols(3);
      else setCols(2);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  if (total <= 1) return 1;
  return Math.min(cols, total);
}

export interface MediaMosaicGridProps {
  attachments: Attachment[];
  onSelect: (attachmentId: string) => void;
  /** Hiển thị thời gian ở góc phải dưới từng ô (dùng cho trang Gallery chính) */
  showItemMeta?: boolean;
  className?: string;
}

const INITIAL_BATCH = 8;
const BATCH_STEP = 8;

const SKELETON_ASPECTS = [
  "aspect-[3/4]",
  "aspect-[4/3]",
  "aspect-square",
  "aspect-[4/5]",
] as const;

function LazyMasonryTile({
  att,
  index,
  showItemMeta,
  onSelect,
}: {
  att: Attachment;
  index: number;
  showItemMeta: boolean;
  onSelect: (id: string) => void;
}) {
  const tileRef = useRef<HTMLButtonElement | null>(null);
  const [inView, setInView] = useState(index < 4);
  const [isLoaded, setIsLoaded] = useState(false);
  const [thumbBroken, setThumbBroken] = useState(false);

  useEffect(() => {
    if (inView) return;
    const node = tileRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "140px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView]);

  const media = getAttachmentMediaUrls(att);
  const uploadedTimeText = showItemMeta
    ? formatUploadedTimeDate(att.created_at)
    : "";
  const skeletonAspect = SKELETON_ASPECTS[index % SKELETON_ASPECTS.length];

  return (
    <button
      ref={tileRef}
      type="button"
      onClick={() => onSelect(att.id)}
      className={cn(
        "group relative block w-full overflow-hidden border-2 border-[#241d18] text-left shadow-[2px_2px_0_#241d18] transition hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#241d18] cursor-pointer",
        isLoaded ? "bg-[#161918]" : "bg-[#e7decb]"
      )}
    >
      {media.thumbUrl && !thumbBroken ? (
        <div
          className={cn(
            "relative w-full overflow-hidden",
            !isLoaded && skeletonAspect
          )}
        >
          {!isLoaded && (
            <div
              aria-hidden="true"
              className="pixel-skeleton absolute inset-0 border-0"
            />
          )}
          {inView && (
            <img
              ref={(el) => {
                if (el && el.complete && el.naturalWidth > 0 && !isLoaded) {
                  setIsLoaded(true);
                }
              }}
              src={media.thumbUrl}
              alt={att.caption || "Ảnh kỷ niệm"}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setIsLoaded(true)}
              onError={() => {
                setThumbBroken(true);
                setIsLoaded(true);
              }}
              className={cn(
                "block w-full transition-[opacity,transform] duration-300 group-hover:scale-[1.03]",
                isLoaded
                  ? "h-auto opacity-100"
                  : "absolute inset-0 h-full object-cover opacity-0"
              )}
            />
          )}
        </div>
      ) : (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 bg-neutral-900 p-4 text-center text-white">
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

      {/* Thời gian ở góc phải dưới (chỉ hiện sau khi ảnh load xong để không đè lên skeleton) */}
      {showItemMeta && uploadedTimeText && isLoaded && (
        <span className="pointer-events-none absolute bottom-1 right-1.5 z-10 inline-flex max-w-[92%] items-center gap-1 text-[10px] font-extrabold leading-none text-white tabular-nums [text-shadow:0_1px_3px_rgba(0,0,0,0.95),1px_1px_0_rgba(0,0,0,0.9),-1px_-1px_0_rgba(0,0,0,0.75)]">
          <Clock className="h-2.5 w-2.5 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]" />
          <span className="truncate">{uploadedTimeText}</span>
        </span>
      )}
    </button>
  );
}

export function MediaMosaicGrid({
  attachments,
  onSelect,
  showItemMeta = false,
  className,
}: MediaMosaicGridProps) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const listSignature = attachments.map((a) => a.id).join("|");
  useEffect(() => {
    setVisibleCount(INITIAL_BATCH);
  }, [listSignature]);

  const hasMore = visibleCount < attachments.length;

  useEffect(() => {
    if (!hasMore) return;
    const node = loadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(attachments.length, prev + BATCH_STEP)
          );
        }
      },
      { rootMargin: "120px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, attachments.length]);

  const visibleAttachments = useMemo(
    () => attachments.slice(0, visibleCount),
    [attachments, visibleCount]
  );

  const colCount = useMasonryColumnCount(attachments.length);

  const columns = useMemo(() => {
    const buckets: Array<Array<{ att: Attachment; index: number }>> = Array.from(
      { length: colCount },
      () => []
    );
    visibleAttachments.forEach((att, idx) => {
      buckets[idx % colCount].push({ att, index: idx });
    });
    return buckets;
  }, [visibleAttachments, colCount]);

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "flex items-start gap-2 sm:gap-2.5 lg:gap-3",
          attachments.length <= 1 && "mx-auto max-w-xl",
          className
        )}
      >
        {columns.map((colItems, colIdx) => (
          <div
            key={colIdx}
            className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-2.5 lg:gap-3"
          >
            {colItems.map(({ att, index }) => (
              <LazyMasonryTile
                key={att.id}
                att={att}
                index={index}
                showItemMeta={showItemMeta}
                onSelect={onSelect}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Điểm kích hoạt tải thêm theo đợt khi cuộn xuống */}
      {hasMore && (
        <div
          ref={loadMoreRef}
          className="flex items-center justify-center py-2"
        >
          <button
            type="button"
            onClick={() =>
              setVisibleCount((prev) =>
                Math.min(attachments.length, prev + BATCH_STEP)
              )
            }
            className="inline-flex h-9 items-center gap-2 border-2 border-[#241d18] bg-[#fffdf7] px-3.5 text-xs font-extrabold text-[#241d18] shadow-[2px_2px_0_#241d18] hover:bg-[#efe7d6] cursor-pointer tabular-nums"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6b442a]" />
            <span>
              Tải thêm ảnh ({visibleAttachments.length}/{attachments.length})
            </span>
          </button>
        </div>
      )}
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
      {/* Thanh trên trong suốt — luôn có khoảng đệm an toàn phía trên */}
      <div
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)",
        }}
        className="flex items-center justify-between gap-2 px-3 pb-2.5 sm:px-5"
      >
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
            showItemMeta
          />
        </div>
      </div>
    </div>
  );
}

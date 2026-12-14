"use client";

import { useState, type ReactNode } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { WarningDiamond as AlertTriangle } from "pixelarticons/react";
import type { Attachment } from "@/types/database";
import { cn } from "@/lib/utils";

/** Ghi nhớ các URL ảnh đã tải xong trong phiên để không chớp skeleton khi chuyển tab / mở lại modal */
const MAX_LOADED_URL_CACHE = 500;
const loadedImageUrlCache = new Set<string>();

function rememberLoadedImageUrl(url: string) {
  if (loadedImageUrlCache.has(url)) return;
  if (loadedImageUrlCache.size >= MAX_LOADED_URL_CACHE) {
    const oldest = loadedImageUrlCache.values().next().value;
    if (oldest) loadedImageUrlCache.delete(oldest);
  }
  loadedImageUrlCache.add(url);
}

export interface PixelMediaImageProps {
  /** URL ảnh hiển thị (signed_url, thumbUrl, local_preview_url...) */
  src?: string | null;
  alt: string;
  /** Trạng thái upload nền (từ Attachment.upload_status) */
  uploadStatus?: Attachment["upload_status"];
  /** Tiến độ upload 0-100 (từ Attachment.upload_progress) */
  uploadProgress?: number;
  /** Thông báo lỗi khi upload_status === "error" */
  uploadError?: string;
  /** Hành động thử lại / hủy khi tải lên lỗi */
  onRetryUpload?: () => void;
  onCancelUpload?: () => void;
  /**
   * - "fill": lấp đầy khung cha có sẵn kích thước (aspect-square, absolute inset-0...)
   * - "natural": tự giãn chiều cao theo tỉ lệ gốc của ảnh (dùng cho Masonry Gallery)
   */
  layout?: "fill" | "natural";
  /** Tỉ lệ skeleton tạm khi layout="natural" chưa tải xong */
  skeletonAspectClass?: string;
  /** Chỉ render <img> khi trong viewport (dùng với IntersectionObserver) */
  inView?: boolean;
  /** Chế độ thu gọn cho ô thumbnail nhỏ (filmstrip) */
  compact?: boolean;
  /** Class cho khung chứa */
  className?: string;
  /** Class cho thẻ <img> */
  imgClassName?: string;
  /** Nội dung thay thế khi không có ảnh hoặc ảnh bị lỗi */
  fallback?: ReactNode;
  /** Callback khi ảnh tải xong hoặc thất bại */
  onLoadedChange?: (loaded: boolean) => void;
}

/**
 * Component hiển thị ảnh upload/tải dùng chung toàn ứng dụng (Gallery, Lịch trình, Hóa đơn, Lightbox):
 * - Hiệu ứng skeleton pixel nhấp nháy + fade-in mượt khi đang tải ảnh
 * - Lớp phủ tiến độ upload nền đồng nhất (spinner + % + thanh tiến độ pixel phẳng)
 * - Lớp phủ báo lỗi kèm nút Thử lại / Hủy khi upload thất bại
 */
export function PixelMediaImage({
  src,
  alt,
  uploadStatus,
  uploadProgress,
  uploadError,
  onRetryUpload,
  onCancelUpload,
  layout = "fill",
  skeletonAspectClass = "aspect-square",
  inView = true,
  compact = false,
  className,
  imgClassName,
  fallback,
  onLoadedChange,
}: PixelMediaImageProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    src && loadedImageUrlCache.has(src) ? src : null
  );
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);

  const hasValidSrc = Boolean(src) && brokenSrc !== src;
  const isLoaded =
    Boolean(src) && (loadedSrc === src || loadedImageUrlCache.has(src!));
  const isUploading = Boolean(uploadStatus && uploadStatus !== "error");
  const isError = uploadStatus === "error";

  function markLoaded(url: string) {
    rememberLoadedImageUrl(url);
    if (loadedSrc === url) return;
    setLoadedSrc(url);
    onLoadedChange?.(true);
  }

  function markBroken(url: string) {
    setBrokenSrc(url);
    setLoadedSrc(url);
    onLoadedChange?.(true);
  }

  const progressText =
    uploadStatus === "finalizing"
      ? "Lưu..."
      : uploadStatus === "queued"
        ? "Chờ..."
        : `${uploadProgress ?? 0}%`;

  const progressPct = Math.max(
    8,
    uploadStatus === "finalizing" ? 98 : (uploadProgress ?? 8)
  );

  return (
    <div
      className={cn(
        "relative overflow-hidden",
        layout === "fill" ? "h-full w-full" : "w-full",
        layout === "natural" && hasValidSrc && !isLoaded && skeletonAspectClass,
        className
      )}
    >
      {hasValidSrc && src ? (
        <>
          {!isLoaded && (
            <div
              aria-hidden="true"
              className="pixel-skeleton pointer-events-none absolute inset-0 border-0"
            />
          )}
          {inView && (
            <img
              ref={(el) => {
                if (el && el.complete && el.naturalWidth > 0 && loadedSrc !== src) {
                  markLoaded(src);
                }
              }}
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => markLoaded(src)}
              onError={() => markBroken(src)}
              className={cn(
                "block transition-[opacity,transform] duration-300",
                layout === "fill"
                  ? "h-full w-full object-cover"
                  : isLoaded
                    ? "h-auto w-full"
                    : "absolute inset-0 h-full w-full object-cover",
                isLoaded ? "opacity-100" : "opacity-0",
                imgClassName
              )}
            />
          )}
        </>
      ) : (
        fallback ?? (
          <div className="flex h-full w-full items-center justify-center bg-[#e7decb] text-xs font-bold text-bamboo-600">
            Không có ảnh
          </div>
        )
      )}

      {/* Lớp phủ trạng thái đang upload nền đồng nhất như Gallery */}
      {isUploading &&
        (compact ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60">
            <Loader2 className="h-4 w-4 animate-spin text-[#f2c068]" />
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/60 p-1.5 text-center">
            <span className="inline-flex items-center gap-1 border border-white/25 bg-black/75 px-1.5 py-0.5 text-[10px] font-extrabold text-[#f2c068] tabular-nums">
              <Loader2 className="h-3 w-3 animate-spin" />
              {progressText}
            </span>
            <div className="h-1 w-4/5 bg-white/20">
              <div
                className="h-full bg-[#f2c068] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ))}

      {/* Lớp phủ trạng thái lỗi upload */}
      {isError &&
        (compact ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#b44c43]/80">
            <AlertTriangle className="h-4 w-4 text-white" />
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#7a2822]/85 p-1.5 text-center text-white">
            <AlertTriangle className="h-5 w-5 text-[#f2c068]" />
            <span className="line-clamp-2 text-[10px] font-extrabold leading-tight">
              {uploadError || "Lỗi tải"}
            </span>
            {(onRetryUpload || onCancelUpload) && (
              <div className="flex items-center gap-1.5 pt-0.5">
                {onRetryUpload && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRetryUpload();
                    }}
                    className="inline-flex items-center gap-1 border border-[#241d18] bg-[#f2c068] px-2 py-0.5 text-[10px] font-extrabold text-[#241d18] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Thử lại
                  </button>
                )}
                {onCancelUpload && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCancelUpload();
                    }}
                    className="inline-flex items-center border border-[#241d18] bg-[#241d18] px-2 py-0.5 text-[10px] font-extrabold text-white cursor-pointer"
                  >
                    Hủy
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
    </div>
  );
}

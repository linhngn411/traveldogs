"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/lib/media-url";
import { PixelMediaImage } from "@/components/trip/pixel-media-image";
import { ZoomableImageStage } from "@/components/trip/zoomable-image-stage";

const options = [
  { label: "Chọn ảnh", addLabel: "Thêm ảnh", capture: undefined, icon: ImageIcon },
  { label: "Chụp ảnh", addLabel: "Chụp thêm", capture: "environment", icon: Camera },
] as const;

export function ReceiptFilePicker({
  disabled = false,
  loading = false,
  loadingLabel = "Đang tải lên...",
  multiple = false,
  selectedFiles = [],
  onRemoveFile,
  onSelect,
  onSelectFiles,
}: {
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  multiple?: boolean;
  selectedFiles?: File[];
  onRemoveFile?: (index: number) => void;
  onSelect?: (file: File) => void;
  onSelectFiles?: (files: File[]) => void;
}) {
  const isDisabled = disabled || loading;
  const [previewEntries, setPreviewEntries] = useState<
    Array<{ file: File; url: string }>
  >([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (selectedFiles.length === 0 || typeof URL === "undefined") {
      setPreviewEntries([]);
      setLightboxIndex(null);
      return;
    }
    const created = selectedFiles.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));
    setPreviewEntries(created);
    setLightboxIndex((curr) => {
      if (curr === null) return null;
      return curr >= created.length ? created.length - 1 : curr;
    });
    return () => {
      for (const item of created) {
        URL.revokeObjectURL(item.url);
      }
    };
  }, [selectedFiles]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
      } else if (e.key === "ArrowLeft" && previewEntries.length > 1) {
        setLightboxIndex((curr) =>
          curr === null
            ? null
            : (curr - 1 + previewEntries.length) % previewEntries.length
        );
      } else if (e.key === "ArrowRight" && previewEntries.length > 1) {
        setLightboxIndex((curr) =>
          curr === null ? null : (curr + 1) % previewEntries.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, previewEntries.length]);

  const activePreview =
    lightboxIndex !== null ? (previewEntries[lightboxIndex] ?? null) : null;

  return (
    <div className="space-y-2">
      {previewEntries.length > 0 && (
        <div role="status" className="space-y-1.5">
          <p className="text-[11px] font-bold text-bamboo-600">
            Đã chọn {previewEntries.length} ảnh (bấm vào ảnh để xem chi tiết)
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {previewEntries.map((entry, idx) => (
              <div
                key={`${entry.file.name}-${entry.file.size}-${entry.file.lastModified}-${idx}`}
                className="group relative aspect-square overflow-hidden border-2 border-[#241d18] bg-[#161918] shadow-[2px_2px_0_#241d18]"
              >
                <PixelMediaImage
                  src={entry.url}
                  alt={entry.file.name}
                  imgClassName="group-hover:scale-105"
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-[#e7decb] text-bamboo-700">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                  }
                />
                <button
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  aria-label={`Xem chi tiết ảnh ${entry.file.name}`}
                  className="absolute inset-0 z-10 cursor-pointer"
                />
                {onRemoveFile && !isDisabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFile(idx);
                    }}
                    aria-label={`Bỏ ảnh ${entry.file.name}`}
                    title="Bỏ ảnh này"
                    className="absolute right-1 top-1 z-20 flex h-6 w-6 items-center justify-center border-2 border-[#241d18] bg-[#b44c43] text-white shadow-[1px_1px_0_#241d18] hover:bg-[#993d35] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 [@media(any-pointer:coarse)]:grid-cols-2">
        {options.map(({ label, addLabel, capture, icon: Icon }) => {
          const isCamera = Boolean(capture);
          const hasSelected = previewEntries.length > 0;
          const displayLabel = hasSelected ? addLabel : label;
          return (
            <label
              key={label}
              aria-busy={loading || undefined}
              className={cn(
                "flex min-h-[44px] items-center justify-center gap-1.5 border-2 border-[#241d18] px-2 text-center text-xs font-extrabold transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bamboo-600",
                isCamera
                  ? "hidden [@media(any-pointer:coarse)]:flex bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117,2px_2px_0_#241d18]"
                  : "bg-[#efe7d6] text-[#241d18] shadow-[inset_2px_2px_0_#fffdf7,inset_-2px_-2px_0_#d4c7ac,2px_2px_0_#241d18]",
                isDisabled
                  ? "cursor-not-allowed opacity-75"
                  : isCamera
                    ? "cursor-pointer hover:bg-[#9e3f20] active:translate-y-[1px]"
                    : "cursor-pointer hover:bg-[#e7decb] active:translate-y-[1px]"
              )}
            >
              {loading ? (
                <Loader2
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4 shrink-0 animate-spin",
                    !isCamera && "text-[#b94e2a]"
                  )}
                />
              ) : hasSelected && !isCamera ? (
                <Plus
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[#2f5d73]"
                />
              ) : (
                <Icon
                  aria-hidden="true"
                  className={cn("h-4 w-4 shrink-0", !isCamera && "text-[#2f5d73]")}
                />
              )}
              <span className="truncate">
                {loading ? loadingLabel : displayLabel}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple={multiple && !isCamera}
                capture={capture}
                disabled={isDisabled}
                className="sr-only"
                onChange={(event) => {
                  const input = event.currentTarget;
                  const picked = input.files ? Array.from(input.files) : [];
                  input.value = "";
                  if (picked.length === 0) return;
                  if (onSelectFiles) {
                    onSelectFiles(picked);
                  } else if (onSelect) {
                    for (const file of picked) onSelect(file);
                  }
                }}
              />
            </label>
          );
        })}
      </div>

      {/* Lightbox xem chi tiết các ảnh đã chọn trước khi upload */}
      {activePreview &&
        lightboxIndex !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-top-layer-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={activePreview.file.name}
            className="pointer-events-auto fixed inset-0 z-[1100] flex flex-col bg-black/90 p-3 pb-safe"
            onClick={() => setLightboxIndex(null)}
          >
            <div
              style={{
                paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)",
              }}
              className="flex items-center justify-between gap-2 pb-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {previewEntries.length > 1
                    ? `[${lightboxIndex + 1}/${previewEntries.length}] `
                    : ""}
                  {activePreview.file.name}
                </p>
                <p className="text-[11px] font-semibold text-white/70 tabular-nums">
                  {formatFileSize(activePreview.file.size)} · Bản xem trước (chưa tải lên)
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {onRemoveFile && !isDisabled && (
                  <button
                    type="button"
                    onClick={() => {
                      const removeIdx = lightboxIndex;
                      if (previewEntries.length <= 1) {
                        setLightboxIndex(null);
                      } else if (removeIdx >= previewEntries.length - 1) {
                        setLightboxIndex(removeIdx - 1);
                      }
                      onRemoveFile(removeIdx);
                    }}
                    aria-label="Bỏ ảnh này"
                    className="inline-flex h-10 items-center gap-1.5 border-2 border-[#fffdf7] bg-[#b44c43] px-3 text-xs font-extrabold text-white hover:bg-[#993d35] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Bỏ ảnh</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Đóng xem trước"
                  className="flex h-10 w-10 items-center justify-center border-2 border-[#fffdf7] bg-[#241d18] text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center">
              {previewEntries.length > 1 && (
                <button
                  type="button"
                  aria-label="Ảnh trước"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex(
                      (lightboxIndex - 1 + previewEntries.length) %
                        previewEntries.length
                    );
                  }}
                  className="absolute left-1 z-10 flex h-10 w-10 items-center justify-center border-2 border-[#fffdf7] bg-[#241d18]/90 text-white cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <ZoomableImageStage
                src={activePreview.url}
                alt={activePreview.file.name}
                onBackgroundClick={() => setLightboxIndex(null)}
                className="h-full w-full"
              />

              {previewEntries.length > 1 && (
                <button
                  type="button"
                  aria-label="Ảnh tiếp theo"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((lightboxIndex + 1) % previewEntries.length);
                  }}
                  className="absolute right-1 z-10 flex h-10 w-10 items-center justify-center border-2 border-[#fffdf7] bg-[#241d18]/90 text-white cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

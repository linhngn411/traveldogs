"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Download } from "pixelarticons/react";
import { cn } from "@/lib/utils";
import {
  downloadMediaFile,
  type DownloadMediaOptions,
} from "@/lib/download-media";

export interface MediaDownloadButtonProps extends DownloadMediaOptions {
  /** Nhãn hiển thị bên cạnh icon (tùy chọn — để trống để hiện nút icon vuông) */
  label?: string;
  title?: string;
  ariaLabel?: string;
  className?: string;
  iconClassName?: string;
}

/**
 * Nút tải ảnh / video dùng chung toàn dự án, tối ưu cho Mobile / iPhone:
 * - Hiện spinner trong lúc chuẩn bị tệp
 * - Trên iPhone/Android gọi Share Sheet gốc để "Lưu hình ảnh" vào thẳng Thư viện Ảnh
 * - Trên Desktop tải trực tiếp với tên tệp gọn đẹp
 */
export function MediaDownloadButton({
  proxyUrl,
  previewUrl,
  fallbackUrl,
  fileName,
  mimeType,
  fileSize,
  label,
  title = "Tải ảnh / lưu về máy",
  ariaLabel,
  className,
  iconClassName,
}: MediaDownloadButtonProps) {
  const [downloading, setDownloading] = useState(false);

  async function handleClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (downloading) return;

    setDownloading(true);
    try {
      const result = await downloadMediaFile({
        proxyUrl,
        previewUrl,
        fallbackUrl,
        fileName,
        mimeType,
        fileSize,
      });
      if (result.status === "downloaded") {
        toast.success("Đã tải tệp về máy!");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không thể tải tệp này";
      toast.error(msg);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={downloading}
      onClick={handleClick}
      title={downloading ? "Đang chuẩn bị tệp..." : title}
      aria-label={ariaLabel || title}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70",
        className
      )}
    >
      {downloading ? (
        <Loader2 className={cn("h-4 w-4 animate-spin", iconClassName)} />
      ) : (
        <Download className={cn("h-4 w-4", iconClassName)} />
      )}
      {label && <span>{downloading ? "Đang tải..." : label}</span>}
    </button>
  );
}

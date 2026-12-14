export interface DownloadMediaOptions {
  /** URL proxy cùng origin (/api/trips/:tripId/attachments/:id?download=1) */
  proxyUrl?: string | null;
  /** URL ảnh xem trước (dùng dự phòng nếu file gốc > 4.5MB trên Vercel) */
  previewUrl?: string | null;
  /** URL tải trực tiếp (VD: Google Drive uc?export=download) */
  fallbackUrl?: string | null;
  /** Tên tệp gợi ý (chưa cần phần mở rộng) */
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
}

export type DownloadMediaResult =
  | { status: "shared" }
  | { status: "downloaded" }
  | { status: "opened" }
  | { status: "cancelled" };

const MAX_IN_MEMORY_BLOB_SIZE = 20 * 1024 * 1024; // 20 MB

function isMobileOrTouchDevice(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return false;
  }
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  return isIos || isAndroid;
}

function extFromMimeType(mimeType: string | null | undefined): string {
  const normalized = mimeType?.toLowerCase().split(";")[0]?.trim() ?? "";
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/avif": "avif",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/x-m4v": "m4v",
    "application/pdf": "pdf",
  };
  return map[normalized] ?? "jpg";
}

function buildSafeFileName(
  rawName: string | null | undefined,
  mimeType: string | null | undefined
): string {
  const ext = extFromMimeType(mimeType);
  const cleaned = (rawName || "traveldogs-media")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  const base = cleaned || "traveldogs-media";
  if (/\.[a-zA-Z0-9]{2,5}$/.test(base)) {
    return base;
  }
  return `${base}.${ext}`;
}

function triggerAnchorDownload(href: string, fileName?: string, openInNewTab = false) {
  const a = document.createElement("a");
  a.href = href;
  if (fileName && !openInNewTab) {
    a.download = fileName;
  }
  if (openInNewTab) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function fetchMediaBlob(
  url: string,
  isSameOrigin: boolean
): Promise<Blob | null> {
  try {
    const res = await fetch(url, {
      credentials: isSameOrigin ? "same-origin" : "omit",
      mode: isSameOrigin ? "same-origin" : "cors",
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return blob;
  } catch {
    return null;
  }
}

/**
 * Tải ảnh/video tối ưu đa nền tảng:
 * - Trên iPhone / Mobile: ưu tiên tải Blob qua proxy cùng origin rồi gọi Web Share API (`navigator.share({ files })`)
 *   để hiện bảng Chia sẻ gốc của iOS → bấm "Lưu hình ảnh" vào thẳng Thư viện Ảnh (Photos), không bị văng ra tab Safari.
 * - Trên Desktop (hoặc trình duyệt không hỗ trợ Share files): tải trực tiếp qua Blob URL với tên tệp sạch.
 * - Với video dung lượng lớn hoặc khi proxy vượt giới hạn serverless: mở trực tiếp URL tải gốc từ Google Drive.
 */
export async function downloadMediaFile(
  options: DownloadMediaOptions
): Promise<DownloadMediaResult> {
  const { proxyUrl, previewUrl, fallbackUrl, fileName, mimeType, fileSize } =
    options;
  const isVideo = Boolean(mimeType?.toLowerCase().startsWith("video/"));
  const isLargeFile = Boolean(fileSize && fileSize > MAX_IN_MEMORY_BLOB_SIZE);
  const isLargeVideo = isVideo && Boolean(fileSize && fileSize > 4 * 1024 * 1024);

  // Video lớn: mở thẳng link tải gốc để tránh tràn RAM mobile hoặc giới hạn payload serverless
  if ((isLargeFile || isLargeVideo) && fallbackUrl) {
    triggerAnchorDownload(fallbackUrl, undefined, true);
    return { status: "opened" };
  }

  // Thử lấy Blob (ưu tiên proxy cùng origin để không bị CORS, sau đó fallback sang previewUrl cho ảnh)
  let blob: Blob | null = null;
  if (proxyUrl) {
    blob = await fetchMediaBlob(proxyUrl, true);
  }
  if (!blob && previewUrl && !isVideo) {
    const sameOrigin =
      previewUrl.startsWith("/") ||
      previewUrl.startsWith("blob:") ||
      (typeof window !== "undefined" &&
        previewUrl.startsWith(window.location.origin));
    blob = await fetchMediaBlob(previewUrl, sameOrigin);
  }

  if (blob) {
    const effectiveMime = blob.type || mimeType || "application/octet-stream";
    const safeName = buildSafeFileName(fileName, effectiveMime);

    // Trên Mobile / iPhone: mở bảng chia sẻ gốc của iOS/Android để lưu thẳng vào Thư viện ảnh (Photos)
    if (isMobileOrTouchDevice() && typeof navigator.share === "function") {
      try {
        const file = new File([blob], safeName, { type: effectiveMime });
        if (
          typeof navigator.canShare !== "function" ||
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            title: safeName,
          });
          return { status: "shared" };
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return { status: "cancelled" };
        }
        // Nếu Share API từ chối, tiếp tục fallback tải xuống bình thường
      }
    }

    const blobUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(blobUrl, safeName, false);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15_000);
    return { status: "downloaded" };
  }

  // Fallback cuối cùng: mở URL tải gốc
  const targetUrl = fallbackUrl || proxyUrl || previewUrl;
  if (!targetUrl) {
    throw new Error("Không tìm thấy đường dẫn tải tệp");
  }
  triggerAnchorDownload(targetUrl, undefined, true);
  return { status: "opened" };
}

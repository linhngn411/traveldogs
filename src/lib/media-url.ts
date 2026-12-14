import type { Attachment } from "@/types/database";

export const GDRIVE_PREFIX = "gdrive:";

export function makeDriveStoragePath(fileId: string): string {
  return `${GDRIVE_PREFIX}${fileId.trim()}`;
}

export function extractDriveFileId(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (storagePath.startsWith(GDRIVE_PREFIX)) {
    const id = storagePath.slice(GDRIVE_PREFIX.length).trim();
    return id || null;
  }
  return null;
}

export function isVideoMimeType(mimeType: string | null | undefined): boolean {
  return Boolean(mimeType && mimeType.toLowerCase().startsWith("video/"));
}

export function isImageMimeType(mimeType: string | null | undefined): boolean {
  return Boolean(mimeType && mimeType.toLowerCase().startsWith("image/"));
}

export function isPdfMimeType(mimeType: string | null | undefined): boolean {
  return Boolean(mimeType && mimeType.toLowerCase() === "application/pdf");
}

export interface AttachmentMediaUrls {
  isDrive: boolean;
  driveFileId: string | null;
  isImage: boolean;
  isVideo: boolean;
  isPdf: boolean;
  thumbUrl: string | null;
  previewUrl: string | null;
  embedUrl: string | null;
  downloadUrl: string | null;
}

/**
 * Chuẩn hóa URL hiển thị cho ảnh / video / hóa đơn:
 * - File trên Google Drive (`gdrive:<fileId>`):
 *   + Ảnh & thumbnail video: load qua `lh3.googleusercontent.com/d/<fileId>=w...` (tốc độ GGC VN).
 *   + Xem video: nhúng `https://drive.google.com/file/d/<fileId>/preview`.
 *   + Tải bản gốc: `https://drive.google.com/uc?export=download&id=<fileId>`.
 * - File cũ (Vercel Blob hoặc lưu cục bộ): đi qua `/api/trips/<tripId>/attachments/<id>`.
 */
export function getAttachmentMediaUrls(
  att: Pick<
    Attachment,
    "id" | "trip_id" | "storage_path" | "external_url" | "mime_type" | "local_preview_url"
  >
): AttachmentMediaUrls {
  const isImage = isImageMimeType(att.mime_type);
  const isVideo = isVideoMimeType(att.mime_type);
  const isPdf = isPdfMimeType(att.mime_type);

  // Media đang được upload ở nền: dùng preview cục bộ để hiển thị ngay lập tức
  if (att.local_preview_url) {
    return {
      isDrive: false,
      driveFileId: null,
      isImage,
      isVideo,
      isPdf,
      thumbUrl: isPdf ? null : att.local_preview_url,
      previewUrl: att.local_preview_url,
      embedUrl: null,
      downloadUrl: att.local_preview_url,
    };
  }

  const driveFileId = extractDriveFileId(att.storage_path);

  if (driveFileId) {
    const lh3Base = `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveFileId)}`;
    const previewEmbed = `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/preview`;
    const directDownload = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;

    return {
      isDrive: true,
      driveFileId,
      isImage,
      isVideo,
      isPdf,
      thumbUrl: isPdf ? null : `${lh3Base}=w600`,
      previewUrl: isImage ? `${lh3Base}=w1600` : previewEmbed,
      embedUrl: previewEmbed,
      downloadUrl: directDownload,
    };
  }

  const localOrProxyUrl = att.storage_path
    ? `/api/trips/${encodeURIComponent(att.trip_id)}/attachments/${encodeURIComponent(att.id)}`
    : att.external_url;

  return {
    isDrive: false,
    driveFileId: null,
    isImage,
    isVideo,
    isPdf,
    thumbUrl: localOrProxyUrl,
    previewUrl: localOrProxyUrl,
    embedUrl: null,
    downloadUrl: localOrProxyUrl,
  };
}

export const ALLOWED_MEDIA_MIME_TYPES = new Set([
  // Ảnh gốc chất lượng cao
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif",
  // Video gốc
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
  "video/3gpp",
  "video/mpeg",
  "video/ogg",
  // Hóa đơn PDF
  "application/pdf",
]);

export function inferMimeTypeFromFile(file: { type?: string; name?: string }): string {
  const raw = file.type?.trim().toLowerCase();
  if (raw && ALLOWED_MEDIA_MIME_TYPES.has(raw)) {
    return raw === "image/jpg" ? "image/jpeg" : raw;
  }
  const ext = file.name?.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    heic: "image/heic",
    heif: "image/heif",
    avif: "image/avif",
    mp4: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    m4v: "video/x-m4v",
    "3gp": "video/3gpp",
    pdf: "application/pdf",
  };
  return map[ext] ?? raw ?? "application/octet-stream";
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

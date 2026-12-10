import fs from "fs";
import path from "path";
import crypto from "crypto";
import { del, get as getBlob, put } from "@vercel/blob";
import { getLocalDataDir } from "@/lib/db";

const UPLOADS_ROOT = () => {
  const dir = path.join(getLocalDataDir(), "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function hasVercelBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function isRemoteUrl(storagePath: string): boolean {
  return storagePath.startsWith("https://") || storagePath.startsWith("http://");
}

function getPreferredBlobAccess(): "private" | "public" {
  return process.env.BLOB_ACCESS === "public" ? "public" : "private";
}

/**
 * Lưu tệp hóa đơn/hình ảnh:
 * - Trên Vercel (hoặc khi có `BLOB_READ_WRITE_TOKEN`): lưu lên Vercel Blob (ưu tiên Private, tự tương thích Public store).
 * - Ở môi trường local: lưu vào thư mục private cục bộ `.local-data/uploads/<tripId>/`.
 */
export async function saveAttachment(
  tripId: string,
  mimeType: string,
  buffer: Buffer
): Promise<string> {
  const ext = EXT_BY_MIME[mimeType] ?? "bin";
  const safeTripId = tripId.replace(/[^a-zA-Z0-9_-]/g, "");
  const fileName = `${crypto.randomUUID()}.${ext}`;

  if (hasVercelBlobToken()) {
    const pathname = `traveldogs/${safeTripId}/${fileName}`;
    const preferredAccess = getPreferredBlobAccess();
    const fallbackAccess = preferredAccess === "private" ? "public" : "private";

    try {
      const blob = await put(pathname, buffer, {
        access: preferredAccess,
        contentType: mimeType,
        addRandomSuffix: false,
      });
      return blob.url;
    } catch (err) {
      // Nếu người dùng tạo Blob Store khác chế độ access (VD: tạo Public store nhưng mặc định thử Private), tự fallback mượt
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      if (msg.includes("public") || msg.includes("private") || msg.includes("access")) {
        const blob = await put(pathname, buffer, {
          access: fallbackAccess,
          contentType: mimeType,
          addRandomSuffix: false,
        });
        return blob.url;
      }
      throw err;
    }
  }

  if (process.env.VERCEL === "1") {
    throw new Error(
      "Chưa kết nối Vercel Blob (thiếu BLOB_READ_WRITE_TOKEN). Hãy vào tab Storage → Create Blob Store trên Vercel Dashboard."
    );
  }

  const tripDir = path.join(UPLOADS_ROOT(), safeTripId);
  fs.mkdirSync(tripDir, { recursive: true });

  const fullPath = path.join(tripDir, fileName);
  fs.writeFileSync(fullPath, buffer);

  return `${safeTripId}/${fileName}`;
}

async function streamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Đọc tệp hóa đơn từ Vercel Blob (có xác thực token) hoặc từ ổ đĩa cục bộ (chống Path Traversal).
 */
export async function readAttachment(storagePath: string): Promise<Buffer | null> {
  if (isRemoteUrl(storagePath)) {
    const preferredAccess = getPreferredBlobAccess();
    const fallbackAccess = preferredAccess === "private" ? "public" : "private";

    const accessOrder: Array<"private" | "public"> = [
      preferredAccess,
      fallbackAccess,
    ];
    for (const access of accessOrder) {
      try {
        const res = await getBlob(storagePath, { access });
        if (res && res.statusCode === 200 && res.stream) {
          return await streamToBuffer(res.stream);
        }
      } catch {
        // Thử chế độ access còn lại
      }
    }

    // Dự phòng cuối cho public blob URL
    try {
      const resp = await fetch(storagePath, { cache: "no-store" });
      if (!resp.ok) return null;
      return Buffer.from(await resp.arrayBuffer());
    } catch {
      return null;
    }
  }

  if (process.env.VERCEL === "1") {
    return null;
  }

  const root = UPLOADS_ROOT();
  const resolved = path.resolve(root, storagePath);
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  return fs.readFileSync(resolved);
}

/**
 * Xóa tệp trên Vercel Blob hoặc ổ đĩa cục bộ.
 */
export async function deleteAttachment(storagePath: string): Promise<void> {
  if (isRemoteUrl(storagePath)) {
    if (!hasVercelBlobToken()) return;
    try {
      await del(storagePath);
    } catch {
      // Bỏ qua nếu blob đã bị xóa trước đó
    }
    return;
  }

  if (process.env.VERCEL === "1") {
    return;
  }

  const root = UPLOADS_ROOT();
  const resolved = path.resolve(root, storagePath);
  if (!resolved.startsWith(root + path.sep)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

// Giữ alias tương thích ngược nếu có nơi gọi tên cũ
export const saveLocalAttachment = saveAttachment;
export const readLocalAttachment = readAttachment;
export const deleteLocalAttachment = deleteAttachment;

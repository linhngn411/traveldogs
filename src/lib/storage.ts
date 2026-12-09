import fs from "fs";
import path from "path";
import crypto from "crypto";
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

/**
 * Lưu tệp hóa đơn/hình ảnh vào thư mục private cục bộ `.local-data/uploads/<tripId>/`.
 */
export function saveLocalAttachment(
  tripId: string,
  mimeType: string,
  buffer: Buffer
): string {
  const ext = EXT_BY_MIME[mimeType] ?? "bin";
  const safeTripId = tripId.replace(/[^a-zA-Z0-9_-]/g, "");
  const tripDir = path.join(UPLOADS_ROOT(), safeTripId);
  fs.mkdirSync(tripDir, { recursive: true });

  const fileName = `${crypto.randomUUID()}.${ext}`;
  const fullPath = path.join(tripDir, fileName);
  fs.writeFileSync(fullPath, buffer);

  return `${safeTripId}/${fileName}`;
}

/**
 * Đọc tệp từ thư mục private cục bộ với kiểm tra chống Path Traversal.
 */
export function readLocalAttachment(storagePath: string): Buffer | null {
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

export function deleteLocalAttachment(storagePath: string): void {
  const root = UPLOADS_ROOT();
  const resolved = path.resolve(root, storagePath);
  if (!resolved.startsWith(root + path.sep)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

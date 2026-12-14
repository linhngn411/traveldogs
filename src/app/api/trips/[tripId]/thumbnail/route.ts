import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { saveAttachment } from "@/lib/storage";
import { extractDriveFileId, inferMimeTypeFromFile } from "@/lib/media-url";
import { emitTripUpdate } from "@/lib/realtime";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif",
]);

const MAX_THUMBNAIL_BYTES = 15 * 1024 * 1024; // 15MB

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json(
      { error: "Vui lòng chọn một tệp ảnh hợp lệ" },
      { status: 400 }
    );
  }

  if (file.size > MAX_THUMBNAIL_BYTES) {
    return NextResponse.json(
      { error: "Ảnh quá lớn (tối đa 15MB)" },
      { status: 400 }
    );
  }

  const mimeType = inferMimeTypeFromFile(file);
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    return NextResponse.json(
      { error: "Chỉ hỗ trợ định dạng ảnh (JPG, PNG, WebP, GIF, HEIC)" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const trip = await db.queryOne<{ name: string }>(
    "SELECT name FROM trips WHERE id = ?",
    [tripId]
  );
  if (!trip) {
    return NextResponse.json(
      { error: "Không tìm thấy Dự án" },
      { status: 404 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const storagePath = await saveAttachment(tripId, mimeType, buffer, {
    fileName: `thumbnail-${Date.now()}-${file.name}`,
    tripName: trip.name,
    folder: "gallery",
  });

  const driveFileId = extractDriveFileId(storagePath);
  const now = new Date().toISOString();
  let thumbnailUrl: string;

  if (driveFileId) {
    thumbnailUrl = `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveFileId)}=w1200`;
  } else {
    // Lưu bản ghi nội bộ kind = 'link' (không trộn vào Gallery hay Kho hóa đơn) để phục vụ qua API ảnh bảo mật
    const attachmentId = crypto.randomUUID();
    await db.execute(
      `INSERT INTO attachments
        (id, trip_id, expense_id, itinerary_item_id, kind, storage_path, external_url, mime_type, file_size, caption, uploaded_by, created_at)
       VALUES (?, ?, NULL, NULL, 'link', ?, NULL, ?, ?, 'Thumbnail Dự án', ?, ?)`,
      [attachmentId, tripId, storagePath, mimeType, file.size, auth.user.id, now]
    );
    thumbnailUrl = `/api/trips/${encodeURIComponent(tripId)}/attachments/${encodeURIComponent(attachmentId)}`;
  }

  await db.execute(
    "UPDATE trips SET thumbnail = ?, updated_at = ? WHERE id = ?",
    [thumbnailUrl, now, tripId]
  );

  await emitTripUpdate(tripId, "trip_updated");

  return NextResponse.json({ thumbnail: thumbnailUrl });
}

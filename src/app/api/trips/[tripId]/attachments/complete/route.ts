import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { makeDriveFilePublicReadable } from "@/lib/google-drive";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  getAttachmentMediaUrls,
  makeDriveStoragePath,
} from "@/lib/media-url";
import { emitTripUpdate } from "@/lib/realtime";

const completeSchema = z.object({
  driveFileId: z.string().trim().min(5).max(160),
  mimeType: z.string().trim().min(1).max(120),
  fileSize: z.number().int().nonnegative().optional().default(0),
  kind: z.enum(["receipt", "photo"]).default("photo"),
  expenseId: z.string().trim().min(1).nullable().optional(),
  itineraryItemId: z.string().trim().min(1).nullable().optional(),
  caption: z.string().trim().max(300).nullable().optional(),
});

/**
 * Hoàn tất phiên upload trực tiếp lên Google Drive:
 * 1. Bật quyền `anyone: reader` để `lh3.googleusercontent.com/d/<fileId>` và `/preview` load tức thì.
 * 2. Lưu metadata vào bảng `attachments`.
 * 3. Bắn cập nhật realtime cho toàn Dự án.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu hoàn tất tải lên không hợp lệ" },
      { status: 400 }
    );
  }

  const {
    driveFileId,
    fileSize,
    kind,
    expenseId = null,
    itineraryItemId = null,
    caption = null,
  } = parsed.data;

  const normalizedMime =
    parsed.data.mimeType.toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : parsed.data.mimeType.toLowerCase();

  if (!ALLOWED_MEDIA_MIME_TYPES.has(normalizedMime)) {
    return NextResponse.json(
      { error: "Định dạng tệp không hợp lệ" },
      { status: 400 }
    );
  }

  try {
    await makeDriveFilePublicReadable(driveFileId);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Không thể bật quyền hiển thị trên Google Drive";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const storagePath = makeDriveStoragePath(driveFileId);
  const externalUrl = `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveFileId)}`;

  await db.execute(
    `INSERT INTO attachments (
       id, trip_id, expense_id, itinerary_item_id, kind, storage_path, external_url,
       mime_type, file_size, caption, uploaded_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      tripId,
      expenseId,
      itineraryItemId,
      kind,
      storagePath,
      externalUrl,
      normalizedMime,
      fileSize || null,
      caption,
      auth.user.id,
      now,
    ]
  );

  await emitTripUpdate(tripId, "attachment_uploaded");

  const row = await db.queryOne<{
    id: string;
    trip_id: string;
    expense_id: string | null;
    itinerary_item_id: string | null;
    kind: "receipt" | "photo" | "link";
    storage_path: string | null;
    external_url: string | null;
    mime_type: string | null;
    file_size: number | null;
    caption: string | null;
    uploaded_by: string | null;
    created_at: string;
  }>("SELECT * FROM attachments WHERE id = ?", [id]);

  const media = row ? getAttachmentMediaUrls(row) : null;

  return NextResponse.json(
    {
      attachment: row
        ? {
            ...row,
            signed_url: media?.previewUrl ?? externalUrl,
            thumb_url: media?.thumbUrl ?? externalUrl,
          }
        : null,
    },
    { status: 201 }
  );
}

import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deleteAttachment, saveAttachment } from "@/lib/storage";
import { resolveUploadFolder } from "@/lib/google-drive";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  getAttachmentMediaUrls,
  inferMimeTypeFromFile,
} from "@/lib/media-url";
import { emitTripUpdate } from "@/lib/realtime";

const MAX_LOCAL_POST_SIZE = 200 * 1024 * 1024; // 200 MB ở local dev (trên Vercel upload lớn dùng /upload-session thẳng lên Drive)
const MAX_VERCEL_FALLBACK_SIZE = 4 * 1024 * 1024;

interface AttachmentRow {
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
}

function decorateAttachment(row: AttachmentRow) {
  const media = getAttachmentMediaUrls(row);
  return {
    ...row,
    signed_url: media.previewUrl,
    thumb_url: media.thumbUrl,
    download_url: media.downloadUrl,
  };
}

/**
 * Trả danh sách tệp đính kèm (hóa đơn + ảnh/video Gallery) kèm URL hiển thị đã chuẩn hóa.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const rows = await db.queryAll<AttachmentRow>(
    "SELECT * FROM attachments WHERE trip_id = ? ORDER BY created_at DESC",
    [tripId]
  );

  return NextResponse.json({
    attachments: rows.map(decorateAttachment),
  });
}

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
  if (!formData) {
    return NextResponse.json(
      { error: "Form dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const expenseId = (formData.get("expense_id") as string | null) || null;
  const itemId = (formData.get("itinerary_item_id") as string | null) || null;
  const caption = (formData.get("caption") as string | null)?.trim() || null;
  const kindRaw = (formData.get("kind") as string | null) || "receipt";
  const kind = kindRaw === "photo" ? "photo" : "receipt";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Thiếu tệp tải lên" }, { status: 400 });
  }

  const mimeType = inferMimeTypeFromFile(file);
  if (!ALLOWED_MEDIA_MIME_TYPES.has(mimeType)) {
    return NextResponse.json(
      {
        error:
          "Chỉ hỗ trợ ảnh (JPG, PNG, WebP, HEIC, GIF), video (MP4, MOV, WebM) hoặc file PDF",
      },
      { status: 400 }
    );
  }

  const maxBytes =
    process.env.VERCEL === "1" ? MAX_VERCEL_FALLBACK_SIZE : MAX_LOCAL_POST_SIZE;
  if (file.size > maxBytes) {
    return NextResponse.json(
      {
        error:
          process.env.VERCEL === "1"
            ? "File quá lớn cho đường dẫn dự phòng (tối đa 4 MB). Hãy dùng tải trực tiếp lên Google Drive."
            : "File quá lớn (tối đa 200 MB ở chế độ cục bộ)",
      },
      { status: 400 }
    );
  }

  const db = await getDb();
  const trip = await db.queryOne<{ name: string }>(
    "SELECT name FROM trips WHERE id = ? LIMIT 1",
    [tripId]
  );

  const buffer = Buffer.from(await file.arrayBuffer());
  let storagePath: string;
  try {
    storagePath = await saveAttachment(tripId, mimeType, buffer, {
      fileName: file.name,
      tripName: trip?.name,
      folder: resolveUploadFolder(kind),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không thể lưu tệp đính kèm";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const externalUrl = storagePath.startsWith("gdrive:")
    ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(storagePath.slice("gdrive:".length))}`
    : null;

  await db.execute(
    `INSERT INTO attachments (
       id, trip_id, expense_id, itinerary_item_id, kind, storage_path, external_url,
       mime_type, file_size, caption, uploaded_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      tripId,
      expenseId,
      itemId,
      kind,
      storagePath,
      externalUrl,
      mimeType,
      file.size,
      caption,
      auth.user.id,
      now,
    ]
  );

  await emitTripUpdate(tripId, "attachment_uploaded");

  const row = await db.queryOne<AttachmentRow>(
    "SELECT * FROM attachments WHERE id = ?",
    [id]
  );

  return NextResponse.json(
    {
      attachment: row ? decorateAttachment(row) : null,
    },
    { status: 201 }
  );
}

const patchAttachmentSchema = z.object({
  attachmentId: z.string().trim().min(1),
  caption: z.string().trim().max(300).nullable().optional(),
  itinerary_item_id: z.string().trim().min(1).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchAttachmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dữ liệu cập nhật tệp không hợp lệ" },
      { status: 400 }
    );
  }

  const { attachmentId, caption, itinerary_item_id } = parsed.data;
  const db = await getDb();

  const existing = await db.queryOne<AttachmentRow>(
    "SELECT * FROM attachments WHERE id = ? AND trip_id = ?",
    [attachmentId, tripId]
  );
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy tệp" }, { status: 404 });
  }

  const nextCaption = caption !== undefined ? caption : existing.caption;
  const nextItemId =
    itinerary_item_id !== undefined
      ? itinerary_item_id
      : existing.itinerary_item_id;

  await db.execute(
    "UPDATE attachments SET caption = ?, itinerary_item_id = ? WHERE id = ? AND trip_id = ?",
    [nextCaption, nextItemId, attachmentId, tripId]
  );

  await emitTripUpdate(tripId, "attachment_updated");

  const updated = await db.queryOne<AttachmentRow>(
    "SELECT * FROM attachments WHERE id = ?",
    [attachmentId]
  );

  return NextResponse.json({
    attachment: updated ? decorateAttachment(updated) : null,
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const attachmentId = new URL(request.url).searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json({ error: "Thiếu attachmentId" }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.queryOne<{ storage_path: string | null }>(
    "SELECT storage_path FROM attachments WHERE id = ? AND trip_id = ?",
    [attachmentId, tripId]
  );

  if (existing?.storage_path) {
    await deleteAttachment(existing.storage_path);
  }

  await db.execute("DELETE FROM attachments WHERE id = ? AND trip_id = ?", [
    attachmentId,
    tripId,
  ]);

  await emitTripUpdate(tripId, "attachment_deleted");
  return NextResponse.json({ ok: true });
}

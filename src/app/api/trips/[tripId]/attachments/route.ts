import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deleteAttachment, saveAttachment } from "@/lib/storage";
import { emitTripUpdate } from "@/lib/realtime";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB (tương thích giới hạn body 4.5 MB của Vercel)

/**
 * Trả danh sách tệp hóa đơn/hình ảnh cùng đường dẫn bảo mật
 * (`/api/trips/<tripId>/attachments/<id>` — bắt buộc kiểm tra session + quyền Project).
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
  const rows = await db.queryAll<Record<string, unknown>>(
    "SELECT * FROM attachments WHERE trip_id = ? ORDER BY created_at DESC",
    [tripId]
  );

  const attachments = rows.map((row) => ({
    ...row,
    signed_url: row.storage_path
      ? `/api/trips/${tripId}/attachments/${row.id as string}`
      : (row.external_url as string | null),
  }));

  return NextResponse.json({ attachments });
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

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Chỉ hỗ trợ ảnh JPG, PNG, WebP hoặc file PDF" },
      { status: 400 }
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: "File quá lớn (tối đa 4 MB)" },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let storagePath: string;
  try {
    storagePath = await saveAttachment(tripId, file.type, buffer);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không thể lưu tệp đính kèm";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute(
    `INSERT INTO attachments (
       id, trip_id, expense_id, itinerary_item_id, kind, storage_path,
       mime_type, file_size, caption, uploaded_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      tripId,
      expenseId,
      itemId,
      kind,
      storagePath,
      file.type,
      file.size,
      caption,
      auth.user.id,
      now,
    ]
  );

  await emitTripUpdate(tripId, "attachment_uploaded");

  const row = await db.queryOne<Record<string, unknown>>(
    "SELECT * FROM attachments WHERE id = ?",
    [id]
  );

  return NextResponse.json(
    {
      attachment: {
        ...row,
        signed_url: `/api/trips/${tripId}/attachments/${id}`,
      },
    },
    { status: 201 }
  );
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

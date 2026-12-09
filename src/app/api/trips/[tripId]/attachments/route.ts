import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deleteLocalAttachment, saveLocalAttachment } from "@/lib/storage";
import { emitTripUpdate } from "@/lib/realtime";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Trả danh sách tệp hóa đơn/hình ảnh cùng đường dẫn bảo mật cục bộ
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

  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM attachments WHERE trip_id = ? ORDER BY created_at DESC")
    .all(tripId) as Array<Record<string, unknown>>;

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
      { error: "File quá lớn (tối đa 5 MB)" },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const storagePath = saveLocalAttachment(tripId, file.type, buffer);

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO attachments (
       id, trip_id, expense_id, itinerary_item_id, kind, storage_path,
       mime_type, file_size, caption, uploaded_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
    now
  );

  emitTripUpdate(tripId, "attachment_uploaded");

  const row = db
    .prepare("SELECT * FROM attachments WHERE id = ?")
    .get(id) as Record<string, unknown>;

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

  const db = getDb();
  const existing = db
    .prepare("SELECT storage_path FROM attachments WHERE id = ? AND trip_id = ?")
    .get(attachmentId, tripId) as { storage_path: string | null } | undefined;

  if (existing?.storage_path) {
    deleteLocalAttachment(existing.storage_path);
  }

  db.prepare("DELETE FROM attachments WHERE id = ? AND trip_id = ?").run(
    attachmentId,
    tripId
  );

  emitTripUpdate(tripId, "attachment_deleted");
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  createDriveResumableSession,
  isGoogleDriveConfigured,
  resolveUploadFolder,
} from "@/lib/google-drive";
import { ALLOWED_MEDIA_MIME_TYPES } from "@/lib/media-url";

const MAX_DRIVE_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 2 GB cho ảnh/video gốc trên Google Drive 2TB
const MAX_LOCAL_FILE_SIZE = 200 * 1024 * 1024; // 200 MB khi chạy dev cục bộ

const uploadSessionSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  fileSize: z.number().int().positive(),
  kind: z.enum(["receipt", "photo"]).default("photo"),
});

/**
 * Khởi tạo phiên upload trực tiếp (Resumable Upload) từ trình duyệt thẳng lên Google Drive 2TB:
 * - Nếu đã cấu hình Google Drive OAuth: trả `{ mode: "drive", uploadUrl }` (vượt giới hạn 4.5MB của Vercel, không lộ token).
 * - Nếu đang chạy local dev (chưa cấu hình Drive): trả `{ mode: "local" }` để client đẩy lên `/attachments` lưu ổ đĩa cục bộ.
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
  const parsed = uploadSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Thông tin tệp tải lên không hợp lệ" },
      { status: 400 }
    );
  }

  const { fileName, fileSize, kind } = parsed.data;
  const normalizedMime =
    parsed.data.mimeType.toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : parsed.data.mimeType.toLowerCase();

  if (!ALLOWED_MEDIA_MIME_TYPES.has(normalizedMime)) {
    return NextResponse.json(
      {
        error:
          "Định dạng chưa hỗ trợ. Vui lòng chọn ảnh (JPG, PNG, WebP, HEIC, GIF), video (MP4, MOV, WebM) hoặc PDF.",
      },
      { status: 400 }
    );
  }

  if (isGoogleDriveConfigured()) {
    if (fileSize > MAX_DRIVE_FILE_SIZE) {
      return NextResponse.json(
        { error: "Tệp vượt quá giới hạn 2 GB mỗi lần tải lên" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const trip = await db.queryOne<{ name: string }>(
      "SELECT name FROM trips WHERE id = ? LIMIT 1",
      [tripId]
    );

    try {
      const origin = request.headers.get("origin");
      const { uploadUrl } = await createDriveResumableSession({
        tripId,
        tripName: trip?.name,
        folder: resolveUploadFolder(kind),
        fileName,
        mimeType: normalizedMime,
        fileSize,
        origin,
      });

      return NextResponse.json({
        mode: "drive",
        uploadUrl,
        mimeType: normalizedMime,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể khởi tạo phiên tải lên Google Drive";
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  // Fallback khi chưa cấu hình Google Drive:
  // - Trên môi trường local: cho phép lưu thẳng vào `.local-data/uploads/` (không bị giới hạn 4.5MB).
  // - Trên Vercel mà chưa đặt env Google Drive: báo rõ biến môi trường cần thiết.
  if (process.env.VERCEL === "1") {
    return NextResponse.json(
      {
        error:
          "Chưa cấu hình Google Drive 2TB. Hãy thêm GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET và GOOGLE_DRIVE_REFRESH_TOKEN trên Vercel.",
      },
      { status: 503 }
    );
  }

  if (fileSize > MAX_LOCAL_FILE_SIZE) {
    return NextResponse.json(
      { error: "Ở chế độ cục bộ, mỗi tệp tối đa 200 MB" },
      { status: 400 }
    );
  }

  return NextResponse.json({
    mode: "local",
    mimeType: normalizedMime,
  });
}

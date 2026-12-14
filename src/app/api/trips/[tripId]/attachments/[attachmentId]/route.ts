import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { readAttachment } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ tripId: string; attachmentId: string }> }
) {
  const { tripId, attachmentId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDb();
  const row = await db.queryOne<{
    storage_path: string | null;
    mime_type: string | null;
    caption: string | null;
  }>(
    "SELECT storage_path, mime_type, caption FROM attachments WHERE id = ? AND trip_id = ? LIMIT 1",
    [attachmentId, tripId]
  );

  if (!row?.storage_path) {
    return NextResponse.json({ error: "Không tìm thấy tệp" }, { status: 404 });
  }

  const buffer = await readAttachment(row.storage_path);
  if (!buffer) {
    return NextResponse.json({ error: "Tệp không tồn tại" }, { status: 404 });
  }

  const contentType = row.mime_type || "application/octet-stream";
  const totalSize = buffer.byteLength;
  const url = new URL(request.url);
  const isDownload = url.searchParams.get("download") === "1";
  const safeBaseName =
    (row.caption || `traveldogs-${attachmentId.slice(0, 8)}`)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "traveldogs-media";
  const extFromMime = contentType.split("/")[1]?.split(";")[0] || "bin";
  const normalizedExt =
    extFromMime === "jpeg"
      ? "jpg"
      : extFromMime === "quicktime"
        ? "mov"
        : extFromMime;
  const downloadFileName = safeBaseName.includes(".")
    ? safeBaseName
    : `${safeBaseName}.${normalizedExt}`;

  const rangeHeader = request.headers.get("range");

  // Hỗ trợ HTTP Range để phát & tua video mượt khi chạy chế độ lưu cục bộ
  if (rangeHeader && rangeHeader.startsWith("bytes=")) {
    const [startStr, endStr] = rangeHeader.replace("bytes=", "").split("-");
    const start = Math.max(0, parseInt(startStr || "0", 10) || 0);
    const end = Math.min(
      totalSize - 1,
      endStr ? parseInt(endStr, 10) || totalSize - 1 : totalSize - 1
    );

    if (start <= end && start < totalSize) {
      const chunk = buffer.subarray(start, end + 1);
      return new NextResponse(new Uint8Array(chunk), {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunk.byteLength),
          "Cache-Control": "private, max-age=86400, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(totalSize),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=86400, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (isDownload) {
    headers["Content-Disposition"] = `attachment; filename="${downloadFileName}"`;
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers,
  });
}

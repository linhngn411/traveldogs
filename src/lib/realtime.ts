import { EventEmitter } from "events";
import { getDb } from "@/lib/db";

const globalForRealtime = globalThis as typeof globalThis & {
  __traveldogsBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalForRealtime.__traveldogsBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(200);
    globalForRealtime.__traveldogsBus = bus;
  }
  return globalForRealtime.__traveldogsBus;
}

/**
 * Đánh dấu Project đã có thay đổi:
 * 1. Tăng `trips.sync_version` trong DB (Turso / SQLite) để mọi thiết bị trên Vercel Smart Polling nhận ra ngay.
 * 2. Bắn sự kiện cục bộ trên EventEmitter (phục vụ môi trường chạy đơn tiến trình).
 */
export async function emitTripUpdate(
  tripId: string,
  reason = "updated"
): Promise<void> {
  try {
    const db = await getDb();
    await db.execute(
      "UPDATE trips SET sync_version = COALESCE(sync_version, 0) + 1, updated_at = ? WHERE id = ?",
      [new Date().toISOString(), tripId]
    );
  } catch {
    // Không làm hỏng thao tác chính nếu cập nhật sync_version gặp lỗi nhẹ
  }

  getBus().emit(`trip:${tripId}`, {
    tripId,
    reason,
    timestamp: Date.now(),
  });
}

export function subscribeTripUpdates(
  tripId: string,
  listener: (payload: { tripId: string; reason: string; timestamp: number }) => void
): () => void {
  const bus = getBus();
  const channel = `trip:${tripId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}

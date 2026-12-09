import { EventEmitter } from "events";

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
 * Bắn sự kiện đồng bộ realtime cục bộ (qua SSE) cho mọi thiết bị đang mở cùng 1 Project.
 */
export function emitTripUpdate(tripId: string, reason = "updated"): void {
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

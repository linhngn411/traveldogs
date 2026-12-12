"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, Clock } from "pixelarticons/react";
import { getTripCountdownParts } from "@/lib/trip-status";
import { cn } from "@/lib/utils";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function useLiveNowMs(enabled: boolean, onTick?: (nowMs: number) => void): number | null {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!enabled) {
      setNowMs(null);
      return;
    }

    const update = () => {
      const now = Date.now();
      setNowMs(now);
      onTickRef.current?.(now);
    };

    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  return nowMs;
}

/**
 * Đồng hồ đếm ngược 16-bit Pixel Art cho thẻ Dự án ở mục "Lên lịch" trên Trang chủ.
 */
export function TripCountdownCard({
  startDate,
  onReached,
}: {
  startDate: string | null;
  onReached?: () => void;
}) {
  const reachedNotifiedRef = useRef(false);
  const trimmedDate = startDate?.trim() || null;

  useEffect(() => {
    reachedNotifiedRef.current = false;
  }, [trimmedDate]);

  const nowMs = useLiveNowMs(Boolean(trimmedDate), (now) => {
    if (!trimmedDate || reachedNotifiedRef.current) return;
    if (!getTripCountdownParts(trimmedDate, now)) {
      reachedNotifiedRef.current = true;
      onReached?.();
    }
  });

  if (!trimmedDate) {
    return (
      <div className="pixel-slot flex items-center gap-2 px-2.5 py-2 text-[11px] font-semibold text-bamboo-600">
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#2f5d73]" />
        <span>Chưa chọn ngày đi · Thêm ngày để bật đếm ngược</span>
      </div>
    );
  }

  const parts = nowMs !== null ? getTripCountdownParts(trimmedDate, nowMs) : null;
  const cells = [
    { label: "Ngày", value: parts ? String(parts.days).padStart(2, "0") : "--" },
    { label: "Giờ", value: parts ? pad2(parts.hours) : "--" },
    { label: "Phút", value: parts ? pad2(parts.minutes) : "--" },
    { label: "Giây", value: parts ? pad2(parts.seconds) : "--" },
  ];

  return (
    <div
      aria-label="Đồng hồ đếm ngược khởi hành"
      className="border-2 border-[#241d18] bg-[#233d32] p-2 shadow-[inset_2px_2px_0_#3a6150,2px_2px_0_#241d18]"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#b7cfc2]">
          <Clock className="h-3 w-3 text-[#f2c068]" />
          <span>Khởi hành sau</span>
        </span>
        <span className="font-pixel text-xs leading-none text-[#f2c068]">
          COUNTDOWN
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {cells.map((cell) => (
          <div
            key={cell.label}
            className="flex flex-col items-center justify-center border border-[#162920] bg-[#182d24] py-1 shadow-[inset_1px_1px_0_#11211a]"
          >
            <span className="font-pixel text-2xl leading-none tabular-nums text-[#f2c068] [text-shadow:1px_1px_0_#11211a]">
              {cell.value}
            </span>
            <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#b7cfc2]">
              {cell.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Huy hiệu đồng hồ đếm ngược nhỏ gọn hiển thị trong Workspace của Dự án đang lên lịch.
 */
export function TripCountdownInlineBadge({
  startDate,
  className,
}: {
  startDate: string | null;
  className?: string;
}) {
  const trimmedDate = startDate?.trim() || null;
  const nowMs = useLiveNowMs(Boolean(trimmedDate));

  if (!trimmedDate || nowMs === null) return null;
  const parts = getTripCountdownParts(trimmedDate, nowMs);
  if (!parts) return null;

  const text =
    parts.days > 0
      ? `Còn ${parts.days}d ${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`
      : `Còn ${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;

  return (
    <span
      title="Thời gian còn lại đến ngày khởi hành"
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1 border border-[#162920] bg-[#182d24] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none whitespace-nowrap tabular-nums text-[#f2c068]",
        className
      )}
    >
      <Clock className="h-3 w-3 shrink-0" />
      <span>{text}</span>
    </span>
  );
}

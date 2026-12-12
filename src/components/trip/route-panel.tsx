"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Route as RouteIcon,
  Sparkles,
  X,
} from "lucide-react";
import type { RouteStop } from "@/lib/route-optimizer";
import type { SavedPlace } from "@/types/database";
import type { MultiStopRouteState } from "@/components/trip/google-maps-embed";
import { PixelSelect } from "@/components/ui/pixel-select";
import { cn } from "@/lib/utils";

interface RoutePanelProps {
  route: MultiStopRouteState;
  places: SavedPlace[];
  canEdit: boolean;
  loading?: boolean;
  distanceKm?: number | null;
  durationMin?: number | null;
  zIndexClass?: string;
  onFocusStop?: (stop: RouteStop, index: number) => void;
  onMoveStop?: (fromIndex: number, toIndex: number) => void;
  onRemoveStop?: (index: number) => void;
  onAddPlace?: (placeId: string) => void;
  onOptimize?: () => void;
  onApplyToDay?: () => void;
  onClose?: () => void;
}

/** Bảng lộ trình dùng chung cho cả OpenStreetMap và Google Maps. */
export function RoutePanel({
  route,
  places,
  canEdit,
  loading = false,
  distanceKm = null,
  durationMin = null,
  zIndexClass = "z-10",
  onFocusStop,
  onMoveStop,
  onRemoveStop,
  onAddPlace,
  onOptimize,
  onApplyToDay,
  onClose,
}: RoutePanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);

  const focusStop = (idx: number) => {
    if (route.stops.length === 0) return;
    const next = Math.min(Math.max(idx, 0), route.stops.length - 1);
    setFocusIdx(next);
    onFocusStop?.(route.stops[next], next);
  };

  return (
        <div className={cn("absolute inset-x-2.5 bottom-24 lg:inset-x-3 lg:bottom-3 mx-auto flex max-w-xl items-center", zIndexClass)}>
          {(["prev", "next"] as const).map((dir) => {
            const isPrev = dir === "prev";
            const disabled = isPrev
              ? focusIdx === null || focusIdx <= 0
              : focusIdx !== null &&
                focusIdx >= route.stops.length - 1;
            return (
              <div
                key={dir}
                className={cn(
                  "shrink-0 overflow-hidden transition-all duration-300 ease-out",
                  isPrev ? "order-first" : "order-last",
                  expanded
                    ? "w-0 opacity-0 pointer-events-none"
                    : "w-10 sm:w-12 opacity-100",
                  !expanded && (isPrev ? "mr-1" : "ml-1")
                )}
              >
                <button
                  type="button"
                  disabled={disabled}
                  tabIndex={expanded ? -1 : 0}
                  onClick={() =>
                    focusStop(
                      isPrev ? (focusIdx ?? 0) - 1 : focusIdx === null ? 0 : focusIdx + 1
                    )
                  }
                  aria-label={isPrev ? "Điểm trước" : "Điểm tiếp"}
                  className={cn(
                    "flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center border-2 border-[#241d18] shadow-[3px_3px_0_#241d18] cursor-pointer disabled:opacity-40",
                    isPrev
                      ? "bg-[#fffdf7] text-bamboo-900"
                      : "bg-[#233d32] text-[#f2c068]"
                  )}
                >
                  <ArrowUp
                    className={cn("h-5 w-5", isPrev ? "-rotate-90" : "rotate-90")}
                  />
                </button>
              </div>
            );
          })}
          <div className={cn("pixel-panel min-w-0 flex-1 space-y-2.5 transition-all", expanded ? "p-3" : "p-2 sm:p-3")}>
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left cursor-pointer"
              >
                <span className="flex w-full min-w-0 items-center gap-1.5">
                  <RouteIcon className="h-4 w-4 text-[#b94e2a] shrink-0" />
                  <span className="min-w-0 truncate text-xs font-extrabold text-bamboo-950">
                    {route.dayLabel
                      ? `Lộ trình ${route.dayLabel}`
                      : "Chuỗi chỉ đường"}{" "}
                    ({route.stops.length} điểm)
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-1">
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b94e2a]" />
                ) : (route.metrics || distanceKm !== null) && (
                  <span className="border border-[#241d18] bg-[#233d32] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#f2c068]">
                    {distanceKm ?? route.metrics?.totalDistanceKm} km · ~
                    {durationMin ?? route.metrics?.totalDurationMin} phút
                  </span>
                )}
                {typeof route.savedKm === "number" &&
                  route.savedKm > 0 && (
                    <span className="bg-[#e7f1ea] border border-[#2e5b45] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#2e5b45]">
                      -{route.savedKm} km
                    </span>
                  )}
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                {onOptimize && route.stops.length >= 3 && (
                  <button
                    type="button"
                    disabled={route.optimizing}
                    onClick={onOptimize}
                    aria-label="Tối ưu đường ngắn nhất"
                    title="Tối ưu đường ngắn nhất"
                    className="flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#b94e2a] text-white cursor-pointer disabled:opacity-60"
                  >
                    {route.optimizing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? "Thu gọn" : "Mở rộng"}
                  className="flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 cursor-pointer"
                >
                  {expanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>

                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Đóng chuỗi chỉ đường"
                    className="flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {expanded && (
              <>
                {onAddPlace &&
                  places.some(
                    (p) => !route.stops.some((s) => s.id === p.id)
                  ) && (
                    <PixelSelect
                      size="sm"
                      value=""
                      placeholder="+ Thêm địa điểm đã lưu vào chuỗi..."
                      ariaLabel="Thêm địa điểm vào chuỗi"
                      onValueChange={(val) => {
                        if (val) onAddPlace(val);
                      }}
                      options={places
                        .filter(
                          (p) => !route.stops.some((s) => s.id === p.id)
                        )
                        .map((p) => ({
                          value: p.id,
                          label: p.name,
                        }))}
                    />
                  )}

                <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                  {route.stops.map((stop, idx) => {
                    const leg = route.metrics?.legs[idx];
                    return (
                      <div key={`${stop.id}-${idx}`}>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => focusStop(idx)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              focusStop(idx);
                            }
                          }}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 border-2 border-[#241d18] px-2.5 py-1.5",
                            focusIdx === idx ? "bg-[#f2c068]/40" : "bg-[#fffdf7]"
                          )}
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center border border-[#162920] bg-[#233d32] text-[10px] font-extrabold tabular-nums text-[#f2c068]">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-bold text-bamboo-950">
                            {stop.name}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || route.optimizing}
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveStop?.(idx, idx - 1);
                              }}
                              aria-label="Đưa lên trước"
                              className="flex h-7 w-7 items-center justify-center text-bamboo-600 hover:bg-bamboo-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === route.stops.length - 1 ||
                                route.optimizing
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveStop?.(idx, idx + 1);
                              }}
                              aria-label="Đưa xuống sau"
                              className="flex h-7 w-7 items-center justify-center text-bamboo-600 hover:bg-bamboo-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            {route.stops.length > 2 && (
                              <button
                                type="button"
                                disabled={route.optimizing}
                                onClick={(e) => {
                                e.stopPropagation();
                                onRemoveStop?.(idx);
                              }}
                                aria-label="Bỏ khỏi chuỗi"
                                className="flex h-7 w-7 items-center justify-center text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {leg && idx < route.stops.length - 1 && (
                          <div className="flex items-center gap-1.5 pl-4 py-0.5 text-[10px] font-semibold tabular-nums text-bamboo-600">
                            <span>↓</span>
                            <span>
                              {leg.distanceKm} km · ~{leg.durationMin} phút
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={focusIdx === null || focusIdx <= 0}
                    onClick={() => focusStop((focusIdx ?? 0) - 1)}
                    className="flex h-9 flex-1 items-center justify-center gap-1 border-2 border-[#241d18] bg-[#fffdf7] text-xs font-bold text-bamboo-900 cursor-pointer disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5 -rotate-90" /> Điểm trước
                  </button>
                  <span className="shrink-0 px-1 text-[11px] font-bold tabular-nums text-bamboo-700">
                    {focusIdx === null ? "–" : focusIdx + 1}/{route.stops.length}
                  </span>
                  <button
                    type="button"
                    disabled={focusIdx !== null && focusIdx >= route.stops.length - 1}
                    onClick={() => focusStop(focusIdx === null ? 0 : focusIdx + 1)}
                    className="flex h-9 flex-1 items-center justify-center gap-1 border-2 border-[#162920] bg-[#233d32] text-xs font-bold text-[#f2c068] cursor-pointer disabled:opacity-40"
                  >
                    Điểm tiếp <ArrowDown className="h-3.5 w-3.5 -rotate-90" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEdit &&
                    route.dayId &&
                    route.stops.filter((s) => Boolean(s.itemId))
                      .length >= 2 &&
                    onApplyToDay && (
                      <button
                        type="button"
                        disabled={route.applyingOrder}
                        onClick={onApplyToDay}
                        className="flex h-9 items-center justify-center gap-1.5 border-2 border-[#162920] bg-[#233d32] px-3 text-xs font-bold text-[#f6f1e3] shadow-[2px_2px_0_#162920] hover:bg-[#182d24] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
                      >
                        {route.applyingOrder ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5 text-[#f2c068]" />
                        )}
                        <span>Áp dụng vào lịch ngày</span>
                      </button>
                    )}
                </div>
              </>
            )}
          </div>
        </div>
  );
}

"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookmarkPlus,
  Bus,
  CalendarPlus,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Footprints,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Pencil,
  Route,
  Sparkles,
  X,
} from "lucide-react";
import {
  buildGoogleMapsDirectionsEmbedUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsExternalUrl,
  buildGoogleMapsMultiStopEmbedUrl,
  buildGoogleMapsMultiStopExternalUrl,
  extractGoogleMapsCid,
  type GoogleDirectionMode,
  type GoogleMapLayer,
} from "@/lib/google-maps-url";
import type {
  RouteStop,
  RouteSummaryMetrics,
} from "@/lib/route-optimizer";
import type { SavedPlace } from "@/types/database";
import { PixelSelect } from "@/components/ui/pixel-select";
import { cn } from "@/lib/utils";

export interface InAppDirectionRoute {
  originLabel: string;
  originValue: string; // "lat,lng" hoặc địa chỉ
  destinationLabel: string;
  destinationValue: string;
  mode: GoogleDirectionMode;
}

export interface DayRouteGroup {
  dayId: string;
  dayLabel: string;
  dayDate: string | null;
  stops: RouteStop[];
}

export interface MultiStopRouteState {
  dayId?: string;
  dayLabel?: string;
  stops: RouteStop[];
  mode: GoogleDirectionMode;
  metrics: RouteSummaryMetrics | null;
  optimizing?: boolean;
  applyingOrder?: boolean;
  savedKm?: number;
}

interface GoogleMapsEmbedProps {
  query?: string;
  cid?: string;
  googleMapsUri?: string | null;
  lat: number;
  lng: number;
  label?: string;
  subtitle?: string;
  canEdit: boolean;
  locatingMe?: boolean;
  savingQuick?: boolean;
  addingActivity?: boolean;
  savedPlaces?: SavedPlace[];
  dayRouteGroups?: DayRouteGroup[];
  directionRoute?: InAppDirectionRoute | null;
  multiStopRoute?: MultiStopRouteState | null;
  onLocateMe?: () => void;
  onQuickSave?: () => void;
  onAddActivity?: () => void;
  onChangeLabel?: (nextLabel: string) => void;
  onStartDirection?: () => void;
  onChangeDirectionMode?: (mode: GoogleDirectionMode) => void;
  onSelectDirectionOrigin?: (originValue: string, originLabel: string) => void;
  onUseMyLocationAsOrigin?: () => void;
  onSwapDirection?: () => void;
  onCloseDirection?: () => void;
  onSelectMultiStopDay?: (dayId: string | "custom") => void;
  onMoveMultiStop?: (fromIndex: number, toIndex: number) => void;
  onRemoveMultiStop?: (index: number) => void;
  onAddPlaceToMultiStop?: (placeId: string) => void;
  onOptimizeMultiStop?: () => void;
  onApplyMultiStopToDay?: () => void;
  onChangeMultiStopMode?: (mode: GoogleDirectionMode) => void;
  onCloseMultiStop?: () => void;
  onDismissCard?: () => void;
  onSwitchToInteractive?: () => void;
}

/**
 * Nhúng Google Maps trực tiếp ngay trong ứng dụng (không cần API key).
 * Hỗ trợ cả xem bản đồ, định vị GPS, và CHỈ ĐƯỜNG TRỰC TIẾP ngay trên trang hiện tại.
 */
export function GoogleMapsEmbed({
  query,
  cid,
  googleMapsUri,
  lat,
  lng,
  label,
  subtitle,
  canEdit,
  locatingMe = false,
  savingQuick = false,
  addingActivity = false,
  savedPlaces = [],
  dayRouteGroups = [],
  directionRoute = null,
  multiStopRoute = null,
  onLocateMe,
  onQuickSave,
  onAddActivity,
  onChangeLabel,
  onStartDirection,
  onChangeDirectionMode,
  onSelectDirectionOrigin,
  onUseMyLocationAsOrigin,
  onSwapDirection,
  onCloseDirection,
  onSelectMultiStopDay,
  onMoveMultiStop,
  onRemoveMultiStop,
  onAddPlaceToMultiStop,
  onOptimizeMultiStop,
  onApplyMultiStopToDay,
  onChangeMultiStopMode,
  onCloseMultiStop,
  onDismissCard,
  onSwitchToInteractive,
}: GoogleMapsEmbedProps) {
  const [layer, setLayer] = useState<GoogleMapLayer>("m");
  const [multiStopExpanded, setMultiStopExpanded] = useState(true);

  const hasMultiStop = Boolean(multiStopRoute);
  const effectiveCid =
    cid?.trim() ||
    (googleMapsUri ? extractGoogleMapsCid(googleMapsUri) ?? undefined : undefined);

  const embedSrc =
    hasMultiStop && multiStopRoute && multiStopRoute.stops.length >= 2
      ? buildGoogleMapsMultiStopEmbedUrl({
          stops: multiStopRoute.stops,
          mode: multiStopRoute.mode,
          layer,
        })
      : hasMultiStop && multiStopRoute && multiStopRoute.stops.length === 1
        ? buildGoogleMapsEmbedUrl({
            lat: multiStopRoute.stops[0].lat,
            lng: multiStopRoute.stops[0].lng,
            zoom: 15,
            layer,
          })
        : directionRoute
          ? buildGoogleMapsDirectionsEmbedUrl({
              origin: directionRoute.originValue,
              destination: directionRoute.destinationValue,
              mode: directionRoute.mode,
              layer,
            })
          : buildGoogleMapsEmbedUrl({
              query: query?.trim() || undefined,
              cid: effectiveCid,
              lat,
              lng,
              zoom: query?.trim() ? 15 : 16,
              layer,
            });

  const externalUrl = hasMultiStop && multiStopRoute
    ? buildGoogleMapsMultiStopExternalUrl(
        multiStopRoute.stops,
        multiStopRoute.mode
      )
    : directionRoute
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(directionRoute.originValue)}&destination=${encodeURIComponent(directionRoute.destinationValue)}`
      : buildGoogleMapsExternalUrl({
          googleMapsUri,
          cid: effectiveCid,
          query: query?.trim() || undefined,
          lat,
          lng,
        });

  return (
    <div className="relative h-full w-full bg-bamboo-100/40">
      <iframe
        key={embedSrc}
        src={embedSrc}
        title={
          directionRoute
            ? `Chỉ đường tới ${directionRoute.destinationLabel}`
            : label || query || "Google Maps"
        }
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="h-full w-full border-0"
      />

      {/* Cụm nút điều khiển góc trên phải — Mobile xếp hàng dọc chỉ icon, Desktop xếp hàng ngang có nhãn */}
      <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-end gap-1.5 lg:right-3 lg:top-3 lg:flex-row lg:items-center">
        {onLocateMe && (
          <button
            type="button"
            onClick={onLocateMe}
            disabled={locatingMe}
            title="Vị trí hiện tại của bạn"
            aria-label="Hiển thị vị trí hiện tại"
            className="flex h-10 w-10 items-center justify-center gap-1.5 rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-xs font-extrabold text-bamboo-950 shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#241d18] hover:bg-[#f3ede0] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60 lg:h-9 lg:w-auto lg:px-2.5"
          >
            {locatingMe ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#2e5b45]" />
            ) : (
              <LocateFixed className="h-4 w-4 text-[#2e5b45]" />
            )}
            <span className="hidden lg:inline">Vị trí của tôi</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setLayer((prev) => (prev === "m" ? "k" : "m"))}
          title={layer === "m" ? "Chuyển sang chế độ Vệ tinh" : "Chuyển sang Bản đồ thường"}
          aria-label={layer === "m" ? "Chế độ Vệ tinh" : "Chế độ Bản đồ"}
          className={cn(
            "flex h-10 w-10 items-center justify-center gap-1.5 rounded-none border-2 border-[#241d18] text-xs font-extrabold shadow-[2px_2px_0_#241d18] active:translate-y-[1px] transition cursor-pointer lg:h-9 lg:w-auto lg:px-3",
            layer === "k"
              ? "bg-[#233d32] text-[#f2c068]"
              : "bg-[#fffdf7] text-bamboo-950 shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#241d18] hover:bg-[#f3ede0]"
          )}
        >
          <Layers className={cn("h-4 w-4 lg:h-3.5 lg:w-3.5", layer === "k" ? "text-[#f2c068]" : "text-bamboo-800")} />
          <span className="hidden lg:inline">{layer === "m" ? "Vệ tinh" : "Bản đồ"}</span>
        </button>

        {onSwitchToInteractive && (
          <button
            type="button"
            onClick={onSwitchToInteractive}
            title="Chuyển sang OpenStreetMap (hỗ trợ chấm điểm & chỉ đường)"
            aria-label="OpenStreetMap"
            className="flex h-10 w-10 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#b94e2a] text-xs font-bold text-white shadow-[inset_2px_2px_0_#dd724d,2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[1px] transition cursor-pointer lg:h-9 lg:w-auto lg:px-2.5"
          >
            <MapPin className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
            <span className="hidden lg:inline">OpenStreetMap</span>
          </button>
        )}

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-10 w-10 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-xs font-extrabold text-bamboo-950 shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#241d18] hover:bg-[#f3ede0] transition lg:h-9 lg:w-auto lg:px-2.5"
          title="Mở trong ứng dụng Google Maps"
          aria-label="Mở Google Maps"
        >
          <ExternalLink className="h-4 w-4 lg:h-3.5 lg:w-3.5 text-bamboo-700" />
          <span className="hidden lg:inline">Mở Maps</span>
        </a>
      </div>

      {/* Bảng CHUỖI CHỈ ĐƯỜNG nhiều chặng (A -> B -> C -> D) & Tối ưu lộ trình ngắn nhất */}
      {hasMultiStop && multiStopRoute ? (
        <div className="absolute inset-x-3 bottom-24 lg:bottom-3 z-10 mx-auto max-w-xl">
          <div className="pixel-panel p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMultiStopExpanded((v) => !v)}
                className="flex items-center gap-1.5 text-left cursor-pointer"
              >
                <Route className="h-4 w-4 text-[#b94e2a] shrink-0" />
                <span className="text-xs font-extrabold text-bamboo-950">
                  {multiStopRoute.dayLabel
                    ? `Lộ trình ${multiStopRoute.dayLabel}`
                    : "Chuỗi chỉ đường"}{" "}
                  ({multiStopRoute.stops.length} điểm)
                </span>
                {multiStopRoute.metrics && (
                  <span className="rounded-md border border-[#241d18] bg-[#233d32] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#f2c068]">
                    {multiStopRoute.metrics.totalDistanceKm} km · ~
                    {multiStopRoute.metrics.totalDurationMin} phút
                  </span>
                )}
                {typeof multiStopRoute.savedKm === "number" &&
                  multiStopRoute.savedKm > 0 && (
                    <span className="rounded-md bg-[#e7f1ea] border border-[#2e5b45] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#2e5b45]">
                      -{multiStopRoute.savedKm} km
                    </span>
                  )}
              </button>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "d", label: "Xe", icon: Car },
                    { id: "w", label: "Đi bộ", icon: Footprints },
                    { id: "r", label: "Bus", icon: Bus },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = multiStopRoute.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeMultiStopMode?.(m.id)}
                      className={cn(
                        "flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition cursor-pointer",
                        active
                          ? "bg-bamboo-900 text-white"
                          : "bg-bamboo-100 text-bamboo-600 hover:bg-bamboo-200/70 hover:text-bamboo-950"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setMultiStopExpanded((v) => !v)}
                  aria-label={multiStopExpanded ? "Thu gọn" : "Mở rộng"}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-bamboo-600 hover:bg-bamboo-100 cursor-pointer"
                >
                  {multiStopExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>

                {onCloseMultiStop && (
                  <button
                    type="button"
                    onClick={onCloseMultiStop}
                    aria-label="Đóng chuỗi chỉ đường"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-bamboo-600 hover:bg-bamboo-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {multiStopExpanded && (
              <>
                {/* Thanh chọn lộ trình phân theo từng ngày */}
                {onSelectMultiStopDay && dayRouteGroups.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {dayRouteGroups.map((group) => {
                      const isActive = multiStopRoute.dayId === group.dayId;
                      return (
                        <button
                          key={group.dayId}
                          type="button"
                          onClick={() => onSelectMultiStopDay(group.dayId)}
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                            isActive
                              ? "border-[#162920] bg-[#233d32] text-[#f2c068]"
                              : "border-bamboo-200 bg-bamboo-50 text-bamboo-700 hover:bg-bamboo-100"
                          )}
                        >
                          <span className="max-w-[110px] truncate">
                            {group.dayLabel}
                          </span>
                          <span
                            className={cn(
                              "tabular-nums text-[10px]",
                              isActive ? "text-[#f6f1e3]/80" : "text-bamboo-500"
                            )}
                          >
                            ({group.stops.length})
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => onSelectMultiStopDay("custom")}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                        !multiStopRoute.dayId
                          ? "border-[#162920] bg-[#233d32] text-[#f2c068]"
                          : "border-bamboo-200 bg-bamboo-50 text-bamboo-700 hover:bg-bamboo-100"
                      )}
                    >
                      Tự chọn
                    </button>
                  </div>
                )}

                {multiStopRoute.stops.length < 2 ? (
                  <div className="rounded-xl border border-dashed border-bamboo-300 bg-bamboo-50/70 px-3 py-2.5 text-xs text-bamboo-600">
                    {multiStopRoute.stops.length === 0
                      ? "Ngày này chưa có hoạt động nào gắn địa điểm. Chọn thêm địa điểm bên dưới hoặc chuyển sang ngày khác."
                      : `Ngày này mới có 1 điểm (${multiStopRoute.stops[0].name}) — cần ít nhất 2 điểm để vẽ chuỗi chỉ đường.`}
                  </div>
                ) : null}

                <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                  {multiStopRoute.stops.map((stop, idx) => {
                    const leg = multiStopRoute.metrics?.legs[idx];
                    return (
                      <div key={`${stop.id}-${idx}`}>
                        <div className="flex items-center gap-2 rounded-xl border border-bamboo-200 bg-white px-2.5 py-1.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#162920] bg-[#233d32] text-[10px] font-extrabold tabular-nums text-[#f2c068]">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-bold text-bamboo-950">
                            {stop.name}
                          </span>
                          {idx === 0 && (
                            <span className="hidden sm:inline rounded bg-bamboo-100 px-1.5 py-0.5 text-[10px] font-semibold text-bamboo-600">
                              Xuất phát
                            </span>
                          )}
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || multiStopRoute.optimizing}
                              onClick={() => onMoveMultiStop?.(idx, idx - 1)}
                              aria-label="Đưa lên trước"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-bamboo-600 hover:bg-bamboo-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === multiStopRoute.stops.length - 1 ||
                                multiStopRoute.optimizing
                              }
                              onClick={() => onMoveMultiStop?.(idx, idx + 1)}
                              aria-label="Đưa xuống sau"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-bamboo-600 hover:bg-bamboo-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            {multiStopRoute.stops.length > 2 && (
                              <button
                                type="button"
                                disabled={multiStopRoute.optimizing}
                                onClick={() => onRemoveMultiStop?.(idx)}
                                aria-label="Bỏ khỏi chuỗi"
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {leg && idx < multiStopRoute.stops.length - 1 && (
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

                {/* Thêm nhanh điểm dừng khác vào chuỗi */}
                {onAddPlaceToMultiStop &&
                  savedPlaces.some(
                    (p) => !multiStopRoute.stops.some((s) => s.id === p.id)
                  ) && (
                    <PixelSelect
                      size="sm"
                      value=""
                      placeholder="+ Thêm địa điểm đã lưu vào chuỗi..."
                      ariaLabel="Thêm địa điểm đã lưu vào chuỗi"
                      onValueChange={(val) => {
                        if (val) onAddPlaceToMultiStop(val);
                      }}
                      options={savedPlaces
                        .filter(
                          (p) => !multiStopRoute.stops.some((s) => s.id === p.id)
                        )
                        .map((p) => ({
                          value: p.id,
                          label: p.name,
                        }))}
                    />
                  )}

                {/* Nút tối ưu thứ tự & áp dụng vào lịch trình */}
                <div className="flex flex-wrap items-center gap-2">
                  {onOptimizeMultiStop && multiStopRoute.stops.length >= 3 && (
                    <button
                      type="button"
                      disabled={multiStopRoute.optimizing}
                      onClick={onOptimizeMultiStop}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#241d18] bg-[#b94e2a] px-3 text-xs font-bold text-white shadow-[2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
                    >
                      {multiStopRoute.optimizing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>Tối ưu đường ngắn nhất</span>
                    </button>
                  )}

                  {canEdit &&
                    multiStopRoute.dayId &&
                    multiStopRoute.stops.filter((s) => Boolean(s.itemId))
                      .length >= 2 &&
                    onApplyMultiStopToDay && (
                      <button
                        type="button"
                        disabled={multiStopRoute.applyingOrder}
                        onClick={onApplyMultiStopToDay}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-xl border-2 border-[#162920] bg-[#233d32] px-3 text-xs font-bold text-[#f6f1e3] shadow-[2px_2px_0_#162920] hover:bg-[#182d24] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
                      >
                        {multiStopRoute.applyingOrder ? (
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
      ) : directionRoute ? (
        <div className="absolute inset-x-3 bottom-24 lg:bottom-3 z-10 mx-auto max-w-lg">
          <div className="pixel-panel p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-bamboo-950">
                <Navigation className="h-4 w-4 text-[#4f6f5b]" />
                <span>Chỉ đường trực tiếp</span>
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "d", label: "Xe", icon: Car },
                    { id: "w", label: "Đi bộ", icon: Footprints },
                    { id: "r", label: "Bus", icon: Bus },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = directionRoute.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeDirectionMode?.(m.id)}
                      className={cn(
                        "flex h-7 items-center gap-1 rounded-none border-2 px-2 text-[11px] font-bold transition cursor-pointer",
                        active
                          ? "border-[#162920] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                          : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700 hover:border-[#241d18]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  );
                })}

                {onCloseDirection && (
                  <button
                    type="button"
                    onClick={onCloseDirection}
                    aria-label="Tắt chỉ đường"
                    className="ml-1 flex h-7 w-7 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 hover:bg-[#e7decb] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 space-y-1.5 min-w-0">
                {/* Điểm xuất phát: chọn GPS hoặc bất kỳ địa điểm đã lưu nào */}
                <div className="flex items-center gap-1.5">
                  <span className="font-pixel text-base leading-none text-[#2f5d73] w-8 shrink-0">
                    Từ:
                  </span>
                  <div className="flex-1 min-w-0">
                    <PixelSelect
                      size="sm"
                      ariaLabel="Điểm xuất phát"
                      value={directionRoute.originValue}
                      onValueChange={(val) => {
                        if (val === "__gps__") {
                          onUseMyLocationAsOrigin?.();
                          return;
                        }
                        const found = savedPlaces.find(
                          (p) => `${p.lat},${p.lng}` === val
                        );
                        onSelectDirectionOrigin?.(
                          val,
                          found ? found.name : directionRoute.originLabel
                        );
                      }}
                      options={[
                        {
                          value: directionRoute.originValue,
                          label: directionRoute.originLabel,
                        },
                        {
                          value: "__gps__",
                          label: "Vị trí hiện tại (GPS)",
                        },
                        ...savedPlaces
                          .filter(
                            (p) =>
                              `${p.lat},${p.lng}` !== directionRoute.originValue &&
                              `${p.lat},${p.lng}` !== directionRoute.destinationValue
                          )
                          .map((p) => ({
                            value: `${p.lat},${p.lng}`,
                            label: p.name,
                          })),
                      ]}
                    />
                  </div>
                </div>

                {/* Điểm đến */}
                <div className="flex items-center gap-1.5">
                  <span className="font-pixel text-base leading-none text-[#2e5b45] w-8 shrink-0">
                    Đến:
                  </span>
                  <div className="flex h-[34px] flex-1 min-w-0 items-center rounded-none border-2 border-[#241d18] bg-[#e7f1ea] px-2.5 text-xs font-extrabold text-[#233d32] shadow-[inset_2px_2px_0_#d0e2d6]">
                    <span className="truncate">
                      {directionRoute.destinationLabel}
                    </span>
                  </div>
                </div>
              </div>

              {onSwapDirection && (
                <button
                  type="button"
                  onClick={onSwapDirection}
                  title="Đảo chiều đi - đến"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#6b442a] text-[#fffdf7] shadow-[inset_2px_2px_0_#916140,2px_2px_0_#241d18] hover:bg-[#563520] active:translate-y-[1px] transition cursor-pointer"
                >
                  <ArrowUpDown className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Thanh nổi lưu nhanh, thêm hoạt động & chỉ đường trực tiếp khi đang xem 1 địa điểm */
        (onQuickSave || onStartDirection || onAddActivity) &&
        (label !== undefined || Boolean(query?.trim())) && (
          <div className="absolute inset-x-2.5 bottom-24 lg:inset-x-3 lg:bottom-3 z-10 mx-auto max-w-xl">
            <div className="pixel-panel flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-3.5">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#b94e2a]" />
                <div className="min-w-0 flex-1">
                  {canEdit && onChangeLabel ? (
                    <div className="flex items-center gap-1 border border-bamboo-300 bg-white px-2 py-0.5 focus-within:border-[#b94e2a]">
                      <input
                        type="text"
                        value={label ?? ""}
                        onChange={(e) => onChangeLabel(e.target.value)}
                        placeholder="Nhập tên địa điểm..."
                        aria-label="Sửa tên địa điểm"
                        className="pixel-input-bare w-full min-w-0 bg-transparent text-base sm:text-xs font-extrabold text-bamboo-950 outline-none placeholder:text-bamboo-400"
                      />
                      <Pencil className="h-3 w-3 shrink-0 text-bamboo-500" />
                    </div>
                  ) : (
                    <p className="break-words text-[13px] font-extrabold leading-snug text-bamboo-950 sm:text-xs">
                      {label || query?.trim()}
                    </p>
                  )}
                  <p className="line-clamp-1 text-[11px] text-bamboo-600 mt-0.5">
                    {subtitle || "Đang xem trên Google Maps"}
                  </p>
                </div>

                {onDismissCard && (
                  <button
                    type="button"
                    onClick={onDismissCard}
                    aria-label="Ẩn thanh"
                    className="flex h-7 w-7 shrink-0 items-center justify-center text-bamboo-500 hover:bg-bamboo-100 cursor-pointer sm:hidden"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-1.5 shrink-0">
                {onStartDirection && (
                  <button
                    type="button"
                    onClick={onStartDirection}
                    title="Chỉ đường trực tiếp tại đây"
                    aria-label="Chỉ đường"
                    className="flex h-9 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#e7f1ea] px-2.5 text-xs font-extrabold text-[#233d32] shadow-[2px_2px_0_#241d18] hover:bg-[#d7e8dc] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#2e5b45]" />
                    <span className="hidden sm:inline">Chỉ đường</span>
                  </button>
                )}

                {canEdit && onAddActivity && (
                  <button
                    type="button"
                    onClick={onAddActivity}
                    disabled={addingActivity || savingQuick}
                    title="Thêm hoạt động vào lịch trình tại địa điểm này"
                    aria-label="Thêm hoạt động"
                    className="flex h-9 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#b94e2a] px-2.5 text-xs font-bold text-white shadow-[2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
                  >
                    {addingActivity ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CalendarPlus className="h-3.5 w-3.5" />
                    )}
                    <span className="sm:hidden">+ Lịch</span>
                    <span className="hidden sm:inline">Thêm hoạt động</span>
                  </button>
                )}

                {canEdit && onQuickSave && (
                  <button
                    type="button"
                    onClick={onQuickSave}
                    disabled={savingQuick || addingActivity}
                    title="Lưu địa điểm"
                    aria-label="Lưu địa điểm"
                    className="flex h-9 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#6b442a] px-2.5 text-xs font-bold text-white shadow-[2px_2px_0_#241d18] hover:bg-[#563520] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
                  >
                    {savingQuick ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">Lưu</span>
                  </button>
                )}

                {onDismissCard && (
                  <button
                    type="button"
                    onClick={onDismissCard}
                    aria-label="Ẩn thanh"
                    className="hidden sm:flex h-8 w-8 items-center justify-center text-bamboo-500 hover:bg-bamboo-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}

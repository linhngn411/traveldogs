"use client";

import { useState } from "react";
import {
  ArrowUpDown,
  BookmarkPlus,
  Bus,
  Car,
  ExternalLink,
  Footprints,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  X,
} from "lucide-react";
import {
  buildGoogleMapsDirectionsEmbedUrl,
  buildGoogleMapsEmbedUrl,
  type GoogleDirectionMode,
  type GoogleMapLayer,
} from "@/lib/google-maps-url";
import type { SavedPlace } from "@/types/database";
import { cn } from "@/lib/utils";

export interface InAppDirectionRoute {
  originLabel: string;
  originValue: string; // "lat,lng" hoặc địa chỉ
  destinationLabel: string;
  destinationValue: string;
  mode: GoogleDirectionMode;
}

interface GoogleMapsEmbedProps {
  query?: string;
  lat: number;
  lng: number;
  label?: string;
  subtitle?: string;
  canEdit: boolean;
  locatingMe?: boolean;
  savingQuick?: boolean;
  savedPlaces?: SavedPlace[];
  directionRoute?: InAppDirectionRoute | null;
  onLocateMe?: () => void;
  onQuickSave?: () => void;
  onStartDirection?: () => void;
  onChangeDirectionMode?: (mode: GoogleDirectionMode) => void;
  onSelectDirectionOrigin?: (originValue: string, originLabel: string) => void;
  onUseMyLocationAsOrigin?: () => void;
  onSwapDirection?: () => void;
  onCloseDirection?: () => void;
  onDismissCard?: () => void;
}

/**
 * Nhúng Google Maps trực tiếp ngay trong ứng dụng (không cần API key).
 * Hỗ trợ cả xem bản đồ, định vị GPS, và CHỈ ĐƯỜNG TRỰC TIẾP ngay trên trang hiện tại.
 */
export function GoogleMapsEmbed({
  query,
  lat,
  lng,
  label,
  subtitle,
  canEdit,
  locatingMe = false,
  savingQuick = false,
  savedPlaces = [],
  directionRoute = null,
  onLocateMe,
  onQuickSave,
  onStartDirection,
  onChangeDirectionMode,
  onSelectDirectionOrigin,
  onUseMyLocationAsOrigin,
  onSwapDirection,
  onCloseDirection,
  onDismissCard,
}: GoogleMapsEmbedProps) {
  const [layer, setLayer] = useState<GoogleMapLayer>("m");

  const embedSrc = directionRoute
    ? buildGoogleMapsDirectionsEmbedUrl({
        origin: directionRoute.originValue,
        destination: directionRoute.destinationValue,
        mode: directionRoute.mode,
        layer,
      })
    : buildGoogleMapsEmbedUrl({
        query: query?.trim() || undefined,
        lat,
        lng,
        zoom: query?.trim() ? 15 : 16,
        layer,
      });

  const externalUrl = directionRoute
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(directionRoute.originValue)}&destination=${encodeURIComponent(directionRoute.destinationValue)}`
    : query?.trim()
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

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

      {/* Cụm nút điều khiển góc trên phải */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
        {onLocateMe && (
          <button
            type="button"
            onClick={onLocateMe}
            disabled={locatingMe}
            title="Vị trí hiện tại của bạn"
            aria-label="Hiển thị vị trí hiện tại"
            className="flex h-9 items-center gap-1.5 rounded-xl border border-bamboo-200 bg-white/95 px-2.5 text-xs font-extrabold text-bamboo-950 shadow-md backdrop-blur-sm hover:bg-bamboo-50 active:scale-95 transition cursor-pointer disabled:opacity-60"
          >
            {locatingMe ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#4f6f5b]" />
            ) : (
              <LocateFixed className="h-4 w-4 text-[#4f6f5b]" />
            )}
            <span className="hidden sm:inline">Vị trí của tôi</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setLayer((prev) => (prev === "m" ? "k" : "m"))}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-bamboo-200 bg-white/95 px-3 text-xs font-extrabold text-bamboo-950 shadow-md backdrop-blur-sm hover:bg-bamboo-50 active:scale-95 transition cursor-pointer"
        >
          <Layers className="h-3.5 w-3.5 text-bamboo-700" />
          {layer === "m" ? "Vệ tinh" : "Bản đồ"}
        </button>

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-9 items-center gap-1 rounded-xl border border-bamboo-200 bg-white/95 px-2.5 text-xs font-extrabold text-bamboo-950 shadow-md backdrop-blur-sm hover:bg-bamboo-50 transition"
          title="Mở trong ứng dụng Google Maps"
        >
          <ExternalLink className="h-3.5 w-3.5 text-bamboo-700" />
          <span className="hidden md:inline">Mở Maps</span>
        </a>
      </div>

      {/* Bảng điều khiển CHỈ ĐƯỜNG TRỰC TIẾP ngay trên trang hiện tại */}
      {directionRoute ? (
        <div className="absolute inset-x-3 bottom-24 lg:bottom-3 z-10 mx-auto max-w-lg">
          <div className="rounded-2xl border border-bamboo-300 bg-white/95 p-3 shadow-xl backdrop-blur-md space-y-2.5">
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

                {onCloseDirection && (
                  <button
                    type="button"
                    onClick={onCloseDirection}
                    aria-label="Tắt chỉ đường"
                    className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-bamboo-600 hover:bg-bamboo-100 cursor-pointer"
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
                  <span className="text-[11px] font-extrabold text-sky-700 w-8 shrink-0">
                    Từ:
                  </span>
                  <select
                    value={directionRoute.originValue}
                    onChange={(e) => {
                      const val = e.target.value;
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
                    className="h-8 flex-1 min-w-0 rounded-xl border border-bamboo-200 bg-bamboo-50 px-2.5 text-xs font-bold text-bamboo-950 outline-none"
                  >
                    <option value={directionRoute.originValue}>
                      {directionRoute.originLabel}
                    </option>
                    <option value="__gps__">Vị trí hiện tại (GPS)</option>
                    {savedPlaces
                      .filter(
                        (p) =>
                          `${p.lat},${p.lng}` !== directionRoute.originValue &&
                          `${p.lat},${p.lng}` !== directionRoute.destinationValue
                      )
                      .map((p) => (
                        <option key={p.id} value={`${p.lat},${p.lng}`}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Điểm đến */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#3a5544] w-8 shrink-0">
                    Đến:
                  </span>
                  <div className="flex h-8 flex-1 min-w-0 items-center rounded-xl bg-emerald-50/80 border border-emerald-200/70 px-2.5 text-xs font-extrabold text-bamboo-950">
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
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bamboo-200 bg-bamboo-50 text-bamboo-600 hover:bg-bamboo-100 hover:text-bamboo-950 active:scale-95 transition cursor-pointer"
                >
                  <ArrowUpDown className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Thanh nổi lưu nhanh & chỉ đường trực tiếp khi đang xem 1 địa điểm */
        (onQuickSave || onStartDirection) &&
        (label || query?.trim()) && (
          <div className="absolute inset-x-3 bottom-24 lg:bottom-3 z-10 mx-auto max-w-lg">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-bamboo-300 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <MapPin className="h-4 w-4 shrink-0 text-bamboo-700" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-bamboo-950">
                    {label || query?.trim()}
                  </p>
                  <p className="truncate text-[11px] text-bamboo-600">
                    {subtitle || "Đang xem trên Google Maps"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onStartDirection && (
                  <button
                    type="button"
                    onClick={onStartDirection}
                    title="Chỉ đường trực tiếp tại đây"
                    className="flex h-9 items-center gap-1 rounded-xl border border-[#d3e2d7] bg-sand-soft px-2.5 text-xs font-semibold text-[#3a5544] hover:bg-[#e2ece5] active:scale-95 transition cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#4f6f5b]" />
                    <span>Chỉ đường</span>
                  </button>
                )}

                {canEdit && onQuickSave && (
                  <button
                    type="button"
                    onClick={onQuickSave}
                    disabled={savingQuick}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-bamboo-800 px-3 text-xs font-bold text-white hover:bg-bamboo-900 active:scale-95 transition cursor-pointer disabled:opacity-60"
                  >
                    {savingQuick ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    )}
                    Lưu
                  </button>
                )}

                {onDismissCard && (
                  <button
                    type="button"
                    onClick={onDismissCard}
                    aria-label="Ẩn thanh"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-bamboo-500 hover:bg-bamboo-100 cursor-pointer"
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

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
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
  Map as MapIcon,
  MapPin,
  Navigation,
  Pencil,
  Route,
  Sparkles,
  X,
} from "lucide-react";
import type { GooglePlaceCandidate, SavedPlace } from "@/types/database";
import type { GoogleDirectionMode } from "@/lib/google-maps-url";
import {
  buildGoogleMapsExternalUrl,
  buildGoogleMapsMultiStopExternalUrl,
} from "@/lib/google-maps-url";
import type {
  DayRouteGroup,
  InAppDirectionRoute,
  MultiStopRouteState,
} from "@/components/trip/google-maps-embed";
import { PixelSelect } from "@/components/ui/pixel-select";
import { cn } from "@/lib/utils";

interface InteractivePinMapProps {
  center: { lat: number; lng: number };
  places: SavedPlace[];
  activeMapPlace: SavedPlace | null;
  pinnedCandidate: GooglePlaceCandidate | null;
  myLocation: { lat: number; lng: number } | null;
  resolvingPin?: boolean;
  canEdit: boolean;
  locatingMe?: boolean;
  savingQuick?: boolean;
  addingActivity?: boolean;
  dayRouteGroups?: DayRouteGroup[];
  directionRoute?: InAppDirectionRoute | null;
  multiStopRoute?: MultiStopRouteState | null;
  onPickCoords: (lat: number, lng: number) => void;
  onSelectSavedPlace: (place: SavedPlace) => void;
  onLocateMe: () => void;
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
  onAddActivity?: () => void;
  onQuickSave?: () => void;
  onChangeLabel?: (nextLabel: string) => void;
  onDismissCard?: () => void;
  onSwitchToGoogleEmbed: () => void;
}

interface OsmRouteGeometryState {
  loading: boolean;
  coordinates: Array<[number, number]>;
  distanceKm: number | null;
  durationMin: number | null;
  source: "osrm" | "estimate" | null;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseCoordPair(
  raw: string,
  places: SavedPlace[],
  fallbackLabel?: string
): { lat: number; lng: number } | null {
  const m = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (m) {
    const lat = Number.parseFloat(m[1]);
    const lng = Number.parseFloat(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }
  const needle = (fallbackLabel || raw).trim().toLowerCase();
  const byName = places.find((p) => p.name.trim().toLowerCase() === needle);
  if (byName) return { lat: byName.lat, lng: byName.lng };
  return null;
}

function createSavedPinIcon(label: string, isActive: boolean): L.DivIcon {
  const shortLabel = label.length > 20 ? `${label.slice(0, 19)}…` : label;
  const bg = isActive ? "#6b442a" : "#233d32";
  const textColor = isActive ? "#ffffff" : "#f6f1e3";
  const dotColor = isActive ? "#f2c068" : "#9be0b5";

  return L.divIcon({
    className: "td-leaflet-pin",
    html: `<div style="display:inline-flex;align-items:center;gap:5px;transform:translate(-50%,-100%);background:${bg};color:${textColor};border:2px solid #241d18;box-shadow:2px 2px 0 #241d18;padding:3px 7px;font-size:11px;font-weight:700;white-space:nowrap;cursor:pointer;">
      <span style="width:7px;height:7px;background:${dotColor};border:1px solid #241d18;display:inline-block;flex-shrink:0;"></span>
      <span>${escapeHtml(shortLabel)}</span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createRouteStopIcon(badge: string, label: string, accent: string): L.DivIcon {
  const shortLabel = label.length > 20 ? `${label.slice(0, 19)}…` : label;
  return L.divIcon({
    className: "td-leaflet-route-stop",
    html: `<div style="display:inline-flex;align-items:center;gap:5px;transform:translate(-50%,-100%);background:#fffdf7;color:#241d18;border:2px solid #241d18;box-shadow:3px 3px 0 #241d18;padding:2px 7px 2px 3px;font-size:11px;font-weight:800;white-space:nowrap;pointer-events:none;">
      <span style="display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 4px;background:${accent};color:#fffdf7;border:1px solid #241d18;font-size:11px;font-weight:900;">${escapeHtml(badge)}</span>
      <span>${escapeHtml(shortLabel)}</span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createPickedPinIcon(label: string): L.DivIcon {
  const shortLabel = label.length > 24 ? `${label.slice(0, 23)}…` : label;
  return L.divIcon({
    className: "td-leaflet-picked",
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:none;">
      <div style="background:#b94e2a;color:#ffffff;border:2px solid #241d18;box-shadow:3px 3px 0 #241d18;padding:4px 8px;font-size:11px;font-weight:800;white-space:nowrap;">
        ${escapeHtml(shortLabel)}
      </div>
      <div style="width:12px;height:12px;margin-top:2px;background:#b94e2a;border:2px solid #241d18;box-shadow:2px 2px 0 #241d18;"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createMyLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: "td-leaflet-me",
    html: `<div style="width:16px;height:16px;transform:translate(-50%,-50%);background:#2f5d73;border:3px solid #ffffff;box-shadow:0 0 0 2px #241d18;"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

const STREET_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const SATELLITE_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

export function InteractivePinMap({
  center,
  places,
  activeMapPlace,
  pinnedCandidate,
  myLocation,
  resolvingPin = false,
  canEdit,
  locatingMe = false,
  savingQuick = false,
  addingActivity = false,
  dayRouteGroups = [],
  directionRoute = null,
  multiStopRoute = null,
  onPickCoords,
  onSelectSavedPlace,
  onLocateMe,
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
  onAddActivity,
  onQuickSave,
  onChangeLabel,
  onDismissCard,
  onSwitchToGoogleEmbed,
}: InteractivePinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const onPickRef = useRef(onPickCoords);
  onPickRef.current = onPickCoords;
  const onSelectSavedRef = useRef(onSelectSavedPlace);
  onSelectSavedRef.current = onSelectSavedPlace;

  const lastPickedRef = useRef<string>("");
  const [layer, setLayer] = useState<"street" | "satellite">("street");
  const [multiStopExpanded, setMultiStopExpanded] = useState(true);
  const [osmRoute, setOsmRoute] = useState<OsmRouteGeometryState>({
    loading: false,
    coordinates: [],
    distanceKm: null,
    durationMin: null,
    source: null,
  });

  const hasMultiStop = Boolean(multiStopRoute);

  // Danh sách điểm đang cần vẽ tuyến trên OpenStreetMap (hỗ trợ cả Chỉ đường 2 điểm & Chuỗi nhiều điểm)
  const activeRouteRequest = useMemo(() => {
    if (multiStopRoute && multiStopRoute.stops.length >= 2) {
      return {
        kind: "multi" as const,
        mode: multiStopRoute.mode,
        stops: multiStopRoute.stops.map((s) => ({
          id: s.id,
          name: s.name,
          lat: s.lat,
          lng: s.lng,
        })),
      };
    }
    if (directionRoute) {
      const origin = parseCoordPair(
        directionRoute.originValue,
        places,
        directionRoute.originLabel
      );
      const dest = parseCoordPair(
        directionRoute.destinationValue,
        places,
        directionRoute.destinationLabel
      );
      if (origin && dest) {
        return {
          kind: "single" as const,
          mode: directionRoute.mode,
          stops: [
            {
              id: "origin",
              name: directionRoute.originLabel,
              lat: origin.lat,
              lng: origin.lng,
            },
            {
              id: "dest",
              name: directionRoute.destinationLabel,
              lat: dest.lat,
              lng: dest.lng,
            },
          ],
        };
      }
    }
    return null;
  }, [multiStopRoute, directionRoute, places]);

  const routeRequestKey = useMemo(
    () =>
      activeRouteRequest
        ? `${activeRouteRequest.kind}:${activeRouteRequest.mode}:${activeRouteRequest.stops
            .map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`)
            .join("|")}`
        : "",
    [activeRouteRequest]
  );

  // Khởi tạo Leaflet Map 1 lần duy nhất
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom: 14,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tile = L.tileLayer(STREET_TILE_URL, {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);

    const routeGroup = L.layerGroup().addTo(map);
    const group = L.layerGroup().addTo(map);

    map.on("click", (ev: L.LeafletMouseEvent) => {
      const lat = Number(ev.latlng.lat.toFixed(6));
      const lng = Number(ev.latlng.lng.toFixed(6));
      lastPickedRef.current = `${lat},${lng}`;
      onPickRef.current(lat, lng);
    });

    mapRef.current = map;
    tileLayerRef.current = tile;
    routeLayerRef.current = routeGroup;
    markersLayerRef.current = group;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayerRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Đổi lớp bản đồ Đường phố / Vệ tinh
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextUrl = layer === "street" ? STREET_TILE_URL : SATELLITE_TILE_URL;
    tileLayerRef.current = L.tileLayer(nextUrl, {
      maxZoom: 19,
      attribution: layer === "street" ? "&copy; OpenStreetMap" : "&copy; Esri",
    }).addTo(map);
  }, [layer]);

  // Gọi OSRM route geometry qua API nội bộ để vẽ đường thực tế bám theo phố trên OpenStreetMap
  useEffect(() => {
    if (!activeRouteRequest) {
      setOsmRoute({
        loading: false,
        coordinates: [],
        distanceKm: null,
        durationMin: null,
        source: null,
      });
      return;
    }

    let cancelled = false;
    setOsmRoute((prev) => ({ ...prev, loading: true }));

    fetch("/api/places/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stops: activeRouteRequest.stops,
        optimize: false,
        includeGeometry: true,
        mode: activeRouteRequest.mode,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Array.isArray(data.geometry) && data.geometry.length >= 2) {
          setOsmRoute({
            loading: false,
            coordinates: data.geometry as Array<[number, number]>,
            distanceKm:
              typeof data.routeDistanceKm === "number"
                ? data.routeDistanceKm
                : data.metrics?.totalDistanceKm ?? null,
            durationMin:
              typeof data.routeDurationMin === "number"
                ? data.routeDurationMin
                : data.metrics?.totalDurationMin ?? null,
            source: data.geometrySource === "osrm" ? "osrm" : "estimate",
          });
        } else {
          setOsmRoute({
            loading: false,
            coordinates: activeRouteRequest.stops.map((s) => [s.lat, s.lng]),
            distanceKm: null,
            durationMin: null,
            source: "estimate",
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setOsmRoute({
          loading: false,
          coordinates: activeRouteRequest.stops.map((s) => [s.lat, s.lng]),
          distanceKm: null,
          durationMin: null,
          source: "estimate",
        });
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeRequestKey]);

  // Vẽ tuyến đường polyline + ghim thứ tự A/B hoặc 1..N lên OpenStreetMap và zoom vừa khung
  useEffect(() => {
    const map = mapRef.current;
    const routeGroup = routeLayerRef.current;
    if (!map || !routeGroup) return;
    routeGroup.clearLayers();

    if (!activeRouteRequest || osmRoute.coordinates.length < 2) {
      return;
    }

    const latLngs = osmRoute.coordinates.map(([lat, lng]) => L.latLng(lat, lng));
    const isEstimate = osmRoute.source === "estimate";

    // Viền ngoài tối đậm kiểu bản đồ game pixel
    L.polyline(latLngs, {
      color: "#162920",
      weight: 8,
      opacity: 0.9,
      lineCap: "square",
      lineJoin: "miter",
      dashArray: isEstimate ? "10 8" : undefined,
    }).addTo(routeGroup);

    // Lõi tuyến đường nổi bật màu Lửa Trại
    L.polyline(latLngs, {
      color: "#b94e2a",
      weight: 4,
      opacity: 1,
      lineCap: "square",
      lineJoin: "miter",
      dashArray: isEstimate ? "10 8" : undefined,
    }).addTo(routeGroup);

    // Đánh dấu từng điểm dừng trên tuyến (A -> B hoặc 1 -> 2 -> 3...)
    activeRouteRequest.stops.forEach((stop, idx) => {
      const badge =
        activeRouteRequest.kind === "single"
          ? idx === 0
            ? "A"
            : "B"
          : String(idx + 1);
      const accent =
        idx === 0
          ? "#2f5d73"
          : idx === activeRouteRequest.stops.length - 1
            ? "#2e5b45"
            : "#b94e2a";
      L.marker([stop.lat, stop.lng], {
        icon: createRouteStopIcon(badge, stop.name, accent),
        zIndexOffset: 750 + idx,
      }).addTo(routeGroup);
    });

    const bounds = L.latLngBounds(latLngs);
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        paddingTopLeft: [36, 48],
        paddingBottomRight: [56, 210],
        maxZoom: 16,
        animate: true,
      });
    }
  }, [activeRouteRequest, osmRoute.coordinates, osmRoute.source]);

  // Di chuyển bản đồ khi người dùng tìm kiếm, định vị GPS hoặc chọn địa điểm (khi không ở chế độ vẽ tuyến)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeRouteRequest) return;
    const key = `${center.lat.toFixed(6)},${center.lng.toFixed(6)}`;
    if (lastPickedRef.current === key) {
      map.panTo([center.lat, center.lng], { animate: true, duration: 0.35 });
      return;
    }
    const nextZoom = Math.max(map.getZoom(), 15);
    map.setView([center.lat, center.lng], nextZoom, { animate: true });
  }, [center.lat, center.lng, activeRouteRequest]);

  // Cập nhật các ghim địa điểm trên bản đồ
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const hideRegularPins = Boolean(activeRouteRequest);

    if (!hideRegularPins) {
      for (const place of places) {
        const isActive = activeMapPlace?.id === place.id;
        const marker = L.marker([place.lat, place.lng], {
          icon: createSavedPinIcon(place.name, isActive),
          zIndexOffset: isActive ? 400 : 100,
        });
        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          onSelectSavedRef.current(place);
        });
        marker.addTo(group);
      }

      if (pinnedCandidate) {
        const marker = L.marker([pinnedCandidate.lat, pinnedCandidate.lng], {
          icon: createPickedPinIcon(pinnedCandidate.name),
          zIndexOffset: 600,
        });
        marker.addTo(group);
      }
    }

    if (myLocation) {
      L.marker([myLocation.lat, myLocation.lng], {
        icon: createMyLocationIcon(),
        zIndexOffset: 500,
      }).addTo(group);
    }
  }, [places, activeMapPlace, pinnedCandidate, myLocation, activeRouteRequest]);

  const cardLabel = pinnedCandidate?.name || activeMapPlace?.name || "";
  const cardSubtitle =
    pinnedCandidate?.address || activeMapPlace?.address || "";

  const activeGoogleMapsUri =
    pinnedCandidate?.googleMapsUri ??
    (!myLocation ? activeMapPlace?.google_maps_uri : null) ??
    null;

  const externalUrl =
    hasMultiStop && multiStopRoute
      ? buildGoogleMapsMultiStopExternalUrl(
          multiStopRoute.stops,
          multiStopRoute.mode
        )
      : directionRoute
        ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(directionRoute.originValue)}&destination=${encodeURIComponent(directionRoute.destinationValue)}`
        : buildGoogleMapsExternalUrl({
            googleMapsUri: activeGoogleMapsUri,
            lat: center.lat,
            lng: center.lng,
          });

  return (
    <div className="relative isolate h-full w-full bg-bamboo-100/40">
      <div
        ref={containerRef}
        className="h-full w-full z-0 cursor-crosshair"
        aria-label="Bản đồ OpenStreetMap — chạm để chọn điểm hoặc xem chỉ đường"
      />

      {/* Cụm nút điều khiển góc trên phải — Mobile xếp hàng dọc chỉ icon, Desktop xếp hàng ngang có nhãn */}
      <div className="absolute right-2.5 top-2.5 z-[400] flex flex-col items-end gap-1.5 lg:right-3 lg:top-3 lg:flex-row lg:items-center">
        <button
          type="button"
          onClick={onLocateMe}
          disabled={locatingMe}
          title="Vị trí hiện tại của bạn"
          aria-label="Hiển thị vị trí hiện tại"
          className="flex h-10 w-10 items-center justify-center gap-1.5 rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-bamboo-100 active:translate-y-[1px] transition cursor-pointer disabled:opacity-60 lg:h-9 lg:w-auto lg:px-2.5"
        >
          {locatingMe ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#2e5b45]" />
          ) : (
            <LocateFixed className="h-4 w-4 text-[#2e5b45]" />
          )}
          <span className="hidden lg:inline">Vị trí của tôi</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setLayer((prev) => (prev === "street" ? "satellite" : "street"))
          }
          title={layer === "street" ? "Chế độ Vệ tinh" : "Chế độ Bản đồ"}
          aria-label={layer === "street" ? "Chế độ Vệ tinh" : "Chế độ Bản đồ"}
          className={
            layer === "satellite"
              ? "flex h-10 w-10 items-center justify-center gap-1.5 rounded-none border-2 border-[#241d18] bg-[#233d32] text-xs font-extrabold text-[#f2c068] shadow-[2px_2px_0_#241d18] active:translate-y-[1px] transition cursor-pointer lg:h-9 lg:w-auto lg:px-2.5"
              : "flex h-10 w-10 items-center justify-center gap-1.5 rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-bamboo-100 active:translate-y-[1px] transition cursor-pointer lg:h-9 lg:w-auto lg:px-2.5"
          }
        >
          <Layers
            className={
              layer === "satellite"
                ? "h-4 w-4 lg:h-3.5 lg:w-3.5 text-[#f2c068]"
                : "h-4 w-4 lg:h-3.5 lg:w-3.5 text-bamboo-800"
            }
          />
          <span className="hidden lg:inline">
            {layer === "street" ? "Vệ tinh" : "Bản đồ"}
          </span>
        </button>

        <button
          type="button"
          onClick={onSwitchToGoogleEmbed}
          title="Chuyển sang Google Maps (vẫn giữ tuyến chỉ đường)"
          aria-label="Google Maps"
          className="flex h-10 w-10 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#233d32] text-xs font-bold text-[#f6f1e3] shadow-[2px_2px_0_#162920] hover:bg-[#182d24] active:translate-y-[1px] transition cursor-pointer lg:h-9 lg:w-auto lg:px-2.5"
        >
          <MapIcon className="h-4 w-4 lg:h-3.5 lg:w-3.5 text-[#f2c068]" />
          <span className="hidden lg:inline">Google Maps</span>
        </button>

        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-10 w-10 items-center justify-center gap-1 rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-bamboo-100 transition lg:h-9 lg:w-auto lg:px-2.5"
          title="Mở trong ứng dụng Google Maps"
          aria-label="Mở Google Maps"
        >
          <ExternalLink className="h-4 w-4 lg:h-3.5 lg:w-3.5 text-bamboo-800" />
          <span className="hidden lg:inline">Mở Maps</span>
        </a>
      </div>

      {/* 1. Bảng CHUỖI CHỈ ĐƯỜNG nhiều chặng trên OpenStreetMap */}
      {hasMultiStop && multiStopRoute ? (
        <div className="absolute inset-x-2.5 bottom-24 lg:inset-x-3 lg:bottom-3 z-[400] mx-auto max-w-xl">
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
                {osmRoute.loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b94e2a]" />
                ) : (multiStopRoute.metrics || osmRoute.distanceKm !== null) && (
                  <span className="border border-[#241d18] bg-[#233d32] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#f2c068]">
                    {osmRoute.distanceKm ?? multiStopRoute.metrics?.totalDistanceKm} km · ~
                    {osmRoute.durationMin ?? multiStopRoute.metrics?.totalDurationMin} phút
                  </span>
                )}
                {typeof multiStopRoute.savedKm === "number" &&
                  multiStopRoute.savedKm > 0 && (
                    <span className="bg-[#e7f1ea] border border-[#2e5b45] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#2e5b45]">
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
                        "flex h-7 items-center gap-1 rounded-none border-2 px-2 text-[11px] font-bold transition cursor-pointer",
                        active
                          ? "border-[#162920] bg-[#233d32] text-[#f2c068]"
                          : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700"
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
                  className="flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 cursor-pointer"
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
                    className="flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {multiStopExpanded && (
              <>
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
                            "inline-flex shrink-0 items-center gap-1 border-2 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                            isActive
                              ? "border-[#162920] bg-[#233d32] text-[#f2c068]"
                              : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700"
                          )}
                        >
                          <span className="max-w-[110px] truncate">
                            {group.dayLabel}
                          </span>
                          <span className="tabular-nums text-[10px] opacity-80">
                            ({group.stops.length})
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => onSelectMultiStopDay("custom")}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 border-2 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer",
                        !multiStopRoute.dayId
                          ? "border-[#162920] bg-[#233d32] text-[#f2c068]"
                          : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700"
                      )}
                    >
                      Tự chọn
                    </button>
                  </div>
                )}

                <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                  {multiStopRoute.stops.map((stop, idx) => {
                    const leg = multiStopRoute.metrics?.legs[idx];
                    return (
                      <div key={`${stop.id}-${idx}`}>
                        <div className="flex items-center gap-2 border-2 border-[#241d18] bg-[#fffdf7] px-2.5 py-1.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center border border-[#162920] bg-[#233d32] text-[10px] font-extrabold tabular-nums text-[#f2c068]">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-bold text-bamboo-950">
                            {stop.name}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || multiStopRoute.optimizing}
                              onClick={() => onMoveMultiStop?.(idx, idx - 1)}
                              aria-label="Đưa lên trước"
                              className="flex h-7 w-7 items-center justify-center text-bamboo-600 hover:bg-bamboo-100 disabled:opacity-30 cursor-pointer"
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
                              className="flex h-7 w-7 items-center justify-center text-bamboo-600 hover:bg-bamboo-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            {multiStopRoute.stops.length > 2 && (
                              <button
                                type="button"
                                disabled={multiStopRoute.optimizing}
                                onClick={() => onRemoveMultiStop?.(idx)}
                                aria-label="Bỏ khỏi chuỗi"
                                className="flex h-7 w-7 items-center justify-center text-red-600 hover:bg-red-50 cursor-pointer"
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

                {onAddPlaceToMultiStop &&
                  places.some(
                    (p) => !multiStopRoute.stops.some((s) => s.id === p.id)
                  ) && (
                    <PixelSelect
                      size="sm"
                      value=""
                      placeholder="+ Thêm địa điểm đã lưu vào chuỗi..."
                      ariaLabel="Thêm địa điểm vào chuỗi"
                      onValueChange={(val) => {
                        if (val) onAddPlaceToMultiStop(val);
                      }}
                      options={places
                        .filter(
                          (p) => !multiStopRoute.stops.some((s) => s.id === p.id)
                        )
                        .map((p) => ({
                          value: p.id,
                          label: p.name,
                        }))}
                    />
                  )}

                <div className="flex flex-wrap items-center gap-2">
                  {onOptimizeMultiStop && multiStopRoute.stops.length >= 3 && (
                    <button
                      type="button"
                      disabled={multiStopRoute.optimizing}
                      onClick={onOptimizeMultiStop}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 border-2 border-[#241d18] bg-[#b94e2a] px-3 text-xs font-bold text-white shadow-[2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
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
                        className="flex h-9 items-center justify-center gap-1.5 border-2 border-[#162920] bg-[#233d32] px-3 text-xs font-bold text-[#f6f1e3] shadow-[2px_2px_0_#162920] hover:bg-[#182d24] active:translate-y-[1px] transition cursor-pointer disabled:opacity-60"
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
        /* 2. Bảng CHỈ ĐƯỜNG TRỰC TIẾP 2 điểm ngay trên OpenStreetMap */
        <div className="absolute inset-x-2.5 bottom-24 lg:inset-x-3 lg:bottom-3 z-[400] mx-auto max-w-lg">
          <div className="pixel-panel p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-bamboo-950 min-w-0">
                <Navigation className="h-4 w-4 shrink-0 text-[#2e5b45]" />
                <span className="truncate">Chỉ đường OSM</span>
                {osmRoute.loading ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#b94e2a]" />
                ) : osmRoute.distanceKm !== null ? (
                  <span className="shrink-0 border border-[#162920] bg-[#233d32] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#f2c068]">
                    {osmRoute.distanceKm} km · ~{osmRoute.durationMin} phút
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1 shrink-0">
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
                        const found = places.find(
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
                        ...places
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
      ) : pinnedCandidate || activeMapPlace ? (
        /* 3. Thanh nổi thao tác khi đã chọn/ghim 1 điểm trên bản đồ */
        <div className="absolute inset-x-2.5 bottom-24 lg:inset-x-3 lg:bottom-3 z-[400] mx-auto max-w-xl">
          <div className="pixel-panel flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-3.5">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              {resolvingPin ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#b94e2a]" />
              ) : (
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#b94e2a]" />
              )}
              <div className="min-w-0 flex-1">
                {canEdit && onChangeLabel ? (
                  <div className="flex items-center gap-1 border border-bamboo-300 bg-white px-2 py-0.5 focus-within:border-[#b94e2a]">
                    <input
                      type="text"
                      value={cardLabel}
                      onChange={(e) => onChangeLabel(e.target.value)}
                      placeholder="Nhập tên địa điểm..."
                      aria-label="Sửa tên địa điểm"
                      className="pixel-input-bare w-full min-w-0 bg-transparent text-base sm:text-xs font-extrabold text-bamboo-950 outline-none placeholder:text-bamboo-400"
                    />
                    <Pencil className="h-3 w-3 shrink-0 text-bamboo-500" />
                  </div>
                ) : (
                  <p className="break-words text-[13px] font-extrabold leading-snug text-bamboo-950 sm:text-xs">
                    {cardLabel}
                  </p>
                )}
                <p className="line-clamp-1 text-[11px] text-bamboo-600 mt-0.5">
                  {resolvingPin
                    ? "Đang nhận diện tên & địa chỉ điểm vừa chạm..."
                    : cardSubtitle || "Điểm vừa chọn trên bản đồ"}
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
                  disabled={addingActivity || savingQuick || resolvingPin}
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
                  disabled={savingQuick || addingActivity || resolvingPin}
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
      ) : (
        <div className="pointer-events-none absolute inset-x-3 bottom-24 lg:bottom-3 z-[400] flex justify-center">
          <div className="pixel-panel-sm inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-bamboo-950">
            <MapPin className="h-3.5 w-3.5 text-[#b94e2a]" />
            <span>
              Chạm bất kỳ vị trí nào trên bản đồ để ghim &amp; thêm hoạt động
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

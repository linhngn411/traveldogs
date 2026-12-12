"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  readStoredChoice,
  writeStoredChoice,
} from "@/lib/use-persistent-state";
import dynamic from "next/dynamic";
import { APIProvider, Map as GoogleMap, Marker } from "@vis.gl/react-google-maps";
import { toast } from "sonner";
import {
  BookmarkCheck,
  BookmarkPlus,
  CalendarPlus,
  List,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Pencil,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type {
  Expense,
  GooglePlaceCandidate,
  PlaceCategory,
  SavedPlace,
} from "@/types/database";
import {
  CATEGORY_META,
  cn,
  formatVnd,
} from "@/lib/utils";
import {
  extractGoogleMapsCid,
  findMatchingSavedPlace,
  isGoogleMapsUrl,
  normalizeGoogleMapsUrl,
  parseCoordsFromGoogleMapsInput,
  type GoogleDirectionMode,
} from "@/lib/google-maps-url";
import {
  GoogleMapsEmbed,
  type DayRouteGroup,
  type InAppDirectionRoute,
  type MultiStopRouteState,
} from "@/components/trip/google-maps-embed";
import {
  MAX_ROUTE_API_STOPS,
  buildEstimatedDistanceMatrix,
  computeRouteMetricsFromMatrix,
  type RouteStop,
  type RouteSummaryMetrics,
} from "@/lib/route-optimizer";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PixelSelect } from "@/components/ui/pixel-select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/ui/app-icons";

const InteractivePinMap = dynamic(
  () =>
    import("@/components/trip/interactive-pin-map").then(
      (mod) => mod.InteractivePinMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-bamboo-100/60 text-xs font-bold text-bamboo-700">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Đang tải bản đồ tương tác...
      </div>
    ),
  }
);

const DEFAULT_CENTER = { lat: 11.9404, lng: 108.4583 }; // Đà Lạt mặc định

export interface PlaceFocusRequest {
  placeId: string;
}

interface MapPlacesTabProps {
  tripId: string;
  canEdit: boolean;
  places: SavedPlace[];
  expenses: Expense[];
  orderedItineraryPlaceIds?: string[];
  dayRouteGroups?: DayRouteGroup[];
  activeDayId?: string;
  focusPlaceRequest: PlaceFocusRequest | null;
  onPlaceFocusHandled: (request: PlaceFocusRequest) => void;
  directionRequest?: {
    destinationPlaceId: string;
    originPlaceId?: string | null;
  } | null;
  onDirectionHandled?: () => void;
  multiStopRequest?: {
    dayId?: string;
    dayLabel?: string;
    stops: RouteStop[];
  } | null;
  onMultiStopHandled?: () => void;
  onApplyOptimizedDayOrder?: (
    dayId: string,
    orderedItemIds: string[]
  ) => Promise<void>;
  /** "full": tab Bản đồ toàn màn hình (desktop có sidebar danh sách bên trái). "split-pane": bản đồ gắn cạnh lịch trình trên desktop */
  variant?: "full" | "split-pane";
  onPlacesChange: () => Promise<void>;
  onAddPlaceToItinerary: (place: SavedPlace) => void;
  onAddExpenseForPlace: (place: SavedPlace) => void;
}

export function MapPlacesTab({
  tripId,
  canEdit,
  places,
  expenses,
  orderedItineraryPlaceIds = [],
  dayRouteGroups = [],
  focusPlaceRequest,
  onPlaceFocusHandled,
  directionRequest,
  onDirectionHandled,
  multiStopRequest,
  onMultiStopHandled,
  onApplyOptimizedDayOrder,
  variant = "full",
  onPlacesChange,
  onAddPlaceToItinerary,
  onAddExpenseForPlace,
}: MapPlacesTabProps) {
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

  const [viewMode, setViewMode] = useState<"map" | "list">("map");

  // Search Google Maps state
  const [query, setQuery] = useState("");
  const [activeEmbedQuery, setActiveEmbedQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GooglePlaceCandidate[]>([]);
  const [showResultsDropdown, setShowResultsDropdown] = useState(false);

  // Tự động gợi ý địa điểm khi người dùng đang gõ (debounce 180ms),
  // hoặc tự động giải mã ngay nếu người dùng dán link Google Maps (google.com/maps?cid=..., maps.app.goo.gl/...)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setShowResultsDropdown(false);
      setSearching(false);
      return;
    }

    if (isGoogleMapsUrl(trimmed)) {
      setSearchResults([]);
      setShowResultsDropdown(false);
      const timer = setTimeout(() => {
        void handleResolveGoogleMapsLink(trimmed);
      }, 150);
      return () => clearTimeout(timer);
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await fetch("/api/places/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: trimmed,
            lat: mapCenter.lat,
            lng: mapCenter.lng,
          }),
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        setSearchResults(Array.isArray(data.results) ? data.results : []);
        setShowResultsDropdown(true);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setSearchResults([]);
        }
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Selected saved place & candidate đang xem trực tiếp trên bản đồ (KHÔNG mở popup khi bấm gợi ý)
  const [selectedSaved, setSelectedSaved] = useState<SavedPlace | null>(null);
  const [confirmDeletePlace, setConfirmDeletePlace] =
    useState<SavedPlace | null>(null);
  const [activeMapPlaceSnapshot, setActiveMapPlace] = useState<SavedPlace | null>(null);
  const activeMapPlace =
    places.find((place) => place.id === activeMapPlaceSnapshot?.id) ??
    activeMapPlaceSnapshot;
  const [pinnedCandidate, setPinnedCandidate] =
    useState<GooglePlaceCandidate | null>(null);
  const [myLocation, setMyLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [directionRoute, setDirectionRoute] =
    useState<InAppDirectionRoute | null>(null);
  const [multiStopRoute, setMultiStopRoute] =
    useState<MultiStopRouteState | null>(null);
  const [locatingMe, setLocatingMe] = useState(false);
  const [savingPlace, setSavingPlace] = useState(false);
  const [addingActivityFromMap, setAddingActivityFromMap] = useState(false);
  const [mapEngine, setMapEngine] = useState<"interactive" | "google-embed">(
    "google-embed"
  );
  // Nạp lựa chọn bản đồ (Google / OpenStreetMap) đã lưu của người dùng
  useEffect(() => {
    const stored = readStoredChoice("td_map_engine", [
      "interactive",
      "google-embed",
    ] as const);
    if (stored) setMapEngine(stored);
  }, []);
  const [resolvingPin, setResolvingPin] = useState(false);
  const [resolvingManualLink, setResolvingManualLink] = useState(false);
  const [activeEmbedCid, setActiveEmbedCid] = useState<string>("");
  const pickRequestIdRef = useRef(0);
  const resolveLinkReqIdRef = useRef(0);

  const [editingSavedPlace, setEditingSavedPlace] = useState(false);
  const [editSavedName, setEditSavedName] = useState("");
  const [editSavedAddress, setEditSavedAddress] = useState("");
  const [editSavedMapsLink, setEditSavedMapsLink] = useState("");
  const [editSavedLat, setEditSavedLat] = useState("");
  const [editSavedLng, setEditSavedLng] = useState("");
  const [editSavedCategory, setEditSavedCategory] =
    useState<PlaceCategory>("other");
  const [editSavedNote, setEditSavedNote] = useState("");
  const [updatingSavedPlace, setUpdatingSavedPlace] = useState(false);
  const [reResolvingSaved, setReResolvingSaved] = useState(false);
  const savedPlaceResolveRef = useRef<AbortController | null>(null);
  const selectedSavedId = selectedSaved?.id;

  useEffect(() => {
    return () => {
      savedPlaceResolveRef.current?.abort();
    };
  }, [editingSavedPlace, selectedSavedId]);

  // Save place form (dùng khi lưu từ thanh tìm kiếm Google Maps hoặc dán link Google Maps)
  const [openManual, setOpenManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [manualMapsLink, setManualMapsLink] = useState("");
  const [manualGooglePlaceId, setManualGooglePlaceId] = useState<string | null>(
    null
  );
  const [manualLat, setManualLat] = useState(String(DEFAULT_CENTER.lat));
  const [manualLng, setManualLng] = useState(String(DEFAULT_CENTER.lng));
  const [manualCategory, setManualCategory] = useState<PlaceCategory>("food");
  const [manualNote, setManualNote] = useState("");

  // Hiển thị địa điểm từ lịch trình một lần, kể cả khi địa điểm vừa được lưu.
  useEffect(() => {
    if (!focusPlaceRequest) return;
    const found = places.find((p) => p.id === focusPlaceRequest.placeId);
    if (!found) return;
    setPinnedCandidate(null);
    setMyLocation(null);
    setDirectionRoute(null);
    setMultiStopRoute(null);
    setSelectedSaved(null);
    setActiveEmbedQuery("");
    setActiveEmbedCid("");
    setActiveMapPlace(found);
    setViewMode("map");
    onPlaceFocusHandled(focusPlaceRequest);
  }, [focusPlaceRequest, onPlaceFocusHandled, places]);

  // Mở chỉ đường trực tiếp khi người dùng bấm "Chỉ đường" từ tab Lịch trình (từ điểm trước đó -> điểm vừa bấm)
  useEffect(() => {
    if (!directionRequest) return;
    const target = places.find(
      (p) => p.id === directionRequest.destinationPlaceId
    );
    if (target) {
      startInAppDirection(
        target.name,
        `${target.lat},${target.lng}`,
        target.id,
        directionRequest.originPlaceId ?? undefined
      );
      onDirectionHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directionRequest, places]);

  // Mở chuỗi chỉ đường nhiều chặng khi người dùng bấm "Lộ trình" từ tab Lịch trình
  useEffect(() => {
    if (!multiStopRequest || multiStopRequest.stops.length < 2) return;
    void openMultiStopRoute(multiStopRequest.stops, {
      dayId: multiStopRequest.dayId,
      dayLabel: multiStopRequest.dayLabel,
    });
    onMultiStopHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiStopRequest]);

  const filteredPlaces = places;

  const mapCenter = useMemo(() => {
    if (pinnedCandidate) {
      return { lat: pinnedCandidate.lat, lng: pinnedCandidate.lng };
    }
    if (myLocation) {
      return myLocation;
    }
    if (activeMapPlace) {
      return { lat: activeMapPlace.lat, lng: activeMapPlace.lng };
    }
    if (selectedSaved) {
      return { lat: selectedSaved.lat, lng: selectedSaved.lng };
    }
    if (places.length > 0) {
      return { lat: places[0].lat, lng: places[0].lng };
    }
    return DEFAULT_CENTER;
  }, [
    places,
    pinnedCandidate,
    myLocation,
    selectedSaved,
    activeMapPlace,
  ]);

  const displayedSavedPlace = useMemo(() => {
    if (pinnedCandidate || myLocation || activeEmbedQuery.trim()) return null;
    if (activeMapPlace) return activeMapPlace;
    if (selectedSaved) return selectedSaved;
    return places[0] ?? null;
  }, [
    pinnedCandidate,
    myLocation,
    activeEmbedQuery,
    activeMapPlace,
    selectedSaved,
    places,
  ]);

  const displayedGoogleMapsUri = useMemo(() => {
    if (pinnedCandidate) return pinnedCandidate.googleMapsUri ?? null;
    if (myLocation || activeEmbedQuery.trim()) return null;
    return displayedSavedPlace?.google_maps_uri ?? null;
  }, [pinnedCandidate, myLocation, activeEmbedQuery, displayedSavedPlace]);

  const displayedEmbedCid = useMemo(() => {
    if (myLocation) return undefined;
    if (pinnedCandidate) {
      return (
        activeEmbedCid ||
        (pinnedCandidate.googleMapsUri
          ? extractGoogleMapsCid(pinnedCandidate.googleMapsUri) ?? undefined
          : undefined)
      );
    }
    if (activeEmbedQuery.trim()) {
      return activeEmbedCid || undefined;
    }
    if (displayedSavedPlace?.google_maps_uri) {
      return extractGoogleMapsCid(displayedSavedPlace.google_maps_uri) ?? undefined;
    }
    return activeEmbedCid || undefined;
  }, [
    myLocation,
    pinnedCandidate,
    activeEmbedCid,
    activeEmbedQuery,
    displayedSavedPlace,
  ]);

  // Chỉ truyền text query khi tìm tự do chưa có tọa độ; còn khi đã có tọa độ (gợi ý hoặc địa điểm đã lưu)
  // thì truyền undefined để Google Maps ghim chính xác `lat,lng` ở zoom 16, không bị zoom ra mức thế giới.
  const embedFreeTextQuery = useMemo(() => {
    if (activeEmbedQuery.trim()) return activeEmbedQuery.trim();
    return undefined;
  }, [activeEmbedQuery]);

  const expenseByPlaceId = useMemo(() => {
    const totals = new Map<string, number>();
    for (const exp of expenses) {
      if (!exp.place_id) continue;
      totals.set(exp.place_id, (totals.get(exp.place_id) ?? 0) + exp.amount_vnd);
    }
    return totals;
  }, [expenses]);

  async function handleResolveGoogleMapsLink(rawUrl: string) {
    const reqId = ++resolveLinkReqIdRef.current;
    const cidFromInput = extractGoogleMapsCid(rawUrl) ?? "";
    const directCoords = parseCoordsFromGoogleMapsInput(rawUrl);

    // Kiểm tra nhanh ngay trên dữ liệu hiện có nếu link đã có CID khớp địa điểm đã lưu
    if (cidFromInput) {
      const quickExisting = findMatchingSavedPlace(places, {
        googlePlaceId: `gmaps-cid-${cidFromInput}`,
        lat: directCoords?.lat ?? Number.NaN,
        lng: directCoords?.lng ?? Number.NaN,
        googleMapsUri: rawUrl,
      });
      if (quickExisting) {
        setShowResultsDropdown(false);
        setActiveEmbedQuery("");
        setActiveEmbedCid("");
        setMyLocation(null);
        setDirectionRoute(null);
        setMultiStopRoute(null);
        setSelectedSaved(null);
        setPinnedCandidate(null);
        setActiveMapPlace(quickExisting);
        setViewMode("map");
        toast.info(`Địa điểm "${quickExisting.name}" đã có trong Kho địa điểm!`);
        return;
      }
    }

    try {
      setSearching(true);
      const res = await fetch("/api/places/resolve-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: rawUrl }),
      });
      if (resolveLinkReqIdRef.current !== reqId) return;
      const data = await res.json();
      if (resolveLinkReqIdRef.current !== reqId) return;
      if (!res.ok || !data?.place) {
        if (cidFromInput) {
          setActiveEmbedCid(cidFromInput);
          setActiveEmbedQuery("");
          setMapEngine("google-embed");
          setViewMode("map");
          toast.info("Đã mở địa điểm từ link Google Maps — bạn có thể bấm Lưu hoặc Thêm hoạt động.");
        } else {
          toast.error(data?.error ?? "Không đọc được địa điểm từ link Google Maps này");
        }
        return;
      }

      const resolved = data.place as GooglePlaceCandidate;
      const existing = findMatchingSavedPlace(places, {
        googlePlaceId: resolved.googlePlaceId,
        name: resolved.name,
        lat: resolved.lat,
        lng: resolved.lng,
        googleMapsUri: resolved.googleMapsUri,
      });
      if (existing) {
        setShowResultsDropdown(false);
        setActiveEmbedQuery("");
        setActiveEmbedCid("");
        setMyLocation(null);
        setDirectionRoute(null);
        setMultiStopRoute(null);
        setSelectedSaved(null);
        setPinnedCandidate(null);
        setActiveMapPlace(existing);
        setViewMode("map");
        toast.info(`Địa điểm "${existing.name}" đã có trong Kho địa điểm!`);
        return;
      }

      setShowResultsDropdown(false);
      setActiveEmbedQuery("");
      setActiveEmbedCid(data.cid || cidFromInput || "");
      setMyLocation(null);
      setDirectionRoute(null);
      setSelectedSaved(null);
      setActiveMapPlace(null);
      setPinnedCandidate(resolved);
      setViewMode("map");

      if (data.resolvedCoords) {
        toast.success(`Đã nhận diện: ${resolved.name}`);
      } else {
        toast.warning(
          `Đã mở ${resolved.name} nhưng chưa lấy được tọa độ tự động — hãy dán link đầy đủ có @lat,lng hoặc bấm Chọn trên Map để ghim đúng vị trí.`
        );
      }
    } catch {
      if (resolveLinkReqIdRef.current === reqId) {
        toast.error("Lỗi khi giải mã link Google Maps");
      }
    } finally {
      if (resolveLinkReqIdRef.current === reqId) {
        setSearching(false);
      }
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      toast.error("Nhập tên địa điểm hoặc dán link Google Maps");
      return;
    }

    if (isGoogleMapsUrl(trimmed)) {
      await handleResolveGoogleMapsLink(trimmed);
      return;
    }

    const directCoords = parseCoordsFromGoogleMapsInput(trimmed);
    if (directCoords) {
      setShowResultsDropdown(false);
      await handlePickCoordsOnMap(directCoords.lat, directCoords.lng);
      return;
    }

    if (searchResults.length > 0 && mapEngine === "interactive") {
      handleSelectCandidate(searchResults[0]);
      return;
    }

    // Nhảy bản đồ Google Maps nhúng thẳng tới từ khóa người dùng vừa gõ!
    setActiveEmbedCid("");
    setActiveEmbedQuery(trimmed);
    setActiveMapPlace(null);
    setPinnedCandidate(null);
    setMyLocation(null);
    setMapEngine("google-embed");
    setViewMode("map");
    setShowResultsDropdown(false);
  }

  async function handlePickCoordsOnMap(lat: number, lng: number) {
    const reqId = ++pickRequestIdRef.current;
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));

    setSelectedSaved(null);
    setActiveMapPlace(null);
    setActiveEmbedQuery("");
    setActiveEmbedCid("");
    setDirectionRoute(null);
    setPinnedCandidate({
      googlePlaceId: `pin-${roundedLat}-${roundedLng}`,
      name: `Điểm ghim (${roundedLat.toFixed(4)}, ${roundedLng.toFixed(4)})`,
      address: `${roundedLat.toFixed(5)}, ${roundedLng.toFixed(5)}`,
      lat: roundedLat,
      lng: roundedLng,
      googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${roundedLat},${roundedLng}`,
      category: "other",
    });
    setResolvingPin(true);

    try {
      const res = await fetch("/api/places/reverse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: roundedLat, lng: roundedLng }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (pickRequestIdRef.current !== reqId || !data?.place) return;
      setPinnedCandidate(data.place as GooglePlaceCandidate);
    } catch {
      // Giữ tọa độ đã ghim nếu không phân giải được địa chỉ
    } finally {
      if (pickRequestIdRef.current === reqId) {
        setResolvingPin(false);
      }
    }
  }

  function handleLocateMe() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      toast.error("Trình duyệt không hỗ trợ định vị GPS");
      return;
    }
    setLocatingMe(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setMyLocation(coords);
        setPinnedCandidate(null);
        setActiveMapPlace(null);
        setActiveEmbedQuery("");
        setActiveEmbedCid("");
        setViewMode("map");
        setLocatingMe(false);
        toast.success("Đã chuyển về vị trí hiện tại của bạn");
      },
      (err) => {
        setLocatingMe(false);
        if (err.code === err.PERMISSION_DENIED) {
          toast.error("Bạn đã chặn quyền vị trí. Hãy cho phép GPS trong cài đặt trình duyệt.");
        } else {
          toast.error("Không lấy được vị trí hiện tại (cần HTTPS hoặc localhost).");
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  }

  function findPreviousStopPlace(
    targetPlaceId?: string,
    explicitOriginPlaceId?: string
  ): SavedPlace | null {
    if (explicitOriginPlaceId) {
      const explicit = places.find((p) => p.id === explicitOriginPlaceId);
      if (explicit) return explicit;
    }

    if (orderedItineraryPlaceIds.length > 0) {
      if (targetPlaceId) {
        const idx = orderedItineraryPlaceIds.lastIndexOf(targetPlaceId);
        if (idx > 0) {
          for (let i = idx - 1; i >= 0; i -= 1) {
            const prevId = orderedItineraryPlaceIds[i];
            if (prevId !== targetPlaceId) {
              const found = places.find((p) => p.id === prevId);
              if (found) return found;
            }
          }
        }
      } else {
        // Điểm mới chưa nằm trong lịch trình -> xuất phát từ chặng gần nhất (cuối lịch trình)
        for (let i = orderedItineraryPlaceIds.length - 1; i >= 0; i -= 1) {
          const found = places.find((p) => p.id === orderedItineraryPlaceIds[i]);
          if (found) return found;
        }
      }
    }

    return null;
  }

  async function refreshMultiStopMetrics(stops: RouteStop[]) {
    if (stops.length < 2) return;
    const estMatrix = buildEstimatedDistanceMatrix(stops);
    const estMetrics = computeRouteMetricsFromMatrix(
      stops,
      estMatrix,
      "estimate"
    );
    setMultiStopRoute((prev) => (prev ? { ...prev, metrics: estMetrics } : prev));
    if (stops.length > MAX_ROUTE_API_STOPS) return;

    try {
      const res = await fetch("/api/places/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stops, optimize: false }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.metrics) {
        setMultiStopRoute((prev) =>
          prev?.stops === stops
            ? { ...prev, metrics: data.metrics as RouteSummaryMetrics }
            : prev
        );
      }
    } catch {
      // Giữ ước lượng Haversine nếu offline
    }
  }

  async function openMultiStopRoute(
    stops: RouteStop[],
    meta?: { dayId?: string; dayLabel?: string }
  ) {
    setSelectedSaved(null);
    setDirectionRoute(null);
    setActiveEmbedQuery("");
    setActiveEmbedCid("");
    setPinnedCandidate(null);
    setViewMode("map");

    const estMetrics =
      stops.length >= 2
        ? computeRouteMetricsFromMatrix(
            stops,
            buildEstimatedDistanceMatrix(stops),
            "estimate"
          )
        : null;

    setMultiStopRoute({
      dayId: meta?.dayId,
      dayLabel: meta?.dayLabel,
      stops,
      mode: "d",
      metrics: estMetrics,
      optimizing: false,
      applyingOrder: false,
      savedKm: undefined,
    });

    if (stops.length >= 2) {
      await refreshMultiStopMetrics(stops);
    }
  }

  function handleSelectMultiStopDay(target: string | "custom") {
    if (target === "custom") {
      const initialStops = places.slice(0, 4).map((p) => ({
        id: p.id,
        name: p.name,
        lat: p.lat,
        lng: p.lng,
      }));
      void openMultiStopRoute(initialStops);
      return;
    }

    const group = dayRouteGroups.find((g) => g.dayId === target);
    if (!group) return;
    void openMultiStopRoute(group.stops, {
      dayId: group.dayId,
      dayLabel: group.dayLabel,
    });
  }

  function handleMoveMultiStop(fromIndex: number, toIndex: number) {
    if (!multiStopRoute) return;
    if (
      toIndex < 0 ||
      toIndex >= multiStopRoute.stops.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const nextStops = [...multiStopRoute.stops];
    const [moved] = nextStops.splice(fromIndex, 1);
    nextStops.splice(toIndex, 0, moved);
    setMultiStopRoute({
      ...multiStopRoute,
      stops: nextStops,
      savedKm: undefined,
    });
    void refreshMultiStopMetrics(nextStops);
  }

  function handleRemoveMultiStop(index: number) {
    if (!multiStopRoute || multiStopRoute.stops.length <= 2) return;
    const nextStops = multiStopRoute.stops.filter((_, i) => i !== index);
    setMultiStopRoute({
      ...multiStopRoute,
      stops: nextStops,
      savedKm: undefined,
    });
    void refreshMultiStopMetrics(nextStops);
  }

  function handleAddPlaceToMultiStop(placeId: string) {
    if (!multiStopRoute) return;
    const place = places.find((p) => p.id === placeId);
    if (!place) return;
    const nextStops: RouteStop[] = [
      ...multiStopRoute.stops,
      { id: place.id, name: place.name, lat: place.lat, lng: place.lng },
    ];
    setMultiStopRoute({
      ...multiStopRoute,
      stops: nextStops,
      savedKm: undefined,
    });
    void refreshMultiStopMetrics(nextStops);
  }

  async function handleOptimizeMultiStop() {
    if (!multiStopRoute || multiStopRoute.stops.length < 3) return;
    try {
      setMultiStopRoute((prev) => (prev ? { ...prev, optimizing: true } : prev));
      const res = await fetch("/api/places/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stops: multiStopRoute.stops,
          optimize: true,
          keepFirst: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.stops)) {
        toast.error(data.error ?? "Không thể tối ưu lộ trình");
        return;
      }

      setMultiStopRoute((prev) =>
        prev
          ? {
              ...prev,
              stops: data.stops as RouteStop[],
              metrics: (data.metrics as RouteSummaryMetrics) ?? prev.metrics,
              savedKm: Number(data.savedKm ?? 0),
              optimizing: false,
            }
          : prev
      );

      if (data.changed && Number(data.savedKm) > 0) {
        showAchievementToast({
          heading: "Tối ưu lộ trình thành công!",
          title: `Rút ngắn được ${data.savedKm} km`,
          subtitle: `${data.originalDistanceKm} km → ${data.optimizedDistanceKm} km`,
          variant: "goal",
        });
      } else {
        toast.info("Thứ tự hiện tại đã là tuyến đường ngắn nhất rồi!");
      }
    } catch {
      toast.error("Lỗi khi tính tuyến đường tối ưu");
    } finally {
      setMultiStopRoute((prev) =>
        prev ? { ...prev, optimizing: false } : prev
      );
    }
  }

  async function handleApplyMultiStopToDay() {
    if (!multiStopRoute?.dayId || !onApplyOptimizedDayOrder) return;
    const orderedItemIds = multiStopRoute.stops
      .map((s) => s.itemId)
      .filter((id): id is string => Boolean(id));
    if (orderedItemIds.length < 2) return;

    try {
      setMultiStopRoute((prev) =>
        prev ? { ...prev, applyingOrder: true } : prev
      );
      await onApplyOptimizedDayOrder(multiStopRoute.dayId, orderedItemIds);
    } finally {
      setMultiStopRoute((prev) =>
        prev ? { ...prev, applyingOrder: false } : prev
      );
    }
  }

  function startInAppDirection(
    destinationLabel: string,
    destinationValue: string,
    excludePlaceId?: string,
    explicitOriginPlaceId?: string
  ) {
    setSelectedSaved(null);
    setMultiStopRoute(null);
    setViewMode("map");

    // Ưu tiên 1: Địa điểm của hoạt động liền trước trong lịch trình (VD: Bánh Căn Lệ -> Đông Cafe)
    const previousStop = findPreviousStopPlace(
      excludePlaceId,
      explicitOriginPlaceId
    );
    if (previousStop) {
      setDirectionRoute({
        originLabel: previousStop.name,
        originValue: `${previousStop.lat},${previousStop.lng}`,
        destinationLabel,
        destinationValue,
        mode: "d",
      });
      return;
    }

    // Ưu tiên 2: Nếu là điểm đầu tiên chưa có chặng trước -> dùng GPS đã định vị hoặc địa điểm gần nhất khác
    if (myLocation) {
      setDirectionRoute({
        originLabel: "Vị trí hiện tại của bạn",
        originValue: `${myLocation.lat},${myLocation.lng}`,
        destinationLabel,
        destinationValue,
        mode: "d",
      });
      return;
    }

    const fallbackStart = places.find((p) => p.id !== excludePlaceId);
    const initialOriginLabel = fallbackStart
      ? fallbackStart.name
      : "Trung tâm khu vực";
    const initialOriginValue = fallbackStart
      ? `${fallbackStart.lat},${fallbackStart.lng}`
      : `${DEFAULT_CENTER.lat},${DEFAULT_CENTER.lng}`;

    setDirectionRoute({
      originLabel: initialOriginLabel,
      originValue: initialOriginValue,
      destinationLabel,
      destinationValue,
      mode: "d",
    });
  }

  function handleUseMyLocationAsOrigin() {
    if (myLocation) {
      setDirectionRoute((prev) =>
        prev
          ? {
              ...prev,
              originLabel: "Vị trí hiện tại của bạn",
              originValue: `${myLocation.lat},${myLocation.lng}`,
            }
          : prev
      );
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      toast.error("Trình duyệt không hỗ trợ định vị GPS");
      return;
    }
    setLocatingMe(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setMyLocation(coords);
        setLocatingMe(false);
        setDirectionRoute((prev) =>
          prev
            ? {
                ...prev,
                originLabel: "Vị trí hiện tại của bạn",
                originValue: `${coords.lat},${coords.lng}`,
              }
            : prev
        );
      },
      () => {
        setLocatingMe(false);
        toast.error("Không lấy được GPS — bạn hãy chọn điểm xuất phát trong danh sách.");
      },
      { enableHighAccuracy: true, timeout: 8_000 }
    );
  }

  function handleSelectCandidate(candidate: GooglePlaceCandidate) {
    setShowResultsDropdown(false);
    setActiveEmbedQuery("");
    setActiveEmbedCid("");
    setMyLocation(null);
    setDirectionRoute(null);
    const already = findMatchingSavedPlace(places, {
      googlePlaceId: candidate.googlePlaceId,
      name: candidate.name,
      lat: candidate.lat,
      lng: candidate.lng,
      googleMapsUri: candidate.googleMapsUri,
    });
    if (already) {
      setPinnedCandidate(null);
      setActiveMapPlace(already);
      setViewMode("map");
      toast.info(`Địa điểm "${already.name}" đã có trong Kho địa điểm!`);
      return;
    }
    setSelectedSaved(null);
    setActiveMapPlace(null);
    setPinnedCandidate(candidate);
    setViewMode("map");
  }

  function handleOpenQuickSave(prefillName = "") {
    setManualName(prefillName);
    setManualAddress(prefillName);
    setManualMapsLink("");
    setManualGooglePlaceId(null);
    setManualLat(String(mapCenter.lat));
    setManualLng(String(mapCenter.lng));
    setManualCategory("food");
    setManualNote("");
    setOpenManual(true);
  }

  async function handleMapsLinkChange(url: string) {
    setManualMapsLink(url);
    const cidFromUrl = extractGoogleMapsCid(url);
    setManualGooglePlaceId(cidFromUrl ? `gmaps-cid-${cidFromUrl}` : null);
    const parsed = parseCoordsFromGoogleMapsInput(url);
    if (parsed) {
      setManualLat(String(parsed.lat));
      setManualLng(String(parsed.lng));
      toast.success("Đã tự động lấy tọa độ từ link Google Maps!");
    }

    if (isGoogleMapsUrl(url)) {
      try {
        setResolvingManualLink(true);
        const res = await fetch("/api/places/resolve-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });
        const data = await res.json();
        if (res.ok && data?.place) {
          const resolved = data.place as GooglePlaceCandidate;
          setManualGooglePlaceId(resolved.googlePlaceId || null);
          if (!manualName.trim() || manualName.startsWith("Địa điểm")) {
            setManualName(resolved.name);
          }
          if (!manualAddress.trim()) {
            setManualAddress(resolved.address);
          }
          if (resolved.googleMapsUri) {
            setManualMapsLink(resolved.googleMapsUri);
          }
          setManualLat(String(resolved.lat));
          setManualLng(String(resolved.lng));
          setManualCategory(resolved.category);
          toast.success(`Đã tự điền thông tin: ${resolved.name}`);
        }
      } catch {
        // Bỏ qua nếu không thể giải mã tự động
      } finally {
        setResolvingManualLink(false);
      }
    }
  }

  async function handleQuickSaveCandidate(candidate: GooglePlaceCandidate) {
    const cleanName = candidate.name.trim();
    if (!cleanName) {
      toast.error("Vui lòng nhập tên địa điểm trước khi lưu");
      return;
    }
    try {
      setSavingPlace(true);
      const res = await fetch(`/api/trips/${tripId}/places`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          google_place_id: candidate.googlePlaceId,
          name: cleanName,
          address: candidate.address,
          lat: candidate.lat,
          lng: candidate.lng,
          google_maps_uri: candidate.googleMapsUri,
          category: candidate.category,
          note: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể lưu địa điểm");
        return;
      }
      toast.success(
        data.alreadySaved
          ? "Địa điểm đã có trong danh sách!"
          : `Đã lưu "${cleanName}" vào chuyến đi!`
      );
      setPinnedCandidate(null);
      setActiveEmbedCid("");
      setActiveMapPlace(data.place);
      await onPlacesChange();
    } catch {
      toast.error("Lỗi khi lưu địa điểm");
    } finally {
      setSavingPlace(false);
    }
  }

  async function handleAddActivityFromMap() {
    if (activeMapPlace) {
      onAddPlaceToItinerary(activeMapPlace);
      return;
    }

    if (pinnedCandidate) {
      const cleanName = pinnedCandidate.name.trim();
      if (!cleanName) {
        toast.error("Vui lòng nhập tên địa điểm trước khi thêm hoạt động");
        return;
      }
      const existing = findMatchingSavedPlace(places, {
        googlePlaceId: pinnedCandidate.googlePlaceId,
        name: pinnedCandidate.name,
        lat: pinnedCandidate.lat,
        lng: pinnedCandidate.lng,
        googleMapsUri: pinnedCandidate.googleMapsUri,
      });
      if (existing) {
        setPinnedCandidate(null);
        setActiveMapPlace(existing);
        onAddPlaceToItinerary(existing);
        return;
      }

      try {
        setAddingActivityFromMap(true);
        const res = await fetch(`/api/trips/${tripId}/places`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            google_place_id: pinnedCandidate.googlePlaceId,
            name: cleanName,
            address: pinnedCandidate.address,
            lat: pinnedCandidate.lat,
            lng: pinnedCandidate.lng,
            google_maps_uri: pinnedCandidate.googleMapsUri,
            category: pinnedCandidate.category,
            note: null,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.place) {
          toast.error(data.error ?? "Không thể lưu địa điểm để thêm hoạt động");
          return;
        }
        setPinnedCandidate(null);
        setActiveEmbedCid("");
        setActiveMapPlace(data.place);
        await onPlacesChange();
        onAddPlaceToItinerary(data.place);
      } catch {
        toast.error("Lỗi khi gắn địa điểm vào hoạt động");
      } finally {
        setAddingActivityFromMap(false);
      }
      return;
    }

    if (activeEmbedQuery.trim()) {
      // Tìm kiếm trong iframe chỉ có từ khóa, tọa độ tâm bản đồ không thuộc kết quả.
      if (query.trim() === activeEmbedQuery) {
        setShowResultsDropdown(true);
      } else {
        setQuery(activeEmbedQuery);
      }
      toast.info("Chọn một địa điểm trong kết quả tìm kiếm hoặc dán link Google Maps của địa điểm đó.");
    }
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    const latNum = Number(manualLat);
    const lngNum = Number(manualLng);
    if (!manualName.trim() || Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      toast.error("Nhập tên và tọa độ hợp lệ");
      return;
    }
    try {
      setSavingPlace(true);
      const res = await fetch(`/api/trips/${tripId}/places`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          google_place_id: manualGooglePlaceId ?? undefined,
          name: manualName.trim(),
          address: manualAddress.trim() || null,
          lat: latNum,
          lng: lngNum,
          google_maps_uri: normalizeGoogleMapsUrl(manualMapsLink) ?? null,
          category: manualCategory,
          note: manualNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể lưu địa điểm");
        return;
      }
      if (data.alreadySaved) {
        toast.info(`Địa điểm "${data.place?.name ?? manualName.trim()}" đã có trong Kho địa điểm!`);
      } else {
        toast.success("Đã lưu địa điểm vào Dự án!");
      }
      setOpenManual(false);
      setManualGooglePlaceId(null);
      setActiveEmbedQuery("");
      setActiveEmbedCid("");
      setPinnedCandidate(null);
      setActiveMapPlace(data.place);
      await onPlacesChange();
    } finally {
      setSavingPlace(false);
    }
  }

  async function handleReResolveSavedPlace() {
    const url = normalizeGoogleMapsUrl(editSavedMapsLink);
    if (!url) {
      toast.error("Vui lòng nhập link Google Maps hợp lệ");
      return;
    }
    savedPlaceResolveRef.current?.abort();
    const request = new AbortController();
    savedPlaceResolveRef.current = request;
    const errorMessage = "Không lấy được tọa độ từ link này. Bạn có thể nhập vĩ độ và kinh độ thủ công.";
    try {
      setReResolvingSaved(true);
      const res = await fetch("/api/places/resolve-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: request.signal,
      });
      const data = await res.json();
      if (request.signal.aborted) return;
      if (!res.ok || !data?.place || !data.resolvedCoords) {
        toast.error(data?.error ?? errorMessage);
        return;
      }
      const resolved = data.place as GooglePlaceCandidate;
      setEditSavedLat(String(resolved.lat));
      setEditSavedLng(String(resolved.lng));
      if (resolved.address && !resolved.address.includes("Find local businesses")) {
        setEditSavedAddress(resolved.address);
      }
      toast.success(
        `Đã tìm thấy tọa độ chính xác (${resolved.lat}, ${resolved.lng}) — bấm Lưu thay đổi!`
      );
    } catch {
      if (!request.signal.aborted) toast.error(errorMessage);
    } finally {
      if (!request.signal.aborted) {
        savedPlaceResolveRef.current = null;
        setReResolvingSaved(false);
      }
    }
  }

  async function handleUpdateSavedPlace(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSaved || !editSavedName.trim() || reResolvingSaved || updatingSavedPlace) return;
    const mapsLink = editSavedMapsLink.trim();
    const mapsUrl = normalizeGoogleMapsUrl(mapsLink);
    const mapsLinkChanged = mapsLink !== (selectedSaved.google_maps_uri ?? "").trim();
    if (mapsLinkChanged && mapsLink && !mapsUrl) {
      toast.error("Vui lòng nhập link Google Maps hợp lệ");
      return;
    }
    const latNum = Number(editSavedLat);
    const lngNum = Number(editSavedLng);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      toast.error("Tọa độ Vĩ độ / Kinh độ không hợp lệ");
      return;
    }
    try {
      setUpdatingSavedPlace(true);
      const res = await fetch(`/api/trips/${tripId}/places`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedSaved.id,
          name: editSavedName.trim(),
          address: editSavedAddress.trim() || null,
          google_maps_uri: mapsLinkChanged ? mapsUrl : undefined,
          lat: latNum,
          lng: lngNum,
          category: editSavedCategory,
          note: editSavedNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.place) {
        toast.error(data.error ?? "Không thể cập nhật địa điểm");
        return;
      }
      toast.success("Đã lưu thay đổi địa điểm");
      setSelectedSaved(data.place);
      if (activeMapPlace?.id === data.place.id) {
        setActiveMapPlace(data.place);
      }
      setEditingSavedPlace(false);
      await onPlacesChange();
    } catch {
      toast.error("Không thể lưu thay đổi địa điểm");
    } finally {
      setUpdatingSavedPlace(false);
    }
  }

  async function handleDeletePlace(placeId: string) {
    const res = await fetch(
      `/api/trips/${tripId}/places?placeId=${encodeURIComponent(placeId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Không thể xóa địa điểm");
      return;
    }
    toast.success("Đã xóa địa điểm đã lưu");
    setSelectedSaved(null);
    if (activeMapPlace?.id === placeId) setActiveMapPlace(null);
    await onPlacesChange();
  }

  const renderSavedPlacesList = (compact = false) => (
    <div className={cn("space-y-2.5", compact ? "p-3" : "p-3 pb-20 lg:pb-4")}>
      {filteredPlaces.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-bamboo-300 bg-white p-6 text-center text-xs text-bamboo-600 leading-relaxed">
          Chưa có địa điểm nào được lưu. Gõ tên quán ăn, khách sạn lên thanh tìm
          kiếm Google Maps phía trên rồi bấm <strong>Lưu địa điểm</strong> nhé!
        </div>
      ) : (
        filteredPlaces.map((place) => {
          const spent = expenseByPlaceId.get(place.id) ?? 0;
          const meta = CATEGORY_META[place.category];
          const isSelected = activeMapPlace?.id === place.id;
          return (
            <div
              key={place.id}
              className={cn(
                "pixel-panel-sm flex w-full items-start gap-3 p-3.5 text-left transition",
                isSelected && "ring-2 ring-[#b94e2a]"
              )}
            >
              <button
                type="button"
                onClick={() => {
                  setPinnedCandidate(null);
                  setMyLocation(null);
                  setDirectionRoute(null);
                  setMultiStopRoute(null);
                  setSelectedSaved(null);
                  setEditingSavedPlace(false);
                  setActiveEmbedQuery("");
                  setActiveEmbedCid("");
                  setActiveMapPlace(place);
                  setViewMode("map");
                }}
                className="flex flex-1 items-start gap-3 min-w-0 text-left cursor-pointer"
              >
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-none border-2 shadow-[2px_2px_0_#241d18]",
                    meta.badgeClass
                  )}
                >
                  <CategoryIcon category={place.category} className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-sm font-extrabold text-bamboo-950">
                    {place.name}
                  </p>
                  {place.address && (
                    <p className="truncate text-xs text-bamboo-600">
                      {place.address}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Badge className={meta.badgeClass}>{meta.label}</Badge>
                    {spent > 0 && (
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                        <Wallet className="h-3 w-3" />
                        Đã chi {formatVnd(spent)}
                      </Badge>
                    )}
                  </div>
                </div>
              </button>

              {canEdit && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSavedPlace(false);
                      setSelectedSaved(place);
                    }}
                    title="Sửa hoặc thao tác với địa điểm"
                    aria-label={`Sửa hoặc thao tác với ${place.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#f3ede0] text-[#6b442a] shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddPlaceToItinerary(place)}
                    title="Thêm hoạt động tại địa điểm này"
                    aria-label={`Thêm hoạt động tại ${place.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#b94e2a] text-white shadow-[inset_2px_2px_0_#dd724d,2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <CalendarPlus className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  const routeKey = multiStopRoute
    ? multiStopRoute.dayId ?? multiStopRoute.dayLabel ?? "custom-route"
    : "place";
  const canOptimizeRoute =
    multiStopRoute !== null && multiStopRoute.stops.length <= MAX_ROUTE_API_STOPS;

  const renderMapCanvas = () =>
    mapsApiKey && !multiStopRoute ? (
      <div className="relative h-full w-full">
        <APIProvider apiKey={mapsApiKey}>
          <GoogleMap
            defaultCenter={mapCenter}
            center={mapCenter}
            defaultZoom={14}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            onClick={(ev) => {
              const latLng = ev.detail?.latLng;
              if (latLng) {
                void handlePickCoordsOnMap(latLng.lat, latLng.lng);
              }
            }}
            className="h-full w-full"
          >
            {filteredPlaces.map((place) => (
              <Marker
                key={place.id}
                position={{ lat: place.lat, lng: place.lng }}
                title={place.name}
                onClick={() => {
                  setPinnedCandidate(null);
                  setMyLocation(null);
                  setActiveMapPlace(place);
                }}
              />
            ))}
            {pinnedCandidate && (
              <Marker
                position={{
                  lat: pinnedCandidate.lat,
                  lng: pinnedCandidate.lng,
                }}
                title={pinnedCandidate.name}
              />
            )}
            {myLocation && (
              <Marker position={myLocation} title="Vị trí hiện tại của bạn" />
            )}
          </GoogleMap>
        </APIProvider>
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locatingMe}
          title="Vị trí hiện tại của bạn"
          aria-label="Hiển thị vị trí hiện tại"
          className="absolute right-3 top-3 z-10 flex h-10 items-center gap-1.5 rounded-xl border border-bamboo-200 bg-white/95 px-3 text-xs font-extrabold text-bamboo-950 shadow-md cursor-pointer"
        >
          {locatingMe ? (
            <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          ) : (
            <LocateFixed className="h-4 w-4 text-sky-600" />
          )}
          <span className="hidden sm:inline">Vị trí của tôi</span>
        </button>

        {(pinnedCandidate || activeMapPlace) && (
          <div className="absolute inset-x-3 bottom-24 lg:bottom-3 z-10 mx-auto max-w-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#241d18] bg-[#fffdf7]/95 px-3.5 py-2.5 shadow-[3px_3px_0_#241d18] backdrop-blur-md">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <MapPin className="h-4 w-4 shrink-0 text-[#b94e2a]" />
                <div className="min-w-0 flex-1">
                  {canEdit && pinnedCandidate ? (
                    <div className="flex items-center gap-1 rounded-lg border border-bamboo-300 bg-white px-2 py-0.5 focus-within:border-[#b94e2a]">
                      <input
                        type="text"
                        value={pinnedCandidate.name}
                        onChange={(e) =>
                          setPinnedCandidate((prev) =>
                            prev ? { ...prev, name: e.target.value } : prev
                          )
                        }
                        placeholder="Nhập tên địa điểm..."
                        aria-label="Sửa tên địa điểm"
                        className="pixel-input-bare w-full min-w-0 bg-transparent text-base sm:text-xs font-extrabold text-bamboo-950 outline-none placeholder:text-bamboo-400"
                      />
                      <Pencil className="h-3 w-3 shrink-0 text-bamboo-500" />
                    </div>
                  ) : (
                    <p className="truncate text-xs font-extrabold text-bamboo-950">
                      {pinnedCandidate?.name || activeMapPlace?.name}
                    </p>
                  )}
                  <p className="truncate text-[11px] text-bamboo-600 mt-0.5">
                    {resolvingPin
                      ? "Đang nhận diện địa điểm..."
                      : pinnedCandidate?.address || activeMapPlace?.address}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleAddActivityFromMap()}
                    disabled={addingActivityFromMap || resolvingPin}
                    className="flex h-9 items-center gap-1 rounded-xl border-2 border-[#241d18] bg-[#b94e2a] px-2.5 text-xs font-bold text-white shadow-[2px_2px_0_#241d18] hover:bg-[#9e3f20] cursor-pointer disabled:opacity-60"
                  >
                    {addingActivityFromMap ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CalendarPlus className="h-3.5 w-3.5" />
                    )}
                    <span>Thêm hoạt động</span>
                  </button>
                )}
                {canEdit && pinnedCandidate && (
                  <button
                    type="button"
                    onClick={() => void handleQuickSaveCandidate(pinnedCandidate)}
                    disabled={savingPlace || resolvingPin}
                    className="flex h-9 items-center gap-1 rounded-xl bg-bamboo-800 px-3 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Lưu
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPinnedCandidate(null);
                    setActiveMapPlace(null);
                  }}
                  aria-label="Đóng"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-bamboo-500 hover:bg-bamboo-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    ) : mapEngine === "google-embed" ? (
      <GoogleMapsEmbed
        key={routeKey}
        query={embedFreeTextQuery}
        cid={displayedEmbedCid}
        googleMapsUri={displayedGoogleMapsUri}
        lat={mapCenter.lat}
        lng={mapCenter.lng}
        label={
          pinnedCandidate !== null
            ? pinnedCandidate.name
            : (myLocation ? "Vị trí hiện tại của bạn" : undefined) ||
              activeMapPlace?.name ||
              activeEmbedQuery ||
              undefined
        }
        subtitle={
          pinnedCandidate?.address ||
          activeMapPlace?.address ||
          (myLocation
            ? `${myLocation.lat.toFixed(5)}, ${myLocation.lng.toFixed(5)}`
            : undefined)
        }
        canEdit={canEdit}
        locatingMe={locatingMe}
        savingQuick={savingPlace}
        addingActivity={addingActivityFromMap}
        savedPlaces={places}
        dayRouteGroups={dayRouteGroups}
        directionRoute={directionRoute}
        multiStopRoute={multiStopRoute}
        onLocateMe={handleLocateMe}
        onSelectMultiStopDay={handleSelectMultiStopDay}
        onMoveMultiStop={handleMoveMultiStop}
        onRemoveMultiStop={handleRemoveMultiStop}
        onAddPlaceToMultiStop={handleAddPlaceToMultiStop}
        onOptimizeMultiStop={
          canOptimizeRoute ? handleOptimizeMultiStop : undefined
        }
        onApplyMultiStopToDay={() => void handleApplyMultiStopToDay()}
        onChangeMultiStopMode={(mode: GoogleDirectionMode) =>
          setMultiStopRoute((prev) => (prev ? { ...prev, mode } : prev))
        }
        onCloseMultiStop={() => setMultiStopRoute(null)}
        onChangeLabel={
          canEdit && pinnedCandidate
            ? (nextLabel) =>
                setPinnedCandidate((prev) =>
                  prev ? { ...prev, name: nextLabel } : prev
                )
            : undefined
        }
        onAddActivity={
          canEdit && (pinnedCandidate || activeMapPlace || activeEmbedQuery.trim())
            ? () => void handleAddActivityFromMap()
            : undefined
        }
        onStartDirection={
          pinnedCandidate
            ? () =>
                startInAppDirection(
                  pinnedCandidate.name,
                  `${pinnedCandidate.lat},${pinnedCandidate.lng}`
                )
            : activeMapPlace
              ? () =>
                  startInAppDirection(
                    activeMapPlace.name,
                    `${activeMapPlace.lat},${activeMapPlace.lng}`,
                    activeMapPlace.id
                  )
              : activeEmbedQuery.trim()
                ? () =>
                    startInAppDirection(
                      activeEmbedQuery.trim(),
                      activeEmbedQuery.trim()
                    )
                : undefined
        }
        onChangeDirectionMode={(mode: GoogleDirectionMode) =>
          setDirectionRoute((prev) => (prev ? { ...prev, mode } : prev))
        }
        onSelectDirectionOrigin={(originValue, originLabel) =>
          setDirectionRoute((prev) =>
            prev ? { ...prev, originValue, originLabel } : prev
          )
        }
        onUseMyLocationAsOrigin={handleUseMyLocationAsOrigin}
        onSwapDirection={() =>
          setDirectionRoute((prev) =>
            prev
              ? {
                  ...prev,
                  originLabel: prev.destinationLabel,
                  originValue: prev.destinationValue,
                  destinationLabel: prev.originLabel,
                  destinationValue: prev.originValue,
                }
              : prev
          )
        }
        onCloseDirection={() => setDirectionRoute(null)}
        onQuickSave={
          pinnedCandidate
            ? () => void handleQuickSaveCandidate(pinnedCandidate)
            : activeEmbedQuery.trim()
              ? () => handleOpenQuickSave(activeEmbedQuery.trim())
              : undefined
        }
        onDismissCard={
          pinnedCandidate
            ? () => {
                setPinnedCandidate(null);
                setActiveEmbedCid("");
              }
            : activeEmbedQuery.trim()
              ? () => {
                  setActiveEmbedQuery("");
                  setActiveEmbedCid("");
                }
              : activeMapPlace
                ? () => {
                    setActiveMapPlace(null);
                    setActiveEmbedCid("");
                  }
                : undefined
        }
        onSwitchToInteractive={() => {
          setActiveEmbedQuery("");
          setMapEngine("interactive");
          writeStoredChoice("td_map_engine", "interactive");
        }}
      />
    ) : (
      <InteractivePinMap
        center={mapCenter}
        places={filteredPlaces}
        activeMapPlace={activeMapPlace}
        pinnedCandidate={pinnedCandidate}
        myLocation={myLocation}
        resolvingPin={resolvingPin}
        canEdit={canEdit}
        locatingMe={locatingMe}
        savingQuick={savingPlace}
        addingActivity={addingActivityFromMap}
        dayRouteGroups={dayRouteGroups}
        directionRoute={directionRoute}
        multiStopRoute={multiStopRoute}
        onPickCoords={(lat, lng) => void handlePickCoordsOnMap(lat, lng)}
        onSelectSavedPlace={(place) => {
          setPinnedCandidate(null);
          setMyLocation(null);
          setActiveEmbedQuery("");
          setActiveEmbedCid("");
          setDirectionRoute(null);
          setActiveMapPlace(place);
        }}
        onLocateMe={handleLocateMe}
        onChangeLabel={
          canEdit && pinnedCandidate
            ? (nextLabel) =>
                setPinnedCandidate((prev) =>
                  prev ? { ...prev, name: nextLabel } : prev
                )
            : undefined
        }
        onAddActivity={
          canEdit && (pinnedCandidate || activeMapPlace)
            ? () => void handleAddActivityFromMap()
            : undefined
        }
        onStartDirection={
          pinnedCandidate
            ? () =>
                startInAppDirection(
                  pinnedCandidate.name,
                  `${pinnedCandidate.lat},${pinnedCandidate.lng}`
                )
            : activeMapPlace
              ? () =>
                  startInAppDirection(
                    activeMapPlace.name,
                    `${activeMapPlace.lat},${activeMapPlace.lng}`,
                    activeMapPlace.id
                  )
              : undefined
        }
        onChangeDirectionMode={(mode: GoogleDirectionMode) =>
          setDirectionRoute((prev) => (prev ? { ...prev, mode } : prev))
        }
        onSelectDirectionOrigin={(originValue, originLabel) =>
          setDirectionRoute((prev) =>
            prev ? { ...prev, originValue, originLabel } : prev
          )
        }
        onUseMyLocationAsOrigin={handleUseMyLocationAsOrigin}
        onSwapDirection={() =>
          setDirectionRoute((prev) =>
            prev
              ? {
                  ...prev,
                  originLabel: prev.destinationLabel,
                  originValue: prev.destinationValue,
                  destinationLabel: prev.originLabel,
                  destinationValue: prev.originValue,
                }
              : prev
          )
        }
        onCloseDirection={() => setDirectionRoute(null)}
        onSelectMultiStopDay={handleSelectMultiStopDay}
        onMoveMultiStop={handleMoveMultiStop}
        onRemoveMultiStop={handleRemoveMultiStop}
        onAddPlaceToMultiStop={handleAddPlaceToMultiStop}
        onOptimizeMultiStop={
          canOptimizeRoute ? handleOptimizeMultiStop : undefined
        }
        onApplyMultiStopToDay={() => void handleApplyMultiStopToDay()}
        onChangeMultiStopMode={(mode: GoogleDirectionMode) =>
          setMultiStopRoute((prev) => (prev ? { ...prev, mode } : prev))
        }
        onCloseMultiStop={() => setMultiStopRoute(null)}
        onQuickSave={
          pinnedCandidate
            ? () => void handleQuickSaveCandidate(pinnedCandidate)
            : undefined
        }
        onDismissCard={
          pinnedCandidate
            ? () => setPinnedCandidate(null)
            : activeMapPlace
              ? () => setActiveMapPlace(null)
              : undefined
        }
        onSwitchToGoogleEmbed={() => {
          setMapEngine("google-embed");
          writeStoredChoice("td_map_engine", "google-embed");
        }}
      />
    );

  const searchAndFiltersBar = (showMobileToggle: boolean, floating = false) => (
    <div
      className={cn(
        "z-30 space-y-2",
        floating
          ? "pointer-events-none absolute inset-x-3 top-3"
          : "bg-white px-3.5 pt-3 pb-2.5 border-b border-bamboo-200/80"
      )}
    >
      <form
        onSubmit={handleSearch}
        className={cn(
          "relative flex items-center gap-2",
          floating && "pointer-events-auto max-w-md"
        )}
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-bamboo-600" />
          <input
            type="text"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm địa điểm hoặc dán link Google Maps..."
            className={cn(
              "h-11 w-full rounded-none border-2 border-[#241d18] bg-[#fffdf7] pl-10 pr-9 text-sm font-semibold text-bamboo-950 placeholder:text-bamboo-500 outline-none transition focus:border-[#b94e2a]",
              floating
                ? "shadow-[inset_2px_2px_0_#e4dac6,3px_3px_0_#241d18]"
                : "shadow-[inset_2px_2px_0_#e4dac6]"
            )}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                resolveLinkReqIdRef.current += 1;
                setSearching(false);
                setQuery("");
                setActiveEmbedQuery("");
                setActiveEmbedCid("");
                setPinnedCandidate(null);
                setSearchResults([]);
                setShowResultsDropdown(false);
              }}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-bamboo-600 hover:bg-bamboo-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <Button
          type="submit"
          size="icon"
          disabled={searching}
          aria-label="Tìm"
          className={cn(floating && "shadow-[3px_3px_0_#241d18]")}
        >
          {searching ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin" />
          ) : (
            <Search className="h-4.5 w-4.5" />
          )}
        </Button>

        {showMobileToggle && (
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "map" ? "list" : "map")}
            aria-label="Chuyển chế độ xem"
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#241d18] active:translate-y-[1px] transition cursor-pointer",
              variant === "full" && "lg:hidden"
            )}
          >
            {viewMode === "map" ? (
              <List className="h-4.5 w-4.5" />
            ) : (
              <MapIcon className="h-4.5 w-4.5" />
            )}
          </button>
        )}
      </form>

      {showResultsDropdown && query.trim().length >= 2 && (
        <div
          className={cn(
            "pixel-panel max-h-72 overflow-y-auto divide-y-2 divide-dashed divide-bamboo-200",
            floating && "pointer-events-auto max-w-md"
          )}
        >
          {searchResults.map((item) => {
            const isSaved = Boolean(findMatchingSavedPlace(places, item));
            return (
              <button
                key={item.googlePlaceId}
                type="button"
                onClick={() => handleSelectCandidate(item)}
                className="flex w-full items-start gap-3 px-3.5 py-3 text-left hover:bg-bamboo-50 active:bg-bamboo-100 transition cursor-pointer"
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
                    CATEGORY_META[item.category].badgeClass
                  )}
                >
                  <CategoryIcon category={item.category} className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="truncate text-sm font-bold text-bamboo-950">
                        {item.name}
                      </p>
                      {isSaved && (
                        <BookmarkCheck className="h-4 w-4 shrink-0 text-bamboo-800" />
                      )}
                    </div>
                    {typeof item.distanceKm === "number" && (
                      <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold tabular-nums text-bamboo-800">
                        {item.distanceKm < 1
                          ? `${Math.round(item.distanceKm * 1000)}m`
                          : `${item.distanceKm} km`}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-bamboo-600">
                    {item.address}
                  </p>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              const trimmed = query.trim();
              setActiveEmbedQuery(trimmed);
              setActiveMapPlace(null);
              setPinnedCandidate(null);
              setMapEngine("google-embed");
              setViewMode("map");
              setShowResultsDropdown(false);
            }}
            className="flex w-full items-center gap-2.5 bg-bamboo-50/80 px-3.5 py-3 text-left hover:bg-bamboo-100 transition cursor-pointer"
          >
            <Search className="h-4 w-4 shrink-0 text-bamboo-800" />
            <span className="truncate text-xs font-bold text-bamboo-950">
              Tìm trực tiếp &ldquo;{query.trim()}&rdquo; trên Google Maps
            </span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={cn(
        "relative flex flex-col",
        variant === "split-pane"
          ? "h-full"
          : "h-[calc(100dvh-56px)] lg:h-[calc(100dvh-64px)]"
      )}
    >
      {variant === "full" ? (
        <div className="flex h-full flex-col lg:grid lg:grid-cols-12">
          <div className="flex flex-col lg:col-span-4 xl:col-span-4 lg:h-full lg:border-r lg:border-bamboo-200/80 lg:bg-bamboo-50 lg:overflow-hidden">
            {searchAndFiltersBar(true, false)}
            <div className="hidden lg:block flex-1 overflow-y-auto">
              <div className="px-4 pt-3.5 pb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-bamboo-500">
                  Kho địa điểm đã lưu ({filteredPlaces.length})
                </span>
              </div>
              {renderSavedPlacesList(true)}
            </div>
          </div>

          <div className="relative flex-1 overflow-hidden lg:col-span-8 xl:col-span-8 lg:h-full">
            <div className={cn("h-full w-full", viewMode === "list" && "hidden lg:block")}>
              {renderMapCanvas()}
            </div>
            {viewMode === "list" && (
              <div className="h-full overflow-y-auto pb-24 lg:hidden">
                {renderSavedPlacesList(false)}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Split-pane trên Desktop: Search Pill & Filter nổi trực tiếp trên bản đồ kiểu Apple Maps / Airbnb */
        <div className="relative h-full w-full overflow-hidden">
          {searchAndFiltersBar(true, viewMode === "map")}
          {viewMode === "map" ? (
            renderMapCanvas()
          ) : (
            <div className="h-full overflow-y-auto">
              {renderSavedPlacesList(true)}
            </div>
          )}
        </div>
      )}

      {/* Bottom Sheet / Modal: Chi tiết địa điểm đã lưu */}
      <BottomSheet
        open={Boolean(selectedSaved)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSaved(null);
            setEditingSavedPlace(false);
          }
        }}
        title={selectedSaved?.name}
        description={selectedSaved?.address ?? undefined}
      >
        {selectedSaved && (
          <div className="space-y-4">
            {editingSavedPlace ? (
              <form onSubmit={handleUpdateSavedPlace} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-bamboo-600">
                    Tên địa điểm *
                  </label>
                  <input
                    type="text"
                    required
                    value={editSavedName}
                    onChange={(e) => setEditSavedName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm text-bamboo-950"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-bamboo-600">
                    Địa chỉ
                  </label>
                  <input
                    type="text"
                    value={editSavedAddress}
                    onChange={(e) => setEditSavedAddress(e.target.value)}
                    placeholder="VD: 8 Yên Thế, Phường 10, Đà Lạt"
                    className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm text-bamboo-950"
                  />
                </div>
                <div>
                  <label htmlFor="edit-saved-maps-link" className="text-xs font-semibold text-bamboo-600">
                    Link Google Maps
                  </label>
                  <input
                    id="edit-saved-maps-link"
                    type="text"
                    inputMode="url"
                    value={editSavedMapsLink}
                    onChange={(e) => {
                      savedPlaceResolveRef.current?.abort();
                      setReResolvingSaved(false);
                      setEditSavedMapsLink(e.target.value);
                    }}
                    placeholder="Dán link Google Maps"
                    className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm text-bamboo-950"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-bamboo-600">
                      Vĩ độ (Lat)
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editSavedLat}
                      onChange={(e) => setEditSavedLat(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-bamboo-600">
                      Kinh độ (Lng)
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={editSavedLng}
                      onChange={(e) => setEditSavedLng(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
                {editSavedMapsLink.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={reResolvingSaved || updatingSavedPlace}
                    onClick={() => void handleReResolveSavedPlace()}
                  >
                    {reResolvingSaved ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <MapPin className="h-4 w-4 text-[#b94e2a]" />
                    )}
                    Tự động cập nhật lại tọa độ từ link Google Maps
                  </Button>
                )}
                <div>
                  <label className="text-xs font-semibold text-bamboo-600">
                    Loại
                  </label>
                  <div className="mt-1">
                    <PixelSelect
                      ariaLabel="Loại địa điểm"
                      value={editSavedCategory}
                      onValueChange={(val) =>
                        setEditSavedCategory(val as PlaceCategory)
                      }
                      options={(
                        [
                          "food",
                          "coffee",
                          "photo",
                          "hotel",
                          "travel",
                          "shop",
                          "night",
                          "other",
                        ] as PlaceCategory[]
                      ).map((cat) => ({
                        value: cat,
                        label: CATEGORY_META[cat].label,
                      }))}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-bamboo-600">
                    Ghi chú
                  </label>
                  <input
                    type="text"
                    value={editSavedNote}
                    onChange={(e) => setEditSavedNote(e.target.value)}
                    placeholder="VD: Quán mở từ 7h sáng..."
                    className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm text-bamboo-950"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setEditingSavedPlace(false)}
                  >
                    Hủy
                  </Button>
                  <Button type="submit" disabled={updatingSavedPlace || reResolvingSaved}>
                    {updatingSavedPlace ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Lưu thay đổi"
                    )}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={CATEGORY_META[selectedSaved.category].badgeClass}>
                      <CategoryIcon category={selectedSaved.category} className="h-3 w-3 shrink-0" />
                      {CATEGORY_META[selectedSaved.category].label}
                    </Badge>
                    <Badge className="bg-sand-soft text-[#3a5544] border-[#d3e2d7]">
                      <Wallet className="h-3 w-3" />
                      Tổng chi tại đây:{" "}
                      {formatVnd(expenseByPlaceId.get(selectedSaved.id) ?? 0)}
                    </Badge>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditSavedName(selectedSaved.name);
                        setEditSavedAddress(selectedSaved.address ?? "");
                        setEditSavedMapsLink(selectedSaved.google_maps_uri ?? "");
                        setReResolvingSaved(false);
                        setEditSavedLat(String(selectedSaved.lat));
                        setEditSavedLng(String(selectedSaved.lng));
                        setEditSavedCategory(selectedSaved.category);
                        setEditSavedNote(selectedSaved.note ?? "");
                        setEditingSavedPlace(true);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-bamboo-300 bg-bamboo-100/80 px-2.5 text-xs font-bold text-bamboo-950 hover:bg-bamboo-200/70 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa
                    </button>
                  )}
                </div>

                {selectedSaved.note && (
                  <p className="rounded-2xl bg-bamboo-100/70 p-3 text-sm text-bamboo-950">
                    {selectedSaved.note}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {canEdit && (
                    <>
                      <Button
                        onClick={() => {
                          const p = selectedSaved;
                          setSelectedSaved(null);
                          onAddPlaceToItinerary(p);
                        }}
                      >
                        <CalendarPlus className="h-4 w-4" />
                        Thêm vào lịch
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          const p = selectedSaved;
                          setSelectedSaved(null);
                          onAddExpenseForPlace(p);
                        }}
                      >
                        <Wallet className="h-4 w-4" />
                        Ghi chi phí
                      </Button>
                    </>
                  )}
                  <Button
                    variant="outline"
                    className="col-span-2"
                    onClick={() => {
                      const p = selectedSaved;
                      startInAppDirection(p.name, `${p.lat},${p.lng}`, p.id);
                    }}
                  >
                    <Navigation className="h-4 w-4 text-sky-600" />
                    Chỉ đường ngay trên bản đồ
                  </Button>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      className="col-span-2 text-red-600 hover:bg-red-50"
                      onClick={() => setConfirmDeletePlace(selectedSaved)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Xóa khỏi địa điểm đã lưu
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet / Modal lưu địa điểm từ Google Maps */}
      <BottomSheet
        open={openManual}
        onOpenChange={setOpenManual}
        title="Lưu địa điểm Google Maps"
        description="Dán link Google Maps để tự tách tọa độ, hoặc nhập tên địa điểm để lưu nhanh."
      >
        <form onSubmit={handleSaveManual} className="space-y-3.5">
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Tên địa điểm *
            </label>
            <input
              type="text"
              required
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="VD: Lẩu Gà Lá É Tao Ngộ"
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Địa chỉ / Từ khóa Google Maps
            </label>
            <input
              type="text"
              value={manualAddress}
              onChange={(e) => setManualAddress(e.target.value)}
              placeholder="VD: Đường 3/4, Phường 3, Đà Lạt"
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600 flex items-center gap-1.5">
              <span>Link Google Maps (hỗ trợ cả ?cid=..., maps.app.goo.gl/...)</span>
              {resolvingManualLink && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-bamboo-800" />
              )}
            </label>
            <input
              type="text"
              value={manualMapsLink}
              onChange={(e) => void handleMapsLinkChange(e.target.value)}
              placeholder="Dán link google.com/maps?cid=..., maps.app.goo.gl/... hoặc 11.94, 108.44"
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Vĩ độ (Lat)
              </label>
              <input
                type="number"
                step="any"
                required
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Kinh độ (Lng)
              </label>
              <input
                type="number"
                step="any"
                required
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">Loại</label>
            <div className="mt-1">
              <PixelSelect
                ariaLabel="Loại địa điểm"
                value={manualCategory}
                onValueChange={(val) => setManualCategory(val as PlaceCategory)}
                options={(
                  [
                    "food",
                    "coffee",
                    "photo",
                    "hotel",
                    "travel",
                    "shop",
                    "night",
                    "other",
                  ] as PlaceCategory[]
                ).map((cat) => ({
                  value: cat,
                  label: CATEGORY_META[cat].label,
                }))}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Ghi chú nhóm
            </label>
            <input
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="VD: Quán mở từ 7h sáng, nên đi sớm..."
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={savingPlace}>
            {savingPlace ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Lưu địa điểm"
            )}
          </Button>
        </form>
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(confirmDeletePlace)}
        onOpenChange={(open) => !open && setConfirmDeletePlace(null)}
        title="Xác nhận xóa địa điểm?"
        description={
          confirmDeletePlace
            ? `Xóa "${confirmDeletePlace.name}" khỏi danh sách địa điểm đã lưu?\nCác hoạt động đang gắn địa điểm này sẽ không bị xóa nhưng sẽ gỡ liên kết bản đồ.`
            : ""
        }
        confirmLabel="Xóa địa điểm"
        onConfirm={async () => {
          if (confirmDeletePlace) {
            await handleDeletePlace(confirmDeletePlace.id);
          }
        }}
      />
    </div>
  );
}

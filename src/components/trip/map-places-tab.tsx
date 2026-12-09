"use client";

import { useEffect, useMemo, useState } from "react";
import { APIProvider, Map as GoogleMap, Marker } from "@vis.gl/react-google-maps";
import { toast } from "sonner";
import {
  BookmarkCheck,
  CalendarPlus,
  List,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  Navigation,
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
  parseCoordsFromGoogleMapsInput,
  type GoogleDirectionMode,
} from "@/lib/google-maps-url";
import {
  GoogleMapsEmbed,
  type InAppDirectionRoute,
} from "@/components/trip/google-maps-embed";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/ui/app-icons";

const DEFAULT_CENTER = { lat: 11.9404, lng: 108.4583 }; // Đà Lạt mặc định

const FILTER_CATEGORIES: Array<{ key: "all" | PlaceCategory; label: string }> = [
  { key: "all", label: "Tất cả" },
  { key: "food", label: "Ăn uống" },
  { key: "coffee", label: "Cà phê" },
  { key: "photo", label: "Check-in" },
  { key: "hotel", label: "Lưu trú" },
  { key: "travel", label: "Di chuyển" },
  { key: "shop", label: "Mua sắm" },
  { key: "night", label: "Buổi tối" },
];

interface MapPlacesTabProps {
  tripId: string;
  canEdit: boolean;
  places: SavedPlace[];
  expenses: Expense[];
  focusPlaceId: string | null;
  directionTargetPlaceId?: string | null;
  onDirectionHandled?: () => void;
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
  focusPlaceId,
  directionTargetPlaceId,
  onDirectionHandled,
  variant = "full",
  onPlacesChange,
  onAddPlaceToItinerary,
  onAddExpenseForPlace,
}: MapPlacesTabProps) {
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [categoryFilter, setCategoryFilter] = useState<"all" | PlaceCategory>("all");

  // Search Google Maps state
  const [query, setQuery] = useState("");
  const [activeEmbedQuery, setActiveEmbedQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GooglePlaceCandidate[]>([]);
  const [showResultsDropdown, setShowResultsDropdown] = useState(false);

  // Tự động gợi ý địa điểm khi người dùng đang gõ (debounce 300ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setShowResultsDropdown(false);
      setSearching(false);
      return;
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
  const [activeMapPlace, setActiveMapPlace] = useState<SavedPlace | null>(null);
  const [pinnedCandidate, setPinnedCandidate] =
    useState<GooglePlaceCandidate | null>(null);
  const [myLocation, setMyLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [directionRoute, setDirectionRoute] =
    useState<InAppDirectionRoute | null>(null);
  const [locatingMe, setLocatingMe] = useState(false);
  const [savingPlace, setSavingPlace] = useState(false);

  // Save place form (dùng khi lưu từ thanh tìm kiếm Google Maps hoặc dán link Google Maps)
  const [openManual, setOpenManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [manualMapsLink, setManualMapsLink] = useState("");
  const [manualLat, setManualLat] = useState(String(DEFAULT_CENTER.lat));
  const [manualLng, setManualLng] = useState(String(DEFAULT_CENTER.lng));
  const [manualCategory, setManualCategory] = useState<PlaceCategory>("food");
  const [manualNote, setManualNote] = useState("");

  // Đồng bộ khi người dùng bấm vào địa điểm từ cột Lịch trình
  useEffect(() => {
    if (!focusPlaceId) return;
    const found = places.find((p) => p.id === focusPlaceId);
    if (found) {
      setPinnedCandidate(null);
      setMyLocation(null);
      setDirectionRoute(null);
      setActiveEmbedQuery("");
      setActiveMapPlace(found);
      setSelectedSaved(found);
    }
  }, [focusPlaceId, places]);

  // Mở chỉ đường trực tiếp khi người dùng bấm "Chỉ đường" từ tab Lịch trình
  useEffect(() => {
    if (!directionTargetPlaceId) return;
    const target = places.find((p) => p.id === directionTargetPlaceId);
    if (target) {
      startInAppDirection(target.name, `${target.lat},${target.lng}`, target.id);
      onDirectionHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directionTargetPlaceId, places]);

  const filteredPlaces = useMemo(() => {
    if (categoryFilter === "all") return places;
    return places.filter((p) => p.category === categoryFilter);
  }, [places, categoryFilter]);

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
    const focused = focusPlaceId
      ? places.find((p) => p.id === focusPlaceId)
      : null;
    if (focused) {
      return { lat: focused.lat, lng: focused.lng };
    }
    if (places.length > 0) {
      return { lat: places[0].lat, lng: places[0].lng };
    }
    return DEFAULT_CENTER;
  }, [
    focusPlaceId,
    places,
    pinnedCandidate,
    myLocation,
    selectedSaved,
    activeMapPlace,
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

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      toast.error("Nhập ít nhất 2 ký tự để tìm trên Google Maps");
      return;
    }

    // Nhảy bản đồ Google Maps nhúng thẳng tới từ khóa người dùng vừa gõ!
    setActiveEmbedQuery(trimmed);
    setActiveMapPlace(null);
    setPinnedCandidate(null);
    setMyLocation(null);
    setViewMode("map");
    setShowResultsDropdown(false);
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

  function startInAppDirection(
    destinationLabel: string,
    destinationValue: string,
    excludePlaceId?: string
  ) {
    setSelectedSaved(null);
    setViewMode("map");

    // Ưu tiên điểm xuất phát: GPS đã lấy -> địa điểm đã lưu khác -> tâm mặc định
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

    // Hiển thị tuyến đường ngay lập tức (không chờ GPS bị chậm), đồng thời tự cập nhật GPS nếu người dùng cho phép
    setDirectionRoute({
      originLabel: initialOriginLabel,
      originValue: initialOriginValue,
      destinationLabel,
      destinationValue,
      mode: "d",
    });

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          };
          setMyLocation(coords);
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
          // Giữ điểm xuất phát fallback nếu chưa bật GPS
        },
        { enableHighAccuracy: true, timeout: 6_000, maximumAge: 60_000 }
      );
    }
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
    setMyLocation(null);
    setDirectionRoute(null);
    const already = places.find(
      (p) => p.google_place_id && p.google_place_id === candidate.googlePlaceId
    );
    if (already) {
      setPinnedCandidate(null);
      setActiveMapPlace(already);
      setViewMode("map");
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
    setManualLat(String(mapCenter.lat));
    setManualLng(String(mapCenter.lng));
    setManualCategory("food");
    setManualNote("");
    setOpenManual(true);
  }

  function handleMapsLinkChange(url: string) {
    setManualMapsLink(url);
    const parsed = parseCoordsFromGoogleMapsInput(url);
    if (parsed) {
      setManualLat(String(parsed.lat));
      setManualLng(String(parsed.lng));
      toast.success("Đã tự động lấy tọa độ từ link Google Maps!");
    }
  }

  async function handleQuickSaveCandidate(candidate: GooglePlaceCandidate) {
    try {
      setSavingPlace(true);
      const res = await fetch(`/api/trips/${tripId}/places`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          google_place_id: candidate.googlePlaceId,
          name: candidate.name,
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
          : `Đã lưu "${candidate.name}" vào chuyến đi!`
      );
      setPinnedCandidate(null);
      setActiveMapPlace(data.place);
      await onPlacesChange();
    } catch {
      toast.error("Lỗi khi lưu địa điểm");
    } finally {
      setSavingPlace(false);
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
          name: manualName.trim(),
          address: manualAddress.trim() || null,
          lat: latNum,
          lng: lngNum,
          google_maps_uri: manualMapsLink.trim() || null,
          category: manualCategory,
          note: manualNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể lưu địa điểm");
        return;
      }
      toast.success("Đã lưu địa điểm vào Project!");
      setOpenManual(false);
      setActiveEmbedQuery("");
      setActiveMapPlace(data.place);
      await onPlacesChange();
    } finally {
      setSavingPlace(false);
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
                "flex w-full items-start gap-3 rounded-2xl border bg-white p-3.5 text-left shadow-xs hover:border-bamboo-400 transition",
                isSelected
                  ? "border-bamboo-700 ring-2 ring-bamboo-400/40"
                  : "border-bamboo-200/80"
              )}
            >
              <button
                type="button"
                onClick={() => {
                  setPinnedCandidate(null);
                  setMyLocation(null);
                  setActiveEmbedQuery("");
                  setActiveMapPlace(place);
                  setSelectedSaved(place);
                }}
                className="flex flex-1 items-start gap-3 min-w-0 text-left cursor-pointer"
              >
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border",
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
            </div>
          );
        })
      )}
    </div>
  );

  const renderMapCanvas = () =>
    mapsApiKey ? (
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
                  setSelectedSaved(place);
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
      </div>
    ) : (
      <GoogleMapsEmbed
        query={embedFreeTextQuery}
        lat={mapCenter.lat}
        lng={mapCenter.lng}
        label={
          pinnedCandidate?.name ||
          (myLocation ? "Vị trí hiện tại của bạn" : undefined) ||
          activeMapPlace?.name ||
          activeEmbedQuery ||
          "Google Maps"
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
        savedPlaces={places}
        directionRoute={directionRoute}
        onLocateMe={handleLocateMe}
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
            ? () => setPinnedCandidate(null)
            : activeEmbedQuery.trim()
              ? () => setActiveEmbedQuery("")
              : activeMapPlace
                ? () => setActiveMapPlace(null)
                : undefined
        }
      />
    );

  const searchAndFiltersBar = (showMobileToggle: boolean, floating = false) => (
    <div
      className={cn(
        "z-20 space-y-2",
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
            placeholder="Tìm địa điểm trên Google Maps..."
            className={cn(
              "h-11 w-full bg-white/95 pl-10 pr-9 text-sm text-bamboo-950 placeholder:text-bamboo-500 outline-none transition focus:border-bamboo-800 focus:ring-2 focus:ring-bamboo-800/15",
              floating
                ? "rounded-full border border-bamboo-200/90 shadow-[var(--shadow-float)] backdrop-blur-xl"
                : "rounded-xl border border-bamboo-200 shadow-xs"
            )}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveEmbedQuery("");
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
          className={cn(floating && "rounded-full shadow-[var(--shadow-float)]")}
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
              "flex h-11 w-11 shrink-0 items-center justify-center border border-bamboo-200 bg-white/95 text-bamboo-950 active:scale-95 transition cursor-pointer",
              floating ? "rounded-full shadow-[var(--shadow-float)] backdrop-blur-xl" : "rounded-xl",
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
            "max-h-72 overflow-y-auto rounded-2xl border border-bamboo-200 bg-white/98 shadow-[var(--shadow-float)] backdrop-blur-xl divide-y divide-bamboo-100",
            floating && "pointer-events-auto max-w-md"
          )}
        >
          {searchResults.map((item) => {
            const isSaved = places.some(
              (p) => p.google_place_id === item.googlePlaceId
            );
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

      <div
        className={cn(
          "flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5",
          floating && "pointer-events-auto pr-28 sm:pr-56"
        )}
      >
        {FILTER_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategoryFilter(cat.key)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
              categoryFilter === cat.key
                ? "bg-bamboo-800 text-white shadow-xs"
                : "bg-white/95 text-bamboo-600 border border-bamboo-200 hover:bg-bamboo-50 hover:text-bamboo-950 shadow-xs backdrop-blur-md"
            )}
          >
            {cat.key !== "all" && (
              <CategoryIcon category={cat.key} className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{cat.label}</span>
          </button>
        ))}
        {canEdit && (
          <button
            type="button"
            onClick={() => handleOpenQuickSave(activeEmbedQuery || "")}
            className="shrink-0 rounded-full border border-bamboo-800/25 bg-brand-soft/95 px-3 py-1.5 text-xs font-semibold text-bamboo-800 hover:bg-brand-soft shadow-xs backdrop-blur-md cursor-pointer"
          >
            + Lưu
          </button>
        )}
      </div>

      {/* Thanh chọn nhanh địa điểm đã lưu khi đang ở chế độ bản đồ nhúng */}
      {!floating && filteredPlaces.length > 0 && viewMode === "map" && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 lg:hidden">
          {filteredPlaces.slice(0, 12).map((p) => {
            const active = !activeEmbedQuery && activeMapPlace?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActiveEmbedQuery("");
                  setPinnedCandidate(null);
                  setMyLocation(null);
                  setDirectionRoute(null);
                  setActiveMapPlace(p);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer border",
                  active
                    ? "bg-bamboo-800 text-white border-bamboo-800"
                    : "bg-white text-bamboo-600 border-bamboo-200 hover:bg-bamboo-100 hover:text-bamboo-950"
                )}
              >
                <CategoryIcon category={p.category} className="h-3 w-3 shrink-0" />
                <span>{p.name}</span>
              </button>
            );
          })}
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
        onOpenChange={(open) => !open && setSelectedSaved(null)}
        title={selectedSaved?.name}
        description={selectedSaved?.address ?? undefined}
      >
        {selectedSaved && (
          <div className="space-y-4">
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
                  onClick={() => handleDeletePlace(selectedSaved.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  Xóa khỏi địa điểm đã lưu
                </Button>
              )}
            </div>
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
            <label className="text-xs font-semibold text-bamboo-600">
              Link Google Maps (tùy chọn — tự lấy tọa độ)
            </label>
            <input
              type="text"
              value={manualMapsLink}
              onChange={(e) => handleMapsLinkChange(e.target.value)}
              placeholder="Dán link https://www.google.com/maps/place/... hoặc 11.94, 108.44"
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
            <select
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value as PlaceCategory)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3 py-3 text-sm"
            >
              {(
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
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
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
    </div>
  );
}

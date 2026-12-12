export type GoogleMapLayer = "m" | "k"; // m = Bản đồ đường phố, k = Vệ tinh
export type GoogleDirectionMode = "d" | "w" | "r"; // d = Xe, w = Đi bộ, r = Công cộng

/**
 * Chuẩn hóa chuỗi người dùng dán (tự thêm https:// nếu thiếu giao thức).
 */
export function normalizeGoogleMapsUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase();
    const isGoogleMapsHost =
      host === "maps.app.goo.gl" ||
      (host === "goo.gl" && u.pathname.startsWith("/maps")) ||
      host === "maps.google.com" ||
      host === "maps.google.com.vn" ||
      ((host === "google.com" ||
        host === "www.google.com" ||
        host === "google.com.vn" ||
        host === "www.google.com.vn") &&
        (u.pathname.startsWith("/maps") || u.searchParams.has("cid")));
    return isGoogleMapsHost ? u.toString() : null;
  } catch {
    return null;
  }
}

export function isGoogleMapsUrl(input: string): boolean {
  return normalizeGoogleMapsUrl(input) !== null;
}

const COORD_PAIR_ONLY_RE = /^-?\d{1,2}(?:\.\d+)?,\s*-?\d{1,3}(?:\.\d+)?$/;

export function extractGoogleMapsCid(input: string): string | null {
  const normalized = normalizeGoogleMapsUrl(input);
  if (!normalized) return null;
  try {
    const u = new URL(normalized);
    const cid = u.searchParams.get("cid");
    if (cid && /^\d{5,30}$/.test(cid)) return cid;
  } catch {
    // ignore
  }
  const match = normalized.match(/[?&]cid=(\d{5,30})/);
  if (match) return match[1];

  // Trích xuất CID từ Feature ID (!1s0x<cell>:0x<cid_hex> hoặc ftid=0x<cell>:0x<cid_hex>)
  // trong các đường dẫn /maps/place/.../data=...
  const ftidMatch = normalized.match(
    /(?:!1s|ftid=)0x[0-9a-f]+(?::|%3A)0x([0-9a-f]{4,16})(?![0-9a-f])/i
  );
  if (ftidMatch?.[1]) {
    try {
      const decimal = BigInt(`0x${ftidMatch[1]}`).toString(10);
      if (/^\d{5,30}$/.test(decimal)) {
        return decimal;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Kiểm tra xem link Google Maps có phải chỉ là link tọa độ thuần (`?query=lat,lng`)
 * thay vì link địa điểm thật (`/maps/place/...`, `?cid=...`, `maps.app.goo.gl/...`).
 */
export function isCoordinateOnlyGoogleMapsUrl(input: string): boolean {
  const normalized = normalizeGoogleMapsUrl(input);
  if (!normalized) return false;
  if (extractGoogleMapsCid(normalized)) return false;
  try {
    const u = new URL(normalized);
    if (u.searchParams.get("query_place_id")) return false;
    const path = u.pathname;
    if (path.startsWith("/maps/search")) {
      const q = (
        u.searchParams.get("query") ??
        u.searchParams.get("q") ??
        ""
      ).trim();
      return !q || COORD_PAIR_ONLY_RE.test(q);
    }
    if (path === "/maps" || path === "/maps/") {
      const q = (
        u.searchParams.get("q") ??
        u.searchParams.get("query") ??
        ""
      ).trim();
      return Boolean(q) && COORD_PAIR_ONLY_RE.test(q);
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Tạo link "Mở Maps" ưu tiên giữ nguyên link địa điểm Google Maps đã lưu
 * (`/maps/place/...`, `?cid=...`, `maps.app.goo.gl/...`) thay vì hạ cấp về tọa độ thuần.
 */
export function buildGoogleMapsExternalUrl(options: {
  googleMapsUri?: string | null;
  cid?: string | null;
  query?: string | null;
  lat?: number;
  lng?: number;
}): string {
  const { googleMapsUri, cid, query, lat, lng } = options;

  const normalizedUri = googleMapsUri
    ? normalizeGoogleMapsUrl(googleMapsUri)
    : null;
  if (normalizedUri && !isCoordinateOnlyGoogleMapsUrl(normalizedUri)) {
    return normalizedUri;
  }

  const effectiveCid =
    cid?.trim() || (normalizedUri ? extractGoogleMapsCid(normalizedUri) : null);
  if (effectiveCid && /^\d{5,30}$/.test(effectiveCid)) {
    return `https://www.google.com/maps?cid=${encodeURIComponent(effectiveCid)}`;
  }

  if (query && query.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`;
  }

  if (typeof lat === "number" && typeof lng === "number") {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }

  return "https://www.google.com/maps";
}

export function extractPlaceNameFromGoogleMapsUrl(input: string): string | null {
  const normalized = normalizeGoogleMapsUrl(input);
  if (!normalized) return null;
  try {
    const u = new URL(normalized);
    const match = u.pathname.match(/\/maps\/place\/([^/]+)/);
    if (match?.[1]) {
      const decoded = decodeURIComponent(match[1].replace(/\+/g, " ")).trim();
      if (decoded && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(decoded)) {
        return decoded;
      }
    }
    const q = u.searchParams.get("q");
    if (q && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q.trim())) {
      return q.trim();
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Tạo URL nhúng chỉ đường Google Maps trực tiếp ngay trong iframe (không cần API key).
 */
export function buildGoogleMapsDirectionsEmbedUrl(options: {
  origin: string;
  destination: string;
  mode?: GoogleDirectionMode;
  layer?: GoogleMapLayer;
  center?: { lat: number; lng: number; zoom?: number };
}): string {
  const { origin, destination, mode = "d", layer = "m", center } = options;
  const params = new URLSearchParams({
    saddr: origin,
    daddr: destination,
    dirflg: mode,
    t: layer,
    hl: "vi",
    ie: "UTF8",
    output: "embed",
  });
  if (center) {
    params.set("ll", `${center.lat},${center.lng}`);
    params.set("z", String(center.zoom ?? 16));
  }
  return `https://maps.google.com/maps?${params.toString()}`;
}

/**
 * Tạo URL nhúng CHUỖI CHỈ ĐƯỜNG nhiều chặng (A -> B -> C -> D) trực tiếp trên Google Maps.
 * Sử dụng cú pháp `saddr=A&daddr=B+to:C+to:D` được Google Maps Embed hỗ trợ chuẩn.
 */
export function buildGoogleMapsMultiStopEmbedUrl(options: {
  stops: Array<{ lat: number; lng: number }>;
  mode?: GoogleDirectionMode;
  layer?: GoogleMapLayer;
  center?: { lat: number; lng: number; zoom?: number };
}): string {
  const { stops, mode = "d", layer = "m", center } = options;
  if (stops.length < 2) {
    const first = stops[0];
    return buildGoogleMapsEmbedUrl({
      lat: first?.lat,
      lng: first?.lng,
      layer,
    });
  }
  const origin = `${stops[0].lat},${stops[0].lng}`;
  const destinationChain = stops
    .slice(1)
    .map((s) => `${s.lat},${s.lng}`)
    .join(" to:");

  return buildGoogleMapsDirectionsEmbedUrl({
    origin,
    destination: destinationChain,
    mode,
    layer,
    center,
  });
}

/**
 * Tạo link mở trực tiếp chuỗi nhiều chặng (A -> B -> C -> D) trên app/web Google Maps.
 */
export function buildGoogleMapsMultiStopExternalUrl(
  stops: Array<{ lat: number; lng: number }>,
  mode: GoogleDirectionMode = "d"
): string {
  if (stops.length < 2) {
    const first = stops[0];
    return first
      ? `https://www.google.com/maps/search/?api=1&query=${first.lat},${first.lng}`
      : "https://www.google.com/maps";
  }
  const travelmode =
    mode === "w" ? "walking" : mode === "r" ? "transit" : "driving";
  const path = stops.map((s) => `${s.lat},${s.lng}`).join("/");
  return `https://www.google.com/maps/dir/${path}/?travelmode=${travelmode}`;
}

/**
 * Tạo URL nhúng Google Maps trực tiếp (không cần API key).
 * Hỗ trợ cả `cid` (Google Maps Place CID), `query`, hoặc `lat/lng`.
 */
export function buildGoogleMapsEmbedUrl(options: {
  query?: string;
  cid?: string;
  lat?: number;
  lng?: number;
  zoom?: number;
  layer?: GoogleMapLayer;
}): string {
  const { query, cid, lat, lng, zoom = 15, layer = "m" } = options;

  if (cid && /^\d{5,30}$/.test(cid)) {
    const params = new URLSearchParams({
      cid,
      hl: "vi",
      t: layer,
      z: String(zoom),
      ie: "UTF8",
      output: "embed",
    });
    return `https://maps.google.com/maps?${params.toString()}`;
  }

  let q = "Đà Lạt, Việt Nam";
  if (query && query.trim()) {
    q = query.trim();
  } else if (typeof lat === "number" && typeof lng === "number") {
    q = `${lat},${lng}`;
  }

  const params = new URLSearchParams({
    q,
    hl: "vi",
    t: layer,
    z: String(zoom),
    ie: "UTF8",
    iwloc: "B",
    output: "embed",
  });

  if (query && query.trim() && typeof lat === "number" && typeof lng === "number") {
    params.set("ll", `${lat},${lng}`);
  }

  return `https://maps.google.com/maps?${params.toString()}`;
}

/**
 * Tách tọa độ (lat, lng) tự động từ link Google Maps hoặc chuỗi tọa độ người dùng dán vào.
 * Hỗ trợ các dạng:
 * - https://www.google.com/maps/place/.../@11.9455,108.4362,17z/...
 * - ...!3d11.9455!4d108.4362...
 * - https://www.google.com/maps?q=11.9455,108.4362
 * - center=11.9455%2C108.4362 (trong meta og:image của Google Maps)
 * - "11.9455, 108.4362"
 */
export function parseCoordsFromGoogleMapsInput(
  input: string
): { lat: number; lng: number } | null {
  const text = input.trim();
  if (!text) return null;

  // Dạng !3dLAT!4dLNG (chính xác nhất của pin địa điểm trên Google Maps)
  const bangMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lng = Number(bangMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Dạng /@LAT,LNG,zoom
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Dạng center=LAT%2CLNG hoặc center=LAT,LNG trong staticmap URL
  const centerMatch = text.match(
    /center=(-?\d+(?:\.\d+)?)(?:%2C|,)(-?\d+(?:\.\d+)?)/i
  );
  if (centerMatch) {
    const lat = Number(centerMatch[1]);
    const lng = Number(centerMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Dạng q=LAT,LNG hoặc ll=LAT,LNG hoặc tọa độ thuần "11.9455, 108.4362"
  const pairMatch = text.match(/(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
  if (pairMatch) {
    const lat = Number(pairMatch[1]);
    const lng = Number(pairMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export interface PlaceMatchTarget {
  googlePlaceId?: string | null;
  name?: string | null;
  lat: number;
  lng: number;
  googleMapsUri?: string | null;
}

export interface SavedPlaceLike {
  id: string;
  google_place_id?: string | null;
  name: string;
  lat: number;
  lng: number;
  google_maps_uri?: string | null;
}

/**
 * Chuẩn hóa tên địa điểm để so khớp trùng lặp (bỏ dấu tiếng Việt, bỏ ký tự đặc biệt).
 */
export function normalizePlaceName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isGenericPlaceName(name: string | null | undefined): boolean {
  const norm = normalizePlaceName(name);
  return (
    !norm ||
    norm.startsWith("dia diem google maps") ||
    norm.startsWith("diem ghim")
  );
}

/**
 * Trích xuất Google Maps CID từ `google_place_id` (`gmaps-cid-...`) hoặc `google_maps_uri`.
 */
export function resolvePlaceCid(
  googlePlaceId?: string | null,
  googleMapsUri?: string | null
): string | null {
  if (googlePlaceId) {
    const cidMatch = googlePlaceId.trim().match(/^gmaps-cid-(\d{5,30})$/);
    if (cidMatch) return cidMatch[1];
  }
  if (googleMapsUri) {
    return extractGoogleMapsCid(googleMapsUri);
  }
  return null;
}

function canonicalPlaceUrlKey(uri?: string | null): string | null {
  if (!uri) return null;
  const normalized = normalizeGoogleMapsUrl(uri);
  if (!normalized || isCoordinateOnlyGoogleMapsUrl(normalized)) return null;
  try {
    const u = new URL(normalized);
    u.searchParams.delete("entry");
    u.searchParams.delete("g_ep");
    u.searchParams.delete("hl");
    return `${u.origin}${u.pathname}${u.search}`;
  } catch {
    return normalized;
  }
}

function flatDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const latScale = 111.32;
  const avgLatRad = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  const lngScale = 111.32 * Math.cos(avgLatRad);
  const dy = (b.lat - a.lat) * latScale;
  const dx = (b.lng - a.lng) * lngScale;
  return Math.hypot(dx, dy);
}

/**
 * Kiểm tra xem một địa điểm sắp thêm/vừa giải mã có trùng với địa điểm nào đã lưu
 * trong Kho địa điểm của Dự án hay không.
 */
export function findMatchingSavedPlace<T extends SavedPlaceLike>(
  savedPlaces: readonly T[],
  target: PlaceMatchTarget
): T | null {
  const targetGooglePlaceId = target.googlePlaceId?.trim() || null;
  const targetCid = resolvePlaceCid(targetGooglePlaceId, target.googleMapsUri);
  const targetUrlKey = canonicalPlaceUrlKey(target.googleMapsUri);
  const targetNormName = normalizePlaceName(target.name);
  const targetIsGeneric = isGenericPlaceName(target.name);
  const hasValidTargetCoords =
    Number.isFinite(target.lat) && Number.isFinite(target.lng);

  for (const existing of savedPlaces) {
    const existingGoogleId = existing.google_place_id?.trim() || null;

    // 1. Trùng chính xác google_place_id
    if (
      targetGooglePlaceId &&
      existingGoogleId &&
      targetGooglePlaceId === existingGoogleId
    ) {
      return existing;
    }

    // 2. Trùng Google Maps CID (kể cả khi 1 link là ?cid=..., link kia là /maps/place/...!1s0x...:0x... hoặc maps.app.goo.gl)
    const existingCid = resolvePlaceCid(
      existingGoogleId,
      existing.google_maps_uri
    );
    if (targetCid && existingCid && targetCid === existingCid) {
      return existing;
    }

    // 3. Trùng URL Google Maps chuẩn hóa (bỏ các tham số tracking như entry, g_ep)
    if (targetUrlKey) {
      const existingUrlKey = canonicalPlaceUrlKey(existing.google_maps_uri);
      if (existingUrlKey && existingUrlKey === targetUrlKey) {
        return existing;
      }
    }

    // 4. So khớp theo tọa độ gần nhau + tên địa điểm
    if (
      hasValidTargetCoords &&
      Number.isFinite(existing.lat) &&
      Number.isFinite(existing.lng)
    ) {
      const distKm = flatDistanceKm(
        { lat: Number(existing.lat), lng: Number(existing.lng) },
        { lat: target.lat, lng: target.lng }
      );
      const existingNormName = normalizePlaceName(existing.name);

      if (distKm <= 0.005 && (targetIsGeneric || isGenericPlaceName(existing.name))) {
        return existing;
      }

      if (targetNormName && existingNormName) {
        const isExactName = targetNormName === existingNormName;
        const minLen = Math.min(targetNormName.length, existingNormName.length);
        const isContainedName =
          minLen >= 5 &&
          (targetNormName.includes(existingNormName) ||
            existingNormName.includes(targetNormName));

        if (distKm <= 0.035 && (isExactName || isContainedName)) {
          return existing;
        }
        if (distKm <= 0.4 && isExactName && minLen >= 10) {
          return existing;
        }
      }
    }
  }

  return null;
}

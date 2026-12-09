export type GoogleMapLayer = "m" | "k"; // m = Bản đồ đường phố, k = Vệ tinh
export type GoogleDirectionMode = "d" | "w" | "r"; // d = Xe, w = Đi bộ, r = Công cộng

/**
 * Tạo URL nhúng chỉ đường Google Maps trực tiếp ngay trong iframe (không cần API key).
 */
export function buildGoogleMapsDirectionsEmbedUrl(options: {
  origin: string;
  destination: string;
  mode?: GoogleDirectionMode;
  layer?: GoogleMapLayer;
}): string {
  const { origin, destination, mode = "d", layer = "m" } = options;
  const params = new URLSearchParams({
    saddr: origin,
    daddr: destination,
    dirflg: mode,
    t: layer,
    hl: "vi",
    ie: "UTF8",
    output: "embed",
  });
  return `https://maps.google.com/maps?${params.toString()}`;
}

/**
 * Tạo URL nhúng Google Maps trực tiếp (không cần API key).
 */
export function buildGoogleMapsEmbedUrl(options: {
  query?: string;
  lat?: number;
  lng?: number;
  zoom?: number;
  layer?: GoogleMapLayer;
}): string {
  const { query, lat, lng, zoom = 15, layer = "m" } = options;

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

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { placesSearchSchema } from "@/lib/validators";
import { inferPlaceCategory } from "@/lib/utils";
import type { GooglePlaceCandidate, PlaceCategory } from "@/types/database";

const BUILTIN_VN_PLACES: GooglePlaceCandidate[] = [
  {
    googlePlaceId: "local-dalat-chodalat",
    name: "Chợ đêm Đà Lạt",
    address: "Đường Nguyễn Thị Minh Khai, P.1, TP. Đà Lạt",
    lat: 11.9424,
    lng: 108.4375,
    googleMapsUri: null,
    category: "night",
  },
  {
    googlePlaceId: "local-dalat-lamvien",
    name: "Quảng trường Lâm Viên",
    address: "Đường Trần Quốc Toản, P.1, TP. Đà Lạt",
    lat: 11.9358,
    lng: 108.4416,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-dalat-hoxuanhuong",
    name: "Hồ Xuân Hương",
    address: "Trung tâm TP. Đà Lạt, Lâm Đồng",
    lat: 11.9412,
    lng: 108.4453,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-dalat-tuyetlam",
    name: "Hồ Tuyền Lâm",
    address: "Phường 4, TP. Đà Lạt, Lâm Đồng",
    lat: 11.8949,
    lng: 108.4316,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-dalat-tuitomo",
    name: "Tiệm Cà Phê Túi Mơ To",
    address: "Hẻm 31 Sào Nam, P.11, TP. Đà Lạt",
    lat: 11.9543,
    lng: 108.4774,
    googleMapsUri: null,
    category: "coffee",
  },
  {
    googlePlaceId: "local-dalat-caudat",
    name: "Đồi Chè Cầu Đất (Săn mây)",
    address: "Xuân Trường, TP. Đà Lạt, Lâm Đồng",
    lat: 11.8602,
    lng: 108.5672,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-dalat-taongo",
    name: "Lẩu Gà Lá É Tao Ngộ",
    address: "Đường 3/4, Phường 3, TP. Đà Lạt",
    lat: 11.9296,
    lng: 108.4468,
    googleMapsUri: null,
    category: "food",
  },
  {
    googlePlaceId: "local-dalat-miquang",
    name: "Mì Quảng Dì Út",
    address: "Phường 1, TP. Đà Lạt, Lâm Đồng",
    lat: 11.9455,
    lng: 108.4362,
    googleMapsUri: null,
    category: "food",
  },
  {
    googlePlaceId: "local-dalat-benxe",
    name: "Bến xe Liên tỉnh Đà Lạt",
    address: "01 Tô Hiến Thành, P.3, TP. Đà Lạt",
    lat: 11.9269,
    lng: 108.4458,
    googleMapsUri: null,
    category: "travel",
  },
  {
    googlePlaceId: "local-danang-caurong",
    name: "Cầu Rồng Đà Nẵng",
    address: "Đường Nguyễn Văn Linh, Hải Châu, Đà Nẵng",
    lat: 16.061,
    lng: 108.2277,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-danang-mykhe",
    name: "Bãi biển Mỹ Khê",
    address: "Võ Nguyên Giáp, Sơn Trà, Đà Nẵng",
    lat: 16.0597,
    lng: 108.2471,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-hoian-phoco",
    name: "Phố cổ Hội An",
    address: "Minh An, TP. Hội An, Quảng Nam",
    lat: 15.8771,
    lng: 108.328,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-phuquoc-sunseth",
    name: "Thị trấn Hoàng Hôn (Sunset Town)",
    address: "An Thới, TP. Phú Quốc, Kiên Giang",
    lat: 10.0329,
    lng: 104.0029,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-vungtau-baisau",
    name: "Bãi Sau Vũng Tàu",
    address: "Thùy Vân, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    lat: 10.3358,
    lng: 107.0928,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-hcm-benthanh",
    name: "Chợ Bến Thành",
    address: "Quận 1, TP. Hồ Chí Minh",
    lat: 10.7725,
    lng: 106.698,
    googleMapsUri: null,
    category: "shop",
  },
  {
    googlePlaceId: "local-hanoi-hoankiem",
    name: "Hồ Hoàn Kiếm",
    address: "Quận Hoàn Kiếm, Hà Nội",
    lat: 21.0287,
    lng: 105.8523,
    googleMapsUri: null,
    category: "photo",
  },
  {
    googlePlaceId: "local-cantho-benninhkieu",
    name: "Bến Ninh Kiều",
    address: "Tân An, Ninh Kiều, TP. Cần Thơ",
    lat: 10.0341,
    lng: 105.7876,
    googleMapsUri: null,
    category: "night",
  },
  {
    googlePlaceId: "local-nhatrang-thapba",
    name: "Tháp Bà Ponagar Nha Trang",
    address: "61 Hai Tháng Tư, Vĩnh Phước, Nha Trang",
    lat: 12.2654,
    lng: 109.1955,
    googleMapsUri: null,
    category: "photo",
  },
];

function normalizeVi(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function distanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface GooglePlacesApiPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  googleMapsUri?: string;
  types?: string[];
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
}

interface NominatimItem {
  place_id?: number;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  class?: string;
  type?: string;
}

const SEARCH_CACHE = new Map<
  string,
  { expiresAt: number; results: GooglePlaceCandidate[]; source: string }
>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 phút

async function fetchWithTimeout(url: string, init: RequestInit, ms = 1500) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function searchPhoton(
  query: string,
  lat?: number,
  lng?: number,
  bounded = false
): Promise<GooglePlaceCandidate[]> {
  try {
    const params = new URLSearchParams({ q: query, limit: "8" });
    if (typeof lat === "number" && typeof lng === "number") {
      params.set("lat", String(lat));
      params.set("lon", String(lng));
      params.set("location_bias_scale", "0.1");
      if (bounded) {
        // Khoanh vùng ~35km xung quanh khu vực bản đồ đang hiển thị
        const delta = 0.35;
        params.set(
          "bbox",
          `${(lng - delta).toFixed(4)},${(lat - delta).toFixed(4)},${(lng + delta).toFixed(4)},${(lat + delta).toFixed(4)}`
        );
      }
    }

    const res = await fetchWithTimeout(
      `https://photon.komoot.io/api/?${params.toString()}`,
      { headers: { Accept: "application/json" } },
      1500
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const out: GooglePlaceCandidate[] = [];

    for (const f of data.features ?? []) {
      const coords = f.geometry?.coordinates;
      const p = f.properties;
      if (!coords || coords.length < 2 || !p) continue;
      // Ưu tiên kết quả trong khu vực Việt Nam khi không bounded
      if (
        !bounded &&
        p.countrycode &&
        p.countrycode.toUpperCase() !== "VN"
      ) {
        continue;
      }

      const name = p.name || p.street;
      if (!name) continue;

      const addrParts = [
        [p.housenumber, p.street].filter(Boolean).join(" "),
        p.district,
        p.city || p.state,
      ].filter((part) => part && part !== name);

      const addr = addrParts.join(", ");
      const [lon, la] = coords;
      out.push({
        googlePlaceId: `osm-${p.osm_type || "n"}-${p.osm_id || `${la}-${lon}`}`,
        name,
        address: addr,
        lat: la,
        lng: lon,
        googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${la},${lon}`,
        category: inferPlaceCategory([p.osm_key || "", p.osm_value || ""]),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchNominatim(
  query: string,
  lat?: number,
  lng?: number,
  bounded = false
): Promise<GooglePlaceCandidate[]> {
  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      q: query,
      limit: "6",
      "accept-language": "vi",
      countrycodes: "vn",
    });

    if (typeof lat === "number" && typeof lng === "number") {
      const delta = 0.35; // ~35km quanh tâm bản đồ
      params.set(
        "viewbox",
        `${(lng - delta).toFixed(4)},${(lat + delta).toFixed(4)},${(lng + delta).toFixed(4)},${(lat - delta).toFixed(4)}`
      );
      if (bounded) {
        params.set("bounded", "1");
      }
    }

    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "TravelDogsLocalApp/2.0",
        },
      },
      1600
    );
    if (!res.ok) return [];
    const items = (await res.json()) as NominatimItem[];
    return items
      .filter((it) => it.lat && it.lon && (it.name || it.display_name))
      .map((it) => {
        const name = it.name || it.display_name!.split(",")[0].trim();
        const address = it.display_name ?? "";
        const la = Number(it.lat);
        const lon = Number(it.lon);
        return {
          googlePlaceId: `nom-${it.place_id ?? `${la}-${lon}`}`,
          name,
          address,
          lat: la,
          lng: lon,
          googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${la},${lon}`,
          category: inferPlaceCategory([it.class || "", it.type || ""]),
        };
      });
  } catch {
    return [];
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const limit = checkRateLimit(`places:${user.id}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Bạn tìm kiếm quá nhanh. Vui lòng thử lại sau ${limit.retryAfterSec}s.`,
      },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = placesSearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ results: [] });
  }

  const { query, lat, lng } = parsed.data;
  const normalizedQ = normalizeVi(query);

  // Kiểm tra RAM cache trước (trả kết quả gần như tức thì < 5ms khi gõ lại / xóa ký tự)
  const cacheKey = `${normalizedQ}|${lat !== undefined ? lat.toFixed(1) : ""}|${lng !== undefined ? lng.toFixed(1) : ""}`;
  const cached = SEARCH_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({
      results: cached.results,
      source: `${cached.source}:cache`,
    });
  }

  // 1. Nếu có GOOGLE_MAPS_SERVER_API_KEY -> gọi trực tiếp Google Places API (New)
  const googleKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
  if (googleKey) {
    try {
      const payload: Record<string, unknown> = {
        textQuery: query,
        languageCode: "vi",
        maxResultCount: 8,
      };
      if (lat !== undefined && lng !== undefined) {
        payload.locationBias = {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 25_000,
          },
        };
      }

      const response = await fetchWithTimeout(
        "https://places.googleapis.com/v1/places:searchText",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": googleKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.types",
          },
          body: JSON.stringify(payload),
        },
        3500
      );

      if (response.ok) {
        const json = (await response.json()) as {
          places?: GooglePlacesApiPlace[];
        };
        const results: GooglePlaceCandidate[] = (json.places ?? [])
          .filter(
            (p) =>
              p.id &&
              p.displayName?.text &&
              typeof p.location?.latitude === "number" &&
              typeof p.location?.longitude === "number"
          )
          .map((p) => {
            const pLat = p.location!.latitude!;
            const pLng = p.location!.longitude!;
            return {
              googlePlaceId: p.id!,
              name: p.displayName!.text!,
              address: p.formattedAddress ?? "",
              lat: pLat,
              lng: pLng,
              googleMapsUri: p.googleMapsUri ?? null,
              category: inferPlaceCategory(p.types),
              distanceKm:
                lat !== undefined && lng !== undefined
                  ? Number(distanceKm(lat, lng, pLat, pLng).toFixed(1))
                  : undefined,
            };
          });
        return NextResponse.json({ results, source: "google" });
      }
    } catch {
      // Fall through
    }
  }

  // 2. Địa điểm trong DB nội bộ + danh mục mẫu
  const db = getDb();
  const dbPlaces = db
    .prepare(
      `SELECT DISTINCT COALESCE(google_place_id, id) as gid, name, address, lat, lng, google_maps_uri, category
       FROM saved_places
       LIMIT 100`
    )
    .all() as Array<{
    gid: string;
    name: string;
    address: string | null;
    lat: number;
    lng: number;
    google_maps_uri: string | null;
    category: PlaceCategory;
  }>;

  const localMatches: GooglePlaceCandidate[] = [
    ...dbPlaces.map((row) => ({
      googlePlaceId: row.gid,
      name: row.name,
      address: row.address ?? "",
      lat: Number(row.lat),
      lng: Number(row.lng),
      googleMapsUri: row.google_maps_uri,
      category: row.category,
    })),
    ...BUILTIN_VN_PLACES,
  ].filter((p) => normalizeVi(`${p.name} ${p.address}`).includes(normalizedQ));

  // 3. Tối ưu tốc độ: chỉ gọi 1 request duy nhất tới Photon (có location_bias_scale=0.1 ưu tiên gần tâm bản đồ)
  //    Không chạy nối tiếp 2 đợt Nominatim vốn rất chậm từ Việt Nam.
  //    Chỉ gọi Nominatim dự phòng khi Photon trả về 0 kết quả.
  let remoteMatches = await searchPhoton(query, lat, lng, false);
  if (remoteMatches.length === 0) {
    remoteMatches = await searchNominatim(query, lat, lng, false);
  }

  // Gộp, tính khoảng cách từ tâm bản đồ hiện tại & sắp xếp GẦN NHẤT LÊN ĐẦU
  const merged: GooglePlaceCandidate[] = [];
  const seenKeys = new Set<string>();

  for (const item of [...localMatches, ...remoteMatches]) {
    const key = `${normalizeVi(item.name)}|${item.lat.toFixed(2)}|${item.lng.toFixed(2)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const dist =
      lat !== undefined && lng !== undefined
        ? Number(distanceKm(lat, lng, item.lat, item.lng).toFixed(1))
        : undefined;

    merged.push({ ...item, distanceKm: dist });
  }

  if (lat !== undefined && lng !== undefined) {
    merged.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
  }

  const finalResults = merged.slice(0, 8);
  const source = remoteMatches.length > 0 ? "live" : "local";

  // Lưu RAM cache tối đa 200 từ khóa gần nhất
  if (SEARCH_CACHE.size > 200) {
    const firstKey = SEARCH_CACHE.keys().next().value;
    if (firstKey) SEARCH_CACHE.delete(firstKey);
  }
  SEARCH_CACHE.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    results: finalResults,
    source,
  });

  return NextResponse.json({
    results: finalResults,
    source,
  });
}

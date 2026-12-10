import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { inferPlaceCategory } from "@/lib/utils";
import type { GooglePlaceCandidate } from "@/types/database";

const reverseSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

interface NominatimReverseResponse {
  place_id?: number;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  addresstype?: string;
  address?: {
    amenity?: string;
    tourism?: string;
    leisure?: string;
    shop?: string;
    building?: string;
    house_number?: string;
    road?: string;
    suburb?: string;
    quarter?: string;
    neighbourhood?: string;
    city_district?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
  };
}

interface PhotonReverseResponse {
  features?: Array<{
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
    };
  }>;
}

const REVERSE_CACHE = new Map<
  string,
  { expiresAt: number; place: GooglePlaceCandidate }
>();
const CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchWithTimeout(url: string, init: RequestInit, ms = 2200) {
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

async function reverseNominatim(
  lat: number,
  lng: number
): Promise<GooglePlaceCandidate | null> {
  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(lat),
      lon: String(lng),
      zoom: "18",
      addressdetails: "1",
      "accept-language": "vi",
    });
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "TravelDogsLocalApp/2.0",
        },
      },
      2200
    );
    if (!res.ok) return null;
    const data = (await res.json()) as NominatimReverseResponse;
    if (!data || (!data.name && !data.display_name && !data.address)) {
      return null;
    }

    const a = data.address;
    const streetLine = [a?.house_number, a?.road].filter(Boolean).join(" ");
    const areaName =
      a?.amenity ||
      a?.tourism ||
      a?.leisure ||
      a?.shop ||
      a?.building ||
      data.name ||
      streetLine ||
      a?.quarter ||
      a?.neighbourhood ||
      a?.suburb ||
      a?.city ||
      a?.town ||
      a?.village ||
      data.display_name?.split(",")[0]?.trim() ||
      "Điểm trên bản đồ";

    const addrParts = [
      streetLine,
      a?.suburb || a?.quarter || a?.neighbourhood,
      a?.city_district,
      a?.city || a?.town || a?.village || a?.state,
    ].filter((part) => part && part !== areaName);

    const address =
      addrParts.length > 0
        ? addrParts.join(", ")
        : data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    return {
      googlePlaceId: `nom-rev-${data.place_id ?? `${lat.toFixed(5)}-${lng.toFixed(5)}`}`,
      name: areaName,
      address,
      lat,
      lng,
      googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      category: inferPlaceCategory([
        data.category || "",
        data.type || "",
        data.addresstype || "",
      ]),
    };
  } catch {
    return null;
  }
}

async function reversePhoton(
  lat: number,
  lng: number
): Promise<GooglePlaceCandidate | null> {
  try {
    const res = await fetchWithTimeout(
      `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
      { headers: { Accept: "application/json" } },
      1800
    );
    if (!res.ok) return null;
    const data = (await res.json()) as PhotonReverseResponse;
    const p = data.features?.[0]?.properties;
    if (!p) return null;

    const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ");
    const name = p.name || streetLine || p.district || p.city || "Điểm trên bản đồ";
    const addrParts = [streetLine, p.district, p.city || p.state].filter(
      (part) => part && part !== name
    );

    return {
      googlePlaceId: `osm-rev-${p.osm_type || "n"}-${p.osm_id || `${lat.toFixed(5)}-${lng.toFixed(5)}`}`,
      name,
      address: addrParts.join(", ") || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      lat,
      lng,
      googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      category: inferPlaceCategory([p.osm_key || "", p.osm_value || ""]),
    };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const limit = checkRateLimit(`places-reverse:${user.id}`, 90, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Thao tác quá nhanh. Thử lại sau ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = reverseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Tọa độ không hợp lệ" }, { status: 400 });
  }

  const lat = Number(parsed.data.lat.toFixed(6));
  const lng = Number(parsed.data.lng.toFixed(6));
  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;

  const cached = REVERSE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({
      place: { ...cached.place, lat, lng },
      source: "cache",
    });
  }

  const resolved =
    (await reverseNominatim(lat, lng)) ||
    (await reversePhoton(lat, lng)) || {
      googlePlaceId: `pin-${lat.toFixed(5)}-${lng.toFixed(5)}`,
      name: `Điểm ghim (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      lat,
      lng,
      googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      category: "other" as const,
    };

  if (REVERSE_CACHE.size > 300) {
    const firstKey = REVERSE_CACHE.keys().next().value;
    if (firstKey) REVERSE_CACHE.delete(firstKey);
  }
  REVERSE_CACHE.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    place: resolved,
  });

  return NextResponse.json({ place: resolved, source: "live" });
}

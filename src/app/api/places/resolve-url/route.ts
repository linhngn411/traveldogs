import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  extractGoogleMapsCid,
  extractPlaceNameFromGoogleMapsUrl,
  normalizeGoogleMapsUrl,
  parseCoordsFromGoogleMapsInput,
} from "@/lib/google-maps-url";
import { inferPlaceCategory } from "@/lib/utils";
import type { GooglePlaceCandidate, PlaceCategory } from "@/types/database";

const resolveSchema = z.object({
  url: z.string().trim().min(5).max(2000),
});

const GENERIC_GMAPS_DESCRIPTIONS = [
  "find local businesses",
  "tìm doanh nghiệp địa phương",
  "google maps",
];

function isGenericGoogleText(text?: string | null): boolean {
  if (!text) return true;
  const lower = text.trim().toLowerCase();
  if (!lower) return true;
  return GENERIC_GMAPS_DESCRIPTIONS.some((g) => lower.includes(g));
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .trim();
}

function decodeJsonEscapes(str: string): string {
  try {
    return JSON.parse(`"${str.replace(/"/g, '\\"')}"`) as string;
  } catch {
    return str
      .replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) =>
        String.fromCharCode(parseInt(hex, 16))
      )
      .replace(/\\\//g, "/")
      .trim();
  }
}

function extractMetaContent(
  html: string,
  attrName: string,
  attrValue: string
): string | null {
  const escapedVal = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]*${attrName}=["']${escapedVal}["'][^>]*content=["']([^"']+)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escapedVal}["']`,
      "i"
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeHtmlEntities(m[1]);
  }
  return null;
}

function inferVietnameseCategory(text: string): PlaceCategory {
  const lower = text.toLowerCase();
  if (/cà phê|cafe|coffee|trà sữa|tiệm trà|bakery/.test(lower)) return "coffee";
  if (/khách sạn|hotel|homestay|resort|villa|nhà nghỉ|hostel/.test(lower))
    return "hotel";
  if (
    /nhà hàng|quán ăn|lẩu|nướng|phở|bún|cơm|bánh|ẩm thực|food|restaurant|bếp/.test(
      lower
    )
  )
    return "food";
  if (/bến xe|sân bay|ga tàu|nhà xe|thuê xe|station|airport|bus/.test(lower))
    return "travel";
  if (/chợ|siêu thị|cửa hàng|mall|shop|store|mua sắm/.test(lower))
    return "shop";
  if (/bar|pub|club|chill|beer|chợ đêm|night/.test(lower)) return "night";
  if (
    /hồ |đồi |thác |vườn |công viên|chùa |nhà thờ|quảng trường|check-in|view|biển|bãi/.test(
      lower
    )
  )
    return "photo";
  return inferPlaceCategory([text]);
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(Math.abs(lat) < 0.001 && Math.abs(lng) < 0.001)
  );
}

/**
 * Phân tích HTML từ trang `maps.google.com/maps?cid=...&output=embed`.
 * Khác với trang chủ SPA (hay trả về tọa độ IP của người dùng), endpoint `output=embed`
 * render trực tiếp dữ liệu `initEmbed` gắn đúng với địa điểm CID đó.
 */
function parseGoogleEmbedHtml(html: string): {
  name?: string;
  address?: string;
  coords?: { lat: number; lng: number };
} {
  let name: string | undefined;
  let address: string | undefined;
  let coords: { lat: number; lng: number } | undefined;

  // 1. Tọa độ chính xác trong embed HTML: !3dLAT!4dLNG, /@LAT,LNG, staticmap?center=, hoặc mảng [null,null,LAT,LNG] trong initEmbed
  const bang = html.match(/!3d(-?\d{1,2}\.\d{4,})!4d(-?\d{1,3}\.\d{4,})/);
  if (bang) {
    const lat = Number(bang[1]);
    const lng = Number(bang[2]);
    if (isValidLatLng(lat, lng)) coords = { lat, lng };
  }

  if (!coords) {
    const placeAt = html.match(
      /maps\/place\/[^"'\s\\]+\/@(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})/
    );
    if (placeAt) {
      const lat = Number(placeAt[1]);
      const lng = Number(placeAt[2]);
      if (isValidLatLng(lat, lng)) coords = { lat, lng };
    }
  }

  if (!coords) {
    const initEmbedIdx = html.indexOf("initEmbed");
    const embedChunk =
      initEmbedIdx >= 0 ? html.slice(initEmbedIdx, initEmbedIdx + 40_000) : html;
    // Trong initEmbed, cặp [null,null,LAT,LNG] hoặc [LAT,LNG] là tọa độ pin chính xác của CID
    const latLngArr =
      embedChunk.match(/\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\]/) ||
      embedChunk.match(
        /\[(-?\d{1,2}\.\d{5,}),(-?\d{1,3}\.\d{5,})\],\[/
      );
    if (latLngArr) {
      const lat = Number(latLngArr[1]);
      const lng = Number(latLngArr[2]);
      if (isValidLatLng(lat, lng)) coords = { lat, lng };
    }
  }

  // 2. Tên & địa chỉ trong initEmbed hoặc link /maps/place/...
  const placeLinkMatch = html.match(
    /https?:\/\/(?:www\.)?google\.com\/maps\/place\/([^/"'\\]+)/
  );
  if (placeLinkMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(
        placeLinkMatch[1].replace(/\+/g, " ")
      ).trim();
      if (decoded && !isGenericGoogleText(decoded)) {
        name = decoded;
      }
    } catch {
      // ignore
    }
  }

  // Trong payload initEmbed của Google Maps thường có cặp ["Tên địa điểm","Địa chỉ đầy đủ",...]
  const initEmbedIdx = html.indexOf("initEmbed");
  if (initEmbedIdx >= 0) {
    const chunk = html.slice(initEmbedIdx, initEmbedIdx + 25_000);
    // Tìm mẫu ["0x...:0x...","Tên quán",[lat,lng]] hoặc ["Tên quán","Địa chỉ, ..."]
    const hexIdTitle = chunk.match(
      /"0x[0-9a-f]+:0x[0-9a-f]+","([^"\\]{2,120})"/i
    );
    if (hexIdTitle?.[1]) {
      const candidate = decodeJsonEscapes(hexIdTitle[1]);
      if (!isGenericGoogleText(candidate) && !candidate.startsWith("http")) {
        name = candidate;
      }
    }

    if (name) {
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const addrAfterName = chunk.match(
        new RegExp(`"${escapedName}","([^"\\\\]{6,220})"`)
      );
      if (addrAfterName?.[1]) {
        const candidateAddr = decodeJsonEscapes(addrAfterName[1]);
        if (
          !isGenericGoogleText(candidateAddr) &&
          !candidateAddr.startsWith("http")
        ) {
          address = candidateAddr;
        }
      }
    }
  }

  return { name, address, coords };
}

function parseGoogleMapsPageHtml(html: string): {
  name?: string;
  address?: string;
  coords?: { lat: number; lng: number };
  description?: string;
} {
  let name: string | undefined;
  let address: string | undefined;
  let coords: { lat: number; lng: number } | undefined;

  // 1. Canonical URL thường chứa /maps/place/TEN/@LAT,LNG
  const canonicalMatch = html.match(
    /<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i
  );
  const canonicalUrl = canonicalMatch?.[1]
    ? decodeHtmlEntities(canonicalMatch[1])
    : undefined;
  if (canonicalUrl) {
    coords = parseCoordsFromGoogleMapsInput(canonicalUrl) ?? undefined;
    const canonicalName = extractPlaceNameFromGoogleMapsUrl(canonicalUrl);
    if (canonicalName && !isGenericGoogleText(canonicalName)) {
      name = canonicalName;
    }
  }

  // 2. Meta og:title hoặc itemprop="name" (Google Maps format: "Tên quán · Địa chỉ")
  const ogTitle =
    extractMetaContent(html, "property", "og:title") ||
    extractMetaContent(html, "itemprop", "name");
  const isGenericHomepage = !ogTitle || isGenericGoogleText(ogTitle);

  if (ogTitle && !isGenericHomepage) {
    const cleaned = ogTitle.replace(/\s*[-–—]\s*Google Maps$/i, "").trim();
    const parts = cleaned.split(/\s*·\s*/);
    if (parts[0] && !isGenericGoogleText(parts[0])) {
      name = parts[0].trim();
    }
    if (parts.length > 1) {
      address = parts.slice(1).join(", ").trim();
    }
  }

  // 3. Meta og:description — bỏ qua hoàn toàn mô tả chung của trang chủ Google Maps
  const rawDesc =
    extractMetaContent(html, "property", "og:description") ||
    extractMetaContent(html, "itemprop", "description") ||
    undefined;
  const description =
    rawDesc && !isGenericGoogleText(rawDesc) ? rawDesc : undefined;

  // 4. Tọa độ từ meta og:image (staticmap?center=LAT%2CLNG) — chỉ tin cậy khi KHÔNG phải trang chủ chung
  if (!coords && !isGenericHomepage) {
    const ogImage =
      extractMetaContent(html, "property", "og:image") ||
      extractMetaContent(html, "itemprop", "image");
    if (ogImage) {
      coords = parseCoordsFromGoogleMapsInput(ogImage) ?? undefined;
    }
  }

  // 5. Tọa độ !3dLAT!4dLNG (pin địa điểm cụ thể — KHÔNG dùng APP_INITIALIZATION_STATE vì đó là vị trí IP người dùng!)
  if (!coords) {
    const bang = html.match(/!3d(-?\d{1,2}\.\d{4,})!4d(-?\d{1,3}\.\d{4,})/);
    if (bang) {
      const lat = Number(bang[1]);
      const lng = Number(bang[2]);
      if (isValidLatLng(lat, lng)) {
        coords = { lat, lng };
      }
    }
  }

  return { name, address, coords, description };
}

async function fetchHtml(url: string, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      },
    });
    const text = res.ok ? (await res.text()).slice(0, 350_000) : "";
    return { finalUrl: res.url || url, ok: res.ok, html: text };
  } catch {
    return { finalUrl: url, ok: false, html: "" };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const limit = checkRateLimit(`places-resolve:${user.id}`, 45, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Thao tác quá nhanh. Thử lại sau ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Link không hợp lệ" }, { status: 400 });
  }

  const normalizedUrl = normalizeGoogleMapsUrl(parsed.data.url);
  if (!normalizedUrl) {
    return NextResponse.json(
      {
        error:
          "Chỉ hỗ trợ đường dẫn từ Google Maps (google.com/maps, maps.app.goo.gl)",
      },
      { status: 400 }
    );
  }

  const cid = extractGoogleMapsCid(normalizedUrl);
  let finalUrl = normalizedUrl;
  let coords = parseCoordsFromGoogleMapsInput(normalizedUrl);
  let name = extractPlaceNameFromGoogleMapsUrl(normalizedUrl);
  let address = "";
  let description = "";

  // 1. Nếu có CID (?cid=... hoặc trích từ !1s0x...:0x...), ưu tiên gọi endpoint output=embed
  //    của chính CID đó để bổ sung tọa độ, tên quán & địa chỉ thật (tránh bốc nhầm vị trí IP!)
  if (cid && (!coords || !name || !address)) {
    const embedRes = await fetchHtml(
      `https://maps.google.com/maps?cid=${cid}&hl=vi&output=embed`,
      4500
    );
    if (embedRes.ok && embedRes.html) {
      const fromEmbed = parseGoogleEmbedHtml(embedRes.html);
      if (!name && fromEmbed.name) name = fromEmbed.name;
      if (!address && fromEmbed.address) address = fromEmbed.address;
      if (!coords && fromEmbed.coords) coords = fromEmbed.coords;
    }
  }

  // 2. Nếu chưa đủ thông tin (VD: link rút gọn maps.app.goo.gl/... hoặc /maps/place/...), theo redirect trang chính
  if (!coords || !name) {
    const targetUrl = cid
      ? `https://maps.google.com/?cid=${cid}&hl=vi`
      : normalizedUrl;
    const pageRes = await fetchHtml(targetUrl, 4500);
    if (pageRes.finalUrl) {
      finalUrl = pageRes.finalUrl;
      coords = coords ?? parseCoordsFromGoogleMapsInput(finalUrl);
      const urlName = extractPlaceNameFromGoogleMapsUrl(finalUrl);
      if (!name && urlName && !isGenericGoogleText(urlName)) {
        name = urlName;
      }
    }

    // Nếu redirect ra một CID mới mà chưa có tọa độ -> lấy từ output=embed của CID đó
    const redirectedCid = cid ?? extractGoogleMapsCid(finalUrl);
    if (!coords && redirectedCid && redirectedCid !== cid) {
      const embedRes = await fetchHtml(
        `https://maps.google.com/maps?cid=${redirectedCid}&hl=vi&output=embed`,
        4500
      );
      if (embedRes.ok && embedRes.html) {
        const fromEmbed = parseGoogleEmbedHtml(embedRes.html);
        if (!name && fromEmbed.name) name = fromEmbed.name;
        if (!address && fromEmbed.address) address = fromEmbed.address;
        if (fromEmbed.coords) coords = fromEmbed.coords;
      }
    }

    if (pageRes.ok && pageRes.html) {
      const fromHtml = parseGoogleMapsPageHtml(pageRes.html);
      if (!name && fromHtml.name) name = fromHtml.name;
      if (!address && fromHtml.address) address = fromHtml.address;
      if (!description && fromHtml.description)
        description = fromHtml.description;
      if (!coords && fromHtml.coords) coords = fromHtml.coords;
    }
  }

  const finalCid = cid ?? extractGoogleMapsCid(finalUrl);

  if (!coords && !finalCid) {
    return NextResponse.json(
      {
        error:
          "Không trích xuất được tọa độ từ link này. Bạn thử mở địa điểm trên Google Maps trên web rồi copy nguyên thanh địa chỉ có @lat,lng nhé!",
      },
      { status: 422 }
    );
  }

  // Nếu chỉ có CID mà không lấy được lat/lng thật, báo rõ `resolvedCoords: false` để UI không lưu nhầm tọa độ sai
  const resolvedLat = coords ? Number(coords.lat.toFixed(6)) : 11.9404;
  const resolvedLng = coords ? Number(coords.lng.toFixed(6)) : 108.4583;
  const placeName =
    name ||
    (finalCid
      ? `Địa điểm Google Maps (#${finalCid.slice(-6)})`
      : "Địa điểm Google Maps");

  const category = inferVietnameseCategory(
    `${placeName} ${description} ${address}`
  );

  const hasCanonicalPlaceUrl = /\/maps\/place\//i.test(finalUrl);
  const place: GooglePlaceCandidate = {
    googlePlaceId: finalCid
      ? `gmaps-cid-${finalCid}`
      : `gmaps-${resolvedLat}-${resolvedLng}`,
    name: placeName,
    address:
      address ||
      description ||
      (coords ? `${resolvedLat}, ${resolvedLng}` : "Chưa lấy được tọa độ tự động"),
    lat: resolvedLat,
    lng: resolvedLng,
    googleMapsUri: hasCanonicalPlaceUrl
      ? finalUrl
      : finalCid
        ? `https://www.google.com/maps?cid=${finalCid}`
        : finalUrl,
    category,
  };

  return NextResponse.json({
    place,
    cid: finalCid,
    resolvedCoords: Boolean(coords),
  });
}

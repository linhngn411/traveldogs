import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  describeWmoWeatherCode,
  type CurrentWeatherInfo,
  type DayWeatherInfo,
  type HourlyWeatherPoint,
  type WeatherApiResponse,
} from "@/lib/weather";

interface CacheEntry {
  expiresAt: number;
  payload: WeatherApiResponse;
}

const WEATHER_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 phút

function isValidIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/**
 * Lùi 1 ngày tương lai (> 16 ngày tới) về cùng ngày của năm gần nhất đã qua
 * để lấy thời tiết tham khảo cùng kỳ từ Open-Meteo Archive.
 */
function toReferencePastDate(isoDate: string, todayIso: string): string {
  const [yStr, mStr, dStr] = isoDate.split("-");
  const [tyStr] = todayIso.split("-");
  const targetMonthDay = `${mStr}-${dStr}`;
  const todayMonthDay = todayIso.slice(5);
  let refYear = Number(tyStr);
  if (targetMonthDay >= todayMonthDay) {
    refYear -= 1;
  }
  // Tránh 29/02 năm không nhuận
  const safeDay = mStr === "02" && dStr === "29" ? "28" : dStr;
  // Giữ trong phạm vi an toàn archive (>= 2020 và < năm yêu cầu nếu là năm cũ)
  const requestedYear = Number(yStr);
  if (requestedYear < refYear) {
    refYear = requestedYear;
  }
  return `${refYear}-${mStr}-${safeDay}`;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json({ error: "Tọa độ không hợp lệ" }, { status: 400 });
  }

  const rawDates = (searchParams.get("dates") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(isValidIsoDate);
  const uniqueDates = Array.from(new Set(rawDates)).slice(0, 14).sort();

  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}:${uniqueDates.join(",")}`;
  const cached = WEATHER_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload);
  }

  const daysResult: Record<string, DayWeatherInfo> = {};
  let currentWeather: CurrentWeatherInfo | null = null;

  // 1. Gọi Open-Meteo Forecast (16 ngày tới + thời tiết hiện tại + theo từng giờ)
  try {
    const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
    forecastUrl.searchParams.set("latitude", lat.toFixed(4));
    forecastUrl.searchParams.set("longitude", lng.toFixed(4));
    forecastUrl.searchParams.set("current", "temperature_2m,weather_code");
    forecastUrl.searchParams.set(
      "daily",
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
    );
    forecastUrl.searchParams.set(
      "hourly",
      "temperature_2m,weather_code,precipitation_probability"
    );
    forecastUrl.searchParams.set("timezone", "auto");
    forecastUrl.searchParams.set("forecast_days", "16");

    const res = await fetch(forecastUrl.toString(), {
      signal: AbortSignal.timeout(5500),
      cache: "no-store",
    });

    if (res.ok) {
      const json = (await res.json()) as {
        current?: { temperature_2m?: number; weather_code?: number };
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_probability_max?: (number | null)[];
        };
        hourly?: {
          time?: string[];
          temperature_2m?: number[];
          weather_code?: number[];
          precipitation_probability?: (number | null)[];
        };
      };

      if (
        json.current &&
        typeof json.current.temperature_2m === "number" &&
        typeof json.current.weather_code === "number"
      ) {
        const desc = describeWmoWeatherCode(json.current.weather_code);
        currentWeather = {
          tempC: Math.round(json.current.temperature_2m),
          weatherCode: json.current.weather_code,
          label: desc.label,
          icon: desc.icon,
        };
      }

      // Gom dữ liệu theo giờ theo ngày YYYY-MM-DD
      const hourlyByDate = new Map<string, Record<number, HourlyWeatherPoint>>();
      const hTimes = json.hourly?.time ?? [];
      const hTemps = json.hourly?.temperature_2m ?? [];
      const hCodes = json.hourly?.weather_code ?? [];
      const hProbs = json.hourly?.precipitation_probability ?? [];
      for (let i = 0; i < hTimes.length; i++) {
        const t = hTimes[i];
        if (!t || t.length < 13) continue;
        const dKey = t.slice(0, 10);
        const hr = Number(t.slice(11, 13));
        const temp = hTemps[i];
        const code = hCodes[i];
        if (!Number.isFinite(hr) || typeof temp !== "number" || typeof code !== "number") {
          continue;
        }
        const bucket = hourlyByDate.get(dKey) ?? {};
        bucket[hr] = {
          hour: hr,
          tempC: Math.round(temp),
          weatherCode: code,
          rainProb: typeof hProbs[i] === "number" ? Math.round(hProbs[i]!) : null,
        };
        hourlyByDate.set(dKey, bucket);
      }

      const dTimes = json.daily?.time ?? [];
      const dCodes = json.daily?.weather_code ?? [];
      const dMax = json.daily?.temperature_2m_max ?? [];
      const dMin = json.daily?.temperature_2m_min ?? [];
      const dRain = json.daily?.precipitation_probability_max ?? [];

      const requestedSet = new Set(uniqueDates);
      for (let i = 0; i < dTimes.length; i++) {
        const dateKey = dTimes[i];
        if (!dateKey) continue;
        // Nếu người dùng gửi danh sách dates thì chỉ trả các ngày cần thiết; nếu không thì trả 3 ngày đầu
        if (uniqueDates.length > 0 && !requestedSet.has(dateKey)) continue;
        if (uniqueDates.length === 0 && i >= 3) continue;

        const code = typeof dCodes[i] === "number" ? dCodes[i] : 2;
        const desc = describeWmoWeatherCode(code);
        daysResult[dateKey] = {
          date: dateKey,
          source: "forecast",
          weatherCode: code,
          label: desc.label,
          icon: desc.icon,
          tempMin: Math.round(typeof dMin[i] === "number" ? dMin[i] : 20),
          tempMax: Math.round(typeof dMax[i] === "number" ? dMax[i] : 28),
          rainProb: typeof dRain[i] === "number" ? Math.round(dRain[i]!) : null,
          hourly: hourlyByDate.get(dateKey),
        };
      }
    }
  } catch {
    // Bỏ qua lỗi mạng/timeout để giao diện không bị ảnh hưởng
  }

  // 2. Với các ngày nằm ngoài tầm dự báo 16 ngày (ví dụ chuyến đi lên kế hoạch sớm):
  // Lấy thời tiết tham khảo cùng kỳ năm trước từ Open-Meteo Archive
  const missingDates = uniqueDates.filter((d) => !daysResult[d]);
  if (missingDates.length > 0) {
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const refPairs = missingDates.map((orig) => ({
        orig,
        ref: toReferencePastDate(orig, todayIso),
      }));
      const refDatesSorted = refPairs.map((p) => p.ref).sort();
      const startDate = refDatesSorted[0];
      const endDate = refDatesSorted[refDatesSorted.length - 1];

      // Chỉ gọi 1 request gộp nếu khoảng cách giữa ngày đầu và ngày cuối <= 45 ngày
      const spanDays =
        (new Date(`${endDate}T00:00:00Z`).getTime() -
          new Date(`${startDate}T00:00:00Z`).getTime()) /
        86_400_000;

      if (spanDays >= 0 && spanDays <= 45) {
        const archiveUrl = new URL("https://archive-api.open-meteo.com/v1/archive");
        archiveUrl.searchParams.set("latitude", lat.toFixed(4));
        archiveUrl.searchParams.set("longitude", lng.toFixed(4));
        archiveUrl.searchParams.set("start_date", startDate);
        archiveUrl.searchParams.set("end_date", endDate);
        archiveUrl.searchParams.set(
          "daily",
          "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum"
        );
        archiveUrl.searchParams.set("timezone", "auto");

        const archRes = await fetch(archiveUrl.toString(), {
          signal: AbortSignal.timeout(5500),
          cache: "no-store",
        });

        if (archRes.ok) {
          const archJson = (await archRes.json()) as {
            daily?: {
              time?: string[];
              weather_code?: (number | null)[];
              temperature_2m_max?: (number | null)[];
              temperature_2m_min?: (number | null)[];
              precipitation_sum?: (number | null)[];
            };
          };

          const byRefDate = new Map<
            string,
            { code: number; min: number; max: number; precipMm: number }
          >();
          const aTimes = archJson.daily?.time ?? [];
          const aCodes = archJson.daily?.weather_code ?? [];
          const aMax = archJson.daily?.temperature_2m_max ?? [];
          const aMin = archJson.daily?.temperature_2m_min ?? [];
          const aPrecip = archJson.daily?.precipitation_sum ?? [];

          for (let i = 0; i < aTimes.length; i++) {
            const t = aTimes[i];
            if (!t) continue;
            if (typeof aMin[i] !== "number" || typeof aMax[i] !== "number") continue;
            byRefDate.set(t, {
              code: typeof aCodes[i] === "number" ? aCodes[i]! : 2,
              min: Math.round(aMin[i]!),
              max: Math.round(aMax[i]!),
              precipMm: typeof aPrecip[i] === "number" ? aPrecip[i]! : 0,
            });
          }

          for (const { orig, ref } of refPairs) {
            const hit = byRefDate.get(ref);
            if (!hit) continue;
            const desc = describeWmoWeatherCode(hit.code);
            daysResult[orig] = {
              date: orig,
              source: "historical",
              weatherCode: hit.code,
              label: desc.label,
              icon: desc.icon,
              tempMin: hit.min,
              tempMax: hit.max,
              rainProb: hit.precipMm >= 1 ? Math.min(90, Math.round(hit.precipMm * 10)) : null,
            };
          }
        }
      }
    } catch {
      // Bỏ qua lỗi mạng/timeout
    }
  }

  const payload: WeatherApiResponse = {
    current: currentWeather,
    days: daysResult,
  };

  if (currentWeather || Object.keys(daysResult).length > 0) {
    WEATHER_CACHE.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    });
  }

  return NextResponse.json(payload);
}

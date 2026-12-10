export type WeatherIconKind =
  | "sun"
  | "partly-cloudy"
  | "cloud"
  | "fog"
  | "rain"
  | "storm"
  | "snow";

export interface HourlyWeatherPoint {
  hour: number; // 0..23
  tempC: number;
  weatherCode: number;
  rainProb: number | null;
}

export interface DayWeatherInfo {
  date: string; // YYYY-MM-DD
  source: "forecast" | "historical";
  weatherCode: number;
  label: string;
  icon: WeatherIconKind;
  tempMin: number;
  tempMax: number;
  rainProb: number | null;
  hourly?: Record<number, HourlyWeatherPoint>;
}

export interface CurrentWeatherInfo {
  tempC: number;
  weatherCode: number;
  label: string;
  icon: WeatherIconKind;
}

export interface WeatherApiResponse {
  current: CurrentWeatherInfo | null;
  days: Record<string, DayWeatherInfo>;
}

export function describeWmoWeatherCode(code: number): {
  label: string;
  icon: WeatherIconKind;
} {
  if (code === 0) {
    return { label: "Trời quang", icon: "sun" };
  }
  if (code === 1 || code === 2) {
    return { label: "Nắng nhẹ", icon: "partly-cloudy" };
  }
  if (code === 3) {
    return { label: "Nhiều mây", icon: "cloud" };
  }
  if (code === 45 || code === 48) {
    return { label: "Sương mù", icon: "fog" };
  }
  if (code >= 51 && code <= 57) {
    return { label: "Mưa phùn", icon: "rain" };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: code === 65 || code === 82 ? "Mưa to" : "Mưa rào", icon: "rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: "Tuyết rơi", icon: "snow" };
  }
  if (code >= 95) {
    return { label: "Mưa dông", icon: "storm" };
  }
  return { label: "Có mây", icon: "partly-cloudy" };
}

/**
 * Tìm khung giờ gần nhất (0..23) từ chuỗi start_time "HH:mm" để gắn dự báo theo giờ vào từng hoạt động.
 */
export function pickHourlyWeatherForTime(
  dayWeather: DayWeatherInfo | undefined,
  startTime: string | null | undefined
): HourlyWeatherPoint | null {
  if (!dayWeather?.hourly || !startTime) return null;
  const match = startTime.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  const roundedHour = minute >= 30 && hour < 23 ? hour + 1 : hour;
  return dayWeather.hourly[roundedHour] ?? dayWeather.hourly[hour] ?? null;
}

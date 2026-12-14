import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  MAX_ROUTE_API_STOPS,
  buildEstimatedDistanceMatrix,
  computeRouteMetricsFromMatrix,
  optimizeStopOrder,
  type RouteStop,
} from "@/lib/route-optimizer";

const routeRequestSchema = z.object({
  stops: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        name: z.string().min(1).max(200),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        itemId: z.string().optional(),
      })
    )
    .min(2)
    .max(MAX_ROUTE_API_STOPS),
  optimize: z.boolean().optional().default(false),
  keepFirst: z.boolean().optional().default(true),
  includeGeometry: z.boolean().optional().default(false),
  mode: z.enum(["d", "w", "r"]).optional().default("d"),
});

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      type?: string;
      coordinates?: Array<[number, number]>;
    };
    legs?: Array<{
      steps?: Array<{
        geometry?: {
          coordinates?: Array<[number, number]>;
        };
      }>;
    }>;
  }>;
}

async function fetchOsrmGeometry(
  stops: RouteStop[],
  mode: "d" | "w" | "r"
): Promise<{
  coordinates: Array<[number, number]>; // [lat, lng]
  legGeometries: Array<Array<[number, number]>>; // mỗi chặng i -> i+1
  distanceKm: number;
  durationMin: number;
  source: "osrm";
} | null> {
  const coords = stops.map((s) => `${s.lng},${s.lat}`).join(";");
  const profiles = mode === "w" ? ["foot", "driving"] : ["driving"];

  for (const profile of profiles) {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson&steps=true`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "TravelDogsLocalApp/2.0",
        },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as OsrmRouteResponse;
      const route = json.routes?.[0];
      const rawCoords = route?.geometry?.coordinates;
      if (
        json.code === "Ok" &&
        Array.isArray(rawCoords) &&
        rawCoords.length >= 2 &&
        typeof route?.distance === "number" &&
        typeof route?.duration === "number"
      ) {
        const distanceKm = Number((route.distance / 1000).toFixed(2));
        // Nếu chế độ đi bộ mà phải fallback profile driving thì ước tính tốc độ đi bộ ~4.8 km/h
        const durationMin =
          mode === "w" && profile !== "foot"
            ? Math.max(1, Math.round((distanceKm / 4.8) * 60))
            : Math.max(1, Math.round(route.duration / 60));

        const legGeometries: Array<Array<[number, number]>> = (
          route.legs ?? []
        ).map((leg, legIdx) => {
          const pts: Array<[number, number]> = [];
          for (const step of leg.steps ?? []) {
            for (const [lng, lat] of step.geometry?.coordinates ?? []) {
              const prev = pts[pts.length - 1];
              if (!prev || prev[0] !== lat || prev[1] !== lng) {
                pts.push([lat, lng]);
              }
            }
          }
          if (pts.length >= 2) return pts;
          const a = stops[legIdx];
          const b = stops[legIdx + 1];
          return a && b
            ? [
                [a.lat, a.lng],
                [b.lat, b.lng],
              ]
            : [];
        });

        return {
          coordinates: rawCoords.map(([lng, lat]) => [lat, lng]),
          legGeometries,
          distanceKm,
          durationMin,
          source: "osrm",
        };
      }
    } catch {
      // Thử profile dự phòng hoặc fallback estimate
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

interface OsrmTableResponse {
  code?: string;
  distances?: Array<Array<number | null>>;
  durations?: Array<Array<number | null>>;
}

async function fetchOsrmMatrix(
  stops: RouteStop[]
): Promise<{ distancesKm: number[][]; durationsMin: number[][] } | null> {
  const coords = stops.map((s) => `${s.lng},${s.lat}`).join(";");
  const url = `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=distance,duration`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2600);
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "TravelDogsLocalApp/2.0",
      },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as OsrmTableResponse;
    if (
      json.code !== "Ok" ||
      !Array.isArray(json.distances) ||
      !Array.isArray(json.durations) ||
      json.distances.length !== stops.length
    ) {
      return null;
    }

    const fallbackKm = buildEstimatedDistanceMatrix(stops);
    const distancesKm = json.distances.map((row, i) =>
      row.map((val, j) =>
        typeof val === "number" && Number.isFinite(val)
          ? val / 1000
          : fallbackKm[i][j]
      )
    );
    const durationsMin = json.durations.map((row, i) =>
      row.map((val, j) =>
        typeof val === "number" && Number.isFinite(val)
          ? val / 60
          : (distancesKm[i][j] / 26) * 60
      )
    );

    return { distancesKm, durationsMin };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function reorderMatrix(
  matrix: number[][],
  indices: number[]
): number[][] {
  return indices.map((r) => indices.map((c) => matrix[r][c]));
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const limit = checkRateLimit(`places-route:${user.id}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Thao tác quá nhanh. Thử lại sau ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = routeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Cần ít nhất 2 điểm dừng hợp lệ để tính chuỗi chỉ đường" },
      { status: 400 }
    );
  }

  const { stops, optimize, keepFirst, includeGeometry, mode } = parsed.data;
  const osrm = await fetchOsrmMatrix(stops);

  const source: "osrm" | "estimate" = osrm ? "osrm" : "estimate";
  const matrixKm = osrm ? osrm.distancesKm : buildEstimatedDistanceMatrix(stops);
  const matrixMin = osrm?.durationsMin;

  const currentMetrics = computeRouteMetricsFromMatrix(
    stops,
    matrixKm,
    source,
    matrixMin
  );

  if (!optimize) {
    let geometry: Array<[number, number]> | undefined;
    let legGeometries: Array<Array<[number, number]>> | undefined;
    let routeDistanceKm: number | undefined;
    let routeDurationMin: number | undefined;
    let geometrySource: "osrm" | "estimate" | undefined;

    if (includeGeometry) {
      const geo = await fetchOsrmGeometry(stops, mode);
      if (geo) {
        geometry = geo.coordinates;
        legGeometries = geo.legGeometries;
        routeDistanceKm = geo.distanceKm;
        routeDurationMin = geo.durationMin;
        geometrySource = "osrm";
      } else {
        geometry = stops.map((s) => [s.lat, s.lng]);
        legGeometries = stops.slice(0, -1).map((s, i) => [
          [s.lat, s.lng],
          [stops[i + 1].lat, stops[i + 1].lng],
        ]);
        routeDistanceKm = currentMetrics.totalDistanceKm;
        routeDurationMin =
          mode === "w"
            ? Math.max(1, Math.round((currentMetrics.totalDistanceKm / 4.8) * 60))
            : currentMetrics.totalDurationMin;
        geometrySource = "estimate";
      }
    }

    return NextResponse.json({
      stops,
      metrics: currentMetrics,
      ...(includeGeometry
        ? {
            geometry,
            legGeometries,
            routeDistanceKm,
            routeDurationMin,
            geometrySource,
          }
        : {}),
    });
  }

  const result = optimizeStopOrder(stops, {
    keepFirst,
    distanceMatrixKm: matrixKm,
  });

  const indexById = new Map(stops.map((s, idx) => [s.id, idx]));
  const newIndices = result.orderedStops.map((s) => indexById.get(s.id) ?? 0);
  const reorderedKm = reorderMatrix(matrixKm, newIndices);
  const reorderedMin = matrixMin
    ? reorderMatrix(matrixMin, newIndices)
    : undefined;

  const optimizedMetrics = computeRouteMetricsFromMatrix(
    result.orderedStops,
    reorderedKm,
    source,
    reorderedMin
  );

  return NextResponse.json({
    stops: result.orderedStops,
    metrics: optimizedMetrics,
    originalDistanceKm: result.originalDistanceKm,
    optimizedDistanceKm: result.optimizedDistanceKm,
    savedKm: result.savedKm,
    changed: result.changed,
  });
}

export interface RouteStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** ID hoạt động lịch trình tương ứng (nếu mở từ 1 ngày lịch trình) */
  itemId?: string;
}

export interface RouteLegMetric {
  fromId: string;
  toId: string;
  distanceKm: number;
  durationMin: number;
}

export interface RouteSummaryMetrics {
  legs: RouteLegMetric[];
  totalDistanceKm: number;
  totalDurationMin: number;
  source: "osrm" | "estimate";
}

export interface OptimizeRouteResult<T extends RouteStop> {
  orderedStops: T[];
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  savedKm: number;
  changed: boolean;
}

export const MAX_ROUTE_API_STOPS = 15;

const EARTH_RADIUS_KM = 6371;
// Hệ số đường bộ thực tế (đường phố Việt Nam / đồi núi Đà Lạt thường dài hơn đường chim bay ~1.28x)
const ROAD_TORTUOSITY_FACTOR = 1.28;
const AVG_CITY_SPEED_KMH = 26;

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function buildEstimatedDistanceMatrix(
  stops: Array<{ lat: number; lng: number }>
): number[][] {
  return stops.map((a, i) =>
    stops.map((b, j) =>
      i === j ? 0 : haversineKm(a, b) * ROAD_TORTUOSITY_FACTOR
    )
  );
}

export function computeRouteMetricsFromMatrix(
  stops: RouteStop[],
  matrixKm: number[][],
  source: "osrm" | "estimate" = "estimate",
  durationMatrixMin?: number[][]
): RouteSummaryMetrics {
  const legs: RouteLegMetric[] = [];
  let totalDistanceKm = 0;
  let totalDurationMin = 0;

  for (let i = 0; i < stops.length - 1; i += 1) {
    const dist = Number((matrixKm[i]?.[i + 1] ?? 0).toFixed(2));
    const dur = durationMatrixMin
      ? Math.max(1, Math.round(durationMatrixMin[i]?.[i + 1] ?? 1))
      : Math.max(1, Math.round((dist / AVG_CITY_SPEED_KMH) * 60));

    legs.push({
      fromId: stops[i].id,
      toId: stops[i + 1].id,
      distanceKm: dist,
      durationMin: dur,
    });
    totalDistanceKm += dist;
    totalDurationMin += dur;
  }

  return {
    legs,
    totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
    totalDurationMin,
    source,
  };
}

function pathDistance(order: number[], matrix: number[][]): number {
  let sum = 0;
  for (let i = 0; i < order.length - 1; i += 1) {
    sum += matrix[order[i]][order[i + 1]];
  }
  return sum;
}

/**
 * Tối ưu thứ tự chuỗi điểm dừng (A -> B -> C -> D...) để tìm tổng quãng đường ngắn nhất.
 * - Mặc định giữ cố định điểm xuất phát đầu tiên (`keepFirst = true`) để đúng thực tế lịch trình.
 * - Với <= 9 điểm: tìm nghiệm tối ưu tuyệt đối (exact branch-and-bound).
 * - Với > 9 điểm: Nearest Neighbor + 2-opt.
 */
export function optimizeStopOrder<T extends RouteStop>(
  stops: T[],
  options?: {
    keepFirst?: boolean;
    distanceMatrixKm?: number[][];
  }
): OptimizeRouteResult<T> {
  const n = stops.length;
  const keepFirst = options?.keepFirst ?? true;

  if (n <= 2) {
    const matrix = options?.distanceMatrixKm ?? buildEstimatedDistanceMatrix(stops);
    const d = Number(
      pathDistance(
        stops.map((_, i) => i),
        matrix
      ).toFixed(1)
    );
    return {
      orderedStops: [...stops],
      originalDistanceKm: d,
      optimizedDistanceKm: d,
      savedKm: 0,
      changed: false,
    };
  }

  const matrix =
    options?.distanceMatrixKm && options.distanceMatrixKm.length === n
      ? options.distanceMatrixKm
      : buildEstimatedDistanceMatrix(stops);

  const originalOrder = stops.map((_, i) => i);
  const originalDist = pathDistance(originalOrder, matrix);

  let bestOrder = [...originalOrder];
  let bestDist = originalDist;

  if (n <= 9) {
    // Branch-and-bound exact TSP path solver (rất nhanh với <= 9 điểm)
    const visited = new Array<boolean>(n).fill(false);
    const current = new Array<number>(n);

    const dfs = (depth: number, currentDist: number) => {
      if (currentDist >= bestDist - 1e-6) return;
      if (depth === n) {
        bestDist = currentDist;
        bestOrder = [...current];
        return;
      }
      const prev = current[depth - 1];
      for (let next = 0; next < n; next += 1) {
        if (visited[next]) continue;
        visited[next] = true;
        current[depth] = next;
        dfs(depth + 1, currentDist + matrix[prev][next]);
        visited[next] = false;
      }
    };

    const startCandidates = keepFirst ? [0] : originalOrder;
    for (const startIdx of startCandidates) {
      visited[startIdx] = true;
      current[0] = startIdx;
      dfs(1, 0);
      visited[startIdx] = false;
    }
  } else {
    // Nearest Neighbor + 2-opt cho danh sách dài (> 9 điểm)
    const startCandidates = keepFirst ? [0] : originalOrder;
    for (const startIdx of startCandidates) {
      const visited = new Array<boolean>(n).fill(false);
      const order = [startIdx];
      visited[startIdx] = true;
      while (order.length < n) {
        const last = order[order.length - 1];
        let nearest = -1;
        let nearestDist = Infinity;
        for (let i = 0; i < n; i += 1) {
          if (!visited[i] && matrix[last][i] < nearestDist) {
            nearestDist = matrix[last][i];
            nearest = i;
          }
        }
        visited[nearest] = true;
        order.push(nearest);
      }

      // 2-opt refinement (giữ nguyên điểm đầu nếu keepFirst)
      const minI = keepFirst ? 1 : 0;
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = minI; i < n - 1; i += 1) {
          for (let j = i + 1; j < n; j += 1) {
            const candidate = [
              ...order.slice(0, i),
              ...order.slice(i, j + 1).reverse(),
              ...order.slice(j + 1),
            ];
            const d = pathDistance(candidate, matrix);
            if (d + 1e-6 < pathDistance(order, matrix)) {
              order.splice(0, n, ...candidate);
              improved = true;
            }
          }
        }
      }

      const finalDist = pathDistance(order, matrix);
      if (finalDist + 1e-6 < bestDist) {
        bestDist = finalDist;
        bestOrder = order;
      }
    }
  }

  const changed = bestOrder.some((idx, pos) => idx !== pos);
  const origRounded = Number(originalDist.toFixed(1));
  const optRounded = Number(bestDist.toFixed(1));
  const savedKm = Math.max(0, Number((origRounded - optRounded).toFixed(1)));

  return {
    orderedStops: bestOrder.map((idx) => stops[idx]),
    originalDistanceKm: origRounded,
    optimizedDistanceKm: optRounded,
    savedKm,
    changed,
  };
}

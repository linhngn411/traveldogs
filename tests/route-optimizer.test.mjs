import test from "node:test";
import assert from "node:assert/strict";
import {
  buildEstimatedDistanceMatrix,
  computeRouteMetricsFromMatrix,
  optimizeStopOrder,
} from "../src/lib/route-optimizer.ts";
import {
  buildGoogleMapsMultiStopEmbedUrl,
  buildGoogleMapsMultiStopExternalUrl,
} from "../src/lib/google-maps-url.ts";

test("optimizeStopOrder reorders A -> B -> C -> D to shorter A -> C -> D -> B", () => {
  // Bến xe (A) gần C (Đông Cafe) và D (Bánh Căn Lệ), trong khi B (Đồi Chè Cầu Đất) ở rất xa
  const stops = [
    { id: "A", name: "Bến xe Đà Lạt", lat: 11.9269, lng: 108.4455 },
    { id: "B", name: "Đồi Chè Cầu Đất", lat: 11.8602, lng: 108.5672 },
    { id: "C", name: "Bánh Căn Lệ", lat: 11.9423, lng: 108.4506 },
    { id: "D", name: "Hồ Xuân Hương", lat: 11.9412, lng: 108.4453 },
  ];

  const res = optimizeStopOrder(stops, { keepFirst: true });

  assert.equal(res.orderedStops[0].id, "A");
  assert.equal(res.orderedStops[res.orderedStops.length - 1].id, "B");
  assert.equal(res.changed, true);
  assert.ok(res.optimizedDistanceKm < res.originalDistanceKm);
  assert.ok(res.savedKm > 5);

  const matrix = buildEstimatedDistanceMatrix(res.orderedStops);
  const metrics = computeRouteMetricsFromMatrix(res.orderedStops, matrix);
  assert.equal(metrics.legs.length, 3);
  assert.ok(metrics.totalDistanceKm > 0);
  assert.ok(metrics.totalDurationMin > 0);
});

test("buildGoogleMapsMultiStopEmbedUrl builds valid A -> B -> C -> D embed & external URLs", () => {
  const stops = [
    { lat: 11.9269, lng: 108.4455 },
    { lat: 11.9412, lng: 108.4453 },
    { lat: 11.9423, lng: 108.4506 },
    { lat: 11.8602, lng: 108.5672 },
  ];

  const embed = buildGoogleMapsMultiStopEmbedUrl({ stops, mode: "d" });
  assert.ok(embed.includes("saddr=11.9269%2C108.4455"));
  assert.ok(embed.includes("to%3A11.9423%2C108.4506"));
  assert.ok(embed.includes("to%3A11.8602%2C108.5672"));
  assert.ok(embed.includes("output=embed"));

  const ext = buildGoogleMapsMultiStopExternalUrl(stops, "d");
  assert.equal(
    ext,
    "https://www.google.com/maps/dir/11.9269,108.4455/11.9412,108.4453/11.9423,108.4506/11.8602,108.5672/?travelmode=driving"
  );
});

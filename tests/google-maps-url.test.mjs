import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGoogleMapsDirectionsEmbedUrl,
  buildGoogleMapsEmbedUrl,
  parseCoordsFromGoogleMapsInput,
} from "../src/lib/google-maps-url.ts";

test("buildGoogleMapsEmbedUrl generates valid Google Maps embed URL", () => {
  const url = buildGoogleMapsEmbedUrl({
    query: "Quảng trường Lâm Viên, Đà Lạt",
    layer: "m",
  });
  assert.ok(url.startsWith("https://maps.google.com/maps?"));
  assert.ok(url.includes("output=embed"));
  assert.ok(url.includes("hl=vi"));
});

test("buildGoogleMapsDirectionsEmbedUrl builds in-app route embed URL", () => {
  const url = buildGoogleMapsDirectionsEmbedUrl({
    origin: "11.9455,108.4362",
    destination: "11.9358,108.4416",
    mode: "d",
  });
  assert.ok(url.startsWith("https://maps.google.com/maps?"));
  assert.ok(url.includes("saddr=11.9455%2C108.4362"));
  assert.ok(url.includes("daddr=11.9358%2C108.4416"));
  assert.ok(url.includes("dirflg=d"));
  assert.ok(url.includes("output=embed"));
});

test("parseCoordsFromGoogleMapsInput extracts lat/lng from common Google Maps URLs", () => {
  assert.deepEqual(
    parseCoordsFromGoogleMapsInput(
      "https://www.google.com/maps/place/Da+Lat/@11.9455,108.4362,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d11.9461!4d108.4379"
    ),
    { lat: 11.9461, lng: 108.4379 }
  );

  assert.deepEqual(
    parseCoordsFromGoogleMapsInput(
      "https://www.google.com/maps/@11.9358,108.4416,15z"
    ),
    { lat: 11.9358, lng: 108.4416 }
  );

  assert.deepEqual(
    parseCoordsFromGoogleMapsInput("10.7725, 106.6980"),
    { lat: 10.7725, lng: 106.698 }
  );

  assert.equal(parseCoordsFromGoogleMapsInput("not a coord"), null);
});

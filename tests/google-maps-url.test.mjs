import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGoogleMapsDirectionsEmbedUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsExternalUrl,
  extractGoogleMapsCid,
  isCoordinateOnlyGoogleMapsUrl,
  isGoogleMapsUrl,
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

test("Google Maps CID and short URLs are detected and embedded cleanly", () => {
  const sample =
    "google.com/maps?cid=6893897880877421076&g_mp=CiVnb29nbGUubWFwcy5wbGFjZXMudjEuUGxhY2VzLkdldFBsYWNlEAMYASAF";
  assert.equal(isGoogleMapsUrl(sample), true);
  assert.equal(isGoogleMapsUrl("https://maps.app.goo.gl/abc123"), true);
  assert.equal(isGoogleMapsUrl("https://evil.example.com/maps?cid=123"), false);
  assert.equal(extractGoogleMapsCid(sample), "6893897880877421076");

  const embed = buildGoogleMapsEmbedUrl({ cid: "6893897880877421076" });
  assert.ok(embed.includes("cid=6893897880877421076"));
  assert.ok(embed.includes("output=embed"));

  assert.deepEqual(
    parseCoordsFromGoogleMapsInput(
      "https://maps.google.com/maps/api/staticmap?center=11.9455%2C108.4362&zoom=16"
    ),
    { lat: 11.9455, lng: 108.4362 }
  );
});

test("extractGoogleMapsCid decodes hex FTID from /maps/place/ URLs and ignores 0x0", () => {
  const canThoBusStation =
    "https://www.google.com/maps/place/B%E1%BA%BFn+Xe+Trung+T%C3%A2m+C%E1%BA%A7n+Th%C6%A1/@10.0043688,105.7708768,786m/data=!3m1!1e3!4m6!3m5!1s0x31a089d21882cebb:0x9b17526ed76ddbe0!8m2!3d10.0057301!4d105.772761!16s%2Fg%2F11c0w15p87?entry=ttu&g_ep=EgoyMDI2MTIwNy4wIKXMDSoASAFQAw%3D%3D";
  assert.equal(extractGoogleMapsCid(canThoBusStation), "11175491636357356512");

  const dongCafe =
    "https://www.google.com/maps/place/%C4%91%C3%B4ng+cafe/@11.9402812,108.461762,17z/data=!3m1!4b1!4m6!3m5!1s0x3171130042000447:0x5fac0b98e3845214!8m2!3d11.9402812!4d108.461762!16s%2Fg%2F11ntdflcc7";
  assert.equal(extractGoogleMapsCid(dongCafe), "6893897880877421076");

  const encodedColon =
    "https://www.google.com/maps/place/Test/@10.0,105.7,17z/data=!3m5!1s0x31a089d21882cebb%3A0x9b17526ed76ddbe0";
  assert.equal(extractGoogleMapsCid(encodedColon), "11175491636357356512");

  const zeroFtid =
    "https://www.google.com/maps/place/Test/@10.0,105.7,17z/data=!3m5!1s0x0:0x0";
  assert.equal(extractGoogleMapsCid(zeroFtid), null);

  const embed = buildGoogleMapsEmbedUrl({
    cid: extractGoogleMapsCid(canThoBusStation) ?? undefined,
    lat: 10.00573,
    lng: 105.772761,
  });
  assert.ok(embed.includes("cid=11175491636357356512"));
  assert.ok(embed.includes("output=embed"));
});

test("buildGoogleMapsExternalUrl preserves saved place links instead of raw lat/lng", () => {
  const canThoBusStation =
    "https://www.google.com/maps/place/B%E1%BA%BFn+Xe+Trung+T%C3%A2m+C%E1%BA%A7n+Th%C6%A1/@10.0043688,105.7708768,786m/data=!3m1!1e3!4m6!3m5!1s0x31a089d21882cebb:0x9b17526ed76ddbe0!8m2!3d10.0057301!4d105.772761!16s%2Fg%2F11c0w15p87?entry=ttu&g_ep=EgoyMDI2MTIwNy4wIKXMDSoASAFQAw%3D%3D";

  assert.equal(isCoordinateOnlyGoogleMapsUrl(canThoBusStation), false);
  assert.equal(
    isCoordinateOnlyGoogleMapsUrl(
      "https://www.google.com/maps/search/?api=1&query=10.00573,105.772761"
    ),
    true
  );

  // Giữ nguyên link địa điểm đã lưu khi mở Google Maps
  assert.equal(
    buildGoogleMapsExternalUrl({
      googleMapsUri: canThoBusStation,
      lat: 10.00573,
      lng: 105.772761,
    }),
    canThoBusStation
  );

  // Khi chỉ có link tọa độ thuần nhưng có CID -> mở theo CID địa điểm
  assert.equal(
    buildGoogleMapsExternalUrl({
      googleMapsUri:
        "https://www.google.com/maps/search/?api=1&query=10.00573,105.772761",
      cid: "11175491636357356512",
      lat: 10.00573,
      lng: 105.772761,
    }),
    "https://www.google.com/maps?cid=11175491636357356512"
  );

  // Fallback cuối cùng khi chỉ có tọa độ
  assert.equal(
    buildGoogleMapsExternalUrl({
      lat: 10.00573,
      lng: 105.772761,
    }),
    "https://www.google.com/maps/search/?api=1&query=10.00573,105.772761"
  );
});

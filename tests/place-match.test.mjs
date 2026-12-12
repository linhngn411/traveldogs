import test from "node:test";
import assert from "node:assert/strict";
import { findMatchingSavedPlace, normalizePlaceName, resolvePlaceCid } from "../src/lib/google-maps-url.ts";

const USER_SAMPLE_URL =
  "https://www.google.com/maps/place/L%E1%BA%A9u+B%C3%B2+N%E1%BB%93i+%C4%90%E1%BA%A5t+-+The+Lab+%C4%90%C3%A0+L%E1%BA%A1t/@11.9213935,108.4335401,1170m/data=!3m2!1e3!4b1!4m6!3m5!1s0x3171138aca584bcd:0xc0185875e3b45251!8m2!3d11.9213935!4d108.436115!16s%2Fg%2F11qqk0v7mb?entry=ttu&g_ep=EgoyMDI2MTIwOS4wIKXMDSoASAFQAw%3D%3D";

test("findMatchingSavedPlace detects duplicate place across different Google Maps link formats", () => {
  const saved = [
    {
      id: "place-1",
      google_place_id: "gmaps-cid-13841911092427969105",
      name: "Lẩu Bò Nồi Đất - The Lab Đà Lạt",
      lat: 11.921394,
      lng: 108.436115,
      google_maps_uri: USER_SAMPLE_URL,
    },
  ];

  // 1. Dán lại đúng link cũ (kèm query tracking khác)
  const sameUrlMatch = findMatchingSavedPlace(saved, {
    googlePlaceId: "gmaps-cid-13841911092427969105",
    name: "Lẩu Bò Nồi Đất - The Lab Đà Lạt",
    lat: 11.921394,
    lng: 108.436115,
    googleMapsUri: USER_SAMPLE_URL.replace("entry=ttu", "entry=gps"),
  });
  assert.equal(sameUrlMatch?.id, "place-1");

  // 2. Link ?cid=... trỏ cùng địa điểm (dù googlePlaceId bị trống hoặc khác format)
  const cidFromUrl = resolvePlaceCid(null, USER_SAMPLE_URL);
  assert.ok(cidFromUrl);
  const cidMatch = findMatchingSavedPlace(saved, {
    googlePlaceId: null,
    name: "Lẩu Bò Nồi Đất",
    lat: 11.92139,
    lng: 108.43611,
    googleMapsUri: `https://maps.google.com/?cid=${cidFromUrl}`,
  });
  assert.equal(cidMatch?.id, "place-1");

  // 3. Link chỉ có tọa độ @camera + tên giống nhau (~280m lệch tâm camera)
  const cameraOffsetMatch = findMatchingSavedPlace(saved, {
    googlePlaceId: "gmaps-11.921394-108.43354",
    name: "Lẩu Bò Nồi Đất - The Lab Đà Lạt",
    lat: 11.921394,
    lng: 108.43354,
    googleMapsUri:
      "https://www.google.com/maps/place/L%E1%BA%A9u+B%C3%B2+N%E1%BB%93i+%C4%90%E1%BA%A5t+-+The+Lab+%C4%90%C3%A0+L%E1%BA%A1t/@11.9213935,108.4335401,17z",
  });
  assert.equal(cameraOffsetMatch?.id, "place-1");

  // 4. Địa điểm tìm qua Photon/Google Places tại cùng vị trí nhưng khác google_place_id
  const searchMatch = findMatchingSavedPlace(saved, {
    googlePlaceId: "photon-9999",
    name: "Lẩu Bò Nồi Đất",
    lat: 11.92145,
    lng: 108.43615,
    googleMapsUri: null,
  });
  assert.equal(searchMatch?.id, "place-1");
});

test("findMatchingSavedPlace does not merge two distinct places at the same building", () => {
  const saved = [
    {
      id: "place-coffee",
      google_place_id: "gmaps-cid-1111111111",
      name: "Highlands Coffee",
      lat: 11.9404,
      lng: 108.4583,
      google_maps_uri: "https://maps.google.com/?cid=1111111111",
    },
  ];

  const distinct = findMatchingSavedPlace(saved, {
    googlePlaceId: "gmaps-cid-2222222222",
    name: "CGV Cinemas Đà Lạt",
    lat: 11.9404,
    lng: 108.4583,
    googleMapsUri: "https://maps.google.com/?cid=2222222222",
  });
  assert.equal(distinct, null);
  assert.equal(normalizePlaceName("Lẩu Bò Nồi Đất - Đà Lạt"), "lau bo noi dat da lat");
});

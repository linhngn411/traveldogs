import test from "node:test";
import assert from "node:assert/strict";
import {
  describeWmoWeatherCode,
  pickHourlyWeatherForTime,
} from "../src/lib/weather.ts";

test("describeWmoWeatherCode maps WMO codes to Vietnamese labels and icons", () => {
  assert.deepEqual(describeWmoWeatherCode(0), {
    label: "Trời quang",
    icon: "sun",
  });
  assert.deepEqual(describeWmoWeatherCode(2), {
    label: "Nắng nhẹ",
    icon: "partly-cloudy",
  });
  assert.deepEqual(describeWmoWeatherCode(61), {
    label: "Mưa rào",
    icon: "rain",
  });
  assert.deepEqual(describeWmoWeatherCode(95), {
    label: "Mưa dông",
    icon: "storm",
  });
});

test("pickHourlyWeatherForTime matches nearest hourly slot for activity start_time", () => {
  const dayWeather = {
    date: "2026-12-18",
    source: "forecast",
    weatherCode: 2,
    label: "Nắng nhẹ",
    icon: "partly-cloudy",
    tempMin: 16,
    tempMax: 24,
    rainProb: 20,
    hourly: {
      8: { hour: 8, tempC: 18, weatherCode: 1, rainProb: 10 },
      9: { hour: 9, tempC: 20, weatherCode: 2, rainProb: 15 },
      14: { hour: 14, tempC: 24, weatherCode: 61, rainProb: 60 },
    },
  };

  assert.equal(pickHourlyWeatherForTime(dayWeather, "08:15")?.tempC, 18);
  assert.equal(pickHourlyWeatherForTime(dayWeather, "08:45")?.tempC, 20);
  assert.equal(pickHourlyWeatherForTime(dayWeather, "14:00")?.rainProb, 60);
  assert.equal(pickHourlyWeatherForTime(dayWeather, ""), null);
});

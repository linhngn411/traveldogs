import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDateTime24,
  formatTime24,
  normalizeTime24,
} from "../src/lib/utils.ts";
import { createItineraryItemSchema } from "../src/lib/validators.ts";

test("normalizeTime24 converts 24h, compact, and AM/PM strings cleanly to 24h HH:mm", () => {
  assert.equal(normalizeTime24("08:30"), "08:30");
  assert.equal(normalizeTime24("8:5"), "08:05");
  assert.equal(normalizeTime24("00:00"), "00:00");
  assert.equal(normalizeTime24("23:59"), "23:59");
  assert.equal(normalizeTime24("1430"), "14:30");
  assert.equal(normalizeTime24("2:30 PM"), "14:30");
  assert.equal(normalizeTime24("12:00 AM"), "00:00");
  assert.equal(normalizeTime24("12:15 PM"), "12:15");
  assert.equal(normalizeTime24("07:45 CH"), "19:45");
  assert.equal(normalizeTime24("25:00"), "");
  assert.equal(normalizeTime24("14:60"), "");
  assert.equal(normalizeTime24(""), "");
  assert.equal(normalizeTime24(null), "");
});

test("formatTime24 and formatDateTime24 always output 24h format without AM/PM", () => {
  assert.equal(formatTime24("19:05"), "19:05");
  assert.equal(formatTime24("7:05 PM"), "19:05");
  assert.equal(formatTime24(null), "--:--");
  assert.equal(formatTime24("", ""), "");

  const afternoon = new Date(2026, 11, 10, 15, 7, 0);
  assert.equal(formatDateTime24(afternoon), "15:07 10/12");

  const midnight = new Date(2026, 0, 5, 0, 9, 0);
  assert.equal(formatDateTime24(midnight), "00:09 05/01");
});

test("createItineraryItemSchema enforces valid 24h start_time (00:00-23:59)", () => {
  const valid = createItineraryItemSchema.safeParse({
    day_id: "550e8400-e29b-41d4-a716-446655440000",
    title: "Ăn tối",
    start_time: "23:59",
  });
  assert.equal(valid.success, true);

  const invalidHour = createItineraryItemSchema.safeParse({
    day_id: "550e8400-e29b-41d4-a716-446655440000",
    title: "Ăn tối",
    start_time: "24:00",
  });
  assert.equal(invalidHour.success, false);

  const invalidMinute = createItineraryItemSchema.safeParse({
    day_id: "550e8400-e29b-41d4-a716-446655440000",
    title: "Ăn tối",
    start_time: "12:65",
  });
  assert.equal(invalidMinute.success, false);
});

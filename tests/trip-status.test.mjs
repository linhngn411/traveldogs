import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyTripStatus,
  getTripCountdownParts,
  groupAndSortTrips,
  normalizeCollapsedSections,
} from "../src/lib/trip-status.ts";

test("classifyTripStatus splits ongoing, upcoming, and completed trips accurately", () => {
  const today = "2026-12-12";

  assert.equal(
    classifyTripStatus({ start_date: "2026-12-10", end_date: "2026-12-14" }, today),
    "ongoing"
  );
  assert.equal(
    classifyTripStatus({ start_date: "2026-12-12", end_date: "2026-12-12" }, today),
    "ongoing"
  );
  assert.equal(
    classifyTripStatus({ start_date: "2026-12-20", end_date: "2026-12-25" }, today),
    "upcoming"
  );
  assert.equal(
    classifyTripStatus({ start_date: "2026-12-01", end_date: "2026-12-05" }, today),
    "completed"
  );
  // Chỉ có 1 ngày hoặc chưa chọn ngày
  assert.equal(
    classifyTripStatus({ start_date: "2026-12-12", end_date: null }, today),
    "ongoing"
  );
  assert.equal(
    classifyTripStatus({ start_date: "2026-12-11", end_date: null }, today),
    "completed"
  );
  assert.equal(
    classifyTripStatus({ start_date: null, end_date: null }, today),
    "upcoming"
  );
});

test("getTripCountdownParts calculates remaining days, hours, minutes, and seconds", () => {
  const targetStart = "2026-12-15";
  const targetMs = new Date("2026-12-15T00:00:00").getTime();
  const deltaMs = ((2 * 86_400) + (5 * 3_600) + (17 * 60) + 42) * 1000;

  assert.deepEqual(getTripCountdownParts(targetStart, targetMs - deltaMs), {
    days: 2,
    hours: 5,
    minutes: 17,
    seconds: 42,
    totalSeconds: 2 * 86_400 + 5 * 3_600 + 17 * 60 + 42,
  });
  assert.equal(getTripCountdownParts(targetStart, targetMs), null);
  assert.equal(getTripCountdownParts(targetStart, targetMs + 1000), null);
  assert.equal(getTripCountdownParts(null, targetMs - deltaMs), null);
});

test("groupAndSortTrips groups and orders ongoing, upcoming, and completed trips", () => {
  const today = "2026-12-12";
  const items = [
    {
      id: "done-old",
      trip: { start_date: "2026-01-01", end_date: "2026-01-03", created_at: "2026-01-01T00:00:00Z" },
    },
    {
      id: "done-recent",
      trip: { start_date: "2026-11-10", end_date: "2026-11-15", created_at: "2026-11-01T00:00:00Z" },
    },
    {
      id: "up-later",
      trip: { start_date: "2027-01-10", end_date: "2027-01-12", created_at: "2026-12-01T00:00:00Z" },
    },
    {
      id: "up-undated",
      trip: { start_date: null, end_date: null, created_at: "2026-12-05T00:00:00Z" },
    },
    {
      id: "up-soon",
      trip: { start_date: "2026-12-18", end_date: "2026-12-20", created_at: "2026-12-02T00:00:00Z" },
    },
    {
      id: "now-1",
      trip: { start_date: "2026-12-10", end_date: "2026-12-15", created_at: "2026-12-01T00:00:00Z" },
    },
  ];

  const grouped = groupAndSortTrips(items, today);
  assert.deepEqual(
    grouped.pinned.map((x) => x.id),
    []
  );
  assert.deepEqual(
    grouped.ongoing.map((x) => x.id),
    ["now-1"]
  );
  assert.deepEqual(
    grouped.upcoming.map((x) => x.id),
    ["up-soon", "up-later", "up-undated"]
  );
  assert.deepEqual(
    grouped.completed.map((x) => x.id),
    ["done-recent", "done-old"]
  );

  // Ghim dự án đã hoàn thành & sắp tới lên đầu trang
  const withPinned = items.map((it) =>
    it.id === "done-old"
      ? { ...it, pinned_at: "2026-12-12T10:00:00Z" }
      : it.id === "up-later"
        ? { ...it, pinned_at: "2026-12-12T12:00:00Z" }
        : it
  );
  const groupedPinned = groupAndSortTrips(withPinned, today);
  assert.deepEqual(
    groupedPinned.pinned.map((x) => x.id),
    ["up-later", "done-old"]
  );
  assert.deepEqual(
    groupedPinned.upcoming.map((x) => x.id),
    ["up-soon", "up-undated"]
  );
  assert.deepEqual(
    groupedPinned.completed.map((x) => x.id),
    ["done-recent"]
  );
});

test("normalizeCollapsedSections retains only valid collapsed section keys", () => {
  assert.deepEqual(normalizeCollapsedSections(null), {});
  assert.deepEqual(normalizeCollapsedSections("invalid"), {});
  assert.deepEqual(
    normalizeCollapsedSections({
      pinned: false,
      ongoing: true,
      upcoming: "true",
      completed: true,
      unknown: true,
    }),
    {
      ongoing: true,
      completed: true,
    }
  );
});

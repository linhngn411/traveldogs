import test from "node:test";
import assert from "node:assert/strict";
import { findOngoingItineraryItem } from "../src/lib/itinerary-current.ts";

const days = [
  {
    id: "day-1",
    trip_id: "t1",
    day_index: 1,
    date: "2026-12-14",
    label: "Ngày 1",
    custom_item_order: 0,
  },
  {
    id: "day-2",
    trip_id: "t1",
    day_index: 2,
    date: "2026-12-15",
    label: "Ngày 2",
    custom_item_order: 0,
  },
];

const items = [
  {
    id: "item-8",
    trip_id: "t1",
    day_id: "day-1",
    place_id: "p1",
    title: "Ăn sáng",
    type: "food",
    start_time: "08:00",
    end_time: null,
    transport: null,
    estimated_cost_vnd: 0,
    pre_book: false,
    note: null,
    sort_order: 0,
    created_by: "u1",
    created_at: "",
  },
  {
    id: "item-9",
    trip_id: "t1",
    day_id: "day-1",
    place_id: "p2",
    title: "Cà phê sáng",
    type: "coffee",
    start_time: "09:00",
    end_time: null,
    transport: null,
    estimated_cost_vnd: 0,
    pre_book: false,
    note: null,
    sort_order: 1,
    created_by: "u1",
    created_at: "",
  },
];

test("findOngoingItineraryItem picks 08:00 activity when current time is 08:49", () => {
  const now = new Date(2026, 11, 14, 8, 49, 0);
  const res = findOngoingItineraryItem(days, items, now);
  assert.equal(res.day?.id, "day-1");
  assert.equal(res.item?.id, "item-8");
});

test("findOngoingItineraryItem switches to 09:00 activity right at 09:00", () => {
  const now = new Date(2026, 11, 14, 9, 0, 0);
  const res = findOngoingItineraryItem(days, items, now);
  assert.equal(res.item?.id, "item-9");
});

test("findOngoingItineraryItem returns day with null item before first activity", () => {
  const now = new Date(2026, 11, 14, 7, 30, 0);
  const res = findOngoingItineraryItem(days, items, now);
  assert.equal(res.day?.id, "day-1");
  assert.equal(res.item, null);
});

test("findOngoingItineraryItem returns null when today is outside trip dates", () => {
  const now = new Date(2026, 11, 20, 10, 0, 0);
  const res = findOngoingItineraryItem(days, items, now);
  assert.equal(res.day, null);
  assert.equal(res.item, null);
});

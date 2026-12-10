import test from "node:test";
import assert from "node:assert/strict";
import {
  formatNumberWithCommas,
  formatVnd,
  formatShortVnd,
  parseVndInput,
} from "../src/lib/utils.ts";

test("currency helpers format with thousand commas cleanly", () => {
  assert.equal(formatNumberWithCommas(1000), "1,000");
  assert.equal(formatNumberWithCommas(5000000), "5,000,000");
  assert.equal(formatVnd(1000), "1,000đ");
  assert.equal(formatVnd(12500000), "12,500,000đ");
  assert.equal(formatShortVnd(250000), "250,000đ");
});

test("parseVndInput parses formatted or raw input safely", () => {
  assert.equal(parseVndInput("5,000,000"), 5000000);
  assert.equal(parseVndInput("1.200.000đ"), 1200000);
  assert.equal(parseVndInput(""), 0);
  assert.equal(parseVndInput("abc"), 0);
});

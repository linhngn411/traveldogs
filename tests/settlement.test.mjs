import test from "node:test";
import assert from "node:assert/strict";
import { splitEqualVnd, computeSettlements } from "../src/lib/settlement.ts";

test("splitEqualVnd preserves exact total even with remainder", () => {
  const splits = splitEqualVnd(100_000, ["u1", "u2", "u3"]);
  assert.equal(splits.length, 3);
  const sum = splits.reduce((acc, s) => acc + s.share_vnd, 0);
  assert.equal(sum, 100_000);
  assert.equal(splits[0].share_vnd, 33_334);
  assert.equal(splits[1].share_vnd, 33_333);
  assert.equal(splits[2].share_vnd, 33_333);
});

test("computeSettlements minimizes group transfers accurately", () => {
  const members = ["A", "B", "C", "D"];
  const expenses = [
    {
      amount_vnd: 400_000,
      paid_by: "A",
      splits: [
        { user_id: "A", share_vnd: 100_000, is_settled: true },
        { user_id: "B", share_vnd: 100_000, is_settled: false },
        { user_id: "C", share_vnd: 100_000, is_settled: false },
        { user_id: "D", share_vnd: 100_000, is_settled: false },
      ],
    },
    {
      amount_vnd: 200_000,
      paid_by: "B",
      splits: [
        { user_id: "A", share_vnd: 100_000, is_settled: false },
        { user_id: "B", share_vnd: 100_000, is_settled: true },
      ],
    },
  ];

  const { balances, transfers } = computeSettlements(members, expenses);
  assert.equal(balances.length, 4);
  assert.equal(transfers.length, 2);
  const totalTransferred = transfers.reduce((s, t) => s + t.amountVnd, 0);
  assert.equal(totalTransferred, 200_000);
  assert.ok(transfers.every((t) => t.toUserId === "A" && t.amountVnd === 100_000));
});

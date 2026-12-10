import test from "node:test";
import assert from "node:assert/strict";
import {
  splitEqualVnd,
  computeSettlements,
  computeFundSummary,
} from "../src/lib/settlement.ts";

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

test("computeFundSummary tracks pooled contributions, spending, and partial-group refunds", () => {
  const members = ["A", "B", "C", "D"];
  const contributions = members.map((user_id) => ({
    user_id,
    amount_vnd: 1_000_000,
  }));
  const expenses = [
    {
      amount_vnd: 3_000_000,
      payment_source: "fund",
      paid_by: "A",
      splits: splitEqualVnd(3_000_000, members),
    },
    {
      amount_vnd: 300_000,
      payment_source: "fund",
      paid_by: "A",
      splits: splitEqualVnd(300_000, ["A", "B", "C"]),
    },
  ];

  const summary = computeFundSummary(members, contributions, expenses);
  assert.equal(summary.totalContributedVnd, 4_000_000);
  assert.equal(summary.totalFundSpentVnd, 3_300_000);
  assert.equal(summary.fundRemainingVnd, 700_000);
  assert.equal(summary.topUps.length, 0);
  assert.equal(summary.refunds.length, 4);

  const byUser = new Map(summary.memberSummaries.map((m) => [m.userId, m]));
  assert.equal(byUser.get("A").netVnd, 150_000);
  assert.equal(byUser.get("B").netVnd, 150_000);
  assert.equal(byUser.get("C").netVnd, 150_000);
  assert.equal(byUser.get("D").netVnd, 250_000);

  const sumRefunds = summary.refunds.reduce((s, r) => s + r.amountVnd, 0);
  assert.equal(sumRefunds, summary.fundRemainingVnd);
});

test("computeFundSummary reconciles group fund combined with personal out-of-pocket spending", () => {
  const members = ["A", "B", "C", "D"];
  const contributions = members.map((user_id) => ({
    user_id,
    amount_vnd: 1_000_000,
  }));
  const expenses = [
    {
      amount_vnd: 3_800_000,
      payment_source: "fund",
      paid_by: "A",
      splits: splitEqualVnd(3_800_000, members),
    },
    {
      amount_vnd: 600_000,
      payment_source: "personal",
      paid_by: "B",
      splits: splitEqualVnd(600_000, members),
    },
  ];

  const summary = computeFundSummary(members, contributions, expenses);
  assert.equal(summary.fundRemainingVnd, 200_000);
  assert.equal(summary.totalSpentVnd, 4_400_000);

  // A, C, D mỗi người góp bù 100k; Quỹ (200k + 300k) hoàn lại B đúng 500k
  assert.equal(summary.topUps.length, 3);
  assert.ok(summary.topUps.every((t) => t.amountVnd === 100_000));
  assert.equal(summary.refunds.length, 1);
  assert.equal(summary.refunds[0].userId, "B");
  assert.equal(summary.refunds[0].amountVnd, 500_000);

  const totalTopUps = summary.topUps.reduce((s, x) => s + x.amountVnd, 0);
  const totalRefunds = summary.refunds.reduce((s, x) => s + x.amountVnd, 0);
  assert.equal(summary.fundRemainingVnd + totalTopUps, totalRefunds);
});

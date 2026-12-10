export interface SettlementExpenseInput {
  amount_vnd: number;
  paid_by: string;
  splits: Array<{
    user_id: string;
    share_vnd: number;
    is_settled?: boolean;
  }>;
}

export interface MemberBalance {
  userId: string;
  paidVnd: number;
  owedVnd: number;
  netVnd: number; // > 0 được nhận lại, < 0 cần trả thêm
}

export interface SettlementTransfer {
  fromUserId: string;
  toUserId: string;
  amountVnd: number;
}

/**
 * Chia đều số tiền VNĐ cho N người, phần dư (nếu có) chia lần lượt +1đ cho những người đầu
 * đảm bảo tổng share_vnd luôn bằng chính xác amountVnd.
 */
export function splitEqualVnd(
  amountVnd: number,
  userIds: string[]
): Array<{ user_id: string; share_vnd: number }> {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0 || amountVnd <= 0) return [];

  const total = Math.round(amountVnd);
  const base = Math.floor(total / uniqueIds.length);
  const remainder = total - base * uniqueIds.length;

  return uniqueIds.map((user_id, index) => ({
    user_id,
    share_vnd: base + (index < remainder ? 1 : 0),
  }));
}

/**
 * Tính số dư ròng từng thành viên và tối giản số lần chuyển khoản thanh toán nhóm.
 */
export function computeSettlements(
  memberIds: string[],
  expenses: SettlementExpenseInput[]
): {
  balances: MemberBalance[];
  transfers: SettlementTransfer[];
} {
  const map = new Map<string, MemberBalance>();
  for (const userId of memberIds) {
    map.set(userId, { userId, paidVnd: 0, owedVnd: 0, netVnd: 0 });
  }

  const ensure = (userId: string) => {
    let entry = map.get(userId);
    if (!entry) {
      entry = { userId, paidVnd: 0, owedVnd: 0, netVnd: 0 };
      map.set(userId, entry);
    }
    return entry;
  };

  for (const exp of expenses) {
    const splits = exp.splits ?? [];
    if (splits.length === 0) continue;

    // Chỉ tính phần chưa được đánh dấu đã tất toán (is_settled = false)
    let unsettledTotal = 0;
    for (const s of splits) {
      if (s.is_settled) continue;
      const share = Math.max(0, Math.round(s.share_vnd));
      unsettledTotal += share;
      const debtor = ensure(s.user_id);
      debtor.owedVnd += share;
    }

    if (unsettledTotal > 0) {
      const payer = ensure(exp.paid_by);
      payer.paidVnd += unsettledTotal;
    }
  }

  const balances: MemberBalance[] = [];
  const creditors: Array<{ userId: string; amount: number }> = [];
  const debtors: Array<{ userId: string; amount: number }> = [];

  for (const entry of map.values()) {
    entry.netVnd = entry.paidVnd - entry.owedVnd;
    balances.push(entry);
    if (entry.netVnd > 0) {
      creditors.push({ userId: entry.userId, amount: entry.netVnd });
    } else if (entry.netVnd < 0) {
      debtors.push({ userId: entry.userId, amount: -entry.netVnd });
    }
  }

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const settled = Math.min(creditor.amount, debtor.amount);

    if (settled > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountVnd: settled,
      });
    }

    creditor.amount -= settled;
    debtor.amount -= settled;
    if (creditor.amount === 0) ci++;
    if (debtor.amount === 0) di++;
  }

  return { balances, transfers };
}

export interface FundContributionInput {
  user_id: string;
  amount_vnd: number;
}

export interface FundExpenseInput extends SettlementExpenseInput {
  payment_source?: "fund" | "personal";
}

export interface FundMemberSummary {
  userId: string;
  contributedVnd: number;
  personalPaidVnd: number;
  totalPutInVnd: number;
  owedVnd: number;
  netVnd: number; // > 0 được quỹ hoàn lại, < 0 cần góp bù thêm vào quỹ
}

export interface FundSettlementAction {
  kind: "top_up" | "refund";
  userId: string;
  amountVnd: number;
}

export interface FundPoolSummary {
  totalContributedVnd: number;
  totalFundSpentVnd: number;
  totalPersonalSpentVnd: number;
  totalSpentVnd: number;
  fundRemainingVnd: number; // Tiền thực tế đang còn trong két Quỹ chung (= tổng góp - tổng chi từ quỹ)
  usesFundPool: boolean;
  memberSummaries: FundMemberSummary[];
  topUps: FundSettlementAction[];
  refunds: FundSettlementAction[];
  directTransfers: SettlementTransfer[];
}

/**
 * Tính toán sổ Quỹ chung nhóm (Góp quỹ trước -> Xài dần):
 * - Quỹ còn lại = Tổng đã góp quỹ - Tổng đã chi từ Quỹ chung.
 * - Với từng thành viên: net = (Đã góp quỹ + Tiền túi tự ứng) - Phần chi phí của mình.
 * - Bảo toàn tuyệt đối: sum(net) === fundRemainingVnd.
 */
export function computeFundSummary(
  memberIds: string[],
  contributions: FundContributionInput[],
  expenses: FundExpenseInput[]
): FundPoolSummary {
  const map = new Map<string, FundMemberSummary>();
  const ensure = (userId: string) => {
    let entry = map.get(userId);
    if (!entry) {
      entry = {
        userId,
        contributedVnd: 0,
        personalPaidVnd: 0,
        totalPutInVnd: 0,
        owedVnd: 0,
        netVnd: 0,
      };
      map.set(userId, entry);
    }
    return entry;
  };

  for (const userId of memberIds) {
    ensure(userId);
  }

  let totalContributedVnd = 0;
  for (const c of contributions) {
    const amt = Math.max(0, Math.round(c.amount_vnd));
    if (amt <= 0) continue;
    totalContributedVnd += amt;
    ensure(c.user_id).contributedVnd += amt;
  }

  let totalFundSpentVnd = 0;
  let totalPersonalSpentVnd = 0;

  for (const exp of expenses) {
    const source = exp.payment_source === "personal" ? "personal" : "fund";
    const splits = exp.splits ?? [];
    const amount = Math.max(0, Math.round(exp.amount_vnd));

    if (source === "fund") {
      totalFundSpentVnd += amount;
      for (const s of splits) {
        const share = Math.max(0, Math.round(s.share_vnd));
        ensure(s.user_id).owedVnd += share;
      }
    } else {
      totalPersonalSpentVnd += amount;
      // Tiền túi ứng: nếu có split chưa settled thì tính vào phần ứng & phần phải trả
      // Để sổ quỹ tổng thể luôn khớp thực chi cả chuyến, ghi nhận toàn bộ phần chi của người tham gia
      let activeShareTotal = 0;
      for (const s of splits) {
        if (s.is_settled && s.user_id !== exp.paid_by) {
          // Người này đã trả riêng trực tiếp cho người ứng rồi -> bỏ qua phần bù trừ
          continue;
        }
        const share = Math.max(0, Math.round(s.share_vnd));
        activeShareTotal += share;
        ensure(s.user_id).owedVnd += share;
      }
      if (activeShareTotal > 0) {
        ensure(exp.paid_by).personalPaidVnd += activeShareTotal;
      }
    }
  }

  const totalSpentVnd = totalFundSpentVnd + totalPersonalSpentVnd;
  const fundRemainingVnd = totalContributedVnd - totalFundSpentVnd;
  const usesFundPool = totalContributedVnd > 0 || totalFundSpentVnd > 0;

  const memberSummaries: FundMemberSummary[] = [];
  const topUps: FundSettlementAction[] = [];
  const refunds: FundSettlementAction[] = [];

  for (const entry of map.values()) {
    entry.totalPutInVnd = entry.contributedVnd + entry.personalPaidVnd;
    entry.netVnd = entry.totalPutInVnd - entry.owedVnd;
    memberSummaries.push(entry);

    if (entry.netVnd < 0) {
      topUps.push({
        kind: "top_up",
        userId: entry.userId,
        amountVnd: -entry.netVnd,
      });
    } else if (entry.netVnd > 0) {
      refunds.push({
        kind: "refund",
        userId: entry.userId,
        amountVnd: entry.netVnd,
      });
    }
  }

  topUps.sort((a, b) => b.amountVnd - a.amountVnd);
  refunds.sort((a, b) => b.amountVnd - a.amountVnd);

  // Trường hợp chưa dùng Quỹ chung (chỉ có ứng tiền túi cá nhân), tính gợi ý chuyển khoản trực tiếp
  const directTransfers = usesFundPool
    ? []
    : computeSettlements(memberIds, expenses).transfers;

  return {
    totalContributedVnd,
    totalFundSpentVnd,
    totalPersonalSpentVnd,
    totalSpentVnd,
    fundRemainingVnd,
    usesFundPool,
    memberSummaries,
    topUps,
    refunds,
    directTransfers,
  };
}

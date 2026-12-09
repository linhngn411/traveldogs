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

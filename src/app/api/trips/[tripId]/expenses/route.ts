import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { deleteLocalAttachment } from "@/lib/storage";
import { createExpenseSchema } from "@/lib/validators";
import { splitEqualVnd } from "@/lib/settlement";
import { formatVnd } from "@/lib/utils";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const patchExpenseSchema = z.union([
  z.object({
    expense_id: z.string().uuid(),
    user_id: z.string().uuid(),
    is_settled: z.boolean(),
  }),
  z.object({
    expense_id: z.string().uuid(),
    payment_source: z.enum(["fund", "personal"]),
    paid_by: z.string().uuid().optional(),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu chi phí không hợp lệ" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  let splits: Array<{ user_id: string; share_vnd: number }>;

  if (d.split_type === "custom" && d.custom_splits && d.custom_splits.length > 0) {
    const sum = d.custom_splits.reduce((acc, s) => acc + s.share_vnd, 0);
    if (sum !== d.amount_vnd) {
      return NextResponse.json(
        {
          error: `Tổng tiền chia tùy chọn (${formatVnd(sum)}) chưa khớp tổng hóa đơn (${formatVnd(d.amount_vnd)})`,
        },
        { status: 400 }
      );
    }
    splits = d.custom_splits;
  } else {
    splits = splitEqualVnd(d.amount_vnd, d.participant_ids);
  }

  const db = getDb();
  const expenseId = crypto.randomUUID();
  const now = new Date().toISOString();
  let spentAt = now;
  if (d.spent_at) {
    const parsedDate = new Date(d.spent_at);
    if (!Number.isNaN(parsedDate.getTime())) {
      spentAt = parsedDate.toISOString();
    }
  }

  db.prepare(
    `INSERT INTO expenses (
       id, trip_id, itinerary_item_id, place_id, title, amount_vnd, category,
       payment_source, paid_by, split_type, spent_at, note, created_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    expenseId,
    tripId,
    d.itinerary_item_id || null,
    d.place_id || null,
    d.title,
    d.amount_vnd,
    d.category,
    d.payment_source,
    d.paid_by,
    d.split_type,
    spentAt,
    d.note || null,
    auth.user.id,
    now
  );

  const insertSplit = db.prepare(
    `INSERT INTO expense_splits (expense_id, user_id, share_vnd, is_settled)
     VALUES (?, ?, ?, ?)`
  );

  const splitRows = splits.map((s) => {
    const settled = d.payment_source === "fund" ? true : s.user_id === d.paid_by;
    insertSplit.run(expenseId, s.user_id, s.share_vnd, settled ? 1 : 0);
    return {
      expense_id: expenseId,
      user_id: s.user_id,
      share_vnd: s.share_vnd,
      is_settled: settled,
    };
  });

  emitTripUpdate(tripId, "expense_added");

  const expense = db
    .prepare("SELECT * FROM expenses WHERE id = ?")
    .get(expenseId) as Record<string, unknown>;

  return NextResponse.json(
    { expense: toPlain({ ...expense, splits: splitRows }) },
    { status: 201 }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const db = getDb();
  // Đảm bảo expense thuộc đúng tripId
  const owned = db
    .prepare("SELECT id, paid_by FROM expenses WHERE id = ? AND trip_id = ?")
    .get(parsed.data.expense_id, tripId) as { id: string; paid_by: string } | undefined;
  if (!owned) {
    return NextResponse.json({ error: "Không tìm thấy khoản chi" }, { status: 404 });
  }

  if ("payment_source" in parsed.data) {
    const nextPaidBy = parsed.data.paid_by ?? owned.paid_by;
    db.prepare(
      "UPDATE expenses SET payment_source = ?, paid_by = ? WHERE id = ? AND trip_id = ?"
    ).run(parsed.data.payment_source, nextPaidBy, parsed.data.expense_id, tripId);
    if (parsed.data.payment_source === "fund") {
      db.prepare("UPDATE expense_splits SET is_settled = 1 WHERE expense_id = ?").run(
        parsed.data.expense_id
      );
    } else {
      db.prepare(
        "UPDATE expense_splits SET is_settled = CASE WHEN user_id = ? THEN 1 ELSE 0 END WHERE expense_id = ?"
      ).run(nextPaidBy, parsed.data.expense_id);
    }
    emitTripUpdate(tripId, "expense_updated");
    return NextResponse.json({ ok: true });
  }

  db.prepare(
    "UPDATE expense_splits SET is_settled = ? WHERE expense_id = ? AND user_id = ?"
  ).run(parsed.data.is_settled ? 1 : 0, parsed.data.expense_id, parsed.data.user_id);

  emitTripUpdate(tripId, "expense_settled");
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const expenseId = new URL(request.url).searchParams.get("expenseId");
  if (!expenseId) {
    return NextResponse.json({ error: "Thiếu expenseId" }, { status: 400 });
  }

  const db = getDb();
  const files = db
    .prepare("SELECT storage_path FROM attachments WHERE trip_id = ? AND expense_id = ?")
    .all(tripId, expenseId) as Array<{ storage_path: string | null }>;

  for (const f of files) {
    if (f.storage_path) deleteLocalAttachment(f.storage_path);
  }

  db.prepare("DELETE FROM expenses WHERE id = ? AND trip_id = ?").run(
    expenseId,
    tripId
  );

  emitTripUpdate(tripId, "expense_deleted");
  return NextResponse.json({ ok: true });
}
